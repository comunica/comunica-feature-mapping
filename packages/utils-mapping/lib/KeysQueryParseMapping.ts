import { ActionContextKey } from '@comunica/core';

export const KeysQueryParseMapping = {
  /**
   * The IRI of the directory of the RML mapping, against which source paths with root rml:MappingDirectory resolve.
   * Without it, those paths are kept as is.
   */
  mappingDirectory: new ActionContextKey<string>('@comunica/actor-query-parse-rml:mappingDirectory'),
  /**
   * The media type of the RML mapping, such as 'application/ld+json'.
   * Without it, the mapping is parsed as Turtle.
   */
  mappingMediaType: new ActionContextKey<string>('@comunica/actor-query-parse-rml:mappingMediaType'),
};
