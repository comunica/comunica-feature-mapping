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
  /**
   * The media type to request the data in, if the data is negotiated, such as the results of a SPARQL endpoint.
   */
  public readonly mediaType?: string;

  public async test(action: IActionResolveMappingSource): Promise<TestResult<IActorTest, TS>> {
    if (action.referenceFormulation !== this.referenceFormulation) {
      return failTest(`${this.name} only supports the reference formulation ${this.referenceFormulation}`);
    }
    return <TestResult<IActorTest, TS>> passTestVoid();
  }
}

/**
 * The values of a single record: for each reference, the values it selects in the record,
 * as literals with the natural datatype of the data.
 * A reference without a value, such as an empty CSV cell or a JSON null, has no entry; an empty array means the same.
 * The records are given as a stream, see IActorResolveMappingSourceOutput.referencedValues.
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
   * The size of the raw data in bytes, if it is known.
   */
  dataSize?: number;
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
   * A stream with the referenced values of each record, also one without values, in the same order every time for the
   * same data and iterator, as the position of a record identifies it (see the README of this bus).
   */
  referencedValues: AsyncIterator<MappingReferencedValues>;
  /**
   * An estimate of the number of records, if the actor can make one without reading all data.
   */
  estimatedRecordCount?: number;
}

export type IActorResolveMappingSourceArgs<TS = undefined> = IActorArgs<
IActionResolveMappingSource,
IActorTest,
IActorResolveMappingSourceOutput,
TS
>;

/**
 * The mediator of this bus, typed by its actors, so that the media type of a mediated actor is known.
 */
export type MediatorResolveMappingSource = Mediator<
ActorResolveMappingSource,
IActionResolveMappingSource,
IActorTest,
IActorResolveMappingSourceOutput
>;
