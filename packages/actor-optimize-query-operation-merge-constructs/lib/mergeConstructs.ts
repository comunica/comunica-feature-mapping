import type { Bind, MappingSource, MappingSourceReference, TransformationContext } from '@comunica/utils-mapping';
import {
  claimVariableName,
  collectVariableNames,
  DF,
  expressionsEqual,
  getMappingFunctionVariableNames,
  getMappingSourceVariables,
  getReferenceFacts,
  isMappingSource,
  isStableExpression,
  isSubsetOf,
  isVariableExpression,
  peelExtends,
  readsSameRecords,
  renameVariables,
  replantExtends,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { someTermsNested } from 'rdf-terms';

/**
 * The number of constructs to merge into one at most. Each adds up to four nested EXTENDs, one per term of a quad, and
 * algebra transformers overflow the stack on about 2500 of them.
 */
const MAX_MERGED_CONSTRUCTS = 250;

/**
 * A construct over a SOURCE that can be merged with others over the same records.
 */
interface SourceConstruct {
  source: MappingSource;
  template: Algebra.Pattern[];
  /**
   * The expression of each variable that the template can read: that of its bind, or a variable of the SOURCE itself.
   */
  expressions: Map<string, Algebra.Expression>;
}

/**
 * A term that the templates of merged constructs share.
 */
interface SharedTerm {
  /**
   * The expression of the term, with each variable named after the reference it reads, to find equal terms by.
   */
  expressionOverReferences: Algebra.Expression;
  variable: RDF.Variable;
  /**
   * The variables of the references that the term reads, which it shares with no other term. So a record only binds
   * them, and thus only generates the term, if one of the constructs with the term has a solution for the record.
   */
  referenceVariables: RDF.Variable[];
}

/**
 * Merge the constructs of a union that read the same records.
 * @param c The transformation context.
 * @param operands The operands of the union.
 * @return The operands, with each merged construct in the place of its first one.
 */
export function mergeConstructs(c: TransformationContext, operands: Algebra.Operation[]): Algebra.Operation[] {
  const merges: { operand: Algebra.Operation; constructs: SourceConstruct[] }[] = [];
  for (const operand of operands) {
    const construct = toSourceConstruct(c, operand);
    const merge = construct && merges.find(({ constructs }) => constructs.length > 0 &&
      constructs.length < MAX_MERGED_CONSTRUCTS && readsSameRecords(constructs[0].source, construct.source));
    if (merge) {
      merge.constructs.push(construct);
    } else {
      merges.push({ operand, constructs: construct ? [ construct ] : []});
    }
  }
  return merges
    .map(({ operand, constructs }) => constructs.length > 1 ? mergeSourceConstructs(c, constructs) : operand);
}

/**
 * Read an operation as a construct that gives a quad exactly for the records with a value for each of its references.
 * @param c The transformation context.
 * @param operation The operation.
 * @return The construct, or undefined for any other operation.
 */
function toSourceConstruct(c: TransformationContext, operation: Algebra.Operation): SourceConstruct | undefined {
  // Blank nodes with the same label in several templates are not the same blank node
  if (operation.type !== Algebra.Types.CONSTRUCT ||
    operation.template.some(quad => someTermsNested(quad, term => term.termType === 'BlankNode'))) {
    return undefined;
  }
  const { core, binds } = peelExtends(c, operation.input);
  const source = <Algebra.Operation | MappingSource> core;
  // A merged SOURCE would combine several values of a reference with those of the references of other constructs
  if (!isMappingSource(source) || source.referenceGroups !== undefined ||
    !source.references.every(({ reference }) => getReferenceFacts(source, reference).isSingleValued)) {
    return undefined;
  }

  const expressions = new Map<string, Algebra.Expression>(getMappingSourceVariables(source)
    .map(({ variable }) => [ variable.value, c.AF.createTermExpression(variable) ]));
  const sourceNames = new Set(expressions.keys());
  const copiedNames = new Map<string, string>();
  for (const bind of binds) {
    const expression = renameVariables(c, bind.expression, copiedNames);
    if (!needsValuesOfSource(c, expression, sourceNames)) {
      return undefined;
    }
    if (isVariableExpression(expression)) {
      copiedNames.set(bind.variable.value, expression.term.value);
    }
    expressions.set(bind.variable.value, expression);
  }

  const referenceNames = new Set(source.references.map(({ variable }) => variable.value));
  const readsEveryReference = (quad: Algebra.Pattern): boolean => {
    const terms = [ ...collectVariableNames(c.astTransformer, quad) ].map(name => expressions.get(name));
    return terms.every(term => term !== undefined) &&
      isSubsetOf(referenceNames, collectVariableNames(c.astTransformer, terms));
  };
  return operation.template.every(readsEveryReference) ?
      { source, template: operation.template, expressions } :
    undefined;
}

/**
 * Check that an expression is a copy of a variable of a SOURCE, or a function of its variables that gives the same term
 * for the same values, and no term without one of them.
 * @param c The transformation context.
 * @param expression The expression.
 * @param sourceNames The names of the variables of the SOURCE.
 * @return If it is.
 */
function needsValuesOfSource(
  c: TransformationContext,
  expression: Algebra.Expression,
  sourceNames: Set<string>,
): boolean {
  const reads = collectVariableNames(c.astTransformer, expression);
  return reads.size > 0 && isSubsetOf(reads, sourceNames) && (isVariableExpression(expression) || (
    isSubsetOf(reads, new Set(getMappingFunctionVariableNames(expression))) && isStableExpression(c, expression)
  ));
}

/**
 * Merge constructs over the same records into one, whose SOURCE has a group with the references of each.
 * @param c The transformation context.
 * @param constructs The constructs.
 * @return The merged construct, which generates equal terms once.
 */
function mergeSourceConstructs(c: TransformationContext, constructs: SourceConstruct[]): Algebra.Construct {
  const recordVariable = constructs.find(({ source }) => source.recordVariable)?.source.recordVariable;
  const usedNames = new Set(recordVariable ? [ recordVariable.value ] : []);
  const references: MappingSourceReference[] = [];
  const binds: Bind[] = [];
  const sharedTerms: SharedTerm[] = [];

  function getSharedTerm(name: string, { source, expressions }: SourceConstruct): SharedTerm {
    const expression = expressions.get(name)!;
    const expressionOverReferences = renameVariables(c, expression, new Map([
      ...source.references.map(({ variable, reference }) => <const> [ variable.value, `reference ${reference}` ]),
      ...source.recordVariable ? [ <const> [ source.recordVariable.value, 'record' ] ] : [],
    ]));
    const equalTerm = sharedTerms
      .find(term => expressionsEqual(term.expressionOverReferences, expressionOverReferences));
    if (equalTerm) {
      return equalTerm;
    }

    const reads = collectVariableNames(c.astTransformer, expression);
    const renames = new Map(source.recordVariable ? [[ source.recordVariable.value, recordVariable!.value ]] : []);
    const referenceVariables = source.references.filter(({ variable }) => reads.has(variable.value))
      .map(({ variable, reference }) => {
        const ownVariable = DF.variable(claimVariableName(variable.value, usedNames));
        renames.set(variable.value, ownVariable.value);
        references.push({ variable: ownVariable, reference });
        return ownVariable;
      });
    const ownExpression = renameVariables(c, expression, renames);
    let variable: RDF.Variable;
    if (isVariableExpression(ownExpression)) {
      variable = <RDF.Variable> ownExpression.term;
    } else {
      variable = DF.variable(claimVariableName(name, usedNames));
      binds.push({ variable, expression: ownExpression });
    }
    const term = { expressionOverReferences, variable, referenceVariables };
    sharedTerms.push(term);
    return term;
  }

  const merged = constructs.map((construct) => {
    const terms = new Map([ ...collectVariableNames(c.astTransformer, construct.template) ]
      .map(name => [ name, getSharedTerm(name, construct) ]));
    const renames = new Map([ ...terms ].map(([ name, { variable }]) => [ name, variable.value ]));
    return {
      template: construct.template.map(quad => renameVariables(c, quad, renames)),
      referenceGroup: [ ...terms.values() ].flatMap(({ referenceVariables }) => referenceVariables),
    };
  });
  const source: MappingSource = {
    ...constructs[0].source,
    references,
    referenceGroups: merged.map(({ referenceGroup }) => referenceGroup),
    ...recordVariable && { recordVariable },
  };
  return c.AF.createConstruct(
    replantExtends(c, <Algebra.Operation> <unknown> source, binds),
    merged.flatMap(({ template }) => template),
  );
}
