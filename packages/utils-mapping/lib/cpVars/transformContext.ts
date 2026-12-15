import type * as RDF from '@rdfjs/types';
import type { Algebra, AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import type { CallShapeDescriber } from '../termShapes/TermShape';
import type { CPMeta, ScopedCPMeta } from './certainlyBoundVars';
import { createShapedExpressionRange, standardExpressionRange } from './certainlyBoundVars';
import type { RangeSet } from './RangeSet';
import { collectVariableNames, freshVarGenerator, operationTransformer } from './utils';

/**
 * The factories and caches every transformation of an operation works through, created once per optimization.
 */
export interface TransformationContext {
  /** The factory to create operations and expressions with. */
  AF: AlgebraFactory;
  /** The transformer to traverse operations with, which never enters their metadata. */
  astTransformer: typeof operationTransformer;
  /** Whether a triple term may hold any term in any position. */
  generalizedRdf: boolean;
  /** The term types an expression can evaluate to, reading its subexpressions back through the context. */
  expressionRange: (
    c: Pick<TransformationContext, 'expressionRange' | 'generalizedRdf'>,
    expression: Algebra.Expression,
    input?: CPMeta,
  ) => RangeSet;
  /** What each operation binds, as computed in the existence scope it is stored with. */
  cpMetaCache: WeakMap<object, ScopedCPMeta>;
  /** While a pattern of an EXISTS is rewritten: what the solution it is evaluated for binds. */
  existenceScope?: CPMeta;
}

/**
 * The variable names in use, for a transformation that coins variables.
 */
export interface VariableNaming {
  /** Every variable name in use, which every coined name is claimed against. */
  usedVariableNames: Set<string>;
  /** Coins the variable that a pattern without variables projects, as SPARQL has no empty projection. */
  coinExistenceVariable: () => RDF.Variable;
}

/**
 * Create the context to transform operations in.
 * @param algebraFactory The factory to create operations and expressions with.
 * @param describeCallShape Gives the shape that a function declares for a call of itself, for a binding analysis that
 *   also tells terms apart by their shape.
 * @return The context.
 */
export function createTransformationContext(
  algebraFactory: AlgebraFactory,
  describeCallShape?: CallShapeDescriber,
): TransformationContext {
  return {
    AF: algebraFactory,
    astTransformer: operationTransformer,
    generalizedRdf: false,
    expressionRange: describeCallShape ? createShapedExpressionRange(describeCallShape) : standardExpressionRange,
    cpMetaCache: new WeakMap(),
  };
}

/**
 * Create the variable naming of an operation, whose variable names coined names avoid.
 * @param operation The operation.
 * @return The variable naming.
 */
export function createVariableNaming(operation: Algebra.Operation): VariableNaming {
  const usedVariableNames = collectVariableNames(operationTransformer, operation);
  return { usedVariableNames, coinExistenceVariable: freshVarGenerator(usedVariableNames, 'mExists') };
}
