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
  RML_REFERENCE_FORMULATION_SPARQL_RESULTS_TSV,
  RML_REFERENCE_FORMULATION_SPARQL_RESULTS_XML,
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

/**
 * A comunica SPARQL Resolve Mapping Source Actor.
 * The iterator is a SELECT query over the source, an RDF document or a SPARQL endpoint, which this engine evaluates.
 * Each solution is a record, and a reference is a variable name.
 */
export class ActorResolveMappingSourceSparql extends ActorResolveMappingSource {
  public readonly referenceFormulations = [
    RML_REFERENCE_FORMULATION_SPARQL_RESULTS_CSV,
    RML_REFERENCE_FORMULATION_SPARQL_RESULTS_JSON,
    RML_REFERENCE_FORMULATION_SPARQL_RESULTS_TSV,
    RML_REFERENCE_FORMULATION_SPARQL_RESULTS_XML,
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

    // A reference to a variable that the query does not bind would silently give no records
    const variables = inScopeVariables(operation).map(variable => variable.value);
    const unknownReference = references.find(reference => !variables.includes(reference));
    if (unknownReference !== undefined) {
      throw new Error(`The SPARQL query has no variable '${unknownReference}', only [${variables.join(', ')}]`);
    }

    const { querySource } = await this.mediatorQuerySourceIdentify.mediate({
      querySourceUnidentified: {
        value: sourceUrl,
        // A SPARQL endpoint need not describe itself as one
        ...sourceType === RmlAlgebra.SourceTypes.SPARQL_ENDPOINT && { type: 'sparql' },
      },
      context,
    });
    // The query is over this source alone, which also spares a SPARQL endpoint a description and a count request
    const queryContext = context.set(KeysQueryOperation.querySources, [ querySource ]);
    const { bindingsStream } = getSafeBindings(await this.mediatorQueryOperation.mediate({
      operation: await ActorResolveMappingSourceSparql.assignSource(operation, querySource, queryContext),
      context: queryContext,
    }));

    const dataFactory: ComunicaDataFactory = context.getSafe(KeysInitQuery.dataFactory);
    const referenceVariables = references.map(reference => dataFactory.variable(reference));
    // SPARQL CSV results give the lexical form of a literal, without its datatype or language
    const keepsLiterals = referenceFormulation !== RML_REFERENCE_FORMULATION_SPARQL_RESULTS_CSV;
    return {
      referencedValues: mapReferencedValues(bindingsStream, bindings => ActorResolveMappingSourceSparql
        .getReferencedValues(bindings, referenceVariables, keepsLiterals, dataFactory)),
    };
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
   * Select the referenced variables of a solution.
   * @param bindings The solution.
   * @param referenceVariables The variables that the references name.
   * @param keepsLiterals If literals keep their datatype and language, which SPARQL CSV results do not.
   * @param dataFactory The factory to create literals with.
   * @return The referenced values of the solution, where an unbound variable has none.
   * @throws Error for a blank node or triple term, which has no value outside the results.
   */
  public static getReferencedValues(
    bindings: Bindings,
    referenceVariables: RDF.Variable[],
    keepsLiterals: boolean,
    dataFactory: ComunicaDataFactory,
  ): MappingReferencedValues {
    const referencedValues: MappingReferencedValues = {};
    for (const variable of referenceVariables) {
      const term = bindings.get(variable);
      if (term) {
        referencedValues[variable.value] =
          [ ActorResolveMappingSourceSparql.toLiteral(term, keepsLiterals, dataFactory) ];
      }
    }
    return referencedValues;
  }

  /**
   * Convert a term of a solution to a literal.
   * @param term The term.
   * @param keepsLiterals If a literal keeps its datatype and language.
   * @param dataFactory The factory to create literals with.
   * @return The literal, or the plain literal of its lexical form or of an IRI.
   * @throws Error for a blank node or triple term, which has no value outside the results.
   */
  public static toLiteral(term: RDF.Term, keepsLiterals: boolean, dataFactory: ComunicaDataFactory): RDF.Literal {
    switch (term.termType) {
      case 'Literal':
        return keepsLiterals ? term : dataFactory.literal(term.value);
      case 'NamedNode':
        return dataFactory.literal(term.value);
      default:
        throw new Error('A reference selected a blank node or triple term, which has no value outside the results');
    }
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
