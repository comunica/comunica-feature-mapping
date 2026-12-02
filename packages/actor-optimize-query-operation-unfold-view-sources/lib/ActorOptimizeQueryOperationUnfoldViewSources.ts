import {
  QuerySourceSkolemized,
} from '@comunica/actor-optimize-query-operation-query-source-skolemize';
import type {
  IActionOptimizeQueryOperation,
  IActorOptimizeQueryOperationArgs,
  IActorOptimizeQueryOperationOutput,
} from '@comunica/bus-optimize-query-operation';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { passTestVoid } from '@comunica/core';
import type { IQuerySource } from '@comunica/types';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { createUnusedVariableFactory, isQuerySourceView } from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';

/**
 * A comunica Unfold View Sources Optimize Query Operation Actor.
 * It replaces the quad patterns that are assigned to a view by the operations that define the quads of the view,
 * so that the following optimizations and the query planning see through the view.
 */
export class ActorOptimizeQueryOperationUnfoldViewSources extends ActorOptimizeQueryOperation {
  public constructor(args: IActorOptimizeQueryOperationArgs) {
    super(args);
  }

  public async test(_action: IActionOptimizeQueryOperation): Promise<TestResult<IActorTest>> {
    // The sources are only assigned after all optimization actors are tested, so this can not test for views
    return passTestVoid();
  }

  public async run(action: IActionOptimizeQueryOperation): Promise<IActorOptimizeQueryOperationOutput> {
    let createVariable: (() => RDF.Variable) | undefined;
    const operation = algebraUtils.mapOperation(action.operation, {
      [Algebra.Types.PATTERN]: {
        preVisitor: () => ({ continue: false }),
        transform: (pattern) => {
          const viewSource = ActorOptimizeQueryOperationUnfoldViewSources
            .getViewSource(getOperationSource(pattern)?.source);
          if (!viewSource) {
            return pattern;
          }
          // The variables of the query are only collected once it has a quad pattern over a view
          createVariable ??= createUnusedVariableFactory(
            action.operation,
            action.context.getSafe(KeysInitQuery.dataFactory),
          );
          return viewSource.unfoldPattern(pattern, createVariable);
        },
      },
    });
    return { operation, context: action.context };
  }

  /**
   * Get the view of a query source, also if its blank nodes are skolemized.
   * @param querySource The query source of an operation, if it has one.
   * @return The query source as a view, or undefined if it is none.
   */
  public static getViewSource(querySource: IQuerySource | undefined): IQuerySourceView | undefined {
    const innerSource = querySource instanceof QuerySourceSkolemized ? querySource.innerSource : querySource;
    return innerSource && isQuerySourceView(innerSource) ? innerSource : undefined;
  }
}
