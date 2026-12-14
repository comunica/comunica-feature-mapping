import type { IActorOptimizeQueryOperationOutput } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { FunctionArgumentsCache, IActionContext } from '@comunica/types';
import { Algebra } from '@comunica/utils-algebra';
import { KeysQueryParseMapping } from '@comunica/utils-mapping';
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
   * @param options The IRIs to resolve relative IRIs and paths against, and additional context entries.
   * @return A stream of the generated quads, without duplicates, which emits an error if a source can not be read.
   */
  public async materialize(mapping: string, options: IRmlMaterializeOptions = {}): Promise<AsyncIterator<RDF.Quad>> {
    const optimized = await this.translateAndOptimize(mapping, options);
    return getSafeQuads(await this.actorInitRml.mediatorQueryOperation.mediate(optimized)).quadStream;
  }

  /**
   * Translate an RML mapping into the optimized constructs that {@link materialize} evaluates, without evaluating them.
   * @param mapping The RML mapping, in Turtle unless another media type is given.
   * @param options The IRIs to resolve relative IRIs and paths against, and additional context entries.
   * @return The constructs, whose distinct quads are those of the mapping.
   */
  public async explainConstructs(mapping: string, options: IRmlMaterializeOptions = {}): Promise<Algebra.Construct[]> {
    return constructsOf((await this.translateAndOptimize(mapping, options)).operation);
  }

  /**
   * Translate an RML mapping into an operation, and optimize it.
   * @param mapping The RML mapping, in Turtle unless another media type is given.
   * @param options The IRIs to resolve relative IRIs and paths against, and additional context entries.
   * @return The optimized operation, with the context to evaluate it in.
   */
  protected async translateAndOptimize(
    mapping: string,
    options: IRmlMaterializeOptions,
  ): Promise<IActorOptimizeQueryOperationOutput> {
    const context = this.prepareContext(options);
    const { operation } = await this.actorInitRml.mediatorQueryParse.mediate({
      query: mapping,
      queryFormat: { language: 'rml', version: '1.0' },
      context,
    });
    return this.actorInitRml.mediatorOptimizeQueryOperation.mediate({ operation, context });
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
      .setDefault(KeysInitQuery.functionArgumentsCache, this.functionArgumentsCache);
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

/**
 * Collect the constructs of a distinct union of constructs, which the optimizers may have pruned.
 * @param operation The distinct union of constructs.
 * @return The constructs, in order.
 * @throws Error if the operation is not a distinct union of constructs.
 */
function constructsOf(operation: Algebra.Operation): Algebra.Construct[] {
  switch (operation.type) {
    case Algebra.Types.CONSTRUCT:
      return [ <Algebra.Construct> operation ];
    case Algebra.Types.DISTINCT:
      return constructsOf((<Algebra.Distinct> operation).input);
    case Algebra.Types.UNION:
      return (<Algebra.Union> operation).input.flatMap(constructsOf);
    default:
      throw new Error(`Expected a distinct union of constructs, but got a ${operation.type} operation`);
  }
}
