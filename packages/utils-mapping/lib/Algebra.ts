import type { IMappingReferenceFacts } from '@comunica/bus-resolve-mapping-source';
import type { IActionContext, MetadataVariable } from '@comunica/types';
import type { AlgebraFactory } from '@comunica/utils-algebra';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import type { MappingSource as MappingSourceBase, MappingSourceReference } from '@traqula/algebra-rml-alpha';
import { isSameLogicalSource, TypesMapping } from '@traqula/algebra-rml-alpha';

// The SPARQL algebra of mappings is that of the RML algebra package, as that of Comunica is that of Traqula
export {
  createConjunctiveFilter,
  MappingAlgebraFactory,
  TypesMapping,
} from '@traqula/algebra-rml-alpha';
export type { MappingSourceReference } from '@traqula/algebra-rml-alpha';

/**
 * The SOURCE operation of the RML algebra package, with the metadata that Comunica gives it.
 */
export interface MappingSourceUnopened extends MappingSourceBase {
  metadata?: Record<string, unknown> & {
    /**
     * The context to read the logical source with, if it needs one of its own, such as that of the mapping that names
     * it. It is in the metadata, which a transformation of the operation keeps as it is, like its query source.
     */
    sourceContext?: IActionContext;
    /**
     * What the reference formulation declares about each reference, as the resolver of the reference formulation gives
     * it. It is in the metadata too, so every analysis of the operation reads it.
     */
    referenceFacts?: Record<string, IMappingReferenceFacts>;
  };
}

/**
 * The SOURCE operation as a Comunica operation, opened as Comunica opens the operations of the SPARQL algebra.
 * It names its logical source, and the query source identified for that logical source evaluates it.
 */
export type MappingSource = Algebra.Opened<MappingSourceUnopened>;

/**
 * Check if an object within an operation is a SOURCE operation.
 * @param object An object within an operation.
 * @return If it has the type of SOURCE operations.
 */
export function isMappingSource(object: object): object is MappingSource {
  return 'type' in object && object.type === TypesMapping.MAPPING_SOURCE;
}

/**
 * Get the groups of references that a record binds together.
 * @param mappingSource The SOURCE operation.
 * @return The references of each group, or one group with all references if it has no groups.
 */
export function getReferenceGroups(mappingSource: MappingSourceBase): MappingSourceReference[][] {
  const { references, referenceGroups } = mappingSource;
  return referenceGroups?.map((group) => {
    const names = new Set(group.map(({ value }) => value));
    return references.filter(({ variable }) => names.has(variable.value));
  }) ?? [ references ];
}

/**
 * Get the variables that a SOURCE operation binds.
 * @param mappingSource The SOURCE operation.
 * @return The variables of its references, which are undefined in some solutions unless they are in every group, and
 *   its record variable.
 */
export function getMappingSourceVariables(mappingSource: MappingSourceBase): MetadataVariable[] {
  const { references, recordVariable } = mappingSource;
  const groups = getReferenceGroups(mappingSource);
  return [
    ...references.map(reference =>
      ({ variable: reference.variable, canBeUndef: !groups.every(group => group.includes(reference)) })),
    ...recordVariable ? [{ variable: recordVariable, canBeUndef: false }] : [],
  ];
}

/**
 * Check if two SOURCE operations read the same records.
 * @param mappingSource A SOURCE operation.
 * @param other Another SOURCE operation.
 * @return If they have the same logical source and the same context to read it with.
 */
export function readsSameRecords(mappingSource: MappingSource, other: MappingSource): boolean {
  if (!isSameLogicalSource(mappingSource, other)) {
    return false;
  }

  // Context can change evaluation, so it must also be same.
  const context = mappingSource.metadata?.sourceContext;
  const otherContext = other.metadata?.sourceContext;
  if (!context || !otherContext) {
    return context === otherContext;
  }
  const keys = context.keys();
  return keys.length === otherContext.keys().length &&
    keys.every(key => otherContext.has(key) && otherContext.get(key) === context.get(key));
}

/**
 * Get what the reference formulation of a SOURCE operation declares about one of its references.
 * @param mappingSource The SOURCE operation.
 * @param reference One of its references.
 * @return The facts in its metadata, which are none if they were not attached.
 */
export function getReferenceFacts(mappingSource: MappingSource, reference: string): IMappingReferenceFacts {
  return mappingSource.metadata?.referenceFacts?.[reference] ?? {};
}

/**
 * Get the SOURCE operations within an operation.
 * @param operation An operation.
 * @return Its SOURCE operations, in order.
 */
export function getMappingSources(operation: Algebra.Operation): MappingSource[] {
  const mappingSources: MappingSource[] = [];
  algebraUtils.transformer.visitObject(operation, (object) => {
    if (isMappingSource(object)) {
      mappingSources.push(object);
    }
  });
  return mappingSources;
}

/**
 * Replace the SOURCE operations within an operation.
 * @param operation An operation.
 * @param transform Gives the operation to replace a SOURCE operation with.
 * @return A copy of the operation with the replaced SOURCE operations.
 */
export function mapMappingSources<T extends Algebra.Operation>(
  operation: T,
  transform: (mappingSource: MappingSource) => Algebra.Operation,
): T {
  return <T> algebraUtils.transformer.transformObject(
    operation,
    copy => isMappingSource(copy) ? transform(copy) : copy,
    // Terms hold no operations, and are kept as they are
    original => 'termType' in original ? { continue: false, copy: false } : {},
  );
}

/**
 * Combine constructs into one operation that gives each of their quads once, which Comunica can evaluate, though
 * SPARQL has no union or distinct of quads.
 * @param constructs The constructs.
 * @param algebraFactory The factory of the SPARQL algebra.
 * @return The distinct union of the constructs.
 */
export function createDistinctQuads(constructs: Algebra.Construct[], algebraFactory: AlgebraFactory): Algebra.Distinct {
  if (constructs.length === 0) {
    return algebraFactory.createDistinct(algebraFactory.createConstruct(algebraFactory.createValues([], []), []));
  }
  const quads = constructs.length === 1 ? constructs[0] : algebraFactory.createUnion(constructs);
  return algebraFactory.createDistinct(quads);
}

/**
 * Get the outermost constructs within an operation, such as those that {@link createDistinctQuads} combined,
 * or the construct without quads that it creates for no constructs.
 * @param operation An operation.
 * @return The outermost constructs, in order.
 */
export function getOutermostConstructs(operation: Algebra.Operation): Algebra.Construct[] {
  const constructs: Algebra.Construct[] = [];
  algebraUtils.visitOperation(operation, {
    [Algebra.Types.CONSTRUCT]: { preVisitor: (construct) => {
      constructs.push(construct);
      return { continue: false };
    } },
  });
  return constructs;
}
