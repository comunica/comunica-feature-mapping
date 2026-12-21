import type { IActorOptimizeQueryOperationOutput } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { FunctionArgumentsCache, IActionContext } from '@comunica/types';
import { Algebra, isKnownOperation } from '@comunica/utils-algebra';
import { getOutermostConstructs, KeysQueryParseMapping } from '@comunica/utils-mapping';
import { getSafeQuads } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import type { ActorInitRml } from './ActorInitRml';

const DF = new DataFactory();

export interface IRmlMaterializeOptions {
  /**
   * The IRI that generated relative IRIs follow, unless a triples map defines its own, and the base IRI of the
   * mapping document. RML prepends it to a generated relative IRI instead of resolving against it, so it should end
   * in a slash. Without it, generated relative IRIs follow http://example.org/.
   */
  baseIRI?: string;
  /**
   * The IRI of the directory of the mapping, to resolve source paths with root rml:MappingDirectory against.
   * Without it, those paths are resolved against the current working directory.
   */
  mappingDirectory?: string;
  /**
   * The media type of the mapping, such as 'application/ld+json'.
   * Without it, the mapping is parsed as Turtle.
   */
  mappingMediaType?: string;
  /**
   * If the quads may contain duplicates, which saves deduplicating them for a consumer that does so itself, such as a
   * store.
   */
  allowDuplicates?: boolean;
  /**
   * Additional context entries, such as a logger.
   */
  context?: IActionContext;
}

/**
 * Materializes RML mappings into the quads they generate.
 */
export class RmlEngineBase {
  private readonly functionArgumentsCache: FunctionArgumentsCache = {};

  public constructor(private readonly actorInitRml: ActorInitRml) {}

  /**
   * Generate the quads of an RML mapping.
   * @param mapping The RML mapping, in Turtle unless another media type is given.
   * @param options The options of the materialization.
   * @return A stream of the generated quads, without duplicates unless allowed, which emits an error if a source can
   *   not be read.
   */
  public async materialize(mapping: string, options: IRmlMaterializeOptions = {}): Promise<AsyncIterator<RDF.Quad>> {
    const { operation, context } = await this.translateAndOptimize(mapping, options);
    // Only the evaluation of the DISTINCT is skipped, as optimizers such as the self-join elimination rely on it
    const evaluatedOperation = options.allowDuplicates && isKnownOperation(operation, Algebra.Types.DISTINCT) ?
      operation.input :
      operation;
    const output = await this.actorInitRml.mediatorQueryOperation.mediate({ operation: evaluatedOperation, context });
    return getSafeQuads(output).quadStream;
  }

  /**
   * Translate an RML mapping into the optimized constructs that {@link materialize} evaluates, without evaluating them.
   * @param mapping The RML mapping, in Turtle unless another media type is given.
   * @param options The options of the materialization.
   * @return The constructs, whose distinct quads are those of the mapping.
   */
  public async explainConstructs(mapping: string, options: IRmlMaterializeOptions = {}): Promise<Algebra.Construct[]> {
    return getOutermostConstructs((await this.translateAndOptimize(mapping, options)).operation);
  }

  /**
   * Translate an RML mapping into an operation, and optimize it.
   * @param mapping The RML mapping, in Turtle unless another media type is given.
   * @param options The options of the materialization.
   * @return The optimized operation, with the context to evaluate it in.
   */
  protected async translateAndOptimize(
    mapping: string,
    options: IRmlMaterializeOptions,
  ): Promise<IActorOptimizeQueryOperationOutput> {
    const preparedContext = this.prepareContext(options);
    const { operation: mappingOperation } = await this.actorInitRml.mediatorQueryParse.mediate({
      query: mapping,
      queryFormat: { language: 'rml', version: '1.0' },
      context: preparedContext,
    });
    const { operation, context } = await this.actorInitRml.mediatorOptimizeQueryOperation
      .mediate({ operation: mappingOperation, context: preparedContext });
    return { operation, context: context.set(KeysInitQuery.query, operation) };
  }

  /**
   * Create the context that the mapping is translated and evaluated with.
   * @param options The options of a materialization.
   * @return The context of the options, extended with the entries that query operations require.
   */
  protected prepareContext(options: IRmlMaterializeOptions): IActionContext {
    let context = (options.context ?? new ActionContext())
      .setDefault(KeysInitQuery.dataFactory, DF)
      .setDefault(KeysInitQuery.queryTimestamp, new Date())
      .setDefault(KeysInitQuery.functionArgumentsCache, this.functionArgumentsCache)
      .set(KeysInitQuery.queryExecutionScope, {});
    if (options.baseIRI !== undefined) {
      context = context.set(KeysInitQuery.baseIRI, options.baseIRI);
    }
    if (options.mappingDirectory !== undefined) {
      context = context.set(KeysQueryParseMapping.mappingDirectory, options.mappingDirectory);
    }
    if (options.mappingMediaType !== undefined) {
      context = context.set(KeysQueryParseMapping.mappingMediaType, options.mappingMediaType);
    }
    return context;
  }
}
