import { QuerySourceSkolemized } from '@comunica/actor-optimize-query-operation-query-source-skolemize';
import type { IActionContext, IQuerySource } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { getOperationSource } from '@comunica/utils-query-operation';

/**
 * A query source whose quads are defined by operations over other sources, such as the mapping of non-RDF data.
 */
export interface IQuerySourceView extends IQuerySource {
  /**
   * Rewrite a quad pattern over the view into an operation over the sources that the view is defined on.
   * @param pattern The quad pattern to match with the quads of the view.
   * @param context The query context.
   * @return An operation in which only the variables of the pattern are in scope.
   */
  unfoldPattern: (pattern: Algebra.Pattern, context: IActionContext) => Algebra.Operation;
}

/**
 * Check if a query source is a view.
 * @param querySource A query source.
 * @return If quad patterns over the source can be unfolded.
 */
export function isQuerySourceView(querySource: IQuerySource): querySource is IQuerySourceView {
  return 'unfoldPattern' in querySource && typeof querySource.unfoldPattern === 'function';
}

/**
 * Get the view that a query source is.
 * @param source A query source, or undefined.
 * @return The view, or undefined if the source is none.
 */
export function getView(source: IQuerySource | undefined): IQuerySourceView | undefined {
  // All sources are wrapped to skolemize their blank nodes, also those that have none to skolemize
  const innerSource = source instanceof QuerySourceSkolemized ? source.innerSource : source;
  return innerSource && isQuerySourceView(innerSource) ? innerSource : undefined;
}

/**
 * Get the view that an operation is assigned to.
 * @param operation An operation.
 * @return The view, or undefined if the operation has no source, or one that is no view.
 */
export function getOperationView(operation: Algebra.Operation): IQuerySourceView | undefined {
  return getView(getOperationSource(operation)?.source);
}
