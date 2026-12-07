import { TransformerSubTyped, visitOnlyKnownKeys } from '@traqula/core';
import type * as RmlAlgebra from './RmlAlgebra';
import { Types } from './RmlAlgebra';

/**
 * A transformer of the RML algebra, which only steps into the operands of operators and the arguments of functions.
 */
export class RmlAlgebraTransformer extends TransformerSubTyped<RmlAlgebra.Node> {
  public constructor() {
    super({}, visitOnlyKnownKeys<RmlAlgebra.Node>({
      [Types.SOURCE]: { logicalSource: false, queries: false },
      [Types.EXTEND]: { input: true, expression: true },
      [Types.PROJECT]: { input: true, attributes: false },
      [Types.EQJOIN]: { input: true, conditions: false },
      [Types.UNION]: { input: true },
      [Types.EXPRESSION]: { term: false, args: true },
    }));
  }
}

/**
 * The transformer of the RML algebra, which keeps no state between transformations.
 */
export const rmlAlgebraTransformer = new RmlAlgebraTransformer();
