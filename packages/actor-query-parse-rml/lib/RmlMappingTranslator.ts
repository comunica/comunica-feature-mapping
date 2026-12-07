import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysInitQuery } from '@comunica/context-entries';
import type { ComunicaDataFactory, IActionContext, IQuerySourceWrapper } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import {
  KeysQueryParseMapping,
  MappingAlgebraFactory,
  QUERY_SOURCE_TYPE_LOGICAL_SOURCE,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { getLogicalSourceKey } from './readRdf';
import { RmlAlgebra, RmlAlgebraTransformer } from './rmlAlgebra';
import { createRmlAlgebraContext, rmlToAlgebraBuilder } from './toRmlAlgebra';
import type { IRmlLoweringContext } from './transformToSparql';
import { lowerRmlDataset, lowerRmlMapping, optimizeExpressions } from './transformToSparql';

/**
 * Gives the context to read a logical source with, if it needs one, by the URL or path of its data.
 */
export type LogicalSourceContextGetter = (sourceUrl: string) => IActionContext | undefined;

const rmlAlgebraTransformer = new RmlAlgebraTransformer();

/**
 * Translates the quads of an RML mapping into the RML algebra, and lowers that into the SPARQL algebra, over the
 * identified logical sources of the mapping.
 */
export class RmlMappingTranslator {
  /**
   * The translator of mappings into the RML algebra.
   * It keeps the context of the run in progress, which is safe to share as a translation runs synchronously.
   */
  private readonly translator = rmlToAlgebraBuilder.build();

  /**
   * @param mediatorQuerySourceIdentify The mediator to identify the logical sources of mappings with.
   */
  public constructor(private readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify) {}

  /**
   * Read the quads of a mapping, and translate them into the RML algebra.
   * @param mappingQuads The quads of the mapping.
   * @param context The context, with the base IRI of the mapping, and the entries of KeysQueryParseMapping.
   * @return The union of a relation with the quad attributes per normalized triples map.
   */
  public translateToRmlAlgebra(mappingQuads: RDF.Quad[], context: IActionContext): RmlAlgebra.Union {
    return this.translator.readAndTranslateMapping(createRmlAlgebraContext({
      mappingQuads,
      dataFactory: context.getSafe(KeysInitQuery.dataFactory),
      baseIRI: context.get(KeysInitQuery.baseIRI),
      mappingDirectory: context.get(KeysQueryParseMapping.mappingDirectory),
    }));
  }

  /**
   * Translate the quads of a mapping into an operation that constructs the quads the mapping generates.
   * @param mappingQuads The quads of the mapping.
   * @param context The context, with the base IRI of the mapping, and the entries of KeysQueryParseMapping.
   * @return A distinct union of the construct operations of the mapping.
   */
  public async translate(mappingQuads: RDF.Quad[], context: IActionContext): Promise<Algebra.Distinct> {
    const rmlAlgebra = this.translateToRmlAlgebra(mappingQuads, context);
    const loweringContext = await this.createLoweringContext(rmlAlgebra, context);
    return <Algebra.Distinct> optimizeExpressions(lowerRmlMapping(rmlAlgebra, loweringContext), loweringContext);
  }

  /**
   * Translate the quads of a mapping into construct operations, which generate the quads of the mapping together.
   * @param mappingQuads The quads of the mapping.
   * @param context The context, with the base IRI of the mapping, and the entries of KeysQueryParseMapping.
   * @param getLogicalSourceContext Gives the context to read a logical source with, such as credentials.
   * @return A construct operation per normalized triples map, and kind of graph, over the identified logical sources.
   */
  public async translateConstructs(
    mappingQuads: RDF.Quad[],
    context: IActionContext,
    getLogicalSourceContext?: LogicalSourceContextGetter,
  ): Promise<Algebra.Construct[]> {
    const rmlAlgebra = this.translateToRmlAlgebra(mappingQuads, context);
    const loweringContext = await this.createLoweringContext(rmlAlgebra, context, getLogicalSourceContext);
    return lowerRmlDataset(rmlAlgebra, loweringContext)
      .map(construct => <Algebra.Construct> optimizeExpressions(construct, loweringContext));
  }

  /**
   * Create the context to lower the RML algebra of a mapping with, identifying its logical sources.
   * @param rmlAlgebra The RML algebra of the mapping.
   * @param context The context, with the entries of KeysQueryParseMapping.
   * @param getLogicalSourceContext Gives the context to read a logical source with, if it needs one.
   * @return The lowering context.
   */
  public async createLoweringContext(
    rmlAlgebra: RmlAlgebra.Operation,
    context: IActionContext,
    getLogicalSourceContext?: LogicalSourceContextGetter,
  ): Promise<IRmlLoweringContext> {
    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const querySources = await this.identifyLogicalSources(rmlAlgebra, context, getLogicalSourceContext);
    return {
      dataFactory,
      algebraFactory: new MappingAlgebraFactory(dataFactory),
      getQuerySource: logicalSource => querySources.get(getLogicalSourceKey(logicalSource))!,
      blankNodeScope: context.get(KeysQueryParseMapping.blankNodeScope) ?? '',
    };
  }

  /**
   * Identify the logical sources of the source operators of the RML algebra, once for all logical sources that read
   * the same data.
   * @param rmlAlgebra The RML algebra of a mapping.
   * @param context The context to identify the sources with.
   * @param getLogicalSourceContext Gives the context to read a source with, if it needs one.
   * @return The identified sources, by the key that {@link getLogicalSourceKey} gives.
   */
  private async identifyLogicalSources(
    rmlAlgebra: RmlAlgebra.Operation,
    context: IActionContext,
    getLogicalSourceContext?: LogicalSourceContextGetter,
  ): Promise<Map<string, IQuerySourceWrapper>> {
    const querySourcesUnidentified = new Map<string, IQuerySourceUnidentifiedLogicalSource>();
    rmlAlgebraTransformer.visitNodeSpecific(rmlAlgebra, {
      [RmlAlgebra.Types.SOURCE]: {
        visitor: ({ logicalSource }) => {
          querySourcesUnidentified.set(getLogicalSourceKey(logicalSource), {
            type: QUERY_SOURCE_TYPE_LOGICAL_SOURCE,
            value: logicalSource.sourceUrl,
            referenceFormulation: logicalSource.referenceFormulation,
            context: getLogicalSourceContext?.(logicalSource.sourceUrl),
          });
        },
      },
    }, {});
    return new Map(await Promise.all([ ...querySourcesUnidentified ]
      .map(async([ key, querySourceUnidentified ]): Promise<[string, IQuerySourceWrapper]> =>
        [ key, (await this.mediatorQuerySourceIdentify.mediate({ querySourceUnidentified, context })).querySource ])));
  }
}
