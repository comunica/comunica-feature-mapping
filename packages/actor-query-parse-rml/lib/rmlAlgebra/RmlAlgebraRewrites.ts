import type * as RDF from '@rdfjs/types';
import * as RmlAlgebra from './RmlAlgebra';
import { getExpressionAttributes } from './RmlAlgebraSchema';

/**
 * Hoist the extend operators that give a quad attribute a constant IRI or literal out of the project, extend and
 * equijoin operators above them, which Propositions 1, 5 and 6 of the paper allow.
 * @param operation The relation.
 * @return The constant of each hoisted quad attribute, and the relation without their extend operators.
 */
export function hoistConstantQuadAttributes(operation: RmlAlgebra.Operation): {
  constants: Partial<Record<RmlAlgebra.Attribute, RDF.NamedNode | RDF.Literal>>;
  operation: RmlAlgebra.Operation;
} {
  const constants: Partial<Record<RmlAlgebra.Attribute, RDF.NamedNode | RDF.Literal>> = {};

  // An extend of a quad attribute can be hoisted if no operator above reads it, and every project above keeps it
  const hoist = (
    current: RmlAlgebra.Operation,
    readAbove: ReadonlySet<RmlAlgebra.Attribute>,
    keptAbove: ReadonlySet<RmlAlgebra.Attribute>,
    isTop = false,
  ): RmlAlgebra.Operation => {
    switch (current.type) {
      case RmlAlgebra.Types.PROJECT: {
        const kept = new Set(current.attributes.filter(attribute => keptAbove.has(attribute)));
        // Only the top project can be dropped once it keeps no attributes: below another operator, it also hides the
        // other attributes of its input, so it keeps one attribute that is not hoisted
        if (!isTop && kept.size === current.attributes.length) {
          kept.delete(current.attributes[0]);
        }
        const input = hoist(current.input, readAbove, kept);
        // Only an attribute that the project keeps can be hoisted from below it
        const attributes = current.attributes.filter(attribute => !(kept.has(attribute) && attribute in constants));
        // A construct without variables only needs the relation to have a tuple, which the input then has
        return attributes.length > 0 ? { ...current, input, attributes } : input;
      }
      case RmlAlgebra.Types.EXTEND: {
        const { attribute, expression } = current;
        // A blank node stays, as a blank node in the template of a construct is a fresh one per solution
        const isHoistable = keptAbove.has(attribute) &&
          !readAbove.has(attribute) &&
          expression.subType === RmlAlgebra.ExpressionTypes.TERM &&
          expression.term.termType !== 'BlankNode';
        if (isHoistable) {
          constants[attribute] = <RDF.NamedNode | RDF.Literal> expression.term;
          return hoist(current.input, readAbove, keptAbove);
        }
        const read = new Set([ ...readAbove, ...getExpressionAttributes(expression) ]);
        return { ...current, input: hoist(current.input, read, keptAbove) };
      }
      case RmlAlgebra.Types.EQJOIN: {
        const read = new Set([ ...readAbove, ...current.conditions.flat() ]);
        const [ left, right ] = current.input;
        return { ...current, input: [ hoist(left, read, keptAbove), hoist(right, read, keptAbove) ]};
      }
      default:
        return current;
    }
  };

  return { operation: hoist(operation, new Set(), new Set(RmlAlgebra.QUAD_ATTRIBUTE_LIST), true), constants };
}
