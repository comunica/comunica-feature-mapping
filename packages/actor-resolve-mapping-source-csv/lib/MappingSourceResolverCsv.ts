import type {
  IMappingReferenceFacts,
  IMappingSourceData,
  IMappingSourceRecordReader,
  IMappingSourceRecords,
  IMappingSourceResolver,
  MappingReferencedValues,
} from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { ComunicaDataFactory, QueryResultCardinality } from '@comunica/types';
import type { AsyncIterator } from 'asynciterator';
import { wrap } from 'asynciterator';
import { parse } from 'csv-parse';
import { pipeline } from 'readable-stream';

const XSD_STRING = 'http://www.w3.org/2001/XMLSchema#string';

/**
 * The resolver of the CSV reference formulation.
 * Each row is a record, and a reference is a column name.
 */
export class MappingSourceResolverCsv implements IMappingSourceResolver {
  /**
   * What the resolver declares about every column: a row has one cell per column, which {@link getReferencedValues}
   * gives as an xsd:string literal.
   */
  public readonly COLUMN_FACTS: IMappingReferenceFacts = { isSingleValued: true, naturalDatatypes: [ XSD_STRING ]};

  /**
   * @param estimatedBytesPerRecord The assumed average size of a CSV record in bytes.
   */
  public constructor(public readonly estimatedBytesPerRecord: number) {}

  public getReferenceFacts(_reference: string): IMappingReferenceFacts {
    return this.COLUMN_FACTS;
  }

  public async resolveRecords(mappingSourceData: IMappingSourceData): Promise<IMappingSourceRecords> {
    const { data, dataSize, references, context } = mappingSourceData;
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
        .map(row => MappingSourceResolverCsv.getReferencedValues(row, references, dataFactory)),
      recordCount: this.estimateRecordCount(dataSize),
    };
  }

  public async openRecords(
    { data, dataSize, context }: Omit<IMappingSourceData, 'references'>,
  ): Promise<IMappingSourceRecordReader> {
    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);
    let header: string[] | undefined;
    return {
      recordCount: this.estimateRecordCount(dataSize),
      start(references) {
        const parser = pipeline(data, parse({
          columns: (columns: string[]) => {
            header = columns;
            return columns.map(column => references.includes(column) && column);
          },
          bom: true,
          skipEmptyLines: true,
        }), () => {
          // Errors are emitted by the parser
        });
        return wrap(parser, { autoStart: false });
      },
      close: () => (<{ destroy?: () => void }> data).destroy?.(),
      createEvaluator(references) {
        // Only the operation that names an unknown column fails, and not the ones it shares the records with
        let checked = false;
        const check = (): void => {
          const unknownReference = header && references.find(reference => !header!.includes(reference));
          if (unknownReference !== undefined) {
            throw new Error(`The CSV data has no column '${unknownReference}', only '${header!.join(`', '`)}'`);
          }
          checked = true;
        };
        return {
          evaluate(record) {
            if (!checked) {
              check();
            }
            return MappingSourceResolverCsv
              .getReferencedValues(<Record<string, string>> record, references, dataFactory);
          },
          finish: check,
        };
      },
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
   * @return The referenced values of the row: at most one xsd:string literal per column, as
   *   {@link getReferenceFacts} declares.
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
