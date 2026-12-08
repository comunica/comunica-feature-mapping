import { TransformerSubTyped, visitOnlyKnownKeys } from '@traqula/core';
import type * as RmlAlgebra from './RmlAlgebra';
import { Types } from './RmlAlgebra';

/**
 * The transformer of the RML algebra, which only steps into the operands of operators and the arguments of functions,
 * and keeps no state between transformations.
 */
export const rmlAlgebraTransformer = new TransformerSubTyped<RmlAlgebra.Node>({}, visitOnlyKnownKeys<RmlAlgebra.Node>({
  [Types.RELATION]: { attributes: false, tuples: false },
  [Types.SOURCE]: { logicalSource: false, queries: false },
  [Types.EXTEND]: { input: true, expression: true },
  [Types.PROJECT]: { input: true, attributes: false },
  [Types.EQJOIN]: { input: true, conditions: false },
  [Types.UNION]: { input: true },
  [Types.EXPRESSION]: { term: false, args: true },
}));
