import type { IAction, IActorArgs, IActorOutput, IActorTest, Mediate, TestResult } from '@comunica/core';
import { Actor, failTest, passTestVoid } from '@comunica/core';
import type { RmlAlgebra } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';

/**
 * A comunica actor for resolve-mapping-source events.
 *
 * Actor types:
 * * Input:  IActionResolveMappingSource:      The source of a logical source, and the references to evaluate on it.
 * * Test:   <none>: an actor passes for the reference formulations it supports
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
   * The IRIs of the reference formulations this actor supports.
   */
  public abstract readonly referenceFormulations: string[];

  public async test(action: IActionResolveMappingSource): Promise<TestResult<IActorTest, TS>> {
    if (!this.referenceFormulations.includes(action.referenceFormulation)) {
      return failTest(`${this.name} only supports the reference formulations ${this.referenceFormulations.join(', ')}`);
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
   * How the source is accessed.
   */
  sourceType: RmlAlgebra.SourceTypes;
  /**
   * The URL or path of the data, or the URL of the SPARQL endpoint.
   */
  sourceUrl: string;
  /**
   * Fetch the raw data of the source, for an actor that reads it rather than querying the source.
   * The test of an actor must not call it: the logical source tests an actor before it fetches any data.
   */
  fetchData: () => Promise<IMappingSourceData>;
  /**
   * The expression selecting the records of the data, if the reference formulation needs one.
   * @example `$.people[*]` for JSONPath, none for CSV, where every row is a record, or a SELECT query for SPARQL.
   */
  iterator?: string;
  /**
   * The references to evaluate on each record.
   * @example `[ 'id', 'name' ]` for CSV columns, or `[ '$.id', '$.address.city' ]` for JSONPath.
   */
  references: string[];
}

/**
 * The raw data of a source.
 */
export interface IMappingSourceData {
  /**
   * The raw data, such as the bytes of a CSV file.
   */
  data: NodeJS.ReadableStream;
  /**
   * The size of the raw data in bytes, if it is known.
   */
  dataSize?: number;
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

export type MediatorResolveMappingSource = Mediate<
IActionResolveMappingSource,
IActorResolveMappingSourceOutput
>;
