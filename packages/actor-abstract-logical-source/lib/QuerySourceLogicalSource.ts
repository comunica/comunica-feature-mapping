import type { MediatorDereference } from '@comunica/bus-dereference';
import type { MediatorExpressionEvaluatorFactory } from '@comunica/bus-expression-evaluator-factory';
import type { MediatorMergeBindingsContext } from '@comunica/bus-merge-bindings-context';
import { KeysInitQuery } from '@comunica/context-entries';
import type {
  Bindings,
  BindingsStream,
  FragmentSelectorShape,
  IActionContext,
  QueryResultCardinality,
} from '@comunica/types';
import { Algebra } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { isExpressionError } from '@comunica/utils-expression-evaluator';
import type { IBindingsStreamWithMetadata, MappingSource, MappingSourceReference } from '@comunica/utils-mapping';
import {
  conjunctionOf,
  createConjunctiveFilter,
  getMappingSourceVariables,
  isMappingSource,
  MAPPING_FUNCTION_SIGNATURES,
  MappingAlgebraFactory,
  QuerySourceBindingsOnly,
  splitConjunction,
  toSparqlWithMappingSources,
  TypesMapping,
  wrapPromisedBindingsStream,
} from '@comunica/utils-mapping';
import { MetadataValidationState } from '@comunica/utils-metadata';
import type * as RDF from '@rdfjs/types';
import type { Algebra as TraqulaAlgebra } from '@traqula/algebra-transformations-1-2';
import type { AsyncIterator } from 'asynciterator';
import { getLocalFileSize } from './getLocalFileSize';

const XSD_INTEGER = 'http://www.w3.org/2001/XMLSchema#integer';
const AF = new MappingAlgebraFactory();
const MAPPING_SOURCE: string = TypesMapping.MAPPING_SOURCE;

/**
 * SOURCE operations under any number of filters, with any expressions, as the source evaluates what it can not push
 * down itself. Selector shapes are typed for the operations of SPARQL, but they match any operation type.
 */
const SELECTOR_SHAPE: FragmentSelectorShape = {
  type: 'disjunction',
  children: [
    { type: 'operation', operation: { operationType: 'type', type: <Algebra.Types> MAPPING_SOURCE }},
    { type: 'operation', operation: { operationType: 'type', type: Algebra.Types.FILTER }},
    {
      type: 'operation',
      operation: {
        operationType: 'type',
        type: Algebra.Types.EXPRESSION,
        extensionFunctions: [ ...MAPPING_FUNCTION_SIGNATURES.keys() ],
      },
    },
  ],
};

/**
 * The values of a single record: for each reference, the values it selects in the record, as literals with the natural
 * datatype of the data. A reference without a value, such as an empty CSV cell or a JSON null, has no entry.
 * @example `{ name: [ "Alice" ], '$.tags[*]': [ "a", "b" ] }`
 */
export type MappingReferencedValues = Record<string, RDF.Literal[]>;

/**
 * What a logical source reads from its data.
 */
export interface ILogicalSourceRecordsRequest {
  /**
   * The raw data, such as the bytes of a CSV file.
   */
  data: NodeJS.ReadableStream;
  /**
   * The size of the data in bytes, if known.
   */
  dataSize?: number;
  /**
   * The expression selecting the records of the data, if the reference formulation has one.
   */
  iterator?: string;
  /**
   * The distinct references to evaluate on each record.
   */
  references: string[];
  /**
   * The query context.
   */
  context: IActionContext;
}

/**
 * The records that a logical source reads from its data.
 */
export interface ILogicalSourceRecords {
  /**
   * The referenced values of each record, also of one without values, in the same order for the same data and
   * iterator, as a blank node map without expression identifies a record by its position.
   */
  referencedValues: AsyncIterator<MappingReferencedValues>;
  /**
   * The number of records, if it can be known or estimated without reading all data.
   */
  recordCount?: QueryResultCardinality;
}

/**
 * A SOURCE operation with the conditions on its bindings that it does not apply itself.
 */
export interface IConditionalMappingSource {
  mappingSource: MappingSource;
  conditions: TraqulaAlgebra.Expression[];
}

/**
 * The mediators that a logical source reads and filters its data with.
 */
export interface ILogicalSourceMediators {
  /**
   * The mediator to fetch the data with.
   */
  mediatorDereference: MediatorDereference;
  /**
   * The mediator to create bindings factories with.
   */
  mediatorMergeBindingsContext: MediatorMergeBindingsContext;
  /**
   * The mediator to evaluate the conditions with that the source does not push down.
   */
  mediatorExpressionEvaluatorFactory: MediatorExpressionEvaluatorFactory;
}

/**
 * A logical source of a mapping: non-RDF data that evaluates the source operator of the RML algebra, and the filters
 * on it. A subclass per reference formulation reads the records, and may push conditions into what it reads.
 */
export abstract class QuerySourceLogicalSource extends QuerySourceBindingsOnly {
  /**
   * @param referenceValue The URL or path of the data.
   * @param mediators The mediators to read and filter the data with.
   */
  public constructor(
    public readonly referenceValue: string,
    protected readonly mediators: ILogicalSourceMediators,
  ) {
    super();
  }

  public async getFilterFactor(): Promise<number> {
    return 0;
  }

  public async getSelectorShape(): Promise<FragmentSelectorShape> {
    return SELECTOR_SHAPE;
  }

