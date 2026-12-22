import type {
  ChainBind,
  MappingSource,
  MappingSourceReference,
  TransformationContext,
} from '@comunica/utils-mapping';
import {
  claimVariableName,
  collectVariableNames,
  expressionsEqual,
  getMappingFunctionVariableNames,
  getReferenceFacts,
  isMappingSource,
  isStableExpression,
  peelExtends,
  readsSameRecords,
  renameVariables,
  replantExtends,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { someTermsNested } from 'rdf-terms';

type Bind = Pick<ChainBind, 'variable' | 'expression'>;

/**
 * A construct of one quad over the binds of a SOURCE.
 */
interface QuadConstruct {
  source: MappingSource;
  /**
   * The bind of the subject, unless the subject is a constant.
   */
  subjectBind?: Bind;
  /**
   * The expression of that bind, or the constant.
   */
  subjectExpression: Algebra.Expression;
  /**
   * The variables that have the same values in each construct of the subject: those that the subject reads, with their
   * references, the record variable, and the subject itself.
   */
  sharedVariables: { variable: RDF.Variable; reference?: string }[];
  /**
   * What the construct does not share.
   */
  own: { quad: Algebra.Pattern; binds: Bind[]; references: MappingSourceReference[] };
}

/**
 * Merge the constructs of a union that give quads of the same subject from the same records.
 * @param c The transformation context.
 * @param operands The operands of the union.
 * @return The operands, with each merged construct in the place of its first one.
 */
export function mergeConstructs(c: TransformationContext, operands: Algebra.Operation[]): Algebra.Operation[] {
  const merges: { operand: Algebra.Operation; constructs: QuadConstruct[] }[] = [];
  for (const operand of operands) {
    const construct = toMergeableConstruct(c, operand);
    const merge = construct &&
      merges.find(({ constructs: [ first ] }) => first && hasSameSubject(c, construct, first));
    if (merge) {
      merge.constructs.push(construct);
    } else {
      merges.push({ operand, constructs: construct ? [ construct ] : []});
    }
  }
  return merges.map(({ operand, constructs }) => constructs.length > 1 ? mergeSameSubject(c, constructs) : operand);
}

/**
 * Read an operation as a construct that still gives the same quads, and evaluates its binds on the same records, when
 * its own references become a group of a merged SOURCE.
 * @param c The transformation context.
 * @param operation The operation.
 * @return The construct, or undefined for any other operation.
 */
function toMergeableConstruct(c: TransformationContext, operation: Algebra.Operation): QuadConstruct | undefined {
  if (operation.type !== Algebra.Types.CONSTRUCT || operation.template.length !== 1) {
    return undefined;
  }
  const { core, binds: chainBinds } = peelExtends(c, operation.input);
  const source = <Algebra.Operation | MappingSource> core;
  const [ quad ] = operation.template;
  // Blank nodes with the same label in several templates are not the same blank node
  if (!isMappingSource(source) || source.referenceGroups !== undefined ||
    someTermsNested(quad, term => term.termType === 'BlankNode')) {
    return undefined;
  }

  const binds = chainBinds.map(({ variable, expression }) => ({ variable, expression }));
  const subjectBind = binds.find(({ variable }) => variable.equals(quad.subject));
  const subjectExpression = subjectBind?.expression ?? c.AF.createTermExpression(quad.subject);
  const subjectNames = collectVariableNames(c.astTransformer, subjectExpression);
  const own = {
    quad,
    binds: binds.filter(bind => bind !== subjectBind),
    references: source.references.filter(({ variable }) => !subjectNames.has(variable.value)),
  };
  if (!isStableExpression(c, subjectExpression) ||
    own.binds.some(({ variable }) => subjectNames.has(variable.value)) ||
    !requiresOwnReferences(c, own, source)) {
    return undefined;
  }

  const sharedVariables = [
    ...[ ...subjectNames ].flatMap(name => source.references.filter(({ variable }) => variable.value === name)),
    ...source.recordVariable ? [{ variable: source.recordVariable }] : [],
    ...subjectBind ? [{ variable: subjectBind.variable }] : [],
  ];
  return { source, subjectBind, subjectExpression, sharedVariables, own };
}

/**
 * Check that the own quad and each own bind of a construct need a value of its own references, which a group only binds
 * together, and that these do not multiply the solutions that a merged SOURCE gives other constructs.
 * @param c The transformation context.
 * @param own The own quad, binds and references of the construct.
 * @param source The SOURCE of the construct.
 * @return If they do, or there are no own references.
 */
function requiresOwnReferences(c: TransformationContext, own: QuadConstruct['own'], source: MappingSource): boolean {
  const { quad, binds, references } = own;
  const ownNames = new Set([ ...references, ...binds ].map(({ variable }) => variable.value));
  const requiresOwnName = (names: Iterable<string>): boolean => [ ...names ].some(name => ownNames.has(name));
  return references.length === 0 || (
    references.every(({ reference }) => getReferenceFacts(source, reference).isSingleValued) &&
    binds.every(({ expression }) => requiresOwnName(getMappingFunctionVariableNames(expression))) &&
    requiresOwnName(collectVariableNames(c.astTransformer, quad))
  );
}

/**
 * Check if two constructs give quads of the same subject from the same records.
 * @param c The transformation context.
 * @param construct A construct.
 * @param other Another construct.
 * @return If their subjects have the same expression over the same references.
 */
function hasSameSubject(c: TransformationContext, construct: QuadConstruct, other: QuadConstruct): boolean {
  const { source, subjectExpression, sharedVariables } = construct;
  return readsSameRecords(source, other.source) &&
    sharedVariables.length === other.sharedVariables.length &&
    sharedVariables.every(({ reference }, index) => reference === other.sharedVariables[index].reference) &&
    expressionsEqual(
      renameVariables(c, subjectExpression, getSharedRenames(construct, other)),
      other.subjectExpression,
    );
}

/**
 * Get the names that the shared variables of a construct have in another construct of the same subject.
 * @param construct The construct.
 * @param other The other construct.
 * @return The name of each shared variable in the other construct.
 */
function getSharedRenames(construct: QuadConstruct, other: QuadConstruct): Map<string, string> {
  return new Map(construct.sharedVariables
    .map(({ variable }, index) => [ variable.value, other.sharedVariables[index].variable.value ]));
}

/**
 * Merge constructs of the same subject into one, whose SOURCE has a group with the own references of each.
 * @param c The transformation context.
 * @param constructs The constructs, of which the first one keeps its variable names.
 * @return The merged construct.
 */
function mergeSameSubject(c: TransformationContext, constructs: QuadConstruct[]): Algebra.Construct {
  const [ first ] = constructs;
  const usedNames = new Set(first.sharedVariables.map(({ variable }) => variable.value));
  const renamed = constructs.map((construct) => {
    const renames = getSharedRenames(construct, first);
    for (const name of collectVariableNames(c.astTransformer, construct.own)) {
      if (!renames.has(name)) {
        renames.set(name, claimVariableName(name, usedNames));
      }
    }
    return renameVariables(c, construct.own, renames);
  });
  const source: MappingSource = {
    ...first.source,
    references: first.source.references.filter(reference => !first.own.references.includes(reference)),
    referenceGroups: renamed.map(({ references }) => references),
  };
  return c.AF.createConstruct(
    replantExtends(c, <Algebra.Operation> <unknown> source, [
      ...first.subjectBind ? [ first.subjectBind ] : [],
      ...renamed.flatMap(({ binds }) => binds),
    ]),
    renamed.map(({ quad }) => quad),
  );
}
