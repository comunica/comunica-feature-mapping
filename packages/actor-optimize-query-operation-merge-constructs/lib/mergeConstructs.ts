import type { Bind, MappingSource, MappingSourceReference, TransformationContext } from '@comunica/utils-mapping';
import {
  booleanConstantOf,
  claimVariableName,
  collectVariableNames,
  expressionsEqual,
  getBindsReadFor,
  getMappingSourceVariables,
  isMappingSource,
  readsSameRecords,
  renameVariables,
  termVars,
  toConjunctiveQuery,
  variableOfBound,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { getTermsNested } from 'rdf-terms';

const DF = new DataFactory();

/**
 * A construct as binds over the solutions of one SOURCE, and a template.
 */
interface RecordConstruct {
  source: MappingSource;
  binds: Bind[];
  template: Algebra.Pattern[];
}

/**
 * The operators that SPARQL defines as functional forms, which can give a value where an argument errors.
 */
const FUNCTIONAL_FORMS = new Set([ '&&', '||', '=', 'bound', 'coalesce', 'if', 'in', 'notin', 'sameterm' ]);

/**
 * Merge the constructs among the operands of a union that read the same records into one construct per records.
 * @param c The context, with the binding analysis.
 * @param operands The operands of the union.
 * @return The operands, with each group of such constructs merged at the place of its first one.
 */
export function mergeConstructs(c: TransformationContext, operands: Algebra.Operation[]): Algebra.Operation[] {
  const groups = new Map<RecordConstruct, RecordConstruct[]>();
  const recordConstructs = operands.map((operand) => {
    const recordConstruct = operand.type === Algebra.Types.CONSTRUCT ? toRecordConstruct(c, operand) : undefined;
    if (recordConstruct) {
      const first = [ ...groups.keys() ].find(key => readsSameRecords(key.source, recordConstruct.source));
      if (first) {
        groups.get(first)!.push(recordConstruct);
      } else {
        groups.set(recordConstruct, [ recordConstruct ]);
      }
    }
    return recordConstruct;
  });
  return operands.flatMap((operand, index) => {
    const recordConstruct = recordConstructs[index];
    if (!recordConstruct) {
      return [ operand ];
    }
    const group = groups.get(recordConstruct);
    if (!group) {
      return [];
    }
    return [ group.length === 1 ? operand : createMergedConstruct(c, group) ];
  });
}

/**
 * Read a construct as binds over one SOURCE, if its conditions only drop solutions that its template gives no triples
 * for: true, or bound(?v) where each template triple has a variable that is unbound without ?v.
 * @param c The context, with the binding analysis.
 * @param construct The construct.
 * @return The construct over the SOURCE, or undefined if it is no such construct, or has blank nodes in its template,
 *   which would differ per solution.
 */
function toRecordConstruct(c: TransformationContext, construct: Algebra.Construct): RecordConstruct | undefined {
  const query = toConjunctiveQuery(c, construct.input);
  const source = query?.atoms.length === 1 ? query.atoms[0] : undefined;
  const hasBlankNodes = construct.template
    .some(quad => getTermsNested(quad).some(term => term.termType === 'BlankNode'));
  if (!query || !source || !isMappingSource(source) || hasBlankNodes) {
    return undefined;
  }
  const bindExpressions = new Map(query.binds.map(({ variable, expression }) => [ variable.value, expression ]));
  const requiredPerQuad = construct.template.map(quad => getVariablesRequiredByQuad(quad, bindExpressions));
  const isImpliedByTemplate = (condition: Algebra.Expression): boolean => {
    const bound = variableOfBound(condition);
    return booleanConstantOf(condition) === true ||
      (bound !== undefined && requiredPerQuad.every(required => required.has(bound)));
  };
  if (!query.conditions.every(isImpliedByTemplate)) {
    return undefined;
  }
  const templateVariables = construct.template
    .flatMap(quad => getTermsNested(quad).filter(term => term.termType === 'Variable'));
  return { source, binds: getBindsReadFor(query, templateVariables), template: construct.template };
}

/**
 * Get the variables without which a template quad has an unbound variable, so that it gives no quad.
 * @param quad The template quad.
 * @param bindExpressions The expression of each variable that a bind gives.
 * @return Its variables, and the variables that their binds error without.
 */
function getVariablesRequiredByQuad(
  quad: RDF.BaseQuad,
  bindExpressions: Map<string, Algebra.Expression>,
): Set<string> {
  const required = new Set<string>();
  const addRequired = (name: string): void => {
    if (!required.has(name)) {
      required.add(name);
      const expression = bindExpressions.get(name);
      for (const read of expression ? getVariablesRequiredBy(expression) : []) {
        addRequired(read);
      }
    }
  };
  for (const term of getTermsNested(quad)) {
    if (term.termType === 'Variable') {
      addRequired(term.value);
    }
  }
  return required;
}

/**
 * Get the variables that the expression of a bind of a conjunctive query errors without. It only calls operators and
 * mapping functions, which are strict, except the functional forms.
 * @param expression The expression.
 * @return The names of the variables.
 */
function getVariablesRequiredBy(expression: Algebra.Expression): string[] {
  if (expression.subType === Algebra.ExpressionTypes.TERM) {
    return [ ...termVars(expression.term) ];
  }
  const isFunctionalForm = expression.subType === Algebra.ExpressionTypes.OPERATOR &&
    FUNCTIONAL_FORMS.has(expression.operator);
  return isFunctionalForm ?
      [] :
      (<Algebra.OperatorExpression | Algebra.NamedExpression> expression).args.flatMap(getVariablesRequiredBy);
}

/**
 * Merge constructs over the same records into one, which reads all of their references and gives all of their
 * templates. It shares references and binds with equal expressions, and renames the other variables apart.
 * @param c The context, with the algebra factory.
 * @param constructs The constructs.
 * @return The merged construct.
 */
function createMergedConstruct(c: TransformationContext, constructs: RecordConstruct[]): Algebra.Construct {
  const usedNames = new Set<string>();
  const references: MappingSourceReference[] = [];
  const binds: Bind[] = [];
  const template: Algebra.Pattern[] = [];
  let recordVariable: RDF.Variable | undefined;

  for (const construct of constructs) {
    const renames = new Map<string, string>();
    const claim = (variable: RDF.Variable): RDF.Variable => {
      const name = claimVariableName(variable.value, usedNames);
      renames.set(variable.value, name);
      return DF.variable(name);
    };

    // Variables that nothing binds stay unbound
    const boundNames = new Set([
      ...getMappingSourceVariables(construct.source).map(variable => variable.value),
      ...construct.binds.map(({ variable }) => variable.value),
    ]);
    for (const name of collectVariableNames(c.astTransformer, [ construct.binds, construct.template ])) {
      if (!boundNames.has(name)) {
        claim(DF.variable(name));
      }
    }

    if (construct.source.recordVariable) {
      recordVariable ??= claim(construct.source.recordVariable);
      renames.set(construct.source.recordVariable.value, recordVariable.value);
    }
    // A construct shares each reference with another construct, but keeps its own reads of a reference apart, as they
    // combine all values of a reference with several values
    for (const { variable, reference } of construct.source.references) {
      const targets = new Set(renames.values());
      const shared = references
        .find(candidate => candidate.reference === reference && !targets.has(candidate.variable.value));
      if (shared) {
        renames.set(variable.value, shared.variable.value);
      } else {
        references.push({ variable: claim(variable), reference });
      }
    }
    for (const { variable, expression } of construct.binds) {
      const renamed = renameVariables(c, expression, renames);
      const equal = binds.find(bind => expressionsEqual(bind.expression, renamed));
      if (equal) {
        renames.set(variable.value, equal.variable.value);
      } else {
        binds.push({ variable: claim(variable), expression: renamed });
      }
    }
    template.push(...construct.template.map(quad => renameVariables(c, quad, renames)));
  }

  const source: MappingSource = { ...constructs[0].source, references, ...recordVariable && { recordVariable }};
  let input = <Algebra.Operation> <unknown> source;
  for (const { variable, expression } of binds) {
    input = c.AF.createExtend(input, variable, expression);
  }
  return c.AF.createConstruct(input, template);
}
