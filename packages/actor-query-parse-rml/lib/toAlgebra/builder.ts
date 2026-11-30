import { IndirBuilder } from '@traqula/core';
import {
  readConstantTermMap,
  readExpressionMap,
  readTermMap,
  readTermMaps,
} from './readTermMaps';
import {
  readBaseIri,
  readJoinExpressionMap,
  readLogicalSource,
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
 * The rules that translate an RML mapping into algebra, starting from {@link translateMapping}.
 * Copy it with `IndirBuilder.create(rmlToAlgebraBuilder)` to add or replace rules.
 */
export const rmlToAlgebraBuilder = IndirBuilder
  .create(<const> [
    // Reading the mapping graph into a typed model
    readExpressionMap,
    readConstantTermMap,
    readTermMap,
    readTermMaps,
  ])
  .addMany(
    readLogicalSource,
    readBaseIri,
    readSubjectMap,
    readJoinExpressionMap,
    readObjectMaps,
    readTriplesMap,
  )
  .addMany(
    // Translating the model into expressions and operations
    translateExpressionMap,
    translateTermMap,
    translateLogicalSource,
    translateBoundCheck,
    translateJoinInput,
    translateJoin,
    translateTermVariable,
    translatePatternTerm,
    translateConstruct,
    resolveSameRecordObjectMap,
    translateTriplesMap,
    translateMapping,
  );
