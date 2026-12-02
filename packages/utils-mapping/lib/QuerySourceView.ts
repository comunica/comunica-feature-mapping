import type { IActionContext, IQuerySource } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';

/**
 * A query source whose quads are defined by operations over other sources, such as the mapping of non-RDF data.
 */
export interface IQuerySourceView extends IQuerySource {
  /**
   * Rewrite a quad pattern over the view into an operation over the sources that the view is defined on.
   * @param pattern The quad pattern to match with the quads of the view.
   * @param createVariable Creates a variable that occurs nowhere else in the query.
   * @param context The query context.
   * @return An operation that binds exactly the variables of the pattern.
   */
  unfoldPattern: (
    pattern: Algebra.Pattern,
    createVariable: () => RDF.Variable,
    context: IActionContext,
  ) => Algebra.Operation;
}

/**
 * Check if a query source is a view.
 * @param querySource A query source.
 * @return If quad patterns over the source can be unfolded.
 */
export function isQuerySourceView(querySource: IQuerySource): querySource is IQuerySourceView {
  return 'unfoldPattern' in querySource;
}
