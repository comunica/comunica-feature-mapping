import type { ComunicaDataFactory, IQuerySourceWrapper } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type { MappingAlgebraFactory } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { getRmlSchema, hoistConstantQuadAttributes, RmlAlgebra, rmlAlgebraTransformer } from '../rmlAlgebra';
import { RmlVocabulary } from '../RmlVocabulary';

// Lowering the RML algebra into the SPARQL algebra of Comunica, extended with the SOURCE operation.
// The algebra-equivalence.md of this package argues why each step is faithful.

/**
 * The factories of the SPARQL algebra, and the query sources and blank node scope of a mapping.
 */
export interface IRmlLoweringContext {
  dataFactory: ComunicaDataFactory;
  algebraFactory: MappingAlgebraFactory;
  /**
   * Get the query source that the SOURCE operation of a logical source is assigned to.
   * @param logicalSource The logical source of a source operator.
   * @return The identified query source.
   */
  getQuerySource: (logicalSource: RmlAlgebra.LogicalSource) => IQuerySourceWrapper;
  /**
   * The scope within which toBNode gives the same blank node for the same value.
   */
  blankNodeScope: string;
}

/**
 * Get the IRI of the SPARQL function of an RML algebra function, which {@link optimizeExpressions} rewrites.
 * @param rmlFunction The RML algebra function, such as concat.
 * @return The IRI, such as internal://rml-algebra/concat.
 */
export function getRmlAlgebraFunctionIri(rmlFunction: string): string {
  return `internal://rml-algebra/${rmlFunction}`;
}

/**
 * Lower the RML algebra of a mapping into the distinct union of its constructs.
 * @param operation The relation of the mapping, with the quad attributes.
 * @param context The factories and query sources of the lowering.
 * @return The operation that gives each quad of the RDF dataset of Definition 3 once.
 */
