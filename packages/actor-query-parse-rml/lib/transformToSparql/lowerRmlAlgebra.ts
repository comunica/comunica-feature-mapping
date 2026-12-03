import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type { MappingAlgebraFactory } from '@comunica/utils-mapping';
import {
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_PREFIX,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_TO_LITERAL,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { RmlAlgebra, RmlAlgebraTransformer } from '../rmlAlgebra';
import { RmlVocabulary, XSD_STRING } from '../RmlVocabulary';

/**
 * The factories to create the SPARQL algebra with.
 */
export interface IRmlLoweringContext {
  dataFactory: ComunicaDataFactory;
  algebraFactory: MappingAlgebraFactory;
}

const rmlAlgebraTransformer = new RmlAlgebraTransformer();

/**
 * Lower the RML algebra of a mapping into a distinct construct of the RDF dataset of Definition 3.
 * @param operation The RML algebra of the mapping, with the attributes subject, predicate, object and graph.
 * @param context The factories of the SPARQL algebra.
 * @return The distinct construct, which puts the quads with graph rml:defaultGraph in the default graph.
 */
export function lowerRmlAlgebra(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Distinct {
  const { dataFactory, algebraFactory } = context;
  const { subject, predicate, object, graph } = RmlAlgebra.QUAD_ATTRIBUTES;
  const createTerm = (term: RDF.Term): Algebra.Expression => algebraFactory.createTermExpression(term);
  const graphVariable = dataFactory.variable(graph);
  const quadGraphVariable = dataFactory.variable('quadGraph');

  // Unlike a SPARQL query, an expression of the algebra can give the default graph
  const input = algebraFactory.createExtend(
    createNodeLowering(context)(operation),
    quadGraphVariable,
    algebraFactory.createOperatorExpression('if', [
      algebraFactory.createOperatorExpression('sameterm', [
        createTerm(graphVariable),
        createTerm(dataFactory.namedNode(RmlVocabulary.defaultGraph)),
      ]),
      createTerm(dataFactory.defaultGraph()),
      createTerm(graphVariable),
    ]),
  );
  return algebraFactory.createDistinct(algebraFactory.createConstruct(input, [ algebraFactory.createPattern(
    dataFactory.variable(subject),
    dataFactory.variable(predicate),
    dataFactory.variable(object),
    quadGraphVariable,
  ) ]));
}

/**
 * Create the lowering of operators and extend expressions, which lowers each one after its operands or arguments.
 * @param context The factories of the SPARQL algebra.
 * @return The function lowering a node of the RML algebra into the SPARQL algebra.
 */
function createNodeLowering(context: IRmlLoweringContext): (node: RmlAlgebra.Node) => Algebra.Operation {
  const { dataFactory, algebraFactory } = context;
  const createTerm = (term: RDF.Term): Algebra.Expression => algebraFactory.createTermExpression(term);
  const toVariable = (attribute: RmlAlgebra.Attribute): RDF.Variable => dataFactory.variable(attribute);
  const xsdString = dataFactory.namedNode(XSD_STRING);
  // The to-iri function inserts its value as is, as the value of toIRI encodes its referenced values itself
  const noEncoding = dataFactory.literal('none');
  const createNamed = (name: string, args: Algebra.Expression[]): Algebra.Expression =>
    algebraFactory.createNamedExpression(dataFactory.namedNode(name), args);
  const filterBound = (input: Algebra.Operation, variables: RDF.Variable[]): Algebra.Operation =>
    (variables.length === 0 ?
      input :
      algebraFactory.createFilter(input, variables
        .map(variable => algebraFactory.createOperatorExpression('bound', [ createTerm(variable) ]))
        .reduce((left, right) => algebraFactory.createOperatorExpression('&&', [ left, right ]))));

  const operationCallbacks = {
    // A reference without values leaves its variable unbound, instead of dropping the record
    [RmlAlgebra.Types.SOURCE]: {
      transform: (_: unknown, { logicalSource, queries }: RmlAlgebra.Source) => algebraFactory.createMappingSource(
        logicalSource.sourceUrl,
        logicalSource.referenceFormulation,
        Object.entries(queries)
          .map(([ attribute, reference ]) => ({ variable: toVariable(attribute), reference })),
        logicalSource.iterator,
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
    // The right side binds each right attribute to the variable of its left one, or compares it if already bound,
    // and both sides must bind the join variables, as SPARQL matches an unbound variable with any value
    [RmlAlgebra.Types.EQJOIN]: {
      transform: (copy: { input: unknown }, orig: RmlAlgebra.EqJoin) => {
        const [ left, rightInput ] = <Algebra.Operation[]> copy.input;
        let right = rightInput;
        const joinVariables = new Map<RmlAlgebra.Attribute, RDF.Variable>();
        for (const [ leftAttribute, rightAttribute ] of orig.conditions) {
          const rightValue = createTerm(toVariable(rightAttribute));
          const joinVariable = joinVariables.get(leftAttribute);
          if (joinVariable) {
            right = algebraFactory.createFilter(right, algebraFactory
              .createOperatorExpression('sameterm', [ createTerm(joinVariable), rightValue ]));
          } else {
            joinVariables.set(leftAttribute, toVariable(leftAttribute));
            right = algebraFactory.createExtend(right, toVariable(leftAttribute), rightValue);
          }
        }
        const boundVariables = [ ...joinVariables.values() ];
        return algebraFactory.createJoin([ filterBound(left, boundVariables), filterBound(right, boundVariables) ]);
      },
    },
    // Without relations, the union is the empty relation over the quad attributes
    [RmlAlgebra.Types.UNION]: {
      transform: (copy: { input: unknown }) => {
        const inputs = <Algebra.Operation[]> copy.input;
        if (inputs.length === 0) {
          const variables = Object.values(RmlAlgebra.QUAD_ATTRIBUTES).map(toVariable);
          return algebraFactory.createValues(variables, []);
        }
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
      [RmlAlgebra.ExpressionTypes.FUNCTION]: {
        transform: (copy: { args: unknown }, orig: RmlAlgebra.FunctionExpression) => {
          const args = <Algebra.Expression[]> copy.args;
          switch (orig.function) {
            case RmlAlgebra.Functions.CONCAT:
              return createNamed(FUNCTION_MAPPING_TO_LITERAL, [ createTerm(xsdString), ...args ]);
            case RmlAlgebra.Functions.URI_SAFE:
              return algebraFactory.createOperatorExpression('encode_for_uri', [
                algebraFactory.createOperatorExpression('str', [ args[0] ]),
              ]);
            case RmlAlgebra.Functions.TO_IRI:
              return createNamed(FUNCTION_MAPPING_TO_IRI, [ args[1], createTerm(noEncoding), args[0] ]);
            // IRI resolves against the base IRI of the query instead of the given one (#12)
            case RmlAlgebra.Functions.TO_UNSAFE_IRI:
              return algebraFactory.createOperatorExpression('iri', [
                algebraFactory.createOperatorExpression('str', [ args[0] ]),
              ]);
            case RmlAlgebra.Functions.TO_BNODE:
              return createNamed(FUNCTION_INTERNAL_BLANK_NODE, args);
            case RmlAlgebra.Functions.TO_LITERAL:
              return createNamed(FUNCTION_MAPPING_TO_LITERAL, [ args[1], args[0] ]);
            case RmlAlgebra.Functions.TO_LANG_LITERAL:
              return createNamed(FUNCTION_MAPPING_TO_LANGSTR, [ args[1], args[0] ]);
            // Any other function, such as iriSafe, is the mapping function of its name
            default:
              return createNamed(`${FUNCTION_MAPPING_PREFIX}${orig.function}`, args);
          }
        },
      },
    },
  };

  return node => <Algebra.Operation> rmlAlgebraTransformer
    .transformNodeSpecific(node, operationCallbacks, expressionCallbacks);
}
