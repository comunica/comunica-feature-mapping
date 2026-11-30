import type { Algebra } from '@comunica/utils-algebra';
import { IndirBuilder } from '@traqula/core';
import type { RmlAlgebraContext, RmlAlgebraIndir } from './core';
import {
  readConstantTermMap,
  readExpressionMap,
  readObjectTermMap,
  readTermMap,
  readTermMaps,
} from './readTermMaps';
import {
  readBaseIri,
  readJoinExpressionMap,
  readLogicalSource,
  readMapping,
  readObjectMaps,
  readSubjectMap,
  readTriplesMap,
} from './readTriplesMap';
import {
  translateConstruct,
  translateMapping,
  translatePatternTerm,
  resolveSameRecordObjectMap,
  translateTermVariable,
  translateTriplesMap,
} from './translateConstructs';
import { translateExpressionMap, translateReferenceVariable, translateTermMap } from './translateExpressions';
import { translateBoundCheck, translateJoin, translateJoinInput, translateLogicalSource } from './translateSources';

/**
 * The rules that read and check an RML mapping into the model of its triples maps, starting from {@link readMapping}.
 */
export const rmlReadBuilder = IndirBuilder
  .create(<const> [
    // Rules of readTriplesMap.ts
    readMapping,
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
 * The rules that translate the triples maps of the model into algebra, starting from {@link translateMapping}.
 */
export const rmlTranslateBuilder = IndirBuilder
  .create(<const> [
    // Rules of translateConstructs.ts
    translateMapping,
    translateTriplesMap,
    resolveSameRecordObjectMap,
    translateConstruct,
    translatePatternTerm,
    translateTermVariable,
  ])
  .addMany(
    // Rules of translateSources.ts
    translateLogicalSource,
    translateJoin,
    translateJoinInput,
    translateBoundCheck,
  )
  .addMany(
    // Rules of translateExpressions.ts
    translateTermMap,
    translateExpressionMap,
    translateReferenceVariable,
  );

/**
 * Read an RML mapping into the model and translate it into algebra.
 * @return A distinct union of construct operations, which gives the quads the mapping generates.
 */
export const readAndTranslateMapping: RmlAlgebraIndir<'readAndTranslateMapping', Algebra.Distinct, []> = {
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
