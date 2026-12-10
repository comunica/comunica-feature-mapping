import { algebraUtils } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { Algebra, AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import type { CPMeta, ScopedCPMeta } from './certainlyBoundVars';
import { standardExpressionRange } from './certainlyBoundVars';
import type { RangeSet } from './RangeSet';
import { collectVariableNames, freshVarGenerator } from './utils';

/**
 * The factories and caches every transformation of an operation works through, created once per optimization.
 */
export interface TransformationContext {
  /** The factory to create operations and expressions with. */
  AF: AlgebraFactory;
  /** The transformer to traverse operations with, which never enters their metadata. */
  astTransformer: typeof algebraUtils.transformer;
  /** Whether a triple term may hold any term in any position. */
  generalizedRdf: boolean;
  /** Every variable name in use, which every coined name is claimed against. */
  usedVariableNames: Set<string>;
  /** Coins the variable that a pattern without variables projects, as SPARQL has no empty projection. */
  coinExistenceVariable: () => RDF.Variable;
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
 * Create the context to transform an operation in.
 * @param algebraFactory The factory to create operations and expressions with.
 * @param operation The operation, whose variable names coined names avoid.
 * @return The context.
 */
export function createTransformationContext(
  algebraFactory: AlgebraFactory,
  operation: Algebra.Operation,
): TransformationContext {
  const usedVariableNames = collectVariableNames(algebraUtils.transformer, operation);
  return {
    AF: algebraFactory,
    astTransformer: algebraUtils.transformer,
    generalizedRdf: false,
    usedVariableNames,
    coinExistenceVariable: freshVarGenerator(usedVariableNames, 'mExists'),
    expressionRange: standardExpressionRange,
    cpMetaCache: new WeakMap(),
  };
}
