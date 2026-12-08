/**
 * A well-formed language tag, as RML accepts it for a language map.
 * It is the expression that the translation of RML mappings checks constant language tags with, which is to move to
 * Traqula and thus has its own: `WELL_FORMED_LANGUAGE_TAG` of `@comunica/actor-query-parse-rml`.
 */
export const WELL_FORMED_LANGUAGE_TAG = /^(?:[a-z]{2,8}(?:-[a-z\d]{1,8})*|[ix](?:-[a-z\d]{1,8})+)$/iu;
