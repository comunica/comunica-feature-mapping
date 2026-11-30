import { IndirBuilder } from '@traqula/core';
import type { IRmlAlgebraContext } from './core';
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
import { translateExpressionMap, translateTermMap } from './translateExpressions';
import { translateBoundCheck, translateJoin, translateJoinInput, translateLogicalSource } from './translateSources';

/**
 * The rules that read an RML mapping into a typed model of triples maps, starting from {@link readMapping}.
 * They check the whole mapping, so that only reading can fail.
 * Copy it with `IndirBuilder.create(rmlReadBuilder)` to add or replace rules.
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
 * Copy it with `IndirBuilder.create(rmlTranslateBuilder)` to add or replace rules.
 *
 * Each triples map becomes constructs ({@link translateTriplesMap}),
 * with quad patterns over the records of a logical source ({@link translateLogicalSource})
 * or of a join ({@link translateJoin}), extended with the terms of the patterns ({@link translateTermMap}).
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
  );

/**
 * The rules of {@link rmlReadBuilder} and {@link rmlTranslateBuilder} together, to translate an RML mapping into
 * algebra in two steps: {@link readMapping} and {@link translateMapping}.
 * Copy it with `IndirBuilder.create(rmlToAlgebraBuilder)` to add or replace rules.
 */
export const rmlToAlgebraBuilder = IndirBuilder.create(rmlReadBuilder)
  .widenContext<IRmlAlgebraContext>()
  .merge(IndirBuilder.create(rmlTranslateBuilder).widenContext<IRmlAlgebraContext>(), []);
