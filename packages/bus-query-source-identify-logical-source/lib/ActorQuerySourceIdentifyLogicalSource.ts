import type { IAction, IActorArgs, IActorOutput, IActorTest, Mediate, TestResult } from '@comunica/core';
import { Actor, failTest } from '@comunica/core';
import type { IQuerySource } from '@comunica/types';
import type { IQuerySourceUnidentifiedLogicalSource } from '@comunica/utils-mapping';

/**
 * A comunica actor for query-source-identify-logical-source events.
 *
 * Actor types:
 * * Input:  IActionQuerySourceIdentifyLogicalSource:      A logical source of a mapping.
 * * Test:   <none>: an actor passes for the source types and reference formulations it supports
 * * Output: IActorQuerySourceIdentifyLogicalSourceOutput: The query source that evaluates SOURCE operations over it.
 *
 * @see IActionQuerySourceIdentifyLogicalSource
 * @see IActorQuerySourceIdentifyLogicalSourceOutput
 */
export abstract class ActorQuerySourceIdentifyLogicalSource<TS = undefined>
  extends Actor<IActionQuerySourceIdentifyLogicalSource, IActorTest, IActorQuerySourceIdentifyLogicalSourceOutput, TS> {
  /* eslint-disable max-len */
  /**
   * @param args -
   *   \ @defaultNested {<default_bus> a <cc:components/Bus.jsonld#Bus>} bus
   *   \ @defaultNested {Identifying a logical source failed: no configured actor supports source type ${action.logicalSource.sourceType} with reference formulation ${action.logicalSource.referenceFormulation}} busFailMessage
   */
  /* eslint-enable max-len */
  public constructor(args: IActorQuerySourceIdentifyLogicalSourceArgs<TS>) {
    super(args);
  }

  /**
   * The source types of the logical sources that this actor identifies.
   */
  public abstract readonly sourceTypes: string[];

  public async test(action: IActionQuerySourceIdentifyLogicalSource): Promise<TestResult<IActorTest, TS>> {
    const { sourceType } = action.logicalSource;
    if (!this.sourceTypes.includes(sourceType)) {
      return failTest(`${this.name} only supports the source types ${this.sourceTypes.join(', ')}, not ${sourceType}`);
    }
    return this.testLogicalSource(action);
  }

  /**
   * Test if this actor identifies a logical source of a source type that it supports.
   * @param action The action with the logical source.
   * @return The result of the test, with the side data for the run.
   */
  public abstract testLogicalSource(
    action: IActionQuerySourceIdentifyLogicalSource,
  ): Promise<TestResult<IActorTest, TS>>;
}

export interface IActionQuerySourceIdentifyLogicalSource extends IAction {
  /**
   * The logical source to identify, with its source type and reference formulation.
   */
  logicalSource: IQuerySourceUnidentifiedLogicalSource;
}

export interface IActorQuerySourceIdentifyLogicalSourceOutput extends IActorOutput {
  /**
   * The query source of the logical source, which evaluates the SOURCE operations over it.
   */
  source: IQuerySource;
}

export type IActorQuerySourceIdentifyLogicalSourceArgs<TS = undefined> = IActorArgs<
IActionQuerySourceIdentifyLogicalSource,
IActorTest,
IActorQuerySourceIdentifyLogicalSourceOutput,
TS
>;

export type MediatorQuerySourceIdentifyLogicalSource = Mediate<
IActionQuerySourceIdentifyLogicalSource,
IActorQuerySourceIdentifyLogicalSourceOutput
>;