export function lowerRmlMapping(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Distinct {
  return createDistinctQuads(lowerRmlDataset(operation, context), context.algebraFactory);
}

/**
 * Combine constructs into the distinct union of their quads.
 * @param constructs The constructs.
 * @param algebraFactory The factory of the SPARQL algebra.
 * @return The operation that gives each quad of the constructs once.
 */
export function createDistinctQuads(
  constructs: Algebra.Construct[],
  algebraFactory: MappingAlgebraFactory,
): Algebra.Distinct {
  const empty = algebraFactory.createConstruct(algebraFactory.createValues([], []), []);
  return algebraFactory.createDistinct(createUnionOrSingle(constructs, empty, algebraFactory));
}

/**
 * Create the union of operations, without a union for a single one.
 * @param inputs The operations.
 * @param empty The operation to give without operations.
 * @param algebraFactory The factory of the SPARQL algebra.
 * @return The union, the single operation, or the empty one.
 */
function createUnionOrSingle(
  inputs: Algebra.Operation[],
  empty: Algebra.Operation,
  algebraFactory: MappingAlgebraFactory,
): Algebra.Operation {
  if (inputs.length === 0) {
    return empty;
  }
  return inputs.length === 1 ? inputs[0] : algebraFactory.createUnion(inputs, false);
}

/**
 * Lower the RDF dataset of Definition 3 into a construct per relation of a union, with constant quad attributes in
 * the template; the engine or the unfolding of views prunes the quads that are not valid RDF.
 * @param operation The relation, with the quad attributes.
 * @param context The factories and query sources of the lowering.
 * @return The constructs, which together give the quads of the dataset.
 * @throws Error if an operator is not defined on its operands, or the relation lacks a quad attribute.
 */
export function lowerRmlDataset(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Construct[] {
  const schema = getRmlSchema(operation);
  const missing = RmlAlgebra.QUAD_ATTRIBUTE_LIST.filter(attribute => !schema.has(attribute));
  if (missing.length > 0) {
    throw new Error(`The relation of an RDF dataset lacks the attributes ${missing.join(', ')}`);
  }
  // Definition 3 takes each tuple on its own, so the dataset of a union is the union of the datasets
  if (operation.type === RmlAlgebra.Types.UNION) {
    return operation.input.flatMap(input => lowerRmlDataset(input, context));
  }

  const { dataFactory, algebraFactory } = context;
  const { constants, operation: remainder } = hoistConstantQuadAttributes(operation);
  const lowered = lowerRmlOperation(remainder, context);
  const [ subject, predicate, object, graph ] = RmlAlgebra.QUAD_ATTRIBUTE_LIST
    .map(attribute => constants[attribute] ?? dataFactory.variable(attribute));
  const createConstruct = (graphTerm: RDF.Term, conditions: Algebra.Expression[]): Algebra.Construct =>
    algebraFactory.createConstruct(
      algebraFactory.createConjunctiveFilter(lowered, conditions),
      [ algebraFactory.createPattern(subject, predicate, object, graphTerm) ],
    );

  // The graph rml:defaultGraph is the default graph
  const defaultGraph = dataFactory.namedNode(RmlVocabulary.defaultGraph);
  if (graph.termType !== 'Variable') {
    return [ createConstruct(graph.equals(defaultGraph) ? dataFactory.defaultGraph() : graph, []) ];
  }

  // No SPARQL expression gives the default graph, so a construct per kind of graph selects its tuples
  const isDefaultGraph = algebraFactory.createOperatorExpression('sameterm', [
    algebraFactory.createTermExpression(graph),
    algebraFactory.createTermExpression(defaultGraph),
  ]);
  return [
    createConstruct(dataFactory.defaultGraph(), [ isDefaultGraph ]),
    createConstruct(graph, [ algebraFactory.createOperatorExpression('!', [ isDefaultGraph ]) ]),
  ];
}

/**
 * Lower an operator of the RML algebra into SPARQL algebra with a variable per attribute, unbound where it is ϵ.
 * @param operation The operator.
 * @param context The factories and query sources of the lowering.
 * @return The SPARQL algebra that gives the relation of the operator.
 * @throws Error if an operator is not defined on its operands.
 */
export function lowerRmlOperation(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Operation {
  getRmlSchema(operation);
  const { dataFactory, algebraFactory, getQuerySource } = context;
  const createTerm = (term: RDF.Term): Algebra.Expression => algebraFactory.createTermExpression(term);
  const toVariable = (attribute: RmlAlgebra.Attribute): RDF.Variable => dataFactory.variable(attribute);
  const filterBound = (input: Algebra.Operation, variables: RDF.Variable[]): Algebra.Operation => algebraFactory
    .createConjunctiveFilter(input, variables
      .map(variable => algebraFactory.createOperatorExpression('bound', [ createTerm(variable) ])));

  const operationCallbacks = {
    // The SOURCE operation gives a solution per record and combination of the values of its references
    [RmlAlgebra.Types.SOURCE]: {
      transform: (_: unknown, { logicalSource, queries, recordAttribute }: RmlAlgebra.Source) => algebraFactory
        .createMappingSource(
          getQuerySource(logicalSource),
          Object.entries(queries).map(([ attribute, reference ]) => ({ variable: toVariable(attribute), reference })),
          logicalSource.iterator,
          recordAttribute === undefined ? undefined : toVariable(recordAttribute),
        ),
    },
    [RmlAlgebra.Types.EXTEND]: {
      transform: (copy: { input: unknown; expression: unknown }, orig: RmlAlgebra.Extend) => algebraFactory
        .createExtend(
          <Algebra.Operation> copy.input,
          toVariable(orig.attribute),
          <Algebra.Expression> copy.expression,
        ),
    },
    [RmlAlgebra.Types.PROJECT]: {
      transform: (copy: { input: unknown }, orig: RmlAlgebra.Project) => algebraFactory
        .createProject(<Algebra.Operation> copy.input, orig.attributes.map(toVariable)),
    },
    // The right side binds each right attribute to the variable of its left one, or compares it if that variable is
    // already in scope, as an extend would not be defined then.
    // Both sides must bind the join variables, as SPARQL matches an unbound variable with any value.
    [RmlAlgebra.Types.EQJOIN]: {
      transform: (copy: { input: unknown }, orig: RmlAlgebra.EqJoin) => {
        const [ left, rightInput ] = <Algebra.Operation[]> copy.input;
        let right = rightInput;
        const joinAttributes = new Set<RmlAlgebra.Attribute>();
        for (const [ leftAttribute, rightAttribute ] of orig.conditions) {
          const leftVariable = toVariable(leftAttribute);
          const rightValue = createTerm(toVariable(rightAttribute));
          right = joinAttributes.has(leftAttribute) ?
            algebraFactory.createFilter(right, algebraFactory
              .createOperatorExpression('sameterm', [ createTerm(leftVariable), rightValue ])) :
            algebraFactory.createExtend(right, leftVariable, rightValue);
          joinAttributes.add(leftAttribute);
        }
        const boundVariables = [ ...joinAttributes ].map(toVariable);
        return algebraFactory.createJoin([ filterBound(left, boundVariables), filterBound(right, boundVariables) ]);
      },
    },
    // Without relations, the union is the empty relation over the quad attributes
    [RmlAlgebra.Types.UNION]: {
      transform: (copy: { input: unknown }) => createUnionOrSingle(
        <Algebra.Operation[]> copy.input,
        algebraFactory.createValues(RmlAlgebra.QUAD_ATTRIBUTE_LIST.map(toVariable), []),
        algebraFactory,
      ),
    },
  };

  const expressionCallbacks = {
    [RmlAlgebra.Types.EXPRESSION]: {
      [RmlAlgebra.ExpressionTypes.TERM]: {
        transform: (_: unknown, { term }: RmlAlgebra.TermExpression) => createTerm(term),
      },
      [RmlAlgebra.ExpressionTypes.ATTRIBUTE]: {
        transform: (_: unknown, { attribute }: RmlAlgebra.AttributeExpression) =>
          createTerm(toVariable(attribute)),
      },
      // Each function f becomes the SPARQL function <internal://rml-algebra/f>, a functional form that takes an
      // argument that errors as ϵ, and errors where f gives ϵ
      [RmlAlgebra.ExpressionTypes.FUNCTION]: {
        transform: (copy: { args: unknown }, orig: RmlAlgebra.FunctionExpression) => algebraFactory
          .createNamedExpression(
            dataFactory.namedNode(getRmlAlgebraFunctionIri(orig.function)),
            <Algebra.Expression[]> copy.args,
          ),
      },
    },
  };

  return <Algebra.Operation> rmlAlgebraTransformer
    .transformNodeSpecific(operation, operationCallbacks, expressionCallbacks);
}
