import { ActionContextKey } from '@comunica/core';

export const KeysQueryParseRml = {
  /**
   * The IRI of the directory of the RML mapping, against which relative source paths are resolved.
   * Without it, relative source paths are kept as is.
   */
  mappingDirectory: new ActionContextKey<string>('@comunica/actor-query-parse-rml:mappingDirectory'),
};
