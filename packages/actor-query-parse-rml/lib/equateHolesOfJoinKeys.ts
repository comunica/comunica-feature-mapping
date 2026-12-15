import type { Algebra as OpenAlgebra, AlgebraFactory } from '@comunica/utils-algebra';
import { algebraUtils } from '@comunica/utils-algebra';
import type { CallShapeDescriber, ITermShape, TransformationContext } from '@comunica/utils-mapping';
import {
  collectVariableNames,
  cpMetaOf,
  createTransformationContext,
  freshVarGenerator,
  isVariableExpression,
  operationTransformer,
  solveTermShapeEquation,
} from '@comunica/utils-mapping';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * Where operands of a join construct the same join key, and the equation between the shapes of their keys has exactly
 * the solution that their holes are equal, let the operands bind those holes too, so that they also join on them.
 *
 * Both operands of the following join construct `?key` as an xsd:string of `stop ` and one hole. They agree on `?key`
 * exactly if they agree on the text of that hole, so binding it as `?keyPart` in both keeps the solutions of the join:
 *
 *   Join( A BIND(to-literal(xsd:string, "stop ", ?x) AS ?key),
 *         B BIND(to-literal(xsd:string, "stop ", ?y) AS ?key) )
 *   →
 *   Join( A BIND(to-literal(xsd:string, "stop ", ?x) AS ?key) BIND(STR(?x) AS ?keyPart),
 *         B BIND(to-literal(xsd:string, "stop ", ?y) AS ?key) BIND(STR(?y) AS ?keyPart) )
 *
 * This says in the plan what the equation says: the key determines `STR(?x)`. The functions own the shapes and the
 * texts of the holes, so this names no function. A key `{x}-{y}` is kept: the equation between two of those has more
 * solutions, as `a-b-c` is `a` and `b-c`, or `a-b` and `c`.
 *
 * @param operation An operation.
 * @param describeCallShape Gives the shape that a function declares for a call of itself.
 * @param algebraFactory The factory to create operations with.
 * @return The operation, of which those joins have the same solutions with a new variable per hole.
 */
export function equateHolesOfJoinKeys<T extends OpenAlgebra.Operation>(
  operation: T,
  describeCallShape: CallShapeDescriber,
  algebraFactory: AlgebraFactory,
): T {
  // What an operand binds in every solution comes from the binding analysis
  const bindingContext = createTransformationContext(algebraFactory);
  const coinPartVariable = freshVarGenerator(collectVariableNames(operationTransformer, operation), 'keyPart');

  const equateHolesOf = (join: Algebra.Join): Algebra.Join => {
    const operands = [ ...join.input ];
    for (const keyName of getJoinKeyNames(bindingContext, operands)) {
      const holeTexts = getEqualHoleTexts(bindingContext, describeCallShape, operands, keyName);
      const partVariables = (holeTexts.find(Boolean) ?? []).map(coinPartVariable);
      for (const [ index, operandHoleTexts ] of holeTexts.entries()) {
        operands[index] = (operandHoleTexts ?? []).reduce<Algebra.Operation>(
          (input, holeText, holeIndex) => algebraFactory.createExtend(input, partVariables[holeIndex], holeText),
          operands[index],
        );
      }
    }
    return operands.every((operand, index) => operand === join.input[index]) ? join : { ...join, input: operands };
  };

  return <T> algebraUtils.mapOperation(operation, {
    [Algebra.Types.JOIN]: { transform: join => equateHolesOf(<Algebra.Join> join) },
  });
}

/**
 * Get the variables that several operands of a join bind in every solution, so that those operands join on them.
 * A variable that an operand may leave unbound joins with any term, so no equation holds for it.
 * @param bindingContext The context of the binding analysis.
 * @param operands The operands of the join.
 * @return The names of those variables.
 */
