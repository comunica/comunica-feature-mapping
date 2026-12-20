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
import { getMappingSources } from '@comunica/utils-mapping';
import { dropStrOfStringLiterals } from './dropStrOfStringLiterals';
import { readSingleValuedReferencesOnce } from './readSingleValuedReferencesOnce';
import type { ReferenceFactsGetter } from './ReferenceFactsGetter';
import { simplifyStringLiteralGeneratorsOfOneVariable } from './simplifyStringLiteralGeneratorsOfOneVariable';

/**
 * A comunica Apply Reference Facts Optimize Query Operation Actor.
 * It simplifies the SOURCE operations of an operation, and the expressions over their values, by what the reference
 * formulations declare about their references and by what the term generators of a mapping give, one fact per step.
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
    const mappingSources = getMappingSources(operation);
    if (mappingSources.length === 0) {
      return { operation, context };
    }
    const algebraFactory = new AlgebraFactory(context.getSafe(KeysInitQuery.dataFactory));
    const getReferenceFacts = await this.createReferenceFactsGetter(mappingSources, context);
    // As an example, a referencing object map that joins a CSV file with itself on the column `city` is lowered into:
    //   Join( SOURCE(?a0 ← id, ?a1 ← city)   BIND(to-literal(xsd:string, ?a1) AS ?key),
    //         SOURCE(?a2 ← city, ?a3 ← city) BIND(to-literal(xsd:string, ?a3) AS ?key) )
    // 1. CSV declares one value per column and record, so ?a3 is a copy of ?a2:
    //      SOURCE(?a2 ← city) BIND(?a2 AS ?a3) BIND(to-literal(xsd:string, ?a3) AS ?key)
    const withSingleReads = readSingleValuedReferencesOnce(operation, getReferenceFacts, algebraFactory);
    // 2. A to-literal of xsd:string is STR:
    //      BIND(STR(?a1) AS ?key) and BIND(STR(?a3) AS ?key)
    const withSimplifiedGenerators = simplifyStringLiteralGeneratorsOfOneVariable(withSingleReads, algebraFactory);
    // 3. CSV declares its values to be xsd:string literals, of which the STR is the literal itself:
    //      BIND(?a1 AS ?key) and BIND(?a3 AS ?key)
    const withoutStrOfStringLiterals = dropStrOfStringLiterals(withSimplifiedGenerators, getReferenceFacts);
    // The join is now on copies of ?a1 and ?a2, so an optimizer can tell that its second operand is redundant,
    // without knowing of CSV or of to-literal.
    return { operation: withoutStrOfStringLiterals, context };
  }

  /**
   * Ask the resolver of each reference formulation that SOURCE operations name for what it declares.
   * @param mappingSources The SOURCE operations.
   * @param context The context to mediate with.
   * @return Gives what a reference formulation declares about a reference, which is nothing if it has no resolver:
   *   reading its data fails later, with the message of the bus.
   */
  private async createReferenceFactsGetter(
    mappingSources: MappingSource[],
    context: IActionContext,
  ): Promise<ReferenceFactsGetter> {
    const resolversByReferenceFormulation = new Map<string, IMappingSourceResolver | undefined>();
    for (const { referenceFormulation } of mappingSources) {
      if (!resolversByReferenceFormulation.has(referenceFormulation)) {
        const output = await this.mediatorResolveMappingSource.mediateTestable({ referenceFormulation, context });
        resolversByReferenceFormulation.set(referenceFormulation, output.get()?.mappingSourceResolver);
      }
    }
    return ({ referenceFormulation }, reference) =>
      resolversByReferenceFormulation.get(referenceFormulation)?.getReferenceFacts(reference) ?? {};
  }
}

export interface IActorOptimizeQueryOperationApplyReferenceFactsArgs extends IActorOptimizeQueryOperationArgs {
  /**
   * The mediator to get the resolver of a reference formulation with, which declares what its references give.
   */
  mediatorResolveMappingSource: MediatorResolveMappingSource;
}
