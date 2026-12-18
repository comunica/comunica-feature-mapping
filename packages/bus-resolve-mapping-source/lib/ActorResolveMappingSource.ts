import type { IAction, IActorArgs, IActorOutput, IActorTest, Mediate, TestResult } from '@comunica/core';
import { Actor, failTest, passTestVoid } from '@comunica/core';
import type { IMappingSourceResolver } from './IMappingSourceResolver';

/**
 * A comunica actor for resolve-mapping-source events.
 *
 * Actor types:
 * * Input:  IActionResolveMappingSource:      The reference formulation of a logical source.
 * * Test:   <none>: an actor passes for the reference formulation it supports
 * * Output: IActorResolveMappingSourceOutput: The resolver of that reference formulation, which describes its
 *                                             references and evaluates them on data.
 *
 * @see IActionResolveMappingSource
 * @see IActorResolveMappingSourceOutput
 */
export abstract class ActorResolveMappingSource<TS = undefined>
  extends Actor<IActionResolveMappingSource, IActorTest, IActorResolveMappingSourceOutput, TS> {
  /* eslint-disable max-len */
  /**
   * @param args -
   *   \ @defaultNested {<default_bus> a <cc:components/Bus.jsonld#Bus>} bus
   *   \ @defaultNested {Resolving a mapping source failed: no configured actor supports the reference formulation ${action.referenceFormulation}} busFailMessage
   */
  /* eslint-enable max-len */
  public constructor(args: IActorResolveMappingSourceArgs<TS>) {
    super(args);
  }

  /**
   * The IRI of the reference formulation this actor supports.
   */
  public abstract readonly referenceFormulation: string;

  /**
   * The resolver of that reference formulation.
   */
  public abstract readonly mappingSourceResolver: IMappingSourceResolver;

  public async test(action: IActionResolveMappingSource): Promise<TestResult<IActorTest, TS>> {
    if (action.referenceFormulation !== this.referenceFormulation) {
      return failTest(`${this.name} only supports the reference formulation ${this.referenceFormulation}`);
    }
    return <TestResult<IActorTest, TS>> passTestVoid();
  }

  public async run(_action: IActionResolveMappingSource): Promise<IActorResolveMappingSourceOutput> {
    return { mappingSourceResolver: this.mappingSourceResolver };
  }
}

export interface IActionResolveMappingSource extends IAction {
  /**
   * The IRI of the language the iterator and references of a logical source are written in.
   */
  referenceFormulation: string;
}

export interface IActorResolveMappingSourceOutput extends IActorOutput {
  /**
   * The resolver of the reference formulation, which needs no data to describe a reference.
   */
  mappingSourceResolver: IMappingSourceResolver;
}

export type IActorResolveMappingSourceArgs<TS = undefined> = IActorArgs<
IActionResolveMappingSource,
IActorTest,
IActorResolveMappingSourceOutput,
TS
>;

export type MediatorResolveMappingSource = Mediate<
IActionResolveMappingSource,
IActorResolveMappingSourceOutput
>;
