import type {
  IActionQueryOperation,
  IActorQueryOperationArgs,
  MediatorQueryOperation,
} from '@comunica/bus-query-operation';
import { ActorQueryOperation } from '@comunica/bus-query-operation';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestWithSideData } from '@comunica/core';
import type { IQueryOperationResult } from '@comunica/types';
import { Algebra, isKnownOperation } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { getQuerySourceView } from '@comunica/utils-mapping';
import { getOperationSource } from '@comunica/utils-query-operation';

/**
 * A comunica View Pattern Query Operation Actor.
 * It evaluates the quad patterns that are assigned to a view, by unfolding them into the operations that define the
 * quads of the view. These are the patterns that only exist while a query is evaluated, such as those of a
 * recursive property path: all others are unfolded while optimizing.
 */
export class ActorQueryOperationViewPattern extends ActorQueryOperation<IViewPattern> {
  public readonly mediatorQueryOperation: MediatorQueryOperation;

  public constructor(args: IActorQueryOperationViewPatternArgs) {
    super(args);
    this.mediatorQueryOperation = args.mediatorQueryOperation;
  }

  public async test({ operation }: IActionQueryOperation): Promise<TestResult<IActorTest, IViewPattern>> {
    if (isKnownOperation(operation, Algebra.Types.PATTERN)) {
      const view = getQuerySourceView(getOperationSource(operation)?.source);
      if (view) {
        // The actor that queries sources also passes, with one request: this one must be chosen over it
        return passTestWithSideData({ httpRequests: 0 }, { pattern: operation, view });
      }
    }
    return failTest(`${this.name} requires a quad pattern that is assigned to a view.`);
  }

  public async run(action: IActionQueryOperation, { pattern, view }: IViewPattern): Promise<IQueryOperationResult> {
    const { context } = action;
    // The pattern is unfolded with the query context, as it is while optimizing
    return this.mediatorQueryOperation.mediate({ operation: view.unfoldPattern(pattern, context), context });
  }
}

/**
 * A quad pattern, and the view that it is assigned to.
 */
export interface IViewPattern {
  pattern: Algebra.Pattern;
  view: IQuerySourceView;
}

export interface IActorQueryOperationViewPatternArgs extends IActorQueryOperationArgs<IViewPattern> {
  /**
   * The mediator to evaluate the unfolded patterns with.
   */
  mediatorQueryOperation: MediatorQueryOperation;
}
