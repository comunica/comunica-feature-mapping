import type { MediatorDereference } from '@comunica/bus-dereference';
import type { MediatorMergeBindingsContext } from '@comunica/bus-merge-bindings-context';
import type { IActorQueryOperationTypedMediatedArgs } from '@comunica/bus-query-operation';
import { ActorQueryOperationTypedMediated } from '@comunica/bus-query-operation';
import type {
  IActionRmlReferenceFormulation,
  IActorRmlReferenceFormulationOutput,
  MediatorRmlReferenceFormulation,
  RmlReferencedValues,
} from '@comunica/bus-rml-reference-formulation';
import { KeysInitQuery } from '@comunica/context-entries';
import type { Actor, IActorTest, TestResult } from '@comunica/core';
import { failTest, passTestVoidWithSideData } from '@comunica/core';
import type {
  Bindings,
  BindingsStream,
  ComunicaDataFactory,
  IActionContext,
  IQueryOperationResult,
  MetadataBindings,
} from '@comunica/types';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { MetadataValidationState } from '@comunica/utils-metadata';
import type { RmlLogicalSource, RmlLogicalSourceReference } from '@comunica/utils-rml';
import { TypesRml } from '@comunica/utils-rml';
import type * as RDF from '@rdfjs/types';
import { Readable } from 'readable-stream';
import { getLocalFileSize } from './getLocalFileSize';

/**
 * A comunica RML Logical Source Query Operation Actor.
 * It evaluates the source operator of the RML algebra.
 */
export class ActorQueryOperationRmlLogicalSource
  extends ActorQueryOperationTypedMediated<RmlLogicalSource, IActorQueryOperationRmlLogicalSourceSideData> {
  public readonly mediatorDereference: MediatorDereference;
  public readonly mediatorRmlReferenceFormulation: MediatorRmlReferenceFormulation;
  public readonly mediatorMergeBindingsContext: MediatorMergeBindingsContext;

  public constructor(args: IActorQueryOperationRmlLogicalSourceArgs) {
    super(args, TypesRml.RML_LOGICAL_SOURCE);
    this.mediatorDereference = args.mediatorDereference;
    this.mediatorRmlReferenceFormulation = args.mediatorRmlReferenceFormulation;
    this.mediatorMergeBindingsContext = args.mediatorMergeBindingsContext;
  }

  public async testOperation(operation: RmlLogicalSource, context: IActionContext):
  Promise<TestResult<IActorTest, IActorQueryOperationRmlLogicalSourceSideData>> {
    // Find the actor of the reference formulation before the data is fetched, so that an unsupported one fails first.
    // The data is not known yet, and an actor on the bus only tests the reference formulation and iterator.
    const referenceFormulationActor = await this.mediatorRmlReferenceFormulation.mediateActor({
      referenceFormulation: operation.referenceFormulation,
      data: Readable.from([]),
      iterator: operation.iterator,
      references: [],
      context,
    });
    if (referenceFormulationActor.isFailed()) {
      return failTest(referenceFormulationActor.getFailMessage());
    }
    return passTestVoidWithSideData({ referenceFormulationActor: referenceFormulationActor.get() });
  }

  public async runOperation(
    operation: RmlLogicalSource,
    context: IActionContext,
    { referenceFormulationActor }: IActorQueryOperationRmlLogicalSourceSideData,
  ): Promise<IQueryOperationResult> {
    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const bindingsFactory = await BindingsFactory.create(this.mediatorMergeBindingsContext, context, dataFactory);

    // Fetch the raw data of the source
    const { data, url, headers } = await this.mediatorDereference.mediate({ url: operation.sourceUrl, context });
    // Let the actor of the reference formulation that the test chose split the data in records,
    // and evaluate the references on each
    const action: IActionRmlReferenceFormulation = {
      referenceFormulation: operation.referenceFormulation,
      data,
      dataSize: await ActorQueryOperationRmlLogicalSource.getDataSize(url, headers),
      iterator: operation.iterator,
      references: [ ...new Set(operation.references.map(({ reference }) => reference)) ],
      context,
    };
    // The actors on the bus have no side data
    // eslint-disable-next-line unicorn/no-useless-undefined
    const { referencedValues, estimatedRecordCount } = await referenceFormulationActor.runObservable(action, undefined);

    // Bind the referenced values of each record to the variables of the references
    const bindingsStream: BindingsStream = referencedValues.transform<Bindings>({
      autoStart: false,
      transform(recordValues, done, push) {
        for (const bindings of ActorQueryOperationRmlLogicalSource
          .getRecordBindings(recordValues, operation.references, bindingsFactory)) {
          push(bindings);
        }
        done();
      },
    });

    const metadata = async(): Promise<MetadataBindings> => ({
      state: new MetadataValidationState(),
      // Join actors order their inputs by cardinality.
      // It is never zero, as join actors take an input without results as proof of an empty join.
      // TODO: the zero would be valid if Comunica releases the fix.
      cardinality: {
        type: 'estimate',
        value: estimatedRecordCount === undefined ? Number.POSITIVE_INFINITY : Math.max(1, estimatedRecordCount),
      },
      variables: operation.references.map(({ variable }) => ({ variable, canBeUndef: true })),
    });
    return { type: 'bindings', bindingsStream, metadata };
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
    recordValues: RmlReferencedValues,
    references: RmlLogicalSourceReference[],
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

/**
 * What the test of the logical source passes on to its run.
 */
export interface IActorQueryOperationRmlLogicalSourceSideData {
  /**
   * The actor that the mediator of the reference formulations chose for the reference formulation of the operation.
   */
  referenceFormulationActor: Actor<IActionRmlReferenceFormulation, IActorTest, IActorRmlReferenceFormulationOutput>;
}

export interface IActorQueryOperationRmlLogicalSourceArgs
  extends IActorQueryOperationTypedMediatedArgs<IActorQueryOperationRmlLogicalSourceSideData> {
  /**
   * The mediator to fetch the data of a logical source with.
   */
  mediatorDereference: MediatorDereference;
  /**
   * The mediator to evaluate the iterator and references of a logical source with.
   */
  mediatorRmlReferenceFormulation: MediatorRmlReferenceFormulation;
  /**
   * A mediator for creating binding context merge handlers
   */
  mediatorMergeBindingsContext: MediatorMergeBindingsContext;
}
