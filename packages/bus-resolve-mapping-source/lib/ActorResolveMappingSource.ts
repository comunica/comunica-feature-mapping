import type { IAction, IActorArgs, IActorOutput, IActorTest, Mediator, TestResult } from '@comunica/core';
import { Actor, failTest, passTestVoid } from '@comunica/core';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';

/**
 * A comunica actor for resolve-mapping-source events.
 *
 * Actor types:
 * * Input:  IActionResolveMappingSource:      The data of a logical source, and the references to evaluate on it.
 * * Test:   <none>: an actor passes for the reference formulation it supports
 * * Output: IActorResolveMappingSourceOutput: The referenced values of each record in the data.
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

  public async test(action: IActionResolveMappingSource): Promise<TestResult<IActorTest, TS>> {
    if (action.referenceFormulation !== this.referenceFormulation) {
      return failTest(`${this.name} only supports the reference formulation ${this.referenceFormulation}`);
    }
    return <TestResult<IActorTest, TS>> passTestVoid();
  }

  /**
   * Estimate the number of records in data of a size, without reading the data.
   * A logical source asks for it before it fetches its data, to tell how many bindings to expect.
   * @param _dataSize The size of the raw data in bytes.
   * @return The estimate, or undefined if the size says too little about the records, which is the default.
   */
  public estimateRecordCount(_dataSize: number): number | undefined {
    return undefined;
  }
}

/**
 * The values of a single record: for each reference, the values it selects in the record,
 * as literals with the natural datatype of the data.
 * A reference without a value, such as an empty CSV cell or a JSON null, has no entry; an empty array means the same.
 * The logical source operation leaves the variable of such a reference unbound, so that the terms that need it
 * are not generated. For a reference with several values, it creates one bindings object per value, and for
 * several such references one per combination of their values.
 * The records themselves are streamed, see IActorResolveMappingSourceOutput.referencedValues.
 * @example `{ name: [ "Alice" ], '$.tags[*]': [ "a", "b" ] }`
 */
export type MappingReferencedValues = Record<string, RDF.Literal[]>;

export interface IActionResolveMappingSource extends IAction {
  /**
   * The IRI of the language the iterator and references are written in.
   */
  referenceFormulation: string;
  /**
   * The raw data of the logical source, such as the bytes of a CSV file.
   * The test of an actor must not read it: the logical source tests with an empty stream, before it fetches the data.
   */
  data: NodeJS.ReadableStream;
  /**
   * The expression selecting the records of the data, if the reference formulation needs one.
   * @example `$.people[*]` for JSONPath, and none for CSV, where every row is a record.
   */
  iterator?: string;
  /**
   * The references to evaluate on each record.
   * @example `[ 'id', 'name' ]` for CSV columns, or `[ '$.id', '$.address.city' ]` for JSONPath.
   */
  references: string[];
}

export interface IActorResolveMappingSourceOutput extends IActorOutput {
  /**
   * A stream with the referenced values of each record, in the order of the data.
   */
  referencedValues: AsyncIterator<MappingReferencedValues>;
}

export type IActorResolveMappingSourceArgs<TS = undefined> = IActorArgs<
IActionResolveMappingSource,
IActorTest,
IActorResolveMappingSourceOutput,
TS
>;

/**
 * A mediator over the actors of reference formulations, which gives the actor itself to estimate record counts with.
 */
export type MediatorResolveMappingSource = Mediator<
ActorResolveMappingSource,
IActionResolveMappingSource,
IActorTest,
IActorResolveMappingSourceOutput
>;
