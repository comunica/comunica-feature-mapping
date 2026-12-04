import type { MediatorDereference } from '@comunica/bus-dereference';
import type {
  ActorResolveMappingSource,
  IActionResolveMappingSource,
  MappingReferencedValues,
} from '@comunica/bus-resolve-mapping-source';
import type {
  Bindings,
  BindingsStream,
  FragmentSelectorShape,
  IActionContext,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type { BindingsFactory } from '@comunica/utils-bindings-factory';
import type { MappingSource, MappingSourceReference } from '@comunica/utils-mapping';
import { QuerySourceBindingsOnly, TypesMapping } from '@comunica/utils-mapping';
import { MetadataValidationState } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';
import { TransformIterator } from 'asynciterator';
import type { Readable } from 'readable-stream';
import { getLocalFileSize } from './getLocalFileSize';

/**
 * A logical source of a mapping: non-RDF data, which only evaluates the source operator of the RML algebra.
 * It only fetches its data when its bindings are read. Their cardinality is estimated before that,
 * from the size of the data, which is looked up once, when Comunica first asks for the selector shape of the source.
 */
export class QuerySourceLogicalSource extends QuerySourceBindingsOnly {
  /**
   * The lookup of the estimated number of records, which is done once.
   */
  private recordCountLookup: Promise<void> | undefined;
  /**
   * The estimated number of records, if the lookup gave one.
   */
  private estimatedRecordCount: number | undefined;

  /**
   * @param referenceValue The URL or path of the data.
   * @param referenceFormulation The IRI of the language that iterators and references are written in.
   * @param referenceFormulationActor The actor that evaluates iterators and references on the data.
   * @param mediatorDereference The mediator to fetch the data with.
   * @param bindingsFactory The factory to create bindings with.
   */
  public constructor(
    public readonly referenceValue: string,
    public readonly referenceFormulation: string,
    private readonly referenceFormulationActor: ActorResolveMappingSource,
    private readonly mediatorDereference: MediatorDereference,
    private readonly bindingsFactory: BindingsFactory,
  ) {
    super();
  }

  public async getFilterFactor(): Promise<number> {
    return 0;
  }

  public async getSelectorShape(context: IActionContext): Promise<FragmentSelectorShape> {
    // Comunica awaits the shape of a source before it queries the source, as it does to fetch a hypermedia source.
    // So this is where the size of the data is looked up, for the metadata that queryBindings must give at once.
    this.recordCountLookup ??= this.lookUpRecordCount(context);
    await this.recordCountLookup;
    // Selector shapes are typed for the operations of SPARQL, but they match any operation type
    const operationType: string = TypesMapping.MAPPING_SOURCE;
    return { type: 'operation', operation: { operationType: 'type', type: <Algebra.Types> operationType }};
  }

  public queryBindings(operation: Algebra.Operation, context: IActionContext): BindingsStream {
    const { iterator, references } = <MappingSource> operation;
    // The data is only fetched once the bindings are read, and data that can not be read fails them then
    const bindingsStream: BindingsStream = new TransformIterator<Bindings>(
      () => this.readBindings(references, iterator, context),
      { autoStart: false },
    );
    bindingsStream.setProperty('metadata', {
      state: new MetadataValidationState(),
      // Join actors order their inputs by cardinality.
      // It is never zero, as join actors take an input without results as proof of an empty join.
      // TODO: the zero would be valid if Comunica releases the fix.
      cardinality: { type: 'estimate', value: Math.max(1, this.estimatedRecordCount ?? Number.POSITIVE_INFINITY) },
      // Every variable can be unbound, as a record may lack any referenced value
      variables: references.map(({ variable }) => ({ variable, canBeUndef: true })),
    });
    return bindingsStream;
  }

  public toString(): string {
    return `QuerySourceLogicalSource(${this.referenceValue})`;
  }

  /**
   * Estimate the number of records from the size of the data, which is asked for without fetching the data.
   * The estimate stays unknown if the size is, or if the reference formulation can not tell from it.
   * @param context The context to ask for the size with.
   */
  protected async lookUpRecordCount(context: IActionContext): Promise<void> {
    try {
      const { data, url, headers, exists } = await this.mediatorDereference
        .mediate({ url: this.referenceValue, method: 'HEAD', context });
      // A response to HEAD has no body, while a local file is opened: it is closed unread
      (<Readable | null> data)?.destroy();
      const dataSize = exists ? await QuerySourceLogicalSource.getDataSize(url, headers) : undefined;
      if (dataSize !== undefined) {
        this.estimatedRecordCount = this.referenceFormulationActor.estimateRecordCount(dataSize);
      }
    } catch {
      // Data that can not be read has no size, and fails the bindings once they are read
    }
  }

  /**
   * Fetch the data, and bind the referenced values that the actor of the reference formulation selects in its records.
   * @param references The references to evaluate on each record, and the variables to bind their values to.
   * @param iterator The expression selecting the records, if the reference formulation needs one.
   * @param context The query context.
   * @return The bindings of the records.
   */
  protected async readBindings(
    references: MappingSourceReference[],
    iterator: string | undefined,
    context: IActionContext,
  ): Promise<AsyncIterator<Bindings>> {
    const { bindingsFactory } = this;
    const { data } = await this.mediatorDereference.mediate({ url: this.referenceValue, context });
    const action: IActionResolveMappingSource = {
      referenceFormulation: this.referenceFormulation,
      data,
      iterator,
      references: [ ...new Set(references.map(({ reference }) => reference)) ],
      context,
    };
    // The actors on the bus have no side data
    // eslint-disable-next-line unicorn/no-useless-undefined
    const records = await this.referenceFormulationActor.runObservable(action, undefined);

    return records.referencedValues.transform<Bindings>({
      autoStart: false,
      transform(recordValues, done, push) {
        const recordBindings = QuerySourceLogicalSource.getRecordBindings(recordValues, references, bindingsFactory);
        for (const bindings of recordBindings) {
          push(bindings);
        }
        done();
      },
    });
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
   * Create the bindings of a single record, as the Cartesian product of the values of each reference.
   * @param recordValues The referenced values of the record.
   * @param references The references and the variables to bind their values to.
   * @param bindingsFactory The factory to create bindings with.
   * @return One bindings object per combination of values, where a reference without values stays unbound.
   */
  public static getRecordBindings(
    recordValues: MappingReferencedValues,
    references: MappingSourceReference[],
    bindingsFactory: BindingsFactory,
  ): Bindings[] {
    // The entries of each bindings object are collected first, as adding to a bindings object copies it
    let entryLists: [RDF.Variable, RDF.Term][][] = [[]];
    for (const { variable, reference } of references) {
      const values = recordValues[reference];
      if (!values) {
        continue;
      }

      if (values.length === 1) {
        for (const entries of entryLists) {
          entries.push([ variable, values[0] ]);
        }
      } else if (values.length > 1) {
        entryLists = entryLists.flatMap(entries => values
          .map<[RDF.Variable, RDF.Term][]>(value => [ ...entries, [ variable, value ]]));
      }
    }
    return entryLists.map(entries => bindingsFactory.bindings(entries));
  }
}