  public queryBindings(operation: Algebra.Operation, context: IActionContext): BindingsStream {
    const evaluated = this.pushDownConditions(QuerySourceLogicalSource.getConditionalMappingSource(operation));
    const { mappingSource, conditions } = evaluated;
    // The physical plan shows what the source evaluates, also when the query stops while the data is fetched
    const sourceQuery = toSparqlWithMappingSources(createConjunctiveFilter(AF, mappingSource, conditions));
    context.get(KeysInitQuery.physicalQueryPlanNode)?.appendMetadata({ sourceQuery });
    const variables = getMappingSourceVariables(mappingSource);
    // The data is fetched right away, as the metadata of the bindings is asked for before they are read
    return wrapPromisedBindingsStream(this.readBindings(evaluated, variables, context), variables);
  }

  public toString(): string {
    return `QuerySourceLogicalSource(${this.referenceValue})`;
  }

  /**
   * Read the records of the data.
   * @param request The data, iterator and references.
   * @return The referenced values of each record.
   */
  public abstract readRecords(request: ILogicalSourceRecordsRequest): Promise<ILogicalSourceRecords>;

  /**
   * Push conditions into the iterator and references of a SOURCE operation, which pushes none by default.
   * @param conditional The SOURCE operation and the conditions on its bindings.
   * @return An equivalent SOURCE operation, with the conditions that it does not apply.
   */
  public pushDownConditions(conditional: IConditionalMappingSource): IConditionalMappingSource {
    return conditional;
  }

  /**
   * Fetch the data, bind the referenced values of its records, and keep the bindings that meet the conditions.
   * @param evaluated The SOURCE operation and the conditions on its bindings.
   * @param variables The variables that the operation binds.
   * @param context The query context.
   * @return The bindings, which bind every variable, as a record without a value for a reference gives none.
   */
  protected async readBindings(
    evaluated: IConditionalMappingSource,
    variables: RDF.Variable[],
    context: IActionContext,
  ): Promise<IBindingsStreamWithMetadata> {
    const { mappingSource: { iterator, references, recordVariable }, conditions } = evaluated;
    const dataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const bindingsFactory = await BindingsFactory
      .create(this.mediators.mediatorMergeBindingsContext, context, dataFactory);
    const xsdInteger = dataFactory.namedNode(XSD_INTEGER);
    const { data, url, headers } = await this.mediators.mediatorDereference
      .mediate({ url: this.referenceValue, context });
    let records: ILogicalSourceRecords;
    try {
      records = await this.readRecords({
        data,
        dataSize: await QuerySourceLogicalSource.getDataSize(url, headers),
        iterator,
        references: [ ...new Set(references.map(({ reference }) => reference)) ],
        context,
      });
    } catch (error: unknown) {
      // The records may have left the data unread
      try {
        await data.close?.();
      } catch {
        // The error of reading the records is more useful than an error of closing the data
      }
      throw error;
    }

    let recordPosition = 0;
    const bindingsStream = records.referencedValues.transform<Bindings>({
      autoStart: false,
      transform(recordValues, done, push) {
        const recordEntries: [RDF.Variable, RDF.Term][] = recordVariable ?
            [[ recordVariable, dataFactory.literal(String(recordPosition), xsdInteger) ]] :
            [];
        recordPosition++;
        for (const bindings of QuerySourceLogicalSource
          .getRecordBindings(recordValues, references, bindingsFactory, recordEntries)) {
          push(bindings);
        }
        done();
      },
    });
    return {
      bindingsStream: conditions.length > 0 ?
        await this.filterBindings(bindingsStream, conditions, context) :
        bindingsStream,
      metadata: {
        state: new MetadataValidationState(),
        cardinality: QuerySourceLogicalSource.getCardinality(records.recordCount),
        variables: variables.map(variable => ({ variable, canBeUndef: false })),
      },
    };
  }

  /**
   * Keep the bindings that meet all conditions, where an expression error reads as false, as in a filter.
   * @param bindingsStream The bindings.
   * @param conditions The conditions.
   * @param context The query context.
   * @return The bindings that meet the conditions.
   */
  protected async filterBindings(
    bindingsStream: BindingsStream,
    conditions: TraqulaAlgebra.Expression[],
    context: IActionContext,
  ): Promise<BindingsStream> {
    const evaluator = await this.mediators.mediatorExpressionEvaluatorFactory.mediate({
      algExpr: conjunctionOf({ AF }, conditions),
      context,
    });
    const filteredStream = bindingsStream.transform<Bindings>({
      autoStart: false,
      // eslint-disable-next-line ts/no-misused-promises
      async transform(bindings, done, push) {
        try {
          if (await evaluator.evaluateAsEBV(bindings)) {
            push(bindings);
          }
        } catch (error: unknown) {
          if (!isExpressionError(<Error> error)) {
            filteredStream.destroy(<Error> error);
          }
        }
        done();
      },
    });
    return filteredStream;
  }

  /**
   * Read an operation that the selector shape accepts as a SOURCE operation with conditions.
   * @param operation A SOURCE operation under any number of filters.
   * @return The SOURCE operation, and the conjuncts of the filters.
   */
  public static getConditionalMappingSource(operation: Algebra.Operation): IConditionalMappingSource {
    const conditions: TraqulaAlgebra.Expression[] = [];
    while (operation.type === Algebra.Types.FILTER) {
      const filter = <TraqulaAlgebra.Filter> operation;
      conditions.push(...splitConjunction(filter.expression));
      operation = <Algebra.Operation> filter.input;
    }
    if (!isMappingSource(operation)) {
      throw new Error(`A logical source only evaluates filters on a SOURCE operation, not on ${operation.type}`);
    }
    return { mappingSource: operation, conditions };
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
