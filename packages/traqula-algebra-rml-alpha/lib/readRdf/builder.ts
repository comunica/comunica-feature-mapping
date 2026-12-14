import { IndirBuilder } from '@traqula/core';
import {
  readBaseIri,
  readConstantTermMap,
  readExpressionMap,
  readObjectTermMap,
  readTermMap,
  readTermMaps,
} from './readTermMaps';
import {
  readActiveGraph,
  readJoinExpressionMap,
  readLogicalSource,
  readMapping,
  readObjectMaps,
  readSource,
  readSubjectMap,
  readTriplesMap,
} from './readTriplesMap';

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
    readSource,
    readSubjectMap,
    readObjectMaps,
    readJoinExpressionMap,
  ])
  .addMany(
    // Rules of readTermMaps.ts
    readBaseIri,
    readTermMaps,
    readTermMap,
    readObjectTermMap,
    readConstantTermMap,
    readExpressionMap,
  );
