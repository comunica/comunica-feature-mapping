import { IndirBuilder } from '@traqula/core';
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
import {
  translateConstruct,
  translateMapping,
  translatePatternTerm,
  resolveSameRecordObjectMap,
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
