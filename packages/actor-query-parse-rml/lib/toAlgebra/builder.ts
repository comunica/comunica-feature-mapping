import { IndirBuilder } from '@traqula/core';
import type { RmlAlgebra } from '../rmlAlgebra';
import type { RmlAlgebraContext, RmlAlgebraIndir } from './core';
import {
  readConstantTermMap,
  readExpressionMap,
  readObjectTermMap,
  readTermMap,
  readTermMaps,
} from './readTermMaps';
import {
  readActiveGraph,
  readBaseIri,
  readJoinExpressionMap,
  readLogicalSource,
  readMapping,
  readObjectMaps,
  readSubjectMap,
  readTriplesMap,
} from './readTriplesMap';
import { translateJoinValue, translateTermMap, translateValue } from './translateExpressions';
import {
  normalizeTriplesMap,
  translateMapping,
  translateNormalizedTriplesMap,
  translateReferencingObjectMap,
} from './translateMapping';
import { extractQueries, translateFreshAttribute, translateSource } from './translateSources';

/**
 * The rules that read and check an RML mapping into the model of its triples maps, starting from {@link readMapping}.
 */
export const rmlReadBuilder = IndirBuilder
  .create(<const> [
    // Rules of readTriplesMap.ts
    readMapping,
    readActiveGraph,
    readTriplesMap,
    readLogicalSource,
    readBaseIri,
    readSubjectMap,
    readObjectMaps,
    readJoinExpressionMap,
  ])
  .addMany(
    // Rules of readTermMaps.ts
    readTermMaps,
    readTermMap,
    readObjectTermMap,
    readConstantTermMap,
    readExpressionMap,
  );

/**
 * The rules that translate the triples maps of the model into the RML algebra, starting from {@link translateMapping}.
 */
export const rmlTranslateBuilder = IndirBuilder
  .create(<const> [
    // Rules of translateMapping.ts
    translateMapping,
    normalizeTriplesMap,
    translateNormalizedTriplesMap,
    translateReferencingObjectMap,
  ])
  .addMany(
    // Rules of translateSources.ts
    translateSource,
    extractQueries,
    translateFreshAttribute,
  )
  .addMany(
    // Rules of translateExpressions.ts
    translateTermMap,
    translateValue,
    translateJoinValue,
  );

/**
 * Read an RML mapping into the model and translate it into the RML algebra.
 * @return The union of a relation per normalized triples map, from which Definition 3 creates the RDF dataset that
 * the mapping generates.
 */
export const readAndTranslateMapping: RmlAlgebraIndir<'readAndTranslateMapping', RmlAlgebra.Union, []> = {
  name: 'readAndTranslateMapping',
  fun: ({ SUBRULE }) => () => SUBRULE(translateMapping, SUBRULE(readMapping)),
};

/**
 * The rules of {@link rmlReadBuilder} and {@link rmlTranslateBuilder}, joined by {@link readAndTranslateMapping}.
 */
export const rmlToAlgebraBuilder = IndirBuilder.create(rmlReadBuilder)
  .widenContext<RmlAlgebraContext>()
  .merge(IndirBuilder.create(rmlTranslateBuilder).widenContext<RmlAlgebraContext>(), [])
  .addRule(readAndTranslateMapping);
