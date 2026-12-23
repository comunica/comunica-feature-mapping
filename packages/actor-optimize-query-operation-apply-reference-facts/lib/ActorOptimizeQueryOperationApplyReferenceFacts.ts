import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { IMappingSourceResolver, MediatorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import { createTransformationContext, getMappingSources, mapMappingSources } from '@comunica/utils-mapping';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { readSingleValuedReferencesOnce } from './readSingleValuedReferencesOnce';
import { simplifyStringValues } from './simplifyStringValues';

/**
 * A comunica Apply Reference Facts Optimize Query Operation Actor.
 * It attaches to each SOURCE operation what its reference formulation declares about its references, and simplifies the
 * SOURCE operations and the expressions over their values by those facts and by what the term generators of a mapping
 * give, one fact per step.
 */
export class ActorOptimizeQueryOperationApplyReferenceFacts extends ActorOptimizeQueryOperation {
  public readonly mediatorResolveMappingSource: MediatorResolveMappingSource;

  public constructor(args: IActorOptimizeQueryOperationApplyReferenceFactsArgs) {
    super(args);
    this.mediatorResolveMappingSource = args.mediatorResolveMappingSource;
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    const { operation, context } = action;
    const referenceFormulations = new Set(getMappingSources(operation)
      .map(({ referenceFormulation }) => referenceFormulation));
    if (referenceFormulations.size === 0) {
      return { operation, context };
    }
    const resolvers = await this.getResolvers(referenceFormulations, context);
    const algebraFactory = new AlgebraFactory(context.getSafe(KeysInitQuery.dataFactory));
    // As an example, a referencing object map that joins a CSV file with itself on the column `city` is lowered into:
    //   Join( SOURCE(?a0 ← id, ?a1 ← city)   BIND(to-literal(xsd:string, ?a1) AS ?key),
    //         SOURCE(?a2 ← city, ?a3 ← city) BIND(to-literal(xsd:string, ?a3) AS ?key) )
    // 0. Each SOURCE operation carries what CSV declares about `id` and `city`, for the next steps and any other
    //    analysis, and in the same traversal:
    // 1. CSV declares one value per column and record, so ?a3 is a copy of ?a2:
    //      SOURCE(?a2 ← city) BIND(?a2 AS ?a3) BIND(to-literal(xsd:string, ?a3) AS ?key)
    const withSingleReads = mapMappingSources(operation, mappingSource => readSingleValuedReferencesOnce(
      withReferenceFacts(mappingSource, resolvers.get(mappingSource.referenceFormulation)),
      algebraFactory,
    ));
    // In one traversal of the BINDs and FILTERs:
    // 2. A to-literal of xsd:string is STR:
    //      BIND(STR(?a1) AS ?key) and BIND(STR(?a3) AS ?key)
    // 3. CSV declares its values to be xsd:string literals, of which the STR is the literal itself:
    //      BIND(?a1 AS ?key) and BIND(?a3 AS ?key)
    const withStringValues = simplifyStringValues(
      createTransformationContext(algebraFactory),
      <Algebra.Operation> withSingleReads,
    );
    // The join is now on copies of ?a1 and ?a2, so an optimizer can tell that its second operand is redundant,
    // without knowing of CSV or of to-literal.
    return { operation: withStringValues, context };
  }

  /**
   * Get the resolver of each reference formulation.
   * @param referenceFormulations The IRIs of the reference formulations.
   * @param context The context to mediate with.
   * @return The resolver of each, if any: reading the data of one without fails later, with the message of the bus.
   */
  private async getResolvers(
    referenceFormulations: Set<string>,
    context: IActionContext,
  ): Promise<Map<string, IMappingSourceResolver | undefined>> {
    return new Map(await Promise.all([ ...referenceFormulations ].map(async referenceFormulation => <const> [
      referenceFormulation,
      (await this.mediatorResolveMappingSource.mediateTestable({ referenceFormulation, context }))
        .get()?.mappingSourceResolver,
    ])));
  }
}

/**
 * Attach to a SOURCE operation what the resolver of its reference formulation declares about its references.
 * @param mappingSource The SOURCE operation.
 * @param resolver The resolver, which declares nothing if there is none.
 * @return The SOURCE operation, which carries those facts in its metadata.
 */
function withReferenceFacts(
  mappingSource: MappingSource,
  resolver: IMappingSourceResolver | undefined,
): MappingSource {
  const referenceFacts = Object.fromEntries(mappingSource.references
    .map(({ reference }) => [ reference, resolver?.getReferenceFacts(reference) ?? {} ]));
  return { ...mappingSource, metadata: { ...mappingSource.metadata, referenceFacts }};
}

export interface IActorOptimizeQueryOperationApplyReferenceFactsArgs extends IActorOptimizeQueryOperationArgs {
  /**
   * The mediator to get the resolver of a reference formulation with, which declares what its references give.
   */
  mediatorResolveMappingSource: MediatorResolveMappingSource;
}
