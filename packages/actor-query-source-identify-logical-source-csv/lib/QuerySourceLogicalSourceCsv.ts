import type {
  ILogicalSourceMediators,
  ILogicalSourceRecords,
  ILogicalSourceRecordsRequest,
  MappingReferencedValues,
} from '@comunica/actor-abstract-logical-source';
import { QuerySourceLogicalSource } from '@comunica/actor-abstract-logical-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { ComunicaDataFactory, QueryResultCardinality } from '@comunica/types';
import type { AsyncIterator } from 'asynciterator';
import { wrap } from 'asynciterator';
import { parse } from 'csv-parse';
import { pipeline } from 'readable-stream';

/**
 * A logical source of CSV data, where each row is a record, and a reference is a column name.
 */
export class QuerySourceLogicalSourceCsv extends QuerySourceLogicalSource {
  /**
   * @param referenceValue The URL or path of the data.
   * @param mediators The mediators to read and filter the data with.
   * @param estimatedBytesPerRecord The assumed average size of a row in bytes, to estimate the number of rows with.
   */
  public constructor(
    referenceValue: string,
    mediators: ILogicalSourceMediators,
    public readonly estimatedBytesPerRecord: number,
  ) {
    super(referenceValue, mediators);
  }

  public async readRecords(
    { data, dataSize, references, context }: ILogicalSourceRecordsRequest,
  ): Promise<ILogicalSourceRecords> {
    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);

    // Check the references against the header row, and select the columns to parse
    function columns(header: string[]): (string | false)[] {
      const unknownReference = references.find(reference => !header.includes(reference));
      if (unknownReference !== undefined) {
        throw new Error(`The CSV data has no column '${unknownReference}', only '${header.join(`', '`)}'`);
      }
      // The parser does not keep the cells of columns that are not referenced
      return header.map(column => references.includes(column) && column);
    }

    // Parse the data as a stream of rows.
    // Closing the rows also closes the data, and an error of the data is emitted by the rows.
    const parser = pipeline(data, parse({ columns, bom: true, skipEmptyLines: true }), () => {
      // Errors are emitted by the parser
    });
    const rows: AsyncIterator<Record<string, string>> = wrap(parser, { autoStart: false });
    return {
      referencedValues: rows
        .map(row => QuerySourceLogicalSourceCsv.getReferencedValues(row, references, dataFactory)),
      recordCount: this.estimateRecordCount(dataSize),
    };
  }

  /**
   * Estimate the number of records from the size of the data, which is enough to order the sources of a join by size.
   * @param dataSize The size of the data in bytes, if known.
   * @return An exact zero for data without bytes, an estimate otherwise, or undefined for an unknown size.
   */
  public estimateRecordCount(dataSize?: number): QueryResultCardinality | undefined {
    if (dataSize === 0) {
      return { type: 'exact', value: 0 };
    }
    if (dataSize !== undefined) {
      return { type: 'estimate', value: Math.ceil(dataSize / this.estimatedBytesPerRecord) };
    }
  }

  /**
   * Select the referenced columns of a row, where an empty cell counts as no value.
   * @param row The cells of a row by column name.
   * @param references The column names to select.
   * @param dataFactory The factory to create literals with.
   * @return The referenced values of the row.
   */
  public static getReferencedValues(
    row: Record<string, string>,
    references: string[],
    dataFactory: ComunicaDataFactory,
  ): MappingReferencedValues {
    const referencedValues: MappingReferencedValues = {};
    for (const reference of references) {
      if (row[reference]) {
        referencedValues[reference] = [ dataFactory.literal(row[reference]) ];
      }
    }
    return referencedValues;
  }
}
