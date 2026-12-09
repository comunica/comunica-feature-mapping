import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { getRmlSchema, RmlAlgebra, rmlAlgebraTransformer } from '../rmlAlgebra';
import { RmlVocabulary } from '../RmlVocabulary';
import type { MappingAlgebraFactory } from './MappingAlgebraFactory';
import { createConjunctiveFilter } from './MappingAlgebraFactory';

// Lowering the RML algebra into the SPARQL algebra, extended with the SOURCE operation.
// The algebra-equivalence.md of this package argues why each step is faithful.

/**
 * The factories of the SPARQL algebra.
 */
export interface IRmlLoweringContext {
  dataFactory: RDF.DataFactory & Required<Pick<RDF.DataFactory, 'variable'>>;
  algebraFactory: MappingAlgebraFactory;
}

/**
 * Get the IRI of the SPARQL function of an RML algebra function, which an engine implements, or rewrites into the
 * functions that it implements.
 * @param rmlFunction The RML algebra function, such as concat.
 * @return The IRI, such as internal://rml-algebra/concat.
 */
export function getRmlAlgebraFunctionIri(rmlFunction: string): string {
  return `internal://rml-algebra/${rmlFunction}`;
}

/**
 * Lower the RDF dataset of Definition 3 into constructs per relation of a union, with a template of the quad
 * attributes; whoever uses the quads prunes those that are not valid RDF.
 * @param operation The relation, with the quad attributes.
 * @param context The factories of the SPARQL algebra.
 * @return The constructs, which together give the quads of the dataset.
 * @throws Error if an operator is not defined on its operands, or the relation lacks a quad attribute.
 */
export function lowerRmlDataset(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Construct[] {
  const schema = getRmlSchema(operation);
  const missing = RmlAlgebra.QUAD_ATTRIBUTE_LIST.filter(attribute => !schema.has(attribute));
  if (missing.length > 0) {
    throw new Error(`The relation of an RDF dataset lacks the attributes ${missing.join(', ')}`);
  }
  return getUnionInputs(operation).flatMap(relation => lowerValidRmlDataset(relation, context));
}

/**
 * Get the relations of nested unions, as Definition 3 takes each tuple on its own, so the dataset of a union is the
 * union of their datasets.
 * @param operation The relation.
 * @return The inputs of the unions in it, or else the relation itself, unless it is a constant relation without
 * tuples, which gives no quads.
 */
function getUnionInputs(operation: RmlAlgebra.Operation): RmlAlgebra.Operation[] {
  if (operation.type === RmlAlgebra.Types.UNION) {
    return operation.input.flatMap(getUnionInputs);
  }
  return operation.type === RmlAlgebra.Types.RELATION && operation.tuples.length === 0 ? [] : [ operation ];
}

/**
 * Lower the RDF dataset of a relation that {@link getRmlSchema} accepts, with the quad attributes.
 * @param operation The relation, which is not a union.
 * @param context The factories of the SPARQL algebra.
 * @return A construct per kind of graph.
 */
function lowerValidRmlDataset(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Construct[] {
  const { dataFactory, algebraFactory } = context;
  const lowered = lowerValidRmlOperation(operation, context);
  const [ subject, predicate, object, graph ] = RmlAlgebra.QUAD_ATTRIBUTE_LIST
    .map(attribute => dataFactory.variable(attribute));
  const createConstruct = (graphTerm: RDF.Term, conditions: Algebra.BaseExpression[]): Algebra.Construct =>
    algebraFactory.createConstruct(
      createConjunctiveFilter(algebraFactory, lowered, conditions),
      [ algebraFactory.createPattern(subject, predicate, object, graphTerm) ],
    );

  // The graph rml:defaultGraph is the default graph, but no SPARQL expression gives the default graph, so a construct
  // per kind of graph selects its tuples
  const defaultGraph = dataFactory.namedNode(RmlVocabulary.defaultGraph);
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
 * @param context The factories of the SPARQL algebra.
 * @return The SPARQL algebra that gives the relation of the operator.
 * @throws Error if an operator is not defined on its operands.
 */
export function lowerRmlOperation(
  operation: RmlAlgebra.Operation,
  context: IRmlLoweringContext,
): Algebra.BaseOperation {
  getRmlSchema(operation);
  return lowerValidRmlOperation(operation, context);
}

/**
 * Lower an operator that {@link getRmlSchema} accepts.
 * @param operation The operator.
 * @param context The factories of the SPARQL algebra.
 * @return The SPARQL algebra that gives the relation of the operator.
 */
function lowerValidRmlOperation(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.BaseOperation {
  const { dataFactory, algebraFactory } = context;
  const createTerm = (term: RDF.Term): Algebra.BaseExpression => algebraFactory.createTermExpression(term);
  const toVariable = (attribute: RmlAlgebra.Attribute): RDF.Variable => dataFactory.variable(attribute);
  const filterBound = (input: Algebra.BaseOperation, variables: RDF.Variable[]): Algebra.BaseOperation =>
    createConjunctiveFilter(algebraFactory, input, variables
      .map(variable => algebraFactory.createOperatorExpression('bound', [ createTerm(variable) ])));

  const operationCallbacks = {
    // A constant relation is the VALUES of its tuples
    [RmlAlgebra.Types.RELATION]: {
      transform: (_: unknown, { attributes, tuples }: RmlAlgebra.Relation) => algebraFactory
        .createValues(attributes.map(toVariable), tuples),
    },
    // The SOURCE operation gives a solution per record and combination of the values of its references
    [RmlAlgebra.Types.SOURCE]: {
      transform: (_: unknown, { logicalSource, queries, recordAttribute }: RmlAlgebra.Source) => algebraFactory
        .createMappingSource(
          logicalSource,
          Object.entries(queries).map(([ attribute, reference ]) => ({ variable: toVariable(attribute), reference })),
          recordAttribute === undefined ? undefined : toVariable(recordAttribute),
        ),
    },
    [RmlAlgebra.Types.EXTEND]: {
      transform: (copy: { input: unknown; expression: unknown }, orig: RmlAlgebra.Extend) => algebraFactory
        .createExtend(
          <Algebra.BaseOperation> copy.input,
          toVariable(orig.attribute),
          <Algebra.BaseExpression> copy.expression,
        ),
    },
    [RmlAlgebra.Types.PROJECT]: {
      transform: (copy: { input: unknown }, orig: RmlAlgebra.Project) => algebraFactory
        .createProject(<Algebra.BaseOperation> copy.input, orig.attributes.map(toVariable)),
    },
    // The right side binds each right attribute to the variable of its left one, or compares it if that variable is
    // already in scope, as an extend would not be defined then.
    // Both sides must bind the join variables, as SPARQL matches an unbound variable with any value.
    [RmlAlgebra.Types.EQJOIN]: {
      transform: (copy: { input: unknown }, orig: RmlAlgebra.EqJoin) => {
        const [ left, rightInput ] = <Algebra.BaseOperation[]> copy.input;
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
    [RmlAlgebra.Types.UNION]: {
      transform: (copy: { input: unknown }) => {
        const inputs = <Algebra.BaseOperation[]> copy.input;
        return inputs.length === 1 ? inputs[0] : algebraFactory.createUnion(inputs, false);
      },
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
            <Algebra.BaseExpression[]> copy.args,
          ),
      },
    },
  };

  return <Algebra.BaseOperation> rmlAlgebraTransformer
    .transformNodeSpecific(operation, operationCallbacks, expressionCallbacks);
}
