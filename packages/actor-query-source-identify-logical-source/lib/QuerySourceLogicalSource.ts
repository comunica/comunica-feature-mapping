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
  MetadataVariable,
  QueryResultCardinality,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { FlatMappingIterator } from '@comunica/utils-iterator';
import type { IBindingsStreamWithMetadata, MappingSource } from '@comunica/utils-mapping';
import {
  getMappingSourceVariables,
  QuerySourceBindingsOnly,
  TypesMapping,
  wrapPromisedBindingsStream,
} from '@comunica/utils-mapping';
import { MetadataValidationState } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';
import { getLocalFileSize } from './getLocalFileSize';
import type { SharedRecords } from './SharedRecords';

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
   * @param sharedRecords The records that the operations of a query share.
   */
  public constructor(
    public readonly referenceValue: string,
    private readonly mappingSourceResolver: IMappingSourceResolver,
    private readonly mediatorDereference: MediatorDereference,
    private readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext,
    private readonly sharedRecords: SharedRecords,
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
    // The data is fetched right away, as the metadata of the bindings is asked for before they are read
    return wrapPromisedBindingsStream(
      this.readBindings(mappingSource, variables, context),
      variables.map(({ variable }) => variable),
    );
  }

  public toString(): string {
    return `QuerySourceLogicalSource(${this.referenceValue})`;
  }

  /**
   * Bind the referenced values of the records, which the operations of a query share.
   * @param mappingSource The SOURCE operation, with its iterator, references and record variable.
   * @param variables The variables that the operation binds, and which of them a solution can leave unbound.
   * @param context The query context.
   * @return The bindings of every record that has the values the operation needs.
   */
  protected async readBindings(
    mappingSource: MappingSource,
    variables: MetadataVariable[],
    context: IActionContext,
  ): Promise<IBindingsStreamWithMetadata> {
    const { iterator, recordVariable } = mappingSource;
    const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const bindingsFactory = await BindingsFactory.create(this.mediatorMergeBindingsContext, context, dataFactory);
    const xsdInteger = dataFactory.namedNode(XSD_INTEGER);
    const records = await this.sharedRecords.getRecords(
      mappingSource,
      context,
      sharedReferences => this.readRecords(iterator, sharedReferences, context),
    );

    let recordPosition = 0;
    return {
      bindingsStream: new FlatMappingIterator<MappingReferencedValues, Bindings>(
        records.referencedValues,
        (recordValues) => {
          const recordEntries: [RDF.Variable, RDF.Term][] = recordVariable ?
              [[ recordVariable, dataFactory.literal(String(recordPosition), xsdInteger) ]] :
              [];
          recordPosition++;
          return QuerySourceLogicalSource
            .getRecordBindings(recordValues, mappingSource, bindingsFactory, recordEntries);
        },
      ),
      metadata: {
        state: new MetadataValidationState(),
        cardinality: QuerySourceLogicalSource.getCardinality(records.recordCount),
        variables,
      },
    };
  }

  /**
   * Fetch the data, and have the resolver of the reference formulation select the referenced values of its records.
   * @param iterator The iterator that selects the records, if any.
   * @param references The references to evaluate on each record.
   * @param context The query context.
   * @return The records.
   */
  protected async readRecords(
    iterator: string | undefined,
    references: string[],
    context: IActionContext,
  ): Promise<IMappingSourceRecords> {
    const { data, url, headers } = await this.mediatorDereference.mediate({ url: this.referenceValue, context });
    try {
      const dataSize = await QuerySourceLogicalSource.getDataSize(url, headers);
      return await this.mappingSourceResolver.resolveRecords({ data, dataSize, iterator, references, context });
    } catch (error: unknown) {
      // The resolver may have left the data unread
      try {
        await data.close?.();
      } catch {
        // The error of the resolver is more useful than an error of closing the data
      }
      throw error;
    }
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
   * Create the bindings of a single record, as the Cartesian product of the values of each reference that it binds,
   * as the source operator of the RML algebra does (Definition 6 of https://arxiv.org/abs/2503.10385).
   * @param recordValues The referenced values of the record.
   * @param mappingSource The references and their groups. Without groups, a record binds an empty one.
   * @param bindingsFactory The factory to create bindings with.
   * @param recordEntries The entries that every bindings object of the record has, such as its position.
   * @return One bindings object per combination of values, so none if a reference outside groups has no values, as the
   *   product X_d of Definition 6 is then empty, or if it binds no group (section 2 of the algebra-equivalence.md of
   *   @traqula/algebra-rml-alpha).
   */
  public static getRecordBindings(
    recordValues: MappingReferencedValues,
    mappingSource: Pick<MappingSource, 'references' | 'referenceGroups'>,
    bindingsFactory: BindingsFactory,
    recordEntries: [RDF.Variable, RDF.Term][],
  ): Bindings[] {
    const { references, referenceGroups = [[]]} = mappingSource;
    const boundGroups = referenceGroups
      .filter(group => group.every(({ reference }) => recordValues[reference]?.length));
    if (boundGroups.length === 0) {
      return [];
    }

    // The entries of each bindings object are collected first, as adding to a bindings object copies it
    let entryLists: [RDF.Variable, RDF.Term][][] = [[ ...recordEntries ]];
    for (const { variable, reference } of [ ...references, ...boundGroups.flat() ]) {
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
