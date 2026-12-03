import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysDereference, KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { ComunicaDataFactory, IActionContext, IQuerySourceWrapper } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';
import {
  KeysQueryParseMapping,
  MappingAlgebraFactory,
  QUERY_SOURCE_TYPE_LOGICAL_SOURCE,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { RmlMappingGraph } from './RmlMappingGraph';
import type { RmlTranslateContext, RmlTriplesMap } from './toAlgebra';
import { getLogicalSourceKey, rmlReadBuilder, rmlTranslateBuilder } from './toAlgebra';

/**
 * Translates the quads of an RML mapping into an operation that constructs the quads the mapping generates.
 */
export class RmlMappingTranslator {
  /**
   * The reader of mappings into the model of their triples maps.
   * It keeps the context of the run in progress, which is safe to share as reading runs synchronously.
   */
  private readonly reader = rmlReadBuilder.build();
  /**
   * The translator of the model into algebra, which shares its context like the reader.
   */
  private readonly translator = rmlTranslateBuilder.build();

  /**
   * @param mediatorQuerySourceIdentify The mediator to identify the logical sources of mappings with.
   */
  public constructor(private readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify) {}

  /**
   * Read the quads of a mapping into triples maps, and translate these into an algebra operation.
   * @param mappingQuads The quads of the mapping.
   * @param context The context, with the base IRI of the mapping, and the entries of KeysQueryParseMapping.
   * @return A distinct union of the construct operations of the mapping.
   */
  public async translate(mappingQuads: RDF.Quad[], context: IActionContext): Promise<Algebra.Distinct> {
    const { translateContext, triplesMaps } = await this.read(mappingQuads, context);
    return this.translator.translateMapping(translateContext, triplesMaps);
  }

  /**
   * Read the quads of a mapping into triples maps, and translate each of these into construct operations.
   * @param mappingQuads The quads of the mapping.
   * @param context The context, with the base IRI of the mapping, and the entries of KeysQueryParseMapping.
   * @return The construct operations, over the identified logical sources of the mapping.
   */
  public async translateConstructs(mappingQuads: RDF.Quad[], context: IActionContext): Promise<Algebra.Construct[]> {
    const { translateContext, triplesMaps } = await this.read(mappingQuads, context);
    return triplesMaps.flatMap(triplesMap => this.translator.translateTriplesMap(translateContext, triplesMap));
  }

  /**
   * Read the quads of a mapping into triples maps, and identify their logical sources.
   * @param mappingQuads The quads of the mapping.
   * @param context The context, with the base IRI of the mapping, and the entries of KeysQueryParseMapping.
   * @return The triples maps, and the context to translate them with.
   */
  protected async read(
    mappingQuads: RDF.Quad[],
    context: IActionContext,
  ): Promise<{ translateContext: RmlTranslateContext; triplesMaps: RmlTriplesMap[] }> {
    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const triplesMaps = this.reader.readMapping({
      mapping: new RmlMappingGraph(mappingQuads, dataFactory),
      dataFactory,
      baseIRI: context.get(KeysInitQuery.baseIRI),
      mappingDirectory: context.get(KeysQueryParseMapping.mappingDirectory),
    });
    const translateContext: RmlTranslateContext = {
      dataFactory,
      algebraFactory: new MappingAlgebraFactory(dataFactory),
      logicalSources: await this.identifyLogicalSources(triplesMaps, context),
      blankNodeScope: context.get(KeysQueryParseMapping.blankNodeScope) ?? '',
    };
    return { translateContext, triplesMaps };
  }

  /**
   * Identify the logical sources of triples maps, once for all logical sources that read the same data.
   * @param triplesMaps The triples maps of a mapping.
   * @param context The context to identify the sources with.
   * @return The identified sources, by the key that {@link getLogicalSourceKey} gives.
   */
  protected async identifyLogicalSources(
    triplesMaps: RmlTriplesMap[],
    context: IActionContext,
  ): Promise<Map<string, IQuerySourceWrapper>> {
    // A mapping that may not read local files, such as a remote one, can not make its logical sources do so
    const sourceContext = context.get(KeysDereference.blockFileAccess) ?
      new ActionContext().set(KeysDereference.blockFileAccess, true) :
      undefined;
    const querySourcesUnidentified = new Map<string, IQuerySourceUnidentifiedLogicalSource>();
    for (const { logicalSource } of triplesMaps) {
      querySourcesUnidentified.set(getLogicalSourceKey(logicalSource), {
        type: QUERY_SOURCE_TYPE_LOGICAL_SOURCE,
        value: logicalSource.sourceUrl,
        referenceFormulation: logicalSource.referenceFormulation,
        context: sourceContext,
      });
    }
    return new Map(await Promise.all([ ...querySourcesUnidentified ]
      .map(async([ key, querySourceUnidentified ]): Promise<[string, IQuerySourceWrapper]> =>
        [ key, (await this.mediatorQuerySourceIdentify.mediate({ querySourceUnidentified, context })).querySource ])));
  }
}
