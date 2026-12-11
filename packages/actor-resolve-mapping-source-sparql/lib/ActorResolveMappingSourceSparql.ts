import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { MediatorQueryParse } from '@comunica/bus-query-parse';
import type { MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import type {
  IActionResolveMappingSource,
  IActorResolveMappingSourceArgs,
  IActorResolveMappingSourceOutput,
  MappingReferencedValues,
} from '@comunica/bus-resolve-mapping-source';
import {
  ActorResolveMappingSource,
  mapReferencedValues,
  RML_REFERENCE_FORMULATION_SPARQL_RESULTS_CSV,
  RML_REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
} from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import type { Bindings, ComunicaDataFactory, IActionContext, IQuerySourceWrapper } from '@comunica/types';
import { Algebra, algebraUtils, inScopeVariables } from '@comunica/utils-algebra';
import { RmlAlgebra } from '@comunica/utils-mapping';
import {
  assignOperationSource,
  doesShapeAcceptOperationInContext,
  getSafeBindings,
  getSourceSelectorShape,
} from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';

const XSD_STRING = 'http://www.w3.org/2001/XMLSchema#string';

/**
 * Selects the value of a reference in a term of a solution, as a string, or undefined if it has none.
 */
export type TermValueSelector = (term: RDF.Term) => string | undefined;

/**
 * The types of terms in SPARQL JSON results.
 */
const SPARQL_JSON_TERM_TYPES: Record<string, string> = {
  NamedNode: 'uri',
  BlankNode: 'bnode',
  Literal: 'literal',
  Quad: 'triple',
};

/**
 * The fields of a term in SPARQL JSON results, which a reference such as `name.value` selects.
 */
const SPARQL_JSON_FIELDS: Record<string, TermValueSelector> = {
  type: term => SPARQL_JSON_TERM_TYPES[term.termType],
  value: term => term.termType === 'Quad' ?
    ActorResolveMappingSourceSparql.rejectTripleTerm() :
    term.value,
  datatype: term => term.termType === 'Literal' && !term.language && term.datatype.value !== XSD_STRING ?
    term.datatype.value :
    undefined,
  'xml:lang': term => term.termType === 'Literal' && term.language ? term.language : undefined,
};

/**
 * The root operations of a SELECT query.
 */
const SELECT_QUERY_TYPES: ReadonlySet<string> = new Set([
  Algebra.Types.PROJECT,
  Algebra.Types.DISTINCT,
  Algebra.Types.REDUCED,
  Algebra.Types.SLICE,
]);

/**
 * A comunica SPARQL Resolve Mapping Source Actor.
 * The iterator is a SELECT query over the source, an RDF document or a SPARQL endpoint, which this engine evaluates.
 * Each solution is a record, of which a reference selects a value as the results format gives it.
 */
export class ActorResolveMappingSourceSparql extends ActorResolveMappingSource {
  public readonly referenceFormulations = [
    RML_REFERENCE_FORMULATION_SPARQL_RESULTS_CSV,
    RML_REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
  ];

  public readonly mediatorQueryParse: MediatorQueryParse;
  public readonly mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  public readonly mediatorQueryOperation: MediatorQueryOperation;

  public constructor(args: IActorResolveMappingSourceSparqlArgs) {
    super(args);
    this.mediatorQueryParse = args.mediatorQueryParse;
    this.mediatorQuerySourceIdentify = args.mediatorQuerySourceIdentify;
    this.mediatorQueryOperation = args.mediatorQueryOperation;
  }

  public async run(action: IActionResolveMappingSource): Promise<IActorResolveMappingSourceOutput> {
    const { referenceFormulation, sourceType, sourceUrl, iterator, references, context } = action;
    if (iterator === undefined) {
      throw new Error(`The SPARQL results of ${sourceUrl} need a query as iterator`);
    }
    const { operation } = await this.mediatorQueryParse
      .mediate({ query: iterator, queryFormat: { language: 'sparql', version: '1.2' }, context });
    if (!SELECT_QUERY_TYPES.has(operation.type)) {
      throw new Error(`The SPARQL query of ${sourceUrl} is no SELECT query`);
    }
    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const variables = inScopeVariables(operation).map(variable => variable.value);
    const selectors = references.map(reference => ActorResolveMappingSourceSparql
      .createSelector(reference, referenceFormulation, variables, dataFactory));

    const { querySource } = await this.mediatorQuerySourceIdentify.mediate({
      querySourceUnidentified: {
        value: sourceUrl,
        // An endpoint need not describe itself as one, and a document must not make itself one
        type: sourceType === RmlAlgebra.SourceTypes.SPARQL_ENDPOINT ? 'sparql' : 'file',
      },
      context,
    });
    // The query is over this source alone, which spares an endpoint a description and a count request.
    // The options of a query that the mapping is part of do not change its records.
    const queryContext = context
      .set(KeysQueryOperation.querySources, [ querySource ])
      .delete(KeysQueryOperation.unionDefaultGraph)
      .delete(KeysQueryOperation.limitIndicator)
      .delete(KeysInitQuery.lenient);
    const { bindingsStream } = getSafeBindings(await this.mediatorQueryOperation.mediate({
      operation: await ActorResolveMappingSourceSparql.assignSource(operation, querySource, queryContext),
      context: queryContext,
    }));
    return {
      referencedValues: mapReferencedValues(bindingsStream, bindings => ActorResolveMappingSourceSparql
        .getReferencedValues(bindings, selectors, dataFactory)),
    };
  }

  /**
   * Create the selector of a reference, as the results format gives values: in CSV, a reference is a variable, and in
   * JSON, a variable and a field of its term, such as `name.value`.
   * @param reference The reference.
   * @param referenceFormulation The IRI of the results format.
   * @param variables The names of the variables that the query binds.
   * @param dataFactory The factory to create the variable with.
   * @return The reference, the variable it selects a value of, and the function that selects the value of its term.
   * @throws Error if the reference selects no value in the results format.
   */
  public static createSelector(
    reference: string,
    referenceFormulation: string,
    variables: string[],
    dataFactory: ComunicaDataFactory,
  ): [reference: string, variable: RDF.Variable, select: TermValueSelector] {
    if (referenceFormulation === RML_REFERENCE_FORMULATION_SPARQL_RESULTS_CSV) {
      if (!variables.includes(reference)) {
        throw new Error(`The SPARQL query has no variable '${reference}', only [${variables.join(', ')}]`);
      }
      return [ reference, dataFactory.variable(reference), ActorResolveMappingSourceSparql.toCsvValue ];
    }
    // A variable has no dot, so the first one starts the field
    const dot = reference.indexOf('.');
    const variable = reference.slice(0, dot);
    const field = reference.slice(dot + 1);
    if (dot < 0 || !Object.hasOwn(SPARQL_JSON_FIELDS, field) || !variables.includes(variable)) {
      throw new Error(`The reference '${reference}' is no field of a variable in SPARQL JSON results, ` +
        `such as name.value, of the variables [${variables.join(', ')}]`);
    }
    return [ reference, dataFactory.variable(variable), SPARQL_JSON_FIELDS[field] ];
  }

  /**
   * Give the value of a term in SPARQL CSV results: an IRI or the lexical form of a literal, or a blank node label.
   * @param term The term.
   * @return The value.
   * @throws Error for a triple term, which has no value as string.
   */
  public static toCsvValue(term: RDF.Term): string {
    switch (term.termType) {
      case 'BlankNode':
        return `_:${term.value}`;
      case 'Quad':
        return ActorResolveMappingSourceSparql.rejectTripleTerm();
      default:
        return term.value;
    }
  }

  /**
   * Reject the value of a triple term, which is no string in the results formats.
   * @return Never.
   * @throws Error always.
   */
  public static rejectTripleTerm(): never {
    throw new Error('A reference selected a triple term, which has no value as string');
  }

  /**
   * Assign a source to an operation, as the SERVICE actor of Comunica does: the whole operation if the source accepts
   * it, such as a SPARQL endpoint, and else its patterns and paths, of which the rest is evaluated here.
   * @param operation The operation.
   * @param querySource The source.
   * @param context The query context.
   * @return The operation with the source assigned.
   */
  public static async assignSource(
    operation: Algebra.Operation,
    querySource: IQuerySourceWrapper,
    context: IActionContext,
  ): Promise<Algebra.Operation> {
    if (doesShapeAcceptOperationInContext(await getSourceSelectorShape(querySource, context), operation, context)) {
      return assignOperationSource(operation, querySource);
    }
    const leafHandler = {
      preVisitor: () => ({ continue: false }),
      transform: (leaf: Algebra.Operation) => assignOperationSource(leaf, querySource),
    };
    return algebraUtils.mapOperation(operation, {
      [Algebra.Types.PATTERN]: leafHandler,
      [Algebra.Types.LINK]: leafHandler,
      [Algebra.Types.NPS]: leafHandler,
    });
  }

  /**
   * Select the values of the references in a solution, as plain literals, like the strings of the results format.
   * @param bindings The solution.
   * @param selectors The references, each with the variable it selects a value of and the function that selects it.
   * @param dataFactory The factory to create literals with.
   * @return The referenced values of the solution, where an unbound variable or absent field has none.
   * @throws Error for the value of a triple term.
   */
  public static getReferencedValues(
    bindings: Bindings,
    selectors: [reference: string, variable: RDF.Variable, select: TermValueSelector][],
    dataFactory: ComunicaDataFactory,
  ): MappingReferencedValues {
    const referencedValues: MappingReferencedValues = {};
    for (const [ reference, variable, select ] of selectors) {
      const term = bindings.get(variable);
      const value = term && select(term);
      if (value !== undefined) {
        referencedValues[reference] = [ dataFactory.literal(value) ];
      }
    }
    return referencedValues;
  }
}

export interface IActorResolveMappingSourceSparqlArgs extends IActorResolveMappingSourceArgs {
  /**
   * The mediator to parse the query of the iterator with.
   */
  mediatorQueryParse: MediatorQueryParse;
  /**
   * The mediator to identify the RDF document or SPARQL endpoint with.
   */
  mediatorQuerySourceIdentify: MediatorQuerySourceIdentify;
  /**
   * The mediator to evaluate the query with.
   */
  mediatorQueryOperation: MediatorQueryOperation;
}
