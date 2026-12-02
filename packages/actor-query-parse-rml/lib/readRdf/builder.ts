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
