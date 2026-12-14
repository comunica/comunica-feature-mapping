import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import type {
  BindingsStream,
  ComunicaDataFactory,
  FragmentSelectorShape,
  IActionContext,
  IQuerySourceWrapper,
} from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import type {
  IBindingsStreamWithMetadata,
  IQuerySourceLogicalSourceView,
  MappingSource,
} from '@comunica/utils-mapping';
import {
  createConjunctiveFilter,
  getMappingSourceVariables,
  MAPPING_SOURCE_SELECTOR_SHAPE,
  mapOperationVariables,
  QuerySourceBindingsOnly,
  wrapPromisedBindingsStream,
} from '@comunica/utils-mapping';
import {
  assignOperationSource,
  doesShapeAcceptOperationInContext,
  getSafeBindings,
  getSourceSelectorShape,
} from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import type { IReferenceExpressions } from './SparqlResultsReferences';
import { createReferenceExpressions, selectReference } from './SparqlResultsReferences';

/**
 * A logical source whose records are the solutions of a SELECT query over an RDF document or a SPARQL endpoint.
 * It is a view: a SOURCE operation over it unfolds into the query, under binds of the values of its references.
 */
export class QuerySourceLogicalSourceSparql extends QuerySourceBindingsOnly implements IQuerySourceLogicalSourceView {
  private readonly algebraFactory: AlgebraFactory;
  /**
   * The names of the variables that the query projects, which the references select.
   */
  private readonly projectedVariables: string[];
  /**
   * The names of all variables of the query, also of those it does not project.
   */
  private readonly queryVariables = new Set<string>();

  /**
   * @param referenceValue The URL or path of the RDF document, or the URL of the SPARQL endpoint.
   * @param referenceFormulation The IRI of the results format, which defines the references.
   * @param query The SELECT query of the iterator.
   * @param querySource The RDF document or SPARQL endpoint.
   * @param dataFactory The factory to create terms with.
   * @param mediatorQueryOperation The mediator to evaluate the SOURCE operations with that optimizing did not unfold.
   */
  public constructor(
    public readonly referenceValue: string,
    public readonly referenceFormulation: string,
    private readonly query: Algebra.Operation,
    private readonly querySource: IQuerySourceWrapper,
    private readonly dataFactory: ComunicaDataFactory,
    private readonly mediatorQueryOperation: MediatorQueryOperation,
  ) {
    super();
    this.algebraFactory = new AlgebraFactory(dataFactory);
    this.projectedVariables = algebraUtils.inScopeVariables(query).map(variable => variable.value);
    // The copy of the query is only made to visit its variables
    mapOperationVariables(query, (variable) => {
      this.queryVariables.add(variable.value);
      return variable;
    });
  }

  public async getFilterFactor(): Promise<number> {
    return 0;
  }

  public async getSelectorShape(): Promise<FragmentSelectorShape> {
    return MAPPING_SOURCE_SELECTOR_SHAPE;
  }

  public async unfoldMappingSource(mappingSource: MappingSource, context: IActionContext): Promise<Algebra.Operation> {
    // As in a SERVICE clause, the source gets the whole operation if it accepts it, such as a SPARQL endpoint, and else
    // its patterns. These are assigned in both cases, so that an optimization that rebuilds the operation keeps them.
    const unfolded = this.unfold(mappingSource);
    const assigned = QuerySourceLogicalSourceSparql.assignLeaves(unfolded, this.querySource);
    const selectorShape = await getSourceSelectorShape(this.querySource, context);
    return doesShapeAcceptOperationInContext(selectorShape, unfolded, context) ?
      assignOperationSource(assigned, this.querySource) :
      assigned;
  }

  public queryBindings(operation: Algebra.Operation, context: IActionContext): BindingsStream {
    const mappingSource = <MappingSource> operation;
    return wrapPromisedBindingsStream(this.evaluate(mappingSource, context), getMappingSourceVariables(mappingSource));
  }

  public toString(): string {
    return `QuerySourceLogicalSourceSparql(${this.referenceValue})`;
  }

  /**
   * Rewrite a SOURCE operation into the query, of which each solution with a value for every reference is a record.
   * @param mappingSource The SOURCE operation.
   * @return The projection on the variables of the SOURCE operation, which binds the values of its references.
   * @throws Error if a reference selects no value in the results format, or a record needs a position.
   */
  protected unfold(mappingSource: MappingSource): Algebra.Operation {
    const { references, recordVariable } = mappingSource;
    if (recordVariable) {
      throw new Error(`A blank node map without expression needs the position of each record, ` +
        `which the solutions of the SPARQL query of ${this.referenceValue} do not have`);
    }
    const variables = getMappingSourceVariables(mappingSource);
    const renameQueryVariable = this.createRenaming(variables);
    const expressions = new Map<string, IReferenceExpressions>(references.map(({ reference }) => {
      const [ variable, createExpressions ] = selectReference(
        reference,
        this.referenceFormulation,
        this.projectedVariables,
      );
      return [ reference, createReferenceExpressions(
        createExpressions,
        renameQueryVariable(this.dataFactory.variable(variable)),
        this.algebraFactory,
        this.dataFactory,
      ) ];
    }));

    let operation = <Algebra.Operation> createConjunctiveFilter(
      this.algebraFactory,
      mapOperationVariables(this.query, renameQueryVariable),
      [ ...expressions.values() ].map(({ hasValue }) => hasValue),
    );
    for (const { variable, reference } of references) {
      operation = this.algebraFactory.createExtend(operation, variable, expressions.get(reference)!.value);
    }
    return this.algebraFactory.createProject(operation, variables);
  }

  /**
   * Rename the variables of the query that the SOURCE operation binds as well, so that it can bind them itself.
   * @param variables The variables of the SOURCE operation.
   * @return Gives the new name of a variable of the query, which is no variable of the query or the operation.
   */
  protected createRenaming(variables: RDF.Variable[]): (variable: RDF.Variable) => RDF.Variable {
    const takenNames = new Set([ ...this.queryVariables, ...variables.map(variable => variable.value) ]);
    const newNames = new Map<string, RDF.Variable>();
    for (const { value } of variables) {
      if (this.queryVariables.has(value)) {
        let newName = `${value}_`;
        while (takenNames.has(newName)) {
          newName += '_';
        }
        takenNames.add(newName);
        newNames.set(value, this.dataFactory.variable(newName));
      }
    }
    return variable => newNames.get(variable.value) ?? variable;
  }

  /**
   * Evaluate a SOURCE operation that is not unfolded while optimizing, such as one of a mapping that a path is
   * evaluated over.
   * @param mappingSource The SOURCE operation.
   * @param context The query context.
   * @return The bindings of the SOURCE operation.
   */
  protected async evaluate(
    mappingSource: MappingSource,
    context: IActionContext,
  ): Promise<IBindingsStreamWithMetadata> {
    const { bindingsStream, metadata } = getSafeBindings(await this.mediatorQueryOperation.mediate({
      operation: await this.unfoldMappingSource(mappingSource, context),
      context,
    }));
    return { bindingsStream, metadata: await metadata() };
  }

  /**
   * Assign a source to the patterns and paths of an operation, of which the rest is evaluated here.
   * @param operation The operation.
   * @param querySource The source.
   * @return The operation with the source assigned to its leaves.
   */
  public static assignLeaves(operation: Algebra.Operation, querySource: IQuerySourceWrapper): Algebra.Operation {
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
}
