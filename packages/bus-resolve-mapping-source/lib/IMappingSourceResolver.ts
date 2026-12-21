import type { IActionContext, QueryResultCardinality } from '@comunica/types';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';

/**
 * The resolver of one reference formulation: it knows what a reference can give, and evaluates references on data.
 * Both are in one object, so that what it declares about a reference cannot drift from the values it gives.
 */
export interface IMappingSourceResolver {
  /**
   * Get what the reference formulation declares about the values of a reference in any record of any data, without
   * reading data.
   * @param reference An expression of the reference formulation that selects values within a record.
   * @return The facts it declares about every value of the reference.
   */
  getReferenceFacts: (reference: string) => IMappingReferenceFacts;
  /**
   * Split data into records, and evaluate references on each record.
   * @param mappingSourceData The data of a logical source, and the iterator and references to evaluate on it.
   * @return The referenced values of each record in the data.
   */
  resolveRecords: (mappingSourceData: IMappingSourceData) => Promise<IMappingSourceRecords>;
  /**
   * PROTOTYPE: split data into records that several operations read, each with references of its own.
   */
  openRecords?: (data: Omit<IMappingSourceData, 'references'>) => Promise<IMappingSourceRecordReader>;
}

/**
 * PROTOTYPE: the data of a logical source, of which the records are read once, and references evaluated on them often.
 */
export interface IMappingSourceRecordReader {
  recordCount?: QueryResultCardinality;
  /**
   * Start reading the records, which must keep the values of at least the given references.
   */
  start: (references: string[]) => AsyncIterator<unknown>;
  /**
   * Close the data without reading it.
   */
  close: () => void;
  /**
   * Create the function that evaluates references on a record, and the one to call when there are no more records.
   */
  createEvaluator: (references: string[]) =>
  { evaluate: (record: unknown) => MappingReferencedValues; finish: () => void };
}

/**
 * What a reference formulation declares about the values of a reference, whatever the data.
 * Each fact allows a simplification of the operations over the reference, so leaving a fact out only costs that one.
 */
export interface IMappingReferenceFacts {
  /**
   * If a record has at most one value for the reference.
   * @example true for a CSV column; JSONPath leaves it out, as `$.tags[*]` selects several.
   */
  readonly isSingleValued?: boolean;
  /**
   * The IRIs of the natural datatypes of the values of the reference: every value is a literal of one of them.
   * @example `[ xsd:string ]` for a CSV column, `[ xsd:string, xsd:boolean, xsd:integer, xsd:double ]` for JSONPath.
   */
  readonly naturalDatatypes?: readonly string[];
}

/**
 * The values of a single record: for each reference, the values it selects in the record,
 * as literals with the natural datatype of the data.
 * A reference without a value, such as an empty CSV cell or a JSON null, has no entry; an empty array means the same.
 * The records are given as a stream, see IMappingSourceRecords.referencedValues.
 * @example `{ name: [ "Alice" ], '$.tags[*]': [ "a", "b" ] }`
 */
export type MappingReferencedValues = Record<string, RDF.Literal[]>;

/**
 * The data of a logical source, and the iterator and references to evaluate on it.
 */
export interface IMappingSourceData {
  /**
   * The raw data of the logical source, such as the bytes of a CSV file.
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
  /**
   * The context of the query that reads the data, with the data factory to create literals with.
   */
  context: IActionContext;
}

/**
 * The records of the data of a logical source, with the referenced values of each.
 */
export interface IMappingSourceRecords {
  /**
   * A stream with the referenced values of each record, also one without values, in the same order every time for the
   * same data and iterator, as the position of a record identifies it (see the README of this bus).
   */
  referencedValues: AsyncIterator<MappingReferencedValues>;
  /**
   * The number of records, if the resolver can determine or estimate it without reading all data.
   */
  recordCount?: QueryResultCardinality;
}
