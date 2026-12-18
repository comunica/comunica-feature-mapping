import { ActionContextKey } from '@comunica/core';

export const KeysMapping = {
  /**
   * If the operation being optimized defines the views of a mapping.
   * Its logical sources get query sources once the views are unfolded into a query.
   */
  viewDefinitions: new ActionContextKey<boolean>('@comunica/actor-query-source-identify-rml:viewDefinitions'),
};
