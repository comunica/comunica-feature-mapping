import type { MediatorDereference } from '@comunica/bus-dereference';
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
  IQuerySource,
  MetadataBindings,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import type { MappingSource, MappingSourceReference } from '@comunica/utils-mapping';
import { TypesMapping } from '@comunica/utils-mapping';
import { MetadataValidationState } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';
import type { AsyncIterator } from 'asynciterator';
import { TransformIterator } from 'asynciterator';
import { getLocalFileSize } from './getLocalFileSize';

/**
 * The actor that evaluates the iterator and references of a reference formulation.
 */
export type ReferenceFormulationActor =
  Actor<IActionResolveMappingSource, IActorTest, IActorResolveMappingSourceOutput>;

/**
 * A logical source of a mapping: non-RDF data, which only evaluates the source operator of the RML algebra.
 */
export class QuerySourceLogicalSource implements IQuerySource {
  /**
   * @param referenceValue The URL or path of the data.
   * @param referenceFormulation The IRI of the language that iterators and references are written in.
   * @param referenceFormulationActor The actor that evaluates iterators and references on the data.
   * @param mediatorDereference The mediator to fetch the data with.
   * @param mediatorMergeBindingsContext The mediator to create bindings factories with.
   */
  public constructor(
    public readonly referenceValue: string,
    public readonly referenceFormulation: string,
    private readonly referenceFormulationActor: ReferenceFormulationActor,
    private readonly mediatorDereference: MediatorDereference,
    private readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext,
  ) {}

  public async getFilterFactor(): Promise<number> {
    return 0;
  }

  public async getSelectorShape(): Promise<FragmentSelectorShape> {
    // Selector shapes are typed for the operations of SPARQL, but they match any operation type
    return { type: 'operation', operation: { operationType: 'type', type: <any> TypesMapping.MAPPING_SOURCE }};
  }

  public queryBindings(operation: Algebra.Operation, context: IActionContext): BindingsStream {
    const { iterator, references } = <MappingSource> operation;
    // The data is fetched right away, as the metadata of the bindings is asked for before they are read
    const records = this.readRecords(references, iterator, context);
    const bindingsStream: BindingsStream = new TransformIterator(async() => {
      const bindingsFactory = await BindingsFactory.create(
        this.mediatorMergeBindingsContext,
        context,
        context.getSafe(KeysInitQuery.dataFactory),
      );
      const { referencedValues } = await records;
      return referencedValues.transform<Bindings>({
        autoStart: false,
        transform(recordValues, done, push) {
          const recordBindings = QuerySourceLogicalSource.getRecordBindings(recordValues, references, bindingsFactory);
          for (const bindings of recordBindings) {
            push(bindings);
          }
          done();
        },
      });
    }, { autoStart: false });

    // Data that can not be read fails the bindings, which are still read after their metadata
    const setMetadata = (estimatedRecordCount?: number): void => bindingsStream
      .setProperty('metadata', QuerySourceLogicalSource.getMetadata(references, estimatedRecordCount));
    records.then(({ estimatedRecordCount }) => setMetadata(estimatedRecordCount), () => setMetadata());
    return bindingsStream;
  }

  public queryQuads(): AsyncIterator<RDF.Quad> {
    throw new Error(`${this.toString()} does not support construct operations`);
  }

  public queryBoolean(): Promise<boolean> {
    throw new Error(`${this.toString()} does not support ask operations`);
  }

  public queryVoid(): Promise<void> {
    throw new Error(`${this.toString()} does not support update operations`);
  }

  public toString(): string {
    return `QuerySourceLogicalSource(${this.referenceValue})`;
  }

  /**
   * Fetch the data, and let the actor of the reference formulation select the referenced values of its records.
   * @param references The references to evaluate on each record.
   * @param iterator The expression selecting the records, if the reference formulation needs one.
   * @param context The query context.
   * @return The referenced values of each record, and an estimate of the number of records.
   */
  protected async readRecords(
    references: MappingSourceReference[],
    iterator: string | undefined,
    context: IActionContext,
  ): Promise<IActorResolveMappingSourceOutput> {
    const { data, url, headers } = await this.mediatorDereference.mediate({ url: this.referenceValue, context });
    const action: IActionResolveMappingSource = {
      referenceFormulation: this.referenceFormulation,
      data,
      dataSize: await QuerySourceLogicalSource.getDataSize(url, headers),
      iterator,
      references: [ ...new Set(references.map(({ reference }) => reference)) ],
      context,
    };
    // The actors on the bus have no side data
    // eslint-disable-next-line unicorn/no-useless-undefined
    return this.referenceFormulationActor.runObservable(action, undefined);
  }

  /**
   * Create the metadata of the bindings of a mapping source operation.
   * @param references The references and the variables that their values are bound to.
   * @param estimatedRecordCount An estimate of the number of records, if there is one.
   * @return The metadata, in which every variable can be unbound, as a record may lack any referenced value.
   */
  public static getMetadata(references: MappingSourceReference[], estimatedRecordCount?: number): MetadataBindings {
    return {
      state: new MetadataValidationState(),
      // Join actors order their inputs by cardinality.
      // It is never zero, as join actors take an input without results as proof of an empty join.
      // TODO: the zero would be valid if Comunica releases the fix.
      cardinality: {
        type: 'estimate',
        value: estimatedRecordCount === undefined ? Number.POSITIVE_INFINITY : Math.max(1, estimatedRecordCount),
      },
      variables: references.map(({ variable }) => ({ variable, canBeUndef: true })),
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
