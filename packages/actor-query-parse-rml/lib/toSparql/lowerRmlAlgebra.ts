import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type { MappingAlgebraFactory } from '@comunica/utils-mapping';
import {
  FUNCTION_INTERNAL_BLANK_NODE,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LANGSTR,
  FUNCTION_MAPPING_TO_LITERAL,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { TransformerSubTyped, visitOnlyKnownKeys } from '@traqula/core';
import { RmlAlgebra } from '../rmlAlgebra';
import { XSD_STRING } from '../RmlVocabulary';

// Lowering the RML algebra into the SPARQL algebra of Comunica, with the mapping source operation for Source.
// Each operator and extension function is lowered on its own, after its operands, so that the lowering is faithful
// if each step is (see the README of this package).

/**
 * The factories to create the SPARQL algebra with.
 */
export interface IRmlLoweringContext {
  dataFactory: ComunicaDataFactory;
  algebraFactory: MappingAlgebraFactory;
}

/**
 * A transformer of the RML algebra that steps into the operands of operators and the arguments of functions only.
 */
const rmlTransformer = new TransformerSubTyped<RmlAlgebra.Node>({}, visitOnlyKnownKeys<RmlAlgebra.Node>({
  [RmlAlgebra.Types.SOURCE]: { logicalSource: false, queries: false },
  [RmlAlgebra.Types.EXTEND]: { input: true, expression: true },
  [RmlAlgebra.Types.PROJECT]: { input: true, attributes: false },
  [RmlAlgebra.Types.EQJOIN]: { input: true, conditions: false },
  [RmlAlgebra.Types.UNION]: { input: true },
  [RmlAlgebra.Types.EXPRESSION]: { term: false, args: true },
}));

/**
 * The encodings of the to-iri function, per extension function that encodes a referenced value.
 */
const TO_IRI_ENCODINGS: Partial<Record<RmlAlgebra.Functions, string>> = {
  [RmlAlgebra.Functions.IRI_SAFE]: 'iri',
  [RmlAlgebra.Functions.URI_SAFE]: 'uri',
};

/**
 * Lower an RML mapping in the RML algebra into an operation of the SPARQL algebra that constructs its quads.
 * The quads are those of the RDF dataset of Definition 3: a construct of the quads of the attributes, of which the
 * graph rml:defaultGraph is the default graph. A SPARQL expression can not give the default graph, so each solution
 * gets the subject of a quad in the default graph if its graph is rml:defaultGraph, and else its named graph, and the
 * template has a pattern for both, of which a construct only instantiates the one with bound variables.
 * @param operation The RML algebra expression of the mapping, with the attributes subject, predicate, object and graph.
 * @param context The factories of the SPARQL algebra.
 * @return The distinct construct of the RDF dataset of the mapping.
 * @example for an operation r
 * ```sparql
 * SELECT DISTINCT * {
 *   CONSTRUCT { ?defaultGraphSubject ?predicate ?object . GRAPH ?namedGraph { ?subject ?predicate ?object } }
 *   WHERE {
 *     r
 *     BIND(IF(sameTerm(?graph, rml:defaultGraph), ?subject, ?unbound) AS ?defaultGraphSubject)
 *     BIND(IF(sameTerm(?graph, rml:defaultGraph), ?unbound, ?graph) AS ?namedGraph)
 *   }
 * }
 * ```
 */
export function lowerRmlAlgebra(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Distinct {
  const { dataFactory, algebraFactory } = context;
  const variables = getAttributeVariables(operation, dataFactory);
  const toVariable = (attribute: RmlAlgebra.Attribute): RDF.Variable => variables.get(attribute) ??
    dataFactory.variable(attribute);
  const { subject, predicate, object, graph } = RmlAlgebra.QUAD_ATTRIBUTES;
  const createTerm = (term: RDF.Term): Algebra.Expression => algebraFactory.createTermExpression(term);

  // Variables that are not attributes, so that the operation does not bind them
  const defaultGraphSubject = dataFactory.variable('defaultGraphSubject');
  const namedGraph = dataFactory.variable('namedGraph');
  const unbound = createTerm(dataFactory.variable('unbound'));
  const isDefaultGraph = algebraFactory.createOperatorExpression('sameterm', [
    createTerm(toVariable(graph)),
    createTerm(dataFactory.namedNode(RmlAlgebra.DEFAULT_GRAPH_IRI)),
  ]);
  const input = algebraFactory.createExtend(
    algebraFactory.createExtend(
      lowerNode(operation, context, toVariable),
      defaultGraphSubject,
      algebraFactory.createOperatorExpression('if', [ isDefaultGraph, createTerm(toVariable(subject)), unbound ]),
    ),
    namedGraph,
    algebraFactory.createOperatorExpression('if', [ isDefaultGraph, unbound, createTerm(toVariable(graph)) ]),
  );
  return algebraFactory.createDistinct(algebraFactory.createConstruct(input, [
    algebraFactory.createPattern(defaultGraphSubject, toVariable(predicate), toVariable(object)),
    algebraFactory.createPattern(toVariable(subject), toVariable(predicate), toVariable(object), namedGraph),
  ]));
}

/**
 * Choose the variable of each attribute: the attribute itself, except for the right attribute of a pair of an
 * equijoin, which gets the variable of the left one, so that the join of SPARQL on shared variables compares them.
 * This is valid as the relations of an equijoin have disjoint attributes, and the two attributes have equal values
 * after the join.
 * @param operation The RML algebra expression.
 * @param dataFactory The factory to create variables with.
 * @return The variable per attribute that does not have its own name.
 * @throws Error if an attribute would share a variable with another attribute of the same relation.
 */
function getAttributeVariables(
  operation: RmlAlgebra.Operation,
  dataFactory: ComunicaDataFactory,
): Map<RmlAlgebra.Attribute, RDF.Variable> {
  const variables = new Map<RmlAlgebra.Attribute, RDF.Variable>();
  rmlTransformer.visitNode(operation, {
    [RmlAlgebra.Types.EQJOIN]: {
      visitor: ({ conditions }) => {
        for (const [ left, right ] of conditions) {
          const isLeftJoined = conditions.filter(([ other ]) => other === left).length > 1;
          if (isLeftJoined || variables.has(right)) {
            throw new Error(`The RML algebra joins the attribute ${isLeftJoined ? left : right} twice, which can not be lowered into SPARQL`);
          }
          variables.set(right, variables.get(left) ?? dataFactory.variable(left));
        }
      },
    },
  });
  return variables;
}

/**
 * Lower an operator or extend expression of the RML algebra, and its operands or arguments.
 * @param node The operator or extend expression.
 * @param context The factories of the SPARQL algebra.
 * @param toVariable The variable of each attribute.
 * @return The SPARQL algebra operation or expression.
 */
function lowerNode(
  node: RmlAlgebra.Node,
  context: IRmlLoweringContext,
  toVariable: (attribute: RmlAlgebra.Attribute) => RDF.Variable,
): Algebra.Operation {
  const { dataFactory, algebraFactory } = context;
  const createNamed = (name: string, args: Algebra.Expression[]): Algebra.Expression =>
    algebraFactory.createNamedExpression(dataFactory.namedNode(name), args);
  const createBoundCheck = (attributes: RmlAlgebra.Attribute[]): Algebra.Expression => attributes
    .map(attribute => algebraFactory.createOperatorExpression(
      'bound',
      [ algebraFactory.createTermExpression(toVariable(attribute)) ],
    ))
    .reduce((left, right) => algebraFactory.createOperatorExpression('&&', [ left, right ]));
  // The parts of the value of a literal or blank node: the arguments of a concatenation, or the value itself
  const getParts = (orig: RmlAlgebra.Expression, lowered: Algebra.Expression): Algebra.Expression[] =>
    (isFunction(orig, RmlAlgebra.Functions.CONCAT) ? (<Algebra.NamedExpression> lowered).args.slice(1) : [ lowered ]);

  return rmlTransformer.transformNodeSpecific<'unsafe', Algebra.Operation>(node, {
    // Source^(s,q,ℙ) gives a solution per record and combination of values, which leaves the variable of a reference
    // without values unbound instead of dropping the record
    [RmlAlgebra.Types.SOURCE]: {
      transform: ({ logicalSource: { sourceUrl, referenceFormulation, iterator }, queries }) => algebraFactory
        .createMappingSource(
          sourceUrl,
          referenceFormulation,
          Object.entries(queries).map(([ attribute, reference ]) => ({ variable: toVariable(attribute), reference })),
          iterator,
        ),
    },
    // Extend^a_φ(r), where ϵ is an unbound variable
    [RmlAlgebra.Types.EXTEND]: {
      transform: copy => algebraFactory.createExtend(
        <Algebra.Operation> <unknown> copy.input,
        toVariable(copy.attribute),
        <Algebra.Expression> <unknown> copy.expression,
      ),
    },
    // Project^P(r), which keeps duplicates
    [RmlAlgebra.Types.PROJECT]: {
      transform: copy => algebraFactory.createProject(
        <Algebra.Operation> <unknown> copy.input,
        copy.attributes.map(toVariable),
      ),
    },
    // EqJoin^𝕁(r₁, r₂), on the variables that each pair of 𝕁 shares, which must be bound on both sides,
    // as the join of SPARQL matches an unbound variable with any value, and EqJoin does not match ϵ
    [RmlAlgebra.Types.EQJOIN]: {
      transform: (copy) => {
        const [ left, right ] = <Algebra.Operation[]> <unknown> copy.input;
        if (copy.conditions.length === 0) {
          return algebraFactory.createJoin([ left, right ]);
        }
        return algebraFactory.createJoin([
          algebraFactory.createFilter(left, createBoundCheck(copy.conditions.map(([ attribute ]) => attribute))),
          algebraFactory.createFilter(right, createBoundCheck(copy.conditions.map(([ , attribute ]) => attribute))),
        ]);
      },
    },
    // Union(r₁, …, rₙ), which keeps duplicates, and is empty over the quad attributes without relations
    [RmlAlgebra.Types.UNION]: {
      transform: (copy) => {
        const inputs = <Algebra.Operation[]> <unknown> copy.input;
        if (inputs.length === 0) {
          return algebraFactory.createValues(Object.values(RmlAlgebra.QUAD_ATTRIBUTES).map(toVariable), []);
        }
        return inputs.length === 1 ? inputs[0] : algebraFactory.createUnion(inputs, false);
      },
    },
  }, {
    [RmlAlgebra.Types.EXPRESSION]: {
      [RmlAlgebra.ExpressionTypes.TERM]: {
        transform: ({ term }) => algebraFactory.createTermExpression(term),
      },
      [RmlAlgebra.ExpressionTypes.ATTRIBUTE]: {
        transform: ({ attribute }) => algebraFactory.createTermExpression(toVariable(attribute)),
      },
      [RmlAlgebra.ExpressionTypes.FUNCTION]: {
        // The value of toIRI is lowered with it, as the to-iri function encodes the referenced values itself
        preVisitor: orig => ({ continue: orig.function !== RmlAlgebra.Functions.TO_IRI }),
        transform: (copy, orig) => {
          const args = <Algebra.Expression[]> <unknown> copy.args;
          switch (orig.function) {
            case RmlAlgebra.Functions.CONCAT:
              return createNamed(FUNCTION_MAPPING_TO_LITERAL, [
                algebraFactory.createTermExpression(dataFactory.namedNode(XSD_STRING)),
                ...args,
              ]);
            case RmlAlgebra.Functions.TO_LITERAL:
              return createNamed(FUNCTION_MAPPING_TO_LITERAL, [ args[1], ...getParts(orig.args[0], args[0]) ]);
            case RmlAlgebra.Functions.TO_LANG_LITERAL:
              return createNamed(FUNCTION_MAPPING_TO_LANGSTR, [ args[1], ...getParts(orig.args[0], args[0]) ]);
            case RmlAlgebra.Functions.TO_BNODE:
              return createNamed(FUNCTION_INTERNAL_BLANK_NODE, args);
            case RmlAlgebra.Functions.TO_IRI:
              return lowerToIri(orig, context, toVariable);
            // IRI of SPARQL does not validate the IRI, but resolves it against the base IRI of the query instead of
            // the given one, which differs for a triples map with its own rml:baseIRI (#12)
            case RmlAlgebra.Functions.TO_UNSAFE_IRI:
              return algebraFactory.createOperatorExpression('iri', [ createNamed(FUNCTION_MAPPING_TO_LITERAL, [
                algebraFactory.createTermExpression(dataFactory.namedNode(XSD_STRING)),
                ...getParts(orig.args[0], args[0]),
              ]) ]);
            default:
              throw new Error(`The RML algebra function ${orig.function} can only be lowered into SPARQL as part of the value of toIRI`);
          }
        },
      },
    },
  });
}

/**
 * Lower toIRI(v, base) into the to-iri function, which concatenates its parts and encodes those that are variables.
 * If v concatenates encoded attributes, such as concat("person/", iriSafe(a0)), the function gets the encoding, and
 * the attributes as its variable parts; otherwise it gets no encoding, and v or the parts of its concatenation.
 * This is toIRI by definition of the to-iri function.
 * @param orig The toIRI function expression.
 * @param context The factories of the SPARQL algebra.
 * @param toVariable The variable of each attribute.
 * @return The to-iri function expression.
 * @throws Error if v encodes something else than an attribute, uses two encodings, or also concatenates an attribute
 * that is not encoded, which the translation of a mapping never gives.
 */
function lowerToIri(
  orig: RmlAlgebra.FunctionExpression,
  context: IRmlLoweringContext,
  toVariable: (attribute: RmlAlgebra.Attribute) => RDF.Variable,
): Algebra.Expression {
  const { dataFactory, algebraFactory } = context;
  const [ value, base ] = orig.args;
  const lower = (expression: RmlAlgebra.Expression): Algebra.Expression =>
    <Algebra.Expression> lowerNode(expression, context, toVariable);

  const parts = isFunction(value, RmlAlgebra.Functions.CONCAT) ? value.args : [ value ];
  const isEncoding = (part: RmlAlgebra.Expression): part is RmlAlgebra.FunctionExpression =>
    part.subType === RmlAlgebra.ExpressionTypes.FUNCTION && part.function in TO_IRI_ENCODINGS;
  const encodingPart = parts.find(isEncoding);
  const encoding = encodingPart ? TO_IRI_ENCODINGS[encodingPart.function]! : 'none';
  const createError = (): Error => new Error(
    'The RML algebra function toIRI can only be lowered into SPARQL if its value encodes all its attributes, ' +
    'and only attributes, with one encoding',
  );

  // The function encodes exactly the parts that are variables, so if it encodes, all attributes have that encoding
  const loweredParts = parts.map((part) => {
    if (isEncoding(part)) {
      const [ encoded ] = part.args;
      if (TO_IRI_ENCODINGS[part.function] !== encoding || encoded.subType !== RmlAlgebra.ExpressionTypes.ATTRIBUTE) {
        throw createError();
      }
      return algebraFactory.createTermExpression(toVariable(encoded.attribute));
    }
    if (encoding !== 'none' && part.subType === RmlAlgebra.ExpressionTypes.ATTRIBUTE) {
      throw createError();
    }
    return lower(part);
  });
  return algebraFactory.createNamedExpression(dataFactory.namedNode(FUNCTION_MAPPING_TO_IRI), [
    lower(base),
    algebraFactory.createTermExpression(dataFactory.literal(encoding)),
    ...loweredParts,
  ]);
}

/**
 * Check if an extend expression applies a given extension function.
 * @param expression The extend expression.
 * @param name The extension function.
 * @return If the expression applies the function.
 */
function isFunction(expression: RmlAlgebra.Expression, name: RmlAlgebra.Functions):
  expression is RmlAlgebra.FunctionExpression {
  return expression.subType === RmlAlgebra.ExpressionTypes.FUNCTION && expression.function === name;
}
