import type { ComunicaDataFactory, IQuerySourceWrapper } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import type { MappingAlgebraFactory } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { getRmlSchema, RmlAlgebra, RmlAlgebraTransformer } from '../rmlAlgebra';
import { RmlVocabulary } from '../RmlVocabulary';

// Lowering the RML algebra into the SPARQL algebra of Comunica, extended with the SOURCE operation.
// The file algebra-equivalence.md at the root of the repository argues why each step is faithful.

/**
 * The factories to create the SPARQL algebra with, and what the lowering needs to know of the outside world.
 */
export interface IRmlLoweringContext {
  dataFactory: ComunicaDataFactory;
  algebraFactory: MappingAlgebraFactory;
  /**
   * Get the identified query source that the SOURCE operation of a logical source reads.
   * @param logicalSource The logical source of a source operator.
   * @return The query source, which is assigned to the SOURCE operation.
   */
  getQuerySource: (logicalSource: RmlAlgebra.LogicalSource) => IQuerySourceWrapper;
  /**
   * The scope of the blank nodes that toBNode generates, which parameterizes its function S2B:
   * the same value gives the same blank node within a scope only.
   */
  blankNodeScope: string;
}

/**
 * The prefix of the IRI of the SPARQL function of each function of the RML algebra, such as
 * <internal://rml-algebra/concat>, which {@link optimizeExpressions} rewrites into functions that engines implement.
 */
export const RML_ALGEBRA_FUNCTION_PREFIX = 'internal://rml-algebra/';

/**
 * The term types that an extend expression can evaluate to, besides ϵ.
 */
type RmlTermTypes = ReadonlySet<RDF.Term['termType']>;

/**
 * The term types that each extension function gives, besides ϵ.
 */
const FUNCTION_TERM_TYPES: Record<RmlAlgebra.Functions, RmlTermTypes> = {
  [RmlAlgebra.Functions.CONCAT]: new Set([ 'Literal' ]),
  [RmlAlgebra.Functions.IRI_SAFE]: new Set([ 'Literal' ]),
  [RmlAlgebra.Functions.URI_SAFE]: new Set([ 'Literal' ]),
  [RmlAlgebra.Functions.TO_IRI]: new Set([ 'NamedNode' ]),
  [RmlAlgebra.Functions.TO_UNSAFE_IRI]: new Set([ 'NamedNode' ]),
  [RmlAlgebra.Functions.TO_BNODE]: new Set([ 'BlankNode' ]),
  [RmlAlgebra.Functions.TO_LITERAL]: new Set([ 'Literal' ]),
  [RmlAlgebra.Functions.TO_LANG_LITERAL]: new Set([ 'Literal' ]),
};

/**
 * The term types that each quad attribute must have for a tuple to give a quad (Definition 3).
 */
const VALID_TERM_TYPES: Record<keyof typeof RmlAlgebra.QUAD_ATTRIBUTES, RmlTermTypes> = {
  subject: new Set([ 'NamedNode', 'BlankNode' ]),
  predicate: new Set([ 'NamedNode' ]),
  object: new Set([ 'NamedNode', 'BlankNode', 'Literal' ]),
  graph: new Set([ 'NamedNode', 'BlankNode' ]),
};

const rmlAlgebraTransformer = new RmlAlgebraTransformer();

/**
 * Lower the RML algebra of a mapping into a distinct union of constructs that give the RDF dataset of Definition 3.
 * @param operation The RML algebra of the mapping, with the attributes subject, predicate, object and graph.
 * @param context The factories of the SPARQL algebra, and the query sources of the logical sources.
 * @return The distinct union of {@link lowerRmlDataset}, which gives each quad of the dataset once.
 */
