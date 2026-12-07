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
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import type { IBindingsStreamWithMetadata, MappingSource, MappingSourceReference } from '@comunica/utils-mapping';
import { QuerySourceBindingsOnly, TypesMapping, wrapPromisedBindingsStream } from '@comunica/utils-mapping';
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
    const { iterator, references, recordVariable } = <MappingSource> operation;
    // The data is fetched right away, as the metadata of the bindings is asked for before they are read
    return wrapPromisedBindingsStream(
      this.readBindings(references, iterator, recordVariable, context),
      QuerySourceLogicalSource.getVariables(references, recordVariable),
    );
  }

  public toString(): string {
    return `QuerySourceLogicalSource(${this.referenceValue})`;
  }

  /**
   * Fetch the data, and bind the referenced values that the actor of the reference formulation selects in its records.
   * @param references The references to evaluate on each record, and the variables to bind their values to.
   * @param iterator The expression selecting the records, if the reference formulation needs one.
   * @param recordVariable The variable to bind the position of each record to, if any.
   * @param context The query context.
   * @return The bindings, which bind every variable, as a record without a value for a reference gives none.
   */
  protected async readBindings(
    references: MappingSourceReference[],
    iterator: string | undefined,
    recordVariable: RDF.Variable | undefined,
    context: IActionContext,
  ): Promise<IBindingsStreamWithMetadata> {
    const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const bindingsFactory = await BindingsFactory.create(this.mediatorMergeBindingsContext, context, dataFactory);
    const xsdInteger = dataFactory.namedNode(XSD_INTEGER);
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
    const records = await this.referenceFormulationActor.runObservable(action, undefined);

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
        variables: QuerySourceLogicalSource.getVariables(references, recordVariable)
          .map(variable => ({ variable, canBeUndef: false })),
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
   * Get the variables that the SOURCE operation binds.
   * @param references The references and the variables to bind their values to.
   * @param recordVariable The variable to bind the position of each record to, if any.
   * @return The variables of the references, and the record variable.
   */
  public static getVariables(references: MappingSourceReference[], recordVariable?: RDF.Variable): RDF.Variable[] {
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
   *   of Definition 6 is then empty (section 2 of the algebra-equivalence.md of @comunica/actor-query-parse-rml).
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
      const values = recordValues[reference] ?? [];
      if (values.length === 0) {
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
