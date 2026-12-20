import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { MediatorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { getMappingSources, mapMappingSources } from '@comunica/utils-mapping';
import { dropStrOfStringLiterals } from './dropStrOfStringLiterals';
import { readSingleValuedReferencesOnce } from './readSingleValuedReferencesOnce';
import { simplifyStringLiteralGeneratorsOfOneVariable } from './simplifyStringLiteralGeneratorsOfOneVariable';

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
    if (getMappingSources(operation).length === 0) {
      return { operation, context };
    }
    const algebraFactory = new AlgebraFactory(context.getSafe(KeysInitQuery.dataFactory));
    // As an example, a referencing object map that joins a CSV file with itself on the column `city` is lowered into:
    //   Join( SOURCE(?a0 ← id, ?a1 ← city)   BIND(to-literal(xsd:string, ?a1) AS ?key),
    //         SOURCE(?a2 ← city, ?a3 ← city) BIND(to-literal(xsd:string, ?a3) AS ?key) )
    // 0. Each SOURCE operation carries what CSV declares about `id` and `city`, for this actor and any other analysis
    const withReferenceFacts = await this.attachReferenceFacts(operation, context);
    // 1. CSV declares one value per column and record, so ?a3 is a copy of ?a2:
    //      SOURCE(?a2 ← city) BIND(?a2 AS ?a3) BIND(to-literal(xsd:string, ?a3) AS ?key)
    const withSingleReads = readSingleValuedReferencesOnce(withReferenceFacts, algebraFactory);
    // 2. A to-literal of xsd:string is STR:
    //      BIND(STR(?a1) AS ?key) and BIND(STR(?a3) AS ?key)
    const withSimplifiedGenerators = simplifyStringLiteralGeneratorsOfOneVariable(withSingleReads, algebraFactory);
    // 3. CSV declares its values to be xsd:string literals, of which the STR is the literal itself:
    //      BIND(?a1 AS ?key) and BIND(?a3 AS ?key)
    const withoutStrOfStringLiterals = dropStrOfStringLiterals(withSimplifiedGenerators);
    // The join is now on copies of ?a1 and ?a2, so an optimizer can tell that its second operand is redundant,
    // without knowing of CSV or of to-literal.
    return { operation: withoutStrOfStringLiterals, context };
  }

  /**
   * Attach to each SOURCE operation what the resolver of its reference formulation declares about its references.
   * @param operation The operation.
   * @param context The context to mediate with.
   * @return The operation, whose SOURCE operations carry those facts, which are none for a reference formulation
   *   without resolver: reading its data fails later, with the message of the bus.
   */
  private async attachReferenceFacts(
    operation: Algebra.Operation,
    context: IActionContext,
  ): Promise<Algebra.Operation> {
    const referenceFormulations = new Set(getMappingSources(operation)
      .map(({ referenceFormulation }) => referenceFormulation));
    const resolvers = new Map(await Promise.all([ ...referenceFormulations ].map(async referenceFormulation => <const> [
      referenceFormulation,
      (await this.mediatorResolveMappingSource.mediateTestable({ referenceFormulation, context }))
        .get()?.mappingSourceResolver,
    ])));
    return mapMappingSources(operation, mappingSource => ({
      ...mappingSource,
      metadata: {
        ...mappingSource.metadata,
        referenceFacts: Object.fromEntries(mappingSource.references.map(({ reference }) => [
          reference,
          resolvers.get(mappingSource.referenceFormulation)?.getReferenceFacts(reference) ?? {},
        ])),
      },
    }));
  }
}

export interface IActorOptimizeQueryOperationApplyReferenceFactsArgs extends IActorOptimizeQueryOperationArgs {
  /**
   * The mediator to get the resolver of a reference formulation with, which declares what its references give.
   */
  mediatorResolveMappingSource: MediatorResolveMappingSource;
}
