import type { IActionContext, IQuerySource } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type { MappingSource } from './Algebra';
import type { IQuerySourceLogicalSource } from './LogicalSourceIdentification';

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
 * A logical source whose records are the solutions of an operation over other sources, such as a SPARQL query.
 */
export interface IQuerySourceLogicalSourceView extends IQuerySourceLogicalSource {
  /**
   * Rewrite a SOURCE operation over the logical source into an operation over the sources of its records.
   * @param mappingSource The SOURCE operation.
   * @return An operation that binds the variables of the SOURCE operation, of which only those are in scope.
   */
  unfoldMappingSource: (mappingSource: MappingSource) => Algebra.Operation;
}

/**
 * Check if a query source is a logical source that is a view.
 * @param querySource A query source.
 * @return If SOURCE operations over the source can be unfolded.
 */
export function isQuerySourceLogicalSourceView(
  querySource: IQuerySource,
): querySource is IQuerySourceLogicalSourceView {
  return 'unfoldMappingSource' in querySource && typeof querySource.unfoldMappingSource === 'function';
}
