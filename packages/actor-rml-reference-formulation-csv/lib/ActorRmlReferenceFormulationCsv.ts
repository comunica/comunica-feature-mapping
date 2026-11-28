import type {
  IActionRmlReferenceFormulation,
  IActorRmlReferenceFormulationArgs,
  IActorRmlReferenceFormulationOutput,
  RmlReferencedValues,
} from '@comunica/bus-rml-reference-formulation';
import { ActorRmlReferenceFormulation, RML_REFERENCE_FORMULATION_CSV } from '@comunica/bus-rml-reference-formulation';
import { KeysInitQuery } from '@comunica/context-entries';
import type { IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoid } from '@comunica/core';
import type { ComunicaDataFactory } from '@comunica/types';
import type { AsyncIterator } from 'asynciterator';
import { wrap } from 'asynciterator';
import { parse } from 'csv-parse';
import { pipeline } from 'readable-stream';

/**
 * A comunica CSV RML Reference Formulation Actor.
 * Each row is a record, and a reference is a column name.
 */
export class ActorRmlReferenceFormulationCsv extends ActorRmlReferenceFormulation {
  public readonly estimatedBytesPerRecord: number;

  public constructor(args: IActorRmlReferenceFormulationCsvArgs) {
    super(args);
    this.estimatedBytesPerRecord = args.estimatedBytesPerRecord;
  }

  public async test(action: IActionRmlReferenceFormulation): Promise<TestResult<IActorTest>> {
    if (action.referenceFormulation !== RML_REFERENCE_FORMULATION_CSV) {
      return failTest(`${this.name} only supports the reference formulation ${RML_REFERENCE_FORMULATION_CSV}`);
    }
    return passTestVoid();
  }

  public async run(action: IActionRmlReferenceFormulation): Promise<IActorRmlReferenceFormulationOutput> {
    const { data, dataSize, references } = action;
    const dataFactory: ComunicaDataFactory = action.context.getSafe(KeysInitQuery.dataFactory);
    // Check the references against the header row, and select the columns to parse
    const columns = (header: string[]): (string | false)[] => {
      const unknownReference = references.find(reference => !header.includes(reference));
      if (unknownReference !== undefined) {
        throw new Error(`The CSV data has no column '${unknownReference}', only '${header.join(`', '`)}'`);
      }
      // The parser does not keep the cells of columns that are not referenced
      return header.map(column => references.includes(column) && column);
    };
    // Parse the data as a stream of rows.
    // Closing the rows also closes the data, and an error of the data is emitted by the rows.
    const parser = pipeline(data, parse({ columns, bom: true, skipEmptyLines: true }), () => {
      // Errors are emitted by the parser
    });
    const rows: AsyncIterator<Record<string, string>> = wrap(parser, { autoStart: false });
    return {
      referencedValues: rows
        .map(row => ActorRmlReferenceFormulationCsv.getReferencedValues(row, references, dataFactory)),
      // A rough estimate is enough to order the sources of a join by size.
      // It is never zero, as join actors take a source without records as proof of an empty join.
      estimatedRecordCount: dataSize === undefined ?
        undefined :
        Math.max(1, Math.ceil(dataSize / this.estimatedBytesPerRecord)),
    };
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
  ): RmlReferencedValues {
    const referencedValues: RmlReferencedValues = {};
    for (const reference of references) {
      if (row[reference]) {
        referencedValues[reference] = [ dataFactory.literal(row[reference]) ];
      }
    }
    return referencedValues;
  }
}

export interface IActorRmlReferenceFormulationCsvArgs extends IActorRmlReferenceFormulationArgs {
  /**
   * The assumed average size of a CSV record in bytes, to estimate the number of records from the size of the data.
   * @default {100}
   */
  estimatedBytesPerRecord: number;
}
