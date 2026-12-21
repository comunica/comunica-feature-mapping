import type { MediatorDereference } from '@comunica/bus-dereference';
import type { MediatorMergeBindingsContext } from '@comunica/bus-merge-bindings-context';
import type {
  IMappingSourceRecords,
  IMappingSourceResolver,
  MappingReferencedValues,
} from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type {
  Bindings,
  BindingsStream,
  FragmentSelectorShape,
  IActionContext,
  QueryResultCardinality,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import type { IBindingsStreamWithMetadata, MappingSource, MappingSourceReference } from '@comunica/utils-mapping';
import {
  getMappingSourceVariables,
  QuerySourceBindingsOnly,
  TypesMapping,
  wrapPromisedBindingsStream,
} from '@comunica/utils-mapping';
import { MetadataValidationState } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';
import { getLocalFileSize } from './getLocalFileSize';
import type { ISharedScanReader } from './SharedScan';
import { SharedScanBindings, SharedScans } from './SharedScan';

const XSD_INTEGER = 'http://www.w3.org/2001/XMLSchema#integer';

/**
 * A logical source of a mapping: non-RDF data, which only evaluates the source operator of the RML algebra.
 */
export class QuerySourceLogicalSource extends QuerySourceBindingsOnly {
  /**
   * @param referenceValue The URL or path of the data.
   * @param mappingSourceResolver The resolver that evaluates iterators and references on the data.
   * @param mediatorDereference The mediator to fetch the data with.
   * @param mediatorMergeBindingsContext The mediator to create bindings factories with.
   */
  public constructor(
    public readonly referenceValue: string,
    private readonly mappingSourceResolver: IMappingSourceResolver,
    private readonly mediatorDereference: MediatorDereference,
    private readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext,
    private readonly sharedScans: SharedScans = new SharedScans(),
  ) {
    super();
  }

  public async getFilterFactor(): Promise<number> {
    return 0;
  }

  public async getSelectorShape(): Promise<FragmentSelectorShape> {
    // Selector shapes are typed for the operations of SPARQL, but they match any operation type
    const operationType: string = TypesMapping.MAPPING_SOURCE;
    return { type: 'operation', operation: { operationType: 'type', type: <Algebra.Types> operationType }};
  }

  public queryBindings(operation: Algebra.Operation, context: IActionContext): BindingsStream {
    const mappingSource = <MappingSource> operation;
    const variables = getMappingSourceVariables(mappingSource);
    if (this.mappingSourceResolver.openRecords) {
      return wrapPromisedBindingsStream(this.readSharedBindings(mappingSource, variables, context), variables);
    }
    // The data is fetched right away, as the metadata of the bindings is asked for before they are read
    return wrapPromisedBindingsStream(this.readBindings(mappingSource, variables, context), variables);
  }

  public toString(): string {
    return `QuerySourceLogicalSource(${this.referenceValue})`;
  }

  /**
   * PROTOTYPE: bind the referenced values over the scan that the operations of the query share.
   */
  protected async readSharedBindings(
    mappingSource: MappingSource,
    variables: RDF.Variable[],
    context: IActionContext,
  ): Promise<IBindingsStreamWithMetadata> {
    const { iterator, references, recordVariable } = mappingSource;
    const distinctReferences = [ ...new Set(references.map(({ reference }) => reference)) ];
    const reader: ISharedScanReader = { wake: () => {
      // Its bindings wake once they are created
    } };
    // This happens before anything asynchronous, so all operations that are evaluated at once join the same scan
    const scan = this.sharedScans.join(
      context.get(KeysInitQuery.queryExecutionScope),
      mappingSource,
      reader,
      distinctReferences,
      async() => {
        const { data, url, headers } = await this.mediatorDereference.mediate({ url: this.referenceValue, context });
        try {
          const dataSize = await QuerySourceLogicalSource.getDataSize(url, headers);
          return await this.mappingSourceResolver.openRecords!({ data, dataSize, iterator, context });
        } catch (error: unknown) {
          // The resolver may have left the data unread
          (<{ destroy?: () => void }> data).destroy?.();
          throw error;
        }
      },
    );
    try {
      const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
      const bindingsFactory = await BindingsFactory.create(this.mediatorMergeBindingsContext, context, dataFactory);
      const xsdInteger = dataFactory.namedNode(XSD_INTEGER);
      const opened = await scan.opened;
      const { evaluate, finish } = opened.createEvaluator(distinctReferences);
      return {
        bindingsStream: new SharedScanBindings(scan, reader, opened, evaluate, finish, (values, position) =>
          QuerySourceLogicalSource.getRecordBindings(
            values,
            references,
            bindingsFactory,
            recordVariable ? [[ recordVariable, dataFactory.literal(String(position), xsdInteger) ]] : [],
          )),
        metadata: {
          state: new MetadataValidationState(),
          cardinality: QuerySourceLogicalSource.getCardinality(opened.recordCount),
          variables: variables.map(variable => ({ variable, canBeUndef: false })),
        },
      };
    } catch (error: unknown) {
      scan.leave(reader);
      throw error;
    }
  }

  /**
   * Fetch the data, and bind the referenced values that the resolver of the reference formulation selects in its
   * records.
   * @param mappingSource The SOURCE operation, with its iterator, references and record variable.
   * @param variables The variables that the operation binds.
   * @param context The query context.
   * @return The bindings, which bind every variable, as a record without a value for a reference gives none.
   */
  protected async readBindings(
    mappingSource: MappingSource,
    variables: RDF.Variable[],
    context: IActionContext,
  ): Promise<IBindingsStreamWithMetadata> {
    const { iterator, references, recordVariable } = mappingSource;
    const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const bindingsFactory = await BindingsFactory.create(this.mediatorMergeBindingsContext, context, dataFactory);
    const xsdInteger = dataFactory.namedNode(XSD_INTEGER);
    const { data, url, headers } = await this.mediatorDereference.mediate({ url: this.referenceValue, context });
    let records: IMappingSourceRecords;
    try {
      records = await this.mappingSourceResolver.resolveRecords({
        data,
        dataSize: await QuerySourceLogicalSource.getDataSize(url, headers),
        iterator,
        references: [ ...new Set(references.map(({ reference }) => reference)) ],
        context,
      });
    } catch (error: unknown) {
      // The resolver may have left the data unread
      try {
        await data.close?.();
      } catch {
        // The error of the resolver is more useful than an error of closing the data
      }
      throw error;
    }

    let recordPosition = 0;
    return {
      bindingsStream: records.referencedValues.transform<Bindings>({
        autoStart: false,
        transform(recordValues, done, push) {
          const recordEntries: [RDF.Variable, RDF.Term][] = recordVariable ?
              [[ recordVariable, dataFactory.literal(String(recordPosition), xsdInteger) ]] :
              [];
          recordPosition++;
          const recordBindings = QuerySourceLogicalSource
            .getRecordBindings(recordValues, references, bindingsFactory, recordEntries);
          for (const bindings of recordBindings) {
            push(bindings);
          }
          done();
        },
      }),
      metadata: {
        state: new MetadataValidationState(),
        cardinality: QuerySourceLogicalSource.getCardinality(records.recordCount),
        variables: variables.map(variable => ({ variable, canBeUndef: false })),
      },
    };
  }

  /**
   * Determine the cardinality of the bindings from the number of records, by which join actors order their inputs.
   * @param recordCount The number of records, if known or estimated.
   * @return An exact zero for certainly no records, and otherwise an estimate above zero, as a record can give zero or
   *   several bindings, and join actors take a zero of any type as proof of an empty join.
   */
  public static getCardinality(recordCount?: QueryResultCardinality): QueryResultCardinality {
    if (recordCount?.type === 'exact' && recordCount.value === 0) {
      return { type: 'exact', value: 0 };
    }
    return { type: 'estimate', value: Math.max(1, recordCount?.value ?? Number.POSITIVE_INFINITY) };
  }

  /**
   * Determine the size of dereferenced data, from the content length of a response or the size of a local file.
   * @param url The URL that the data was read from.
   * @param headers The response headers, if any.
   * @return The size in bytes, or undefined if it is not known.
   */
  public static async getDataSize(url: string, headers?: Headers): Promise<number | undefined> {
    const contentLength = Number.parseInt(headers?.get('content-length') ?? '', 10);
    if (!Number.isNaN(contentLength)) {
      return contentLength;
    }
    if (url.startsWith('file:')) {
      return getLocalFileSize(url);
    }
  }

  /**
   * Create the bindings of a single record, as the Cartesian product of the values of each reference,
   * as the source operator of the RML algebra does (Definition 6 of https://arxiv.org/abs/2503.10385).
   * @param recordValues The referenced values of the record.
   * @param references The references and the variables to bind their values to.
   * @param bindingsFactory The factory to create bindings with.
   * @param recordEntries The entries that every bindings object of the record has, such as its position.
   * @return One bindings object per combination of values, so none if a reference has no values, as the product X_d
   *   of Definition 6 is then empty (section 2 of the algebra-equivalence.md of @traqula/algebra-rml-alpha).
   */
  public static getRecordBindings(
    recordValues: MappingReferencedValues,
    references: MappingSourceReference[],
    bindingsFactory: BindingsFactory,
    recordEntries: [RDF.Variable, RDF.Term][],
  ): Bindings[] {
    // The entries of each bindings object are collected first, as adding to a bindings object copies it
    let entryLists: [RDF.Variable, RDF.Term][][] = [[ ...recordEntries ]];
    for (const { variable, reference } of references) {
      const values = recordValues[reference];
      if (!values?.length) {
        return [];
      }

      if (values.length === 1) {
        for (const entries of entryLists) {
          entries.push([ variable, values[0] ]);
        }
      } else {
        entryLists = entryLists.flatMap(entries => values
          .map<[RDF.Variable, RDF.Term][]>(value => [ ...entries, [ variable, value ]]));
      }
    }
    return entryLists.map(entries => bindingsFactory.bindings(entries));
  }
}
