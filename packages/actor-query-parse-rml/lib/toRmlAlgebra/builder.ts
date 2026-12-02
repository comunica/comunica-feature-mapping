import { IndirBuilder } from '@traqula/core';
import { readMapping, rmlReadBuilder } from '../readRdf';
import type { RmlAlgebra } from '../rmlAlgebra';
import type { RmlAlgebraContext, RmlAlgebraIndir } from './core';
import { translateJoinValue, translateTermMap, translateValue } from './translateExpressions';
import {
  normalizeTriplesMap,
  translateMapping,
  translateNormalizedTriplesMap,
  translateReferencingObjectMap,
} from './translateMapping';
import { extractQueries, translateFreshAttribute, translateSource } from './translateSources';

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
 * @return The RML algebra of the mapping.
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
