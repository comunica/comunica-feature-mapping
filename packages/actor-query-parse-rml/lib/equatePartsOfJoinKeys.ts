import type { Algebra as OpenAlgebra, AlgebraFactory } from '@comunica/utils-algebra';
import { algebraUtils } from '@comunica/utils-algebra';
import type { TermGenerator, TransformationContext } from '@comunica/utils-mapping';
import {
  collectVariableNames,
  cpMetaOf,
  createPartTextExpression,
  createTransformationContext,
  freshVarGenerator,
  getTermGenerator,
  isVariableExpression,
  operationTransformer,
  pairPartsOfSameTerms,
} from '@comunica/utils-mapping';
import { Algebra } from '@traqula/algebra-transformations-1-2';

/**
 * Where operands of a join generate the same join key, and the key is the same term only where the parts of their
 * generators have the same texts, let the operands bind those texts too, so that they also join on them.
 *
 * Both operands of the following join generate `?key` as an xsd:string of `stop ` and one part. They agree on `?key`
 * exactly if they agree on the text of that part, so binding it as `?keyPart` in both keeps the solutions of the join:
 *
 *   Join( A BIND(to-literal(xsd:string, "stop ", ?x) AS ?key),
 *         B BIND(to-literal(xsd:string, "stop ", ?y) AS ?key) )
 *   →
 *   Join( A BIND(to-literal(xsd:string, "stop ", ?x) AS ?key) BIND(STR(?x) AS ?keyPart),
 *         B BIND(to-literal(xsd:string, "stop ", ?y) AS ?key) BIND(STR(?y) AS ?keyPart) )
 *
 * This says in the plan what the word equation between the keys says: the key determines `STR(?x)`. A key `{x}-{y}` is
 * kept, as `a-b-c` is `a` and `b-c`, or `a-b` and `c`.
 *
 * @param operation An operation.
 * @param algebraFactory The factory to create operations with.
 * @return The operation, of which those joins have the same solutions with a new variable per part.
 */
export function equatePartsOfJoinKeys<T extends OpenAlgebra.Operation>(
  operation: T,
  algebraFactory: AlgebraFactory,
): T {
  // What an operand binds in every solution comes from the binding analysis
  const bindingContext = createTransformationContext(algebraFactory);
  const coinPartVariable = freshVarGenerator(collectVariableNames(operationTransformer, operation), 'keyPart');

  const equatePartsOf = (join: Algebra.Join): Algebra.Join => {
    const operands = [ ...join.input ];
    for (const keyName of getJoinKeyNames(bindingContext, operands)) {
      const partTexts = getEqualPartTexts(bindingContext, algebraFactory, operands, keyName);
      const partVariables = (partTexts.find(Boolean) ?? []).map(coinPartVariable);
      for (const [ index, operandPartTexts ] of partTexts.entries()) {
        operands[index] = (operandPartTexts ?? []).reduce<Algebra.Operation>(
          (input, partText, partIndex) => algebraFactory.createExtend(input, partVariables[partIndex], partText),
          operands[index],
        );
      }
    }
    return operands.every((operand, index) => operand === join.input[index]) ? join : { ...join, input: operands };
  };

  return <T> algebraUtils.mapOperation(operation, {
    [Algebra.Types.JOIN]: { transform: join => equatePartsOf(<Algebra.Join> join) },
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
 * Get the texts of the parts of the generator of a join key per operand, for the operands that agree on the key exactly
 * if they agree on those texts: the first operand that generates the key, and the others whose generators give the
 * same term only for the same texts of their parts.
 * @param bindingContext The context of the binding analysis.
 * @param algebraFactory The factory to create the expressions of the texts with.
 * @param operands The operands of the join.
 * @param keyName The name of the join key.
 * @return Per operand, the texts of the parts in order, or undefined if the operand is none of those operands. No
 *   operand has texts if fewer than two would.
 */
function getEqualPartTexts(
  bindingContext: TransformationContext,
  algebraFactory: AlgebraFactory,
  operands: Algebra.Operation[],
  keyName: string,
): (Algebra.Expression[] | undefined)[] {
  const generators = operands.map((operand) => {
    const expression = cpMetaOf(bindingContext, operand).cVars.has(keyName) ?
      findConstructingExpression(operand, keyName) :
      undefined;
    return expression && getTermGenerator(expression);
  });
  const firstIndex = generators.findIndex(Boolean);
  const firstGenerator = generators[firstIndex];
  const partTexts = generators.map((generator, index) => generator && firstGenerator && index !== firstIndex ?
    getTextsOfEqualParts(algebraFactory, firstGenerator, generator) :
    undefined);
  // The texts of the first operand are those of its own parts, whichever other generator they are paired with
  const firstPartTexts = partTexts.find(Boolean)?.map(([ firstText ]) => firstText);
  return partTexts.map((operandPartTexts, index) => index === firstIndex ?
    firstPartTexts :
    operandPartTexts?.map(([ , operandText ]) => operandText));
}

/**
 * Pair the parts of two generators of a key that give the same term only for the same texts of those parts, and get
 * the expressions of those texts.
 * @param algebraFactory The factory to create the expressions with.
 * @param left The generator of a key.
 * @param right The generator of the key in another operand.
 * @return The texts of each pair of parts, or undefined if the same term does not imply the same texts, if there are no
 *   such parts, or if a text has no expression.
 */
function getTextsOfEqualParts(
  algebraFactory: AlgebraFactory,
  left: TermGenerator,
  right: TermGenerator,
): [left: Algebra.Expression, right: Algebra.Expression][] | undefined {
  const partPairs = pairPartsOfSameTerms(left, right);
  if (!partPairs || partPairs.length === 0) {
    return undefined;
  }
  const partTexts = partPairs.map(([ leftPart, rightPart ]) => [
    createPartTextExpression(left, leftPart, algebraFactory),
    createPartTextExpression(right, rightPart, algebraFactory),
  ]);
  return partTexts.every(texts => texts.every(Boolean)) ?
    <[Algebra.Expression, Algebra.Expression][]> partTexts :
    undefined;
}

/**
 * Find the expression that constructs a variable, in the binds and filters on top of an operand, through binds that
 * copy it. The variables of that expression have the same values on top of the operand, as binds and filters keep them.
 * @param operand The operand.
 * @param variableName The name of the variable.
 * @return The expression, or undefined if the variable is bound below another operation.
 */
function findConstructingExpression(operand: Algebra.Operation, variableName: string): Algebra.Expression | undefined {
  let current = operand;
  let constructedName = variableName;
  while (current.type === Algebra.Types.EXTEND || current.type === Algebra.Types.FILTER) {
    if (current.type === Algebra.Types.EXTEND && current.variable.value === constructedName) {
      if (!isVariableExpression(current.expression)) {
        return current.expression;
      }
      // A copy: the expression constructs the copied variable, further down
      constructedName = current.expression.term.value;
    }
    current = current.input;
  }
  return undefined;
}