function getJoinKeyNames(bindingContext: TransformationContext, operands: Algebra.Operation[]): string[] {
  const operandCounts = new Map<string, number>();
  for (const operand of operands) {
    for (const boundName of cpMetaOf(bindingContext, operand).cVars) {
      operandCounts.set(boundName, (operandCounts.get(boundName) ?? 0) + 1);
    }
  }
  return [ ...operandCounts ].filter(([ , operandCount ]) => operandCount > 1).map(([ boundName ]) => boundName);
}

/**
 * Get the texts of the holes of a join key per operand, for the operands that agree on the key exactly if they agree
 * on those texts: the first operand that constructs the key by a call with a shape, and the others of which the
 * equation with that shape equates the holes.
 * @param bindingContext The context of the binding analysis.
 * @param describeCallShape Gives the shape that a function declares for a call of itself.
 * @param operands The operands of the join.
 * @param keyName The name of the join key.
 * @return Per operand, the texts of the holes in order, or undefined if the operand is none of those operands. No
 *   operand has texts if fewer than two would.
 */
function getEqualHoleTexts(
  bindingContext: TransformationContext,
  describeCallShape: CallShapeDescriber,
  operands: Algebra.Operation[],
  keyName: string,
): (Algebra.Expression[] | undefined)[] {
  const keyShapes = operands.map((operand) => {
    const call = cpMetaOf(bindingContext, operand).cVars.has(keyName) ?
      findConstructingCall(operand, keyName) :
      undefined;
    return call && describeCallShape(call.name.value, call.args);
  });
  const firstIndex = keyShapes.findIndex(Boolean);
  const firstShape = keyShapes[firstIndex];
  const holeTexts = keyShapes.map((keyShape, index) => keyShape && firstShape && index !== firstIndex ?
    getTextsOfEqualHoles(firstShape, keyShape) :
    undefined);
  // The texts of the first operand are those of its own holes, in any equation that equates them
  const firstHoleTexts = holeTexts.find(Boolean)?.map(([ firstText ]) => firstText);
  return holeTexts.map((operandHoleTexts, index) => index === firstIndex ?
    firstHoleTexts :
    operandHoleTexts?.map(([ , operandText ]) => operandText));
}

/**
 * Solve the equation between the shapes of two keys, and get the texts of the holes that it equates.
 * @param left The shape of a key.
 * @param right The shape of another key.
 * @return The texts of each pair of holes, or undefined if the equation does not hold exactly for equal holes, if
 *   there are no holes, or if a hole has no text.
 */
function getTextsOfEqualHoles(
  left: ITermShape,
  right: ITermShape,
): [left: Algebra.Expression, right: Algebra.Expression][] | undefined {
  const solution = solveTermShapeEquation(left, right);
  if (solution.type !== 'equalHoles' || solution.holePairs.length === 0) {
    return undefined;
  }
  const holeTexts = solution.holePairs.map(([ leftHole, rightHole ]) => [ leftHole.text, rightHole.text ]);
  return holeTexts.every(texts => texts.every(Boolean)) ?
    <[Algebra.Expression, Algebra.Expression][]> holeTexts :
    undefined;
}

/**
 * Find the function call that constructs a variable, in the binds and filters on top of an operand, through binds that
 * copy it. The variables of that call have the same values on top of the operand, as binds and filters keep them.
 * @param operand The operand.
 * @param variableName The name of the variable.
 * @return The call, or undefined if the variable is bound otherwise or below another operation.
 */
function findConstructingCall(operand: Algebra.Operation, variableName: string): Algebra.NamedExpression | undefined {
  let current = operand;
  let constructedName = variableName;
  while (current.type === Algebra.Types.EXTEND || current.type === Algebra.Types.FILTER) {
    if (current.type === Algebra.Types.EXTEND && current.variable.value === constructedName) {
      const { expression } = current;
      if (!isVariableExpression(expression)) {
        return expression.subType === Algebra.ExpressionTypes.NAMED ? expression : undefined;
      }
      // A copy: the call constructs the copied variable, further down
      constructedName = expression.term.value;
    }
    current = current.input;
  }
  return undefined;
}
