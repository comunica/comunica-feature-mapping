import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { MediatorQueryParse } from '@comunica/bus-query-parse';
import type {
  IActionQuerySourceIdentify,
  IActorQuerySourceIdentifyArgs,
  IActorQuerySourceIdentifyOutput,
  MediatorQuerySourceIdentify,
} from '@comunica/bus-query-source-identify';
import { ActorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { ActionContext, failTest, passTestVoidWithSideData } from '@comunica/core';
import type { IActionContext, IQuerySourceWrapper } from '@comunica/types';
import { Algebra } from '@comunica/utils-algebra';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import { isQuerySourceUnidentifiedLogicalSource, RmlAlgebra } from '@comunica/utils-mapping';
import { getSourceSelectorShape } from '@comunica/utils-query-operation';
import { QuerySourceLogicalSourceSparql } from './QuerySourceLogicalSourceSparql';
import {
  REFERENCE_FORMULATION_SPARQL_RESULTS_CSV,
  REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
} from './SparqlResultsReferences';

/**
 * The reference formulations of the logical sources that this actor identifies.
 */
const REFERENCE_FORMULATIONS: ReadonlySet<string> = new Set([
  REFERENCE_FORMULATION_SPARQL_RESULTS_CSV,
  REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
]);

/**
 * The type of the Comunica query source of each source type that a query can be over: an endpoint need not describe
 * itself as one, and a document must not make itself one.
 */
const QUERY_SOURCE_TYPES: Readonly<Record<string, string>> = {
  [RmlAlgebra.SourceTypes.DOCUMENT]: 'file',
  [RmlAlgebra.SourceTypes.SPARQL_ENDPOINT]: 'sparql',
};

/**
 * The root operations of a SELECT query.
 */
const SELECT_QUERY_TYPES: ReadonlySet<string> = new Set([
  Algebra.Types.PROJECT,
  Algebra.Types.DISTINCT,
  Algebra.Types.REDUCED,
  Algebra.Types.SLICE,
]);

/**
 * A comunica SPARQL Logical Source Query Source Identify Actor.
 * It identifies the logical sources whose iterator is a SELECT query over an RDF document or a SPARQL endpoint, of
 * which each solution is a record, as views that a SOURCE operation unfolds into.
 */
export class ActorQuerySourceIdentifyLogicalSourceSparql
  extends ActorQuerySourceIdentify<IQuerySourceUnidentifiedLogicalSource> {
  public readonly mediatorQueryParse: MediatorQueryParse;
  public readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  public readonly mediatorQueryOperation: MediatorQueryOperation;

  public constructor(args: IActorQuerySourceIdentifyLogicalSourceSparqlArgs) {
    super(args);
    this.mediatorQueryParse = args.mediatorQueryParse;
    this.mediatorQuerySourceIdentify = args.mediatorQuerySourceIdentify;
    this.mediatorQueryOperation = args.mediatorQueryOperation;
  }

  public async test(
    action: IActionQuerySourceIdentify,
  ): Promise<TestResult<IActorTest, IQuerySourceUnidentifiedLogicalSource>> {
    const { querySourceUnidentified } = action;
    if (!isQuerySourceUnidentifiedLogicalSource(querySourceUnidentified) ||
      !REFERENCE_FORMULATIONS.has(querySourceUnidentified.referenceFormulation)) {
      return failTest(`${this.name} requires a logical source with the reference formulation ` +
        `${[ ...REFERENCE_FORMULATIONS ].join(' or ')}.`);
    }
    if (!Object.hasOwn(QUERY_SOURCE_TYPES, querySourceUnidentified.sourceType)) {
      return failTest(`${this.name} does not support source type ${querySourceUnidentified.sourceType}, only ${
        Object.keys(QUERY_SOURCE_TYPES).join(' and ')}.`);
    }
    return passTestVoidWithSideData(querySourceUnidentified);
  }

  public async run(
    action: IActionQuerySourceIdentify,
    logicalSource: IQuerySourceUnidentifiedLogicalSource,
  ): Promise<IActorQuerySourceIdentifyOutput> {
    const { value, sourceType, referenceFormulation, iterator, context: sourceContext } = logicalSource;
    if (iterator === undefined) {
      throw new Error(`The SPARQL results of ${value} need a query as iterator`);
    }
    // The context of the logical source holds what is needed to read it, such as credentials
    const context = sourceContext ? action.context.merge(sourceContext) : action.context;
    const { operation: query } = await this.mediatorQueryParse
      .mediate({ query: iterator, queryFormat: { language: 'sparql', version: '1.2' }, context });
    if (!SELECT_QUERY_TYPES.has(query.type)) {
      throw new Error(`The SPARQL query of ${value} is no SELECT query`);
    }
    const querySource = await this
      .identifyQuerySource(value, QUERY_SOURCE_TYPES[sourceType], sourceContext, context);
    return {
      querySource: {
        source: new QuerySourceLogicalSourceSparql(
          value,
          referenceFormulation,
          query,
          querySource,
          await getSourceSelectorShape(querySource, context),
          context.getSafe(KeysInitQuery.dataFactory),
          this.mediatorQueryOperation,
        ),
        context: sourceContext,
      },
    };
  }

  /**
   * Identify the RDF document or SPARQL endpoint that the query of a logical source is over.
   * @param value The URL or path of the document, or the URL of the endpoint.
   * @param querySourceType The type of the Comunica query source: `file` for a document, or `sparql` for an endpoint.
   * @param sourceContext The context of the logical source, if any.
   * @param context The context to identify the source with.
   * @return The source, with the context that its operations are evaluated with.
   */
  public async identifyQuerySource(
    value: string,
    querySourceType: string,
    sourceContext: IActionContext | undefined,
    context: IActionContext,
  ): Promise<IQuerySourceWrapper> {
    const { querySource } = await this.mediatorQuerySourceIdentify.mediate({
      querySourceUnidentified: {
        value,
        type: querySourceType,
        // The query is over the default graph of the source, also within a query over the union of all graphs
        context: (sourceContext ?? new ActionContext()).set(KeysQueryOperation.unionDefaultGraph, false),
      },
      context,
    });
    // The query is over this source alone, which spares an endpoint a request for its description and a count
    const querySourceAlone: IQuerySourceWrapper = { source: querySource.source };
    querySourceAlone.context = querySource.context!.set(KeysQueryOperation.querySources, [ querySourceAlone ]);
    return querySourceAlone;
  }
}

export interface IActorQuerySourceIdentifyLogicalSourceSparqlArgs
  extends IActorQuerySourceIdentifyArgs<IQuerySourceUnidentifiedLogicalSource> {
  /**
   * The mediator to parse the query of the iterator with.
   */
  mediatorQueryParse: MediatorQueryParse;
  /**
   * The mediator to identify the RDF document or SPARQL endpoint with.
   */
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  /**
   * The mediator to evaluate the SOURCE operations with that are not unfolded while optimizing.
   */
  mediatorQueryOperation: MediatorQueryOperation;
}
