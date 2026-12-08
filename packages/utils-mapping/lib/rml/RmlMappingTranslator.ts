import { KeysInitQuery } from '@comunica/context-entries';
import type { IActionContext } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { KeysQueryParseMapping } from '../KeysQueryParseMapping';
import { MappingAlgebraFactory } from '../MappingAlgebraFactory';
import type { RmlAlgebra } from './rmlAlgebra';
import { createRmlAlgebraContext, rmlToAlgebraBuilder } from './toRmlAlgebra';
import { lowerRmlDataset, optimizeExpressions } from './transformToSparql';

/**
 * Translates an RML mapping into the RML algebra, and lowers that into constructs of SPARQL algebra, of which the
 * SOURCE operations name their logical sources.
 */
export class RmlMappingTranslator {
  /**
   * The translator into the RML algebra, which is safe to share as a translation runs synchronously.
   */
  private readonly translator = rmlToAlgebraBuilder.build();

  /**
   * Translate the quads of a mapping into constructs that together give the quads of the mapping.
   * @param mappingQuads The quads of the mapping.
   * @param context The context, with the base IRI and the entries of KeysQueryParseMapping.
   * @return A construct per normalized triples map and kind of graph, with SOURCE operations that are not assigned.
   */
  public translateConstructs(mappingQuads: RDF.Quad[], context: IActionContext): Algebra.Construct[] {
    const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const loweringContext = {
      dataFactory,
      algebraFactory: new MappingAlgebraFactory(dataFactory),
      blankNodeScope: context.get(KeysQueryParseMapping.blankNodeScope) ?? '',
    };
    return lowerRmlDataset(this.translateToRmlAlgebra(mappingQuads, context), loweringContext)
      .map(construct => optimizeExpressions(construct, loweringContext));
  }

  /**
   * Read the quads of a mapping, and translate them into the RML algebra.
   * @param mappingQuads The quads of the mapping.
   * @param context The context, with the base IRI and the entries of KeysQueryParseMapping.
   * @return The union of a relation per normalized triples map, or the empty relation if there is none.
   */
  private translateToRmlAlgebra(mappingQuads: RDF.Quad[], context: IActionContext): RmlAlgebra.Operation {
    return this.translator.readAndTranslateMapping(createRmlAlgebraContext({
      mappingQuads,
      dataFactory: context.getSafe(KeysInitQuery.dataFactory),
      baseIRI: context.get(KeysInitQuery.baseIRI),
      mappingDirectory: context.get(KeysQueryParseMapping.mappingDirectory),
    }));
  }
}
