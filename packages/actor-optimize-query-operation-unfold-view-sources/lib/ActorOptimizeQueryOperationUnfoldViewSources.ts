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
import type { IQuerySourceWrapper } from '@comunica/types';
import { Algebra, algebraUtils } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { createUnusedVariableFactory, isQuerySourceView } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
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
    const stopAtOperation = (): { continue: boolean } => ({ continue: false });
    const assignViewSource = {
      preVisitor: stopAtOperation,
      transform: <O extends Algebra.Operation>(operation: O): O => {
        const viewSource = ActorOptimizeQueryOperationUnfoldViewSources.getViewSource(operation);
        return viewSource ? assignOperationSource(operation, viewSource) : operation;
      },
    };
    // The operations that are evaluated as they are: their patterns are unfolded once they have their terms
    const assignViewSources = {
      [Algebra.Types.PATTERN]: assignViewSource,
      [Algebra.Types.LINK]: assignViewSource,
      [Algebra.Types.NPS]: assignViewSource,
    };

    const operation = algebraUtils.mapOperation(action.operation, {
      ...assignViewSources,
      [Algebra.Types.PATTERN]: {
        preVisitor: stopAtOperation,
        transform: (pattern) => {
          const viewSource = ActorOptimizeQueryOperationUnfoldViewSources.getViewSource(pattern);
          if (!viewSource) {
            return pattern;
          }
          // The variables of the query are only collected once it has a quad pattern over a view
          createVariable ??= createUnusedVariableFactory(
            action.operation,
            action.context.getSafe(KeysInitQuery.dataFactory),
          );
          return viewSource.source.unfoldPattern(pattern, createVariable, action.context);
        },
      },
      // An EXISTS is evaluated per solution, whose terms an unfolded pattern can not take
      [Algebra.Types.EXPRESSION]: {
        preVisitor: stopAtOperation,
        transform: expression => algebraUtils.mapOperation(expression, assignViewSources),
      },
      // The graphs of the patterns in a FROM are only set when it is evaluated
      [Algebra.Types.FROM]: {
        preVisitor: stopAtOperation,
        transform: from => algebraUtils.mapOperation(from, assignViewSources),
      },
    });
    return { operation, context: action.context };
  }

  /**
   * Get the view that an operation is assigned to, without the skolemization of its blank nodes.
   * A view identifies its blank nodes by the values they are generated from, in every operation over it.
   * @param operation An operation.
   * @return The view and the context of the source of the operation, or undefined if that is no view.
   */
  public static getViewSource(operation: Algebra.Operation): IQuerySourceWrapper<IQuerySourceView> | undefined {
    const querySource = getOperationSource(operation);
    const source = querySource?.source instanceof QuerySourceSkolemized ?
      querySource.source.innerSource :
      querySource?.source;
    return source && isQuerySourceView(source) ? { source, context: querySource!.context } : undefined;
  }
}
