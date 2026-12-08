import type { MappingLogicalSource } from '@comunica/utils-mapping';
import type * as RmlAlgebra from './RmlAlgebra';
import { ExpressionTypes, Types } from './RmlAlgebra';

/**
 * A factory for the operators and extend expressions of the {@link RmlAlgebra}.
 */
export class RmlAlgebraFactory {
  /**
   * Create the constant relation (A, I).
   * @param attributes The schema A.
   * @param tuples The tuples I, with a term per attribute.
   * @return The constant relation.
   */
  public createRelation(
    attributes: RmlAlgebra.Attribute[],
    tuples: Record<RmlAlgebra.Attribute, RmlAlgebra.ConstantTerm>[],
  ): RmlAlgebra.Relation {
    return { type: Types.RELATION, attributes, tuples };
  }

  /**
   * Create Source^(s,q,ℙ).
   * @param logicalSource The data source and the query selecting its records.
   * @param queries The function ℙ from attributes to the references giving their values, which need not be injective.
   * @param recordAttribute The attribute of the position of each record, if any.
   * @return The source operator.
   */
  public createSource(
    logicalSource: MappingLogicalSource,
    queries: Record<RmlAlgebra.Attribute, string>,
    recordAttribute?: RmlAlgebra.Attribute,
  ): RmlAlgebra.Source {
    return { type: Types.SOURCE, logicalSource, queries, ...recordAttribute && { recordAttribute }};
  }

  /**
   * Create Extend^a_φ(r).
   * @param input The relation r.
   * @param attribute The attribute a, which r does not have.
   * @param expression The extend expression φ.
   * @return The extend operator.
   */
  public createExtend(
    input: RmlAlgebra.Operation,
    attribute: RmlAlgebra.Attribute,
    expression: RmlAlgebra.Expression,
  ): RmlAlgebra.Extend {
    return { type: Types.EXTEND, input, attribute, expression };
  }

  /**
   * Create Project^P(r).
   * @param input The relation r.
   * @param attributes The attributes P of r to keep.
   * @return The project operator.
   */
  public createProject(input: RmlAlgebra.Operation, attributes: RmlAlgebra.Attribute[]): RmlAlgebra.Project {
    return { type: Types.PROJECT, input, attributes };
  }

  /**
   * Create EqJoin^𝕁(r₁, r₂).
   * @param left The relation r₁.
   * @param right The relation r₂, with other attributes than r₁.
   * @param conditions The pairs 𝕁 of an attribute of r₁ and one of r₂ that must have equal values.
   * @return The equijoin operator.
   */
  public createEqJoin(
    left: RmlAlgebra.Operation,
    right: RmlAlgebra.Operation,
    conditions: [ RmlAlgebra.Attribute, RmlAlgebra.Attribute ][],
  ): RmlAlgebra.EqJoin {
    return { type: Types.EQJOIN, input: [ left, right ], conditions };
  }

  /**
   * Create Union(r₁, …, rₙ).
   * @param input The relations, at least one, with the same attributes.
   * @return The union operator.
   */
  public createUnion(input: RmlAlgebra.Operation[]): RmlAlgebra.Union {
    return { type: Types.UNION, input };
  }

  /**
   * Create the extend expression of an RDF term.
   * @param term The term.
   * @return The term expression.
   */
  public createTermExpression(term: RmlAlgebra.Term): RmlAlgebra.TermExpression {
    return { type: Types.EXPRESSION, subType: ExpressionTypes.TERM, term };
  }

  /**
   * Create the extend expression of an attribute.
   * @param attribute The attribute.
   * @return The attribute expression.
   */
  public createAttributeExpression(attribute: RmlAlgebra.Attribute): RmlAlgebra.AttributeExpression {
    return { type: Types.EXPRESSION, subType: ExpressionTypes.ATTRIBUTE, attribute };
  }

  /**
   * Create the extend expression of an extension function applied to extend expressions.
   * @param name The extension function.
   * @param args The extend expressions of its arguments.
   * @return The function expression.
   */
  public createFunctionExpression(
    name: RmlAlgebra.Functions,
    args: RmlAlgebra.Expression[],
  ): RmlAlgebra.FunctionExpression {
    return { type: Types.EXPRESSION, subType: ExpressionTypes.FUNCTION, function: name, args };
  }
}