export function lowerRmlMapping(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Distinct {
  const { algebraFactory } = context;
  const constructs = lowerRmlDataset(operation, context);
  let quads: Algebra.Operation;
  if (constructs.length === 0) {
    quads = algebraFactory.createConstruct(algebraFactory.createValues([], []), []);
  } else if (constructs.length === 1) {
    quads = constructs[0];
  } else {
    quads = algebraFactory.createUnion(constructs);
  }
  return algebraFactory.createDistinct(quads);
}

/**
 * Lower the RDF dataset of Definition 3 that a relation gives into constructs, one per relation of a union.
 * The quads of all constructs are the quads of the dataset, possibly more than once.
 * @param operation The relation, with the attributes subject, predicate, object and graph.
 * @param context The factories of the SPARQL algebra, and the query sources of the logical sources.
 * @return The constructs, with constant quad attributes in their template and only valid quads.
 * @throws Error if an operator is not defined on its operands, or the relation lacks a quad attribute.
 */
export function lowerRmlDataset(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Construct[] {
  const schema = getRmlSchema(operation);
  const missing = Object.values(RmlAlgebra.QUAD_ATTRIBUTES).filter(attribute => !schema.has(attribute));
  if (missing.length > 0) {
    throw new Error(`The relation of an RDF dataset lacks the attributes ${missing.join(', ')}`);
  }
  return lowerCheckedDataset(operation, context);
}

/**
 * {@link lowerRmlDataset}, for a relation of which the schema is checked.
 * @param operation The relation, with the attributes subject, predicate, object and graph.
 * @param context The factories of the SPARQL algebra, and the query sources of the logical sources.
 * @return The constructs.
 */
function lowerCheckedDataset(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Construct[] {
  // Definition 3 takes each tuple on its own, so the dataset of a union is the union of the datasets
  if (operation.type === RmlAlgebra.Types.UNION) {
    return operation.input.flatMap(input => lowerCheckedDataset(input, context));
  }

  const { dataFactory, algebraFactory } = context;
  const { constants, expressions, operation: peeled } = peelConstantQuadAttributes(operation);
  const lowered = lowerCheckedOperation(peeled, context);

  // The term of each quad attribute in the template: its constant, or its variable
  const template: Partial<Record<keyof typeof RmlAlgebra.QUAD_ATTRIBUTES, RDF.Term>> = {};
  const conditions: Algebra.Expression[] = [];
  for (const attribute of Object.values(RmlAlgebra.QUAD_ATTRIBUTES)) {
    const constant = constants[attribute];
    if (constant) {
      // A constant that is not valid at its position gives no quads at all
      if (!VALID_TERM_TYPES[attribute].has(constant.termType)) {
        return [];
      }
      template[attribute] = constant;
    } else {
      template[attribute] = dataFactory.variable(attribute);
      conditions.push(...createValidityConditions(context, attribute, expressions[attribute]));
    }
  }

  const createConstruct = (graph: RDF.Term, graphConditions: Algebra.Expression[]): Algebra.Construct =>
    algebraFactory.createConstruct(
      algebraFactory.createConjunctiveFilter(lowered, [ ...conditions, ...graphConditions ]),
      [ algebraFactory.createPattern(template.subject!, template.predicate!, template.object!, graph) ],
    );

  // The graph rml:defaultGraph is the default graph
  const defaultGraph = dataFactory.namedNode(RmlVocabulary.defaultGraph);
  const graph = template.graph!;
  if (graph.termType !== 'Variable') {
    return [ createConstruct(graph.equals(defaultGraph) ? dataFactory.defaultGraph() : graph, []) ];
  }

  // A SPARQL expression can not give the default graph, so a construct per kind of graph selects its tuples
  const constructs = [];
  const isDefaultGraph = algebraFactory.createOperatorExpression('sameterm', [
    algebraFactory.createTermExpression(graph),
    algebraFactory.createTermExpression(defaultGraph),
  ]);
  if (getTermTypes(expressions.graph)?.has('NamedNode') ?? true) {
    constructs.push(createConstruct(dataFactory.defaultGraph(), [ isDefaultGraph ]));
  }
  constructs.push(createConstruct(graph, [ algebraFactory.createOperatorExpression('!', [ isDefaultGraph ]) ]));
  return constructs;
}

/**
 * The result of {@link peelConstantQuadAttributes}.
 */
interface IPeeledRelation {
  /**
   * The constant of each quad attribute that an extend operator on top of the relation gave.
   */
  constants: Partial<Record<RmlAlgebra.Attribute, RDF.NamedNode | RDF.Literal>>;
  /**
   * The extend expression of each other quad attribute that an extend operator on top of the relation gives.
   */
  expressions: Partial<Record<RmlAlgebra.Attribute, RmlAlgebra.Expression>>;
  /**
   * The relation without the extend operators of the constants.
   */
  operation: RmlAlgebra.Operation;
}

/**
 * Take the extend operators that give a quad attribute a constant IRI or literal out of the project and extend
 * operators on top of a relation, so that the constants can go into the template of a construct.
 * By Propositions 1 and 6 of the paper, such an extend operator can be moved to the top if no extend operator
 * above it reads its attribute, and every project operator above it keeps it.
 * A blank node stays, as a blank node in a template is a fresh one per solution.
 * @param operation The relation.
 * @return The constants, the other expressions of the quad attributes, and the remaining relation.
 */
function peelConstantQuadAttributes(operation: RmlAlgebra.Operation): IPeeledRelation {
  const quadAttributes = new Set<RmlAlgebra.Attribute>(Object.values(RmlAlgebra.QUAD_ATTRIBUTES));
  const constants: IPeeledRelation['constants'] = {};
  const expressions: IPeeledRelation['expressions'] = {};
  // The attributes that the operators above read, and those that each project operator above keeps
  const readAbove = new Set<RmlAlgebra.Attribute>();
  const projectionsAbove: Set<RmlAlgebra.Attribute>[] = [];

  const peel = (current: RmlAlgebra.Operation): RmlAlgebra.Operation => {
    if (current.type === RmlAlgebra.Types.PROJECT) {
      projectionsAbove.push(new Set(current.attributes));
      const input = peel(current.input);
      projectionsAbove.pop();
      const attributes = current.attributes.filter(attribute => !(attribute in constants));
      // A construct without variables only needs the relation to have a tuple, which a projection keeps
      return attributes.length > 0 ? { ...current, input, attributes } : input;
    }
    if (current.type === RmlAlgebra.Types.EXTEND) {
      const { attribute, expression } = current;
      const isPeelable = quadAttributes.has(attribute) &&
        expression.subType === RmlAlgebra.ExpressionTypes.TERM &&
        expression.term.termType !== 'BlankNode' &&
        !readAbove.has(attribute) &&
        projectionsAbove.every(projection => projection.has(attribute));
      if (isPeelable) {
        constants[attribute] = <RDF.NamedNode | RDF.Literal> expression.term;
        return peel(current.input);
      }
      // Only the topmost extend operator of an attribute gives its values, as a projection dropped any other
      if (quadAttributes.has(attribute) && !(attribute in expressions)) {
        expressions[attribute] = expression;
      }
      return { ...current, input: peelReading(getAttributes(expression), () => peel(current.input)) };
    }
    if (current.type === RmlAlgebra.Types.EQJOIN) {
      // By Proposition 5 of the paper, an extend operator of a constant can move out of either operand of an equijoin
      return {
        ...current,
        input: peelReading(current.conditions.flat(), () => [ peel(current.input[0]), peel(current.input[1]) ]),
      };
    }
    return current;
  };

  // Peel below an operator that reads the given attributes
  const peelReading = <T>(attributes: RmlAlgebra.Attribute[], peelInput: () => T): T => {
    const newlyRead = [ ...new Set(attributes) ].filter(read => !readAbove.has(read));
    for (const read of newlyRead) {
      readAbove.add(read);
    }
    const input = peelInput();
    for (const read of newlyRead) {
      readAbove.delete(read);
    }
    return input;
  };

  return { operation: peel(operation), constants, expressions };
}

/**
 * Get the attributes that an extend expression reads, attrs(φ) of the paper.
 * @param expression The extend expression.
 * @return The attributes, possibly repeated.
 */
function getAttributes(expression: RmlAlgebra.Expression): RmlAlgebra.Attribute[] {
  switch (expression.subType) {
    case RmlAlgebra.ExpressionTypes.TERM:
      return [];
    case RmlAlgebra.ExpressionTypes.ATTRIBUTE:
      return [ expression.attribute ];
    case RmlAlgebra.ExpressionTypes.FUNCTION:
      return expression.args.flatMap(getAttributes);
  }
}

/**
 * Get the term types that an extend expression can evaluate to, besides ϵ.
 * @param expression The extend expression, if known.
 * @return The term types, or undefined if they are not known.
 */
function getTermTypes(expression: RmlAlgebra.Expression | undefined): RmlTermTypes | undefined {
  if (expression?.subType === RmlAlgebra.ExpressionTypes.TERM) {
    return new Set([ expression.term.termType ]);
  }
  // The values of an attribute, or of an unknown function, can be any term
  if (expression?.subType === RmlAlgebra.ExpressionTypes.FUNCTION) {
    return FUNCTION_TERM_TYPES[<RmlAlgebra.Functions> expression.function];
  }
}

/**
 * Create the conditions under which the variable of a quad attribute has a term type that is valid at its position.
 * A construct already skips an unbound variable, which is where the attribute is ϵ.
 * @param context The factories of the SPARQL algebra.
 * @param attribute The quad attribute.
 * @param expression The extend expression that gives it, if known.
 * @return No conditions if the extend expression only gives valid terms, or else the condition on its term type.
 */
function createValidityConditions(
  context: IRmlLoweringContext,
  attribute: keyof typeof RmlAlgebra.QUAD_ATTRIBUTES,
  expression: RmlAlgebra.Expression | undefined,
): Algebra.Expression[] {
  const { dataFactory, algebraFactory } = context;
  const valid = VALID_TERM_TYPES[attribute];
  const termTypes = getTermTypes(expression) ?? new Set([ 'NamedNode', 'BlankNode', 'Literal' ]);
  if ([ ...termTypes ].every(termType => valid.has(termType))) {
    return [];
  }
  const argument = [ algebraFactory.createTermExpression(dataFactory.variable(attribute)) ];
  const isIri = algebraFactory.createOperatorExpression('isiri', argument);
  const isBlank = algebraFactory.createOperatorExpression('isblank', argument);
  return [ valid.has('BlankNode') ? algebraFactory.createOperatorExpression('||', [ isIri, isBlank ]) : isIri ];
}

/**
 * Lower an operator of the RML algebra, after its operands, and its extend expressions, after their arguments.
 * @param operation The operator.
 * @param context The factories of the SPARQL algebra, and the query sources of the logical sources.
 * @return The SPARQL algebra that gives the relation of the operator, as solutions with a variable per attribute,
 *   which is unbound where the attribute is ϵ, and with those variables in scope.
 * @throws Error if an operator is not defined on its operands, as the lowering is only faithful for those.
 */
export function lowerRmlOperation(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Operation {
  getRmlSchema(operation);
  return lowerCheckedOperation(operation, context);
}

/**
 * {@link lowerRmlOperation}, for an operator of which the schema is checked.
 * @param operation The operator.
 * @param context The factories of the SPARQL algebra, and the query sources of the logical sources.
 * @return The SPARQL algebra that gives the relation of the operator.
 */
function lowerCheckedOperation(operation: RmlAlgebra.Operation, context: IRmlLoweringContext): Algebra.Operation {
  const { dataFactory, algebraFactory, getQuerySource } = context;
  const createTerm = (term: RDF.Term): Algebra.Expression => algebraFactory.createTermExpression(term);
  const toVariable = (attribute: RmlAlgebra.Attribute): RDF.Variable => dataFactory.variable(attribute);
  const filterBound = (input: Algebra.Operation, variables: RDF.Variable[]): Algebra.Operation => algebraFactory
    .createConjunctiveFilter(input, variables
      .map(variable => algebraFactory.createOperatorExpression('bound', [ createTerm(variable) ])));

  const operationCallbacks = {
    // The SOURCE operation gives a solution per record and combination of the values of its references
    [RmlAlgebra.Types.SOURCE]: {
      transform: (_: unknown, { logicalSource, queries }: RmlAlgebra.Source) => algebraFactory.createMappingSource(
        getQuerySource(logicalSource),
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
    // The right side binds each right attribute to the variable of its left one, or compares it if that variable is
    // already in scope, as an extend would not be defined then.
    // Both sides must bind the join variables, as SPARQL matches an unbound variable with any value.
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
      // Each function f becomes the SPARQL function <internal://rml-algebra/f>, a functional form that takes an
      // argument that errors as ϵ, and errors where f gives ϵ
      [RmlAlgebra.ExpressionTypes.FUNCTION]: {
        transform: (copy: { args: unknown }, orig: RmlAlgebra.FunctionExpression) => algebraFactory
          .createNamedExpression(
            dataFactory.namedNode(`${RML_ALGEBRA_FUNCTION_PREFIX}${orig.function}`),
            <Algebra.Expression[]> copy.args,
          ),
      },
    },
  };

  return <Algebra.Operation> rmlAlgebraTransformer
    .transformNodeSpecific(operation, operationCallbacks, expressionCallbacks);
}
