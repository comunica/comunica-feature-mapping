import type { IActorDereferenceOutput, MediatorDereference } from '@comunica/bus-dereference';
import type { MediatorMergeBindingsContext } from '@comunica/bus-merge-bindings-context';
import type {
  IActionResolveMappingSource,
  IActorResolveMappingSourceOutput,
  MappingReferencedValues,
} from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import type { Actor, IActorTest } from '@comunica/core';
import type {
  Bindings,
  BindingsStream,
  FragmentSelectorShape,
  IActionContext,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { QuerySourceBindingsOnly, TypesMapping, wrapPromisedBindingsStream } from '@comunica/utils-mapping';
import type {
  IBindingsStreamWithMetadata,
  MappingSource,
  MappingSourceReference,
  RmlAlgebra,
} from '@comunica/utils-mapping';
import { MetadataValidationState } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';
import { getLocalFileSize } from './getLocalFileSize';

const XSD_INTEGER = 'http://www.w3.org/2001/XMLSchema#integer';

/**
 * The actor that evaluates the iterator and references of a reference formulation.
 */
export type ReferenceFormulationActor =
  Actor<IActionResolveMappingSource, IActorTest, IActorResolveMappingSourceOutput>;

/**
 * A logical source of a mapping: non-RDF data, which only evaluates the source operator of the RML algebra.
 */
export class QuerySourceLogicalSource extends QuerySourceBindingsOnly {
  /**
   * @param referenceValue The URL or path of the data, or the URL of the SPARQL endpoint.
   * @param sourceType How the source is accessed.
   * @param referenceFormulation The IRI of the language that iterators and references are written in.
   * @param referenceFormulationActor The actor that evaluates iterators and references on the data.
   * @param mediatorDereference The mediator to fetch the data with.
   * @param mediatorMergeBindingsContext The mediator to create bindings factories with.
   */
  public constructor(
    public readonly referenceValue: string,
    public readonly sourceType: RmlAlgebra.SourceTypes,
    public readonly referenceFormulation: string,
    private readonly referenceFormulationActor: ReferenceFormulationActor,
    private readonly mediatorDereference: MediatorDereference,
    private readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext,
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
    const variables = QuerySourceLogicalSource.getVariables(mappingSource);
    // The data is fetched right away, as the metadata of the bindings is asked for before they are read
    return wrapPromisedBindingsStream(this.readBindings(mappingSource, variables, context), variables);
  }

  public toString(): string {
    return `QuerySourceLogicalSource(${this.referenceValue})`;
  }

  /**
   * Bind the referenced values that the actor of the reference formulation selects in the records of the source.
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
    // The data is only fetched for an actor that reads it, rather than querying the source
    let fetchedData: IActorDereferenceOutput['data'] | undefined;
    const action: IActionResolveMappingSource = {
      referenceFormulation: this.referenceFormulation,
      sourceType: this.sourceType,
      sourceUrl: this.referenceValue,
      fetchData: async() => {
        const { data, url, headers } = await this.mediatorDereference.mediate({ url: this.referenceValue, context });
        fetchedData = data;
        return { data, dataSize: await QuerySourceLogicalSource.getDataSize(url, headers) };
      },
      iterator,
      references: [ ...new Set(references.map(({ reference }) => reference)) ],
      context,
    };
    let records: IActorResolveMappingSourceOutput;
    try {
      // The actors on the bus have no side data
      // eslint-disable-next-line unicorn/no-useless-undefined
      records = await this.referenceFormulationActor.runObservable(action, undefined);
    } catch (error: unknown) {
      // The actor may have left the data unread
      try {
        await fetchedData?.close?.();
      } catch {
        // The error of the actor is more useful than an error of closing the data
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
        // Join actors order their inputs by cardinality.
        // It is never zero, as join actors take an input without results as proof of an empty join.
        // TODO: the zero would be valid if Comunica releases the fix.
        cardinality: {
          type: 'estimate',
          value: Math.max(1, records.estimatedRecordCount ?? Number.POSITIVE_INFINITY),
        },
        variables: variables.map(variable => ({ variable, canBeUndef: false })),
      },
    };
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
   * Get the variables that a SOURCE operation binds.
   * @param mappingSource The SOURCE operation.
   * @return The variables of its references, and its record variable.
   */
  public static getVariables(mappingSource: MappingSource): RDF.Variable[] {
    const { references, recordVariable } = mappingSource;
    return [ ...references.map(({ variable }) => variable), ...recordVariable ? [ recordVariable ] : [] ];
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
