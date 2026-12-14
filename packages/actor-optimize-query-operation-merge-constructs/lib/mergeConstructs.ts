import type { Bind, MappingSource, MappingSourceReference, TransformationContext } from '@comunica/utils-mapping';
import {
  booleanConstantOf,
  claimVariableName,
  collectVariableNames,
  expressionsEqual,
  getBindsReadFor,
  isMappingSource,
  readsSameRecords,
  renameVariables,
  replantExtends,
  toConjunctiveQuery,
  variableOfBound,
  variablesRequiredBy,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { getTermsNested, getVariables, QUAD_TERM_NAMES, someTermsNested } from 'rdf-terms';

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
 * Merge the constructs among the operands of a union that read the same records into one construct per records.
 * @param c The context, with the binding analysis.
 * @param operands The operands of the union.
 * @return The operands, with each group of such constructs merged at the place of its first one.
 */
export function mergeConstructs(c: TransformationContext, operands: Algebra.Operation[]): Algebra.Operation[] {
  const slots: { operand: Algebra.Operation; group?: RecordConstruct[] }[] = [];
  for (const operand of operands) {
    const recordConstruct = operand.type === Algebra.Types.CONSTRUCT ? toRecordConstruct(c, operand) : undefined;
    const group = recordConstruct && slots
      .find(slot => slot.group && readsSameRecords(slot.group[0].source, recordConstruct.source))?.group;
    if (group) {
      group.push(recordConstruct);
    } else {
      slots.push({ operand, group: recordConstruct && [ recordConstruct ]});
    }
  }
  return slots.map(({ operand, group }) => group && group.length > 1 ? createMergedConstruct(c, group) : operand);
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
  // The template variables are out of scope of the input, so a hidden variable is renamed apart from them too
  const query = toConjunctiveQuery(c, construct.input, collectVariableNames(c.astTransformer, construct));
  const source = query?.atoms.length === 1 ? query.atoms[0] : undefined;
  if (!query || !source || !isMappingSource(source) ||
    construct.template.some(quad => someTermsNested(quad, term => term.termType === 'BlankNode'))) {
    return undefined;
  }
  const quadVariables = construct.template.map(quad => getVariables(getTermsNested(quad)));
  const bindExpressions = new Map(query.binds.map(({ variable, expression }) => [ variable.value, expression ]));
  const requiredPerQuad = quadVariables.map(variables => getRequiredVariables(variables, bindExpressions));
  const isImpliedByTemplate = (condition: Algebra.Expression): boolean => {
    const bound = variableOfBound(condition);
    return booleanConstantOf(condition) === true ||
      (bound !== undefined && requiredPerQuad.every(required => required.has(bound)));
  };
  return query.conditions.every(isImpliedByTemplate) ?
      { source, binds: getBindsReadFor(query, quadVariables.flat()), template: construct.template } :
    undefined;
}

/**
 * Get the variables without which some of the given variables are unbound.
 * @param variables The variables, such as those of a template quad.
 * @param bindExpressions The expression of each variable that a bind gives.
 * @return The variables, and the variables that their binds error without.
 */
function getRequiredVariables(
  variables: RDF.Variable[],
  bindExpressions: Map<string, Algebra.Expression>,
): Set<string> {
  const required = new Set<string>();
  const addRequired = (name: string): void => {
    if (!required.has(name)) {
      required.add(name);
      const expression = bindExpressions.get(name);
      for (const read of expression ? variablesRequiredBy(expression) : []) {
        addRequired(read);
      }
    }
  };
  for (const { value } of variables) {
    addRequired(value);
  }
  return required;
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
    const renamedNames = new Set<string>();
    const rename = (name: string, newName: string): RDF.Variable => {
      renames.set(name, newName);
      renamedNames.add(newName);
      return DF.variable(newName);
    };
    const claim = (name: string): RDF.Variable => rename(name, claimVariableName(name, usedNames));

    if (construct.source.recordVariable) {
      recordVariable = rename(construct.source.recordVariable.value, recordVariable?.value ??
        claimVariableName(construct.source.recordVariable.value, usedNames));
    }
    // A construct shares each reference with another construct, but keeps its own reads of a reference apart, as they
    // combine all values of a reference with several values
    for (const { variable, reference } of construct.source.references) {
      const shared = references
        .find(candidate => candidate.reference === reference && !renamedNames.has(candidate.variable.value));
      if (shared) {
        rename(variable.value, shared.variable.value);
      } else {
        references.push({ variable: claim(variable.value), reference });
      }
    }
    for (const { variable, expression } of construct.binds) {
      const renamed = renameVariables(c, expression, renames);
      const equal = binds.find(bind => expressionsEqual(bind.expression, renamed));
      if (equal) {
        rename(variable.value, equal.variable.value);
      } else {
        binds.push({ variable: claim(variable.value), expression: renamed });
      }
    }
    // Binds only read the variables of the SOURCE and earlier binds, so the template has the variables that nothing
    // binds, which stay unbound
    for (const name of collectVariableNames(c.astTransformer, construct.template)) {
      if (!renames.has(name)) {
        claim(name);
      }
    }
    for (const quad of construct.template.map(pattern => renameVariables(c, pattern, renames))) {
      if (!template.some(other => QUAD_TERM_NAMES.every(position => other[position].equals(quad[position])))) {
        template.push(quad);
      }
    }
  }

  const source: MappingSource = { ...constructs[0].source, references, ...recordVariable && { recordVariable }};
  return c.AF.createConstruct(replantExtends(c, <Algebra.Operation> <unknown> source, binds), template);
}
