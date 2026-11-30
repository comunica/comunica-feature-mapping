import { IndirBuilder } from '@traqula/core';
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
 * The rules that translate an RML mapping into algebra, in two steps: {@link readMapping} and {@link translateMapping}.
 * Copy it with `IndirBuilder.create(rmlToAlgebraBuilder)` to add or replace rules.
 *
 * The translation first reads and checks all triples maps into a typed model with {@link readMapping},
 * and then turns each of them into constructs with {@link translateTriplesMap}.
 * Each construct has quad patterns over the records of a logical source ({@link translateLogicalSource})
 * or of a join ({@link translateJoin}), extended with the terms of the patterns ({@link translateTermMap}).
 */
export const rmlToAlgebraBuilder = IndirBuilder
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
  )
  .addMany(
    // Rules of translateConstructs.ts
    translateMapping,
    translateTriplesMap,
    resolveSameRecordObjectMap,
    translateConstruct,
    translatePatternTerm,
    translateTermVariable,
  )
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
