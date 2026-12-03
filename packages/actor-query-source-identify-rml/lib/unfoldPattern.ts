import { getVariables } from '@comunica/bus-query-source-identify';
import type { ComunicaDataFactory } from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { mapOperationVariables } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { QuadTermName } from 'rdf-terms';
import { mapTermsNested, QUAD_TERM_NAMES, someTermsNested, TRIPLE_TERM_NAMES } from 'rdf-terms';

/**
 * How the quads of a view are matched with a quad pattern.
 */
export interface IUnfoldPatternOptions {
  /**
   * If a pattern over the default graph matches the quads of all graphs.
   */
  unionDefaultGraph?: boolean;
  /**
   * If a quad is matched once per solution of a view definition that generates it, instead of once.
   */
  asVirtualBag?: boolean;
}

/**
 * A quad that a view generates once per solution of a body.
 */
export interface IViewDefinition {
  /**
   * The quad pattern to instantiate, without blank nodes.
   */
  head: Algebra.Pattern;
  /**
   * The operation whose solutions instantiate the head, which only keeps those that give a valid RDF 1.2 quad.
   */
  body: Algebra.Operation;
}

/**
 * The terms that a position of a quad admits in RDF 1.2: any term, an IRI or blank node, or an IRI.
 */
type Admitted = 'term' | 'resource' | 'iri';

/**
 * The terms admitted in each position of a quad, and of a triple term.
 */
const ADMITTED_PER_POSITION: Record<QuadTermName, Admitted> = {
  subject: 'resource',
  predicate: 'iri',
  object: 'term',
  graph: 'resource',
};

/**
 * Split construct operations into a view definition per quad of their templates.
 * A body only keeps the solutions that bind each head variable to a term that its positions admit, as a construct
 * operation generates no invalid quads, and a head with a constant that its position does not admit is left out.
 * @param constructs The construct operations that define a view.
 * @param dataFactory The factory to create terms with.
 * @return The view definitions.
 * @throws Error if a template has a blank node, which a construct operation generates anew per solution.
 */
export function createViewDefinitions(
  constructs: Algebra.Construct[],
  dataFactory: ComunicaDataFactory,
): IViewDefinition[] {
  const algebraFactory = new AlgebraFactory(dataFactory);
  return constructs.flatMap(({ template, input }) => template.flatMap((head) => {
    if (someTermsNested(head, term => term.termType === 'BlankNode')) {
      throw new Error('A view definition can not generate blank nodes in its head, only terms of its body.');
    }
    const admittedPerVariable = new Map<string, [RDF.Variable, Admitted]>();
    const isValid = QUAD_TERM_NAMES
      .every(position => admit(head[position], ADMITTED_PER_POSITION[position], admittedPerVariable));
    if (!isValid) {
      return [];
    }
    const conditions = [ ...admittedPerVariable.values() ]
      .map(([ variable, admitted ]) => createAdmittedCondition(algebraFactory, variable, admitted));
    const body = conditions.length > 0 ? algebraFactory.createFilter(input, and(algebraFactory, conditions)) : input;
    return [{ head, body }];
  }));
}

/**
 * Rewrite a quad pattern over a view into an operation over the sources that the view is defined on.
 * @param pattern The quad pattern to match with the quads of the view.
 * @param viewDefinitions The view definitions that may generate a matching quad.
 * @param dataFactory The factory to create terms with.
 * @param options How the quads of the view are matched.
 * @return An operation in which only the variables of the pattern are in scope, and that is empty if no quad can match.
 */
export function unfoldPattern(
  pattern: Algebra.Pattern,
  viewDefinitions: IViewDefinition[],
  dataFactory: ComunicaDataFactory,
  options: IUnfoldPatternOptions = {},
): Algebra.Operation {
  const algebraFactory = new AlgebraFactory(dataFactory);
  // The variables of the view definitions are named apart from those of the pattern, which is their whole scope
  const patternVariables = getVariables(pattern);
  let variableCount = 0;
  const createVariable = (): RDF.Variable => {
    let variable: RDF.Variable;
    do {
      variable = dataFactory.variable(`view${variableCount++}`);
    } while (patternVariables.some(patternVariable => patternVariable.equals(variable)));
    return variable;
  };

  const isUnionOfGraphs = options.unionDefaultGraph === true && pattern.graph.termType === 'DefaultGraph';
  // Over the union of all graphs, a triple in two graphs is two quads: the graph is kept until duplicates are removed
  const graphVariable = isUnionOfGraphs && !options.asVirtualBag ? createVariable() : undefined;
  const matches = viewDefinitions
    .map(({ head, body }) => new HeadUnification(pattern, head, isUnionOfGraphs, createVariable, algebraFactory)
      .unfold(body, graphVariable))
    .filter(match => match !== undefined);
  if (matches.length === 0) {
    // The empty union is how Comunica writes an operation without solutions, like FILTER(false)
    return algebraFactory.createUnion([]);
  }

  const solutions = matches.length === 1 ? matches[0] : algebraFactory.createUnion(matches);
  if (options.asVirtualBag) {
    return algebraFactory.createProject(solutions, patternVariables);
  }
  // The quads of a view are a set, while its definitions generate the same quad for every solution that gives it
  const distinctSolutions = algebraFactory.createDistinct(algebraFactory.createProject(
    solutions,
    graphVariable ? [ ...patternVariables, graphVariable ] : patternVariables,
  ));
  return graphVariable ? algebraFactory.createProject(distinctSolutions, patternVariables) : distinctSolutions;
}

/**
 * A term of the renamed body, or an expression over those terms, such as the subject of a triple term.
 */
type BodyValue = RDF.Term | Algebra.Expression;

/**
 * Check if a value is an RDF term, rather than an expression.
 * @param value A value of the renamed body.
 * @return If it has a term type.
 */
function isTerm(value: BodyValue): value is RDF.Term {
  return 'termType' in value;
}

/**
 * Check if a term holds no variables, also within triple terms.
 * @param term A term.
 * @return If the term is the same in every solution.
 */
function isGround(term: RDF.Term): boolean {
  return term.termType === 'Quad' ? getVariables(term).length === 0 : term.termType !== 'Variable';
}

/**
 * Collect the terms that the variables of a head term must be, and check that its constants are admitted.
 * @param term A term of a head.
 * @param admitted The terms that its position admits.
 * @param admittedPerVariable The terms that each variable must be so far, by its most restrictive position.
 * @return False if the term is a constant that its position does not admit, so that the head generates no quad.
 */
function admit(
  term: RDF.Term,
  admitted: Admitted,
  admittedPerVariable: Map<string, [RDF.Variable, Admitted]>,
): boolean {
  switch (term.termType) {
    case 'Variable': {
      const previous = admittedPerVariable.get(term.value)?.[1];
      // An IRI is a resource, which is a term
      if (!previous || admitted === 'iri' || (admitted === 'resource' && previous === 'term')) {
        admittedPerVariable.set(term.value, [ term, admitted ]);
      }
      return true;
    }
    case 'Quad':
      // A triple term is only an object, of a valid triple
      return admitted === 'term' && TRIPLE_TERM_NAMES
        .every(position => admit(term[position], ADMITTED_PER_POSITION[position], admittedPerVariable));
    case 'Literal':
      return admitted === 'term';
    default:
      // An IRI, or the default graph, which only occurs as graph
      return true;
  }
}

/**
 * Create the condition that a variable is a term that its positions admit.
 * @param algebraFactory The factory to create expressions with.
 * @param variable The variable.
 * @param admitted The terms that its positions admit.
 * @return The condition, which also requires the variable to be bound.
 */
function createAdmittedCondition(
  algebraFactory: AlgebraFactory,
  variable: RDF.Variable,
  admitted: Admitted,
): Algebra.Expression {
  const argument = [ algebraFactory.createTermExpression(variable) ];
  switch (admitted) {
    case 'iri':
      return algebraFactory.createOperatorExpression('isiri', argument);
    case 'resource':
      return algebraFactory.createOperatorExpression('||', [
        algebraFactory.createOperatorExpression('isiri', argument),
        algebraFactory.createOperatorExpression('isblank', argument),
      ]);
    default:
      return algebraFactory.createOperatorExpression('bound', argument);
  }
}

/**
 * Create the conjunction of conditions.
 * @param algebraFactory The factory to create expressions with.
 * @param conditions The conditions, at least one.
 * @return The expression that holds if all of them do.
 */
function and(algebraFactory: AlgebraFactory, conditions: Algebra.Expression[]): Algebra.Expression {
  return conditions.reduce((left, right) => algebraFactory.createOperatorExpression('&&', [ left, right ]));
}

/**
 * Unifies a quad pattern with the head of a view definition, and rewrites the pattern into the body.
 *
 * A view definition generates its head once per solution of its body, which only keeps valid RDF 1.2 quads:
 * - a head variable takes the name of the pattern variable at its position, so that the body binds it directly;
 * - a pattern variable that meets anything else, such as a constant or the subject of a triple term, is a BIND;
 * - two values that must be the same, such as those of a repeated variable, are a FILTER(sameTerm);
 * - a pattern triple term over a head variable needs `isTRIPLE` of it, and matches its SUBJECT, PREDICATE and OBJECT.
 * Every other variable of the body is renamed to a fresh one, so that it can not capture a variable of the pattern.
 * @example pattern `?s ex:name ?s` over head `?x ex:name ?y`: the body, with `?x` renamed to `?s` and `?y` to
 *   `?view0`, under `FILTER(sameTerm(?s, ?view0))`.
 */
class HeadUnification {
  /**
   * The new name of each variable of the view definition.
   */
  private readonly bodyVariableNames = new Map<string, RDF.Variable>();
  /**
   * The value that each variable of the pattern is bound to so far, in the renamed body.
   */
  private readonly patternVariableValues = new Map<string, BodyValue>();
  private readonly conditions: Algebra.Expression[] = [];
  private readonly patternVariableBinds: [RDF.Variable, BodyValue][] = [];

  /**
   * @param pattern The quad pattern to match.
   * @param head The quad pattern that the view definition generates per solution of its body.
   * @param isUnionOfGraphs If the pattern matches the quads of all graphs, so its graph is not matched.
   * @param createVariable Creates a variable that is no variable of the pattern.
   * @param algebraFactory The factory to create operations with.
   */
  public constructor(
    private readonly pattern: Algebra.Pattern,
    private readonly head: Algebra.Pattern,
    private readonly isUnionOfGraphs: boolean,
    private readonly createVariable: () => RDF.Variable,
    private readonly algebraFactory: AlgebraFactory,
  ) {}

  /**
   * Rewrite the pattern into the solutions of the body, for which the quad that the head generates matches it.
   * @param body The operation of the view definition.
   * @param graphVariable The variable to bind the graph of the generated quad to, if it must be kept.
   * @return An operation that binds the variables of the pattern, or undefined if no generated quad can match.
   */
  public unfold(body: Algebra.Operation, graphVariable?: RDF.Variable): Algebra.Operation | undefined {
    const matchedPositions = this.isUnionOfGraphs ? TRIPLE_TERM_NAMES : QUAD_TERM_NAMES;

    // 1. Name head variables after pattern variables. This is a pass of its own, so that the names do not depend on
    //    the order of the positions: `?s ex:p ?o` over head `?x ?y ?y` renames `?y` to `?o`, not to a fresh variable.
    for (const position of matchedPositions) {
      this.nameAfterPattern(this.pattern[position], this.head[position]);
    }
    // All variables of the head and body are renamed at once, so a fresh variable may share the name of a body
    // variable that is renamed itself: it only has to differ from the variables of the pattern.
    // The head is renamed in the order of its positions, so that the fresh names do not depend on how it is stored.
    for (const variable of getVariables(this.head)) {
      this.renameBodyVariable(variable);
    }
    const head = mapTermsNested<RDF.BaseQuad>(
      this.head,
      term => term.termType === 'Variable' ? this.renameBodyVariable(term) : term,
    );

    // 2. Require the generated quad to match the pattern, where the default graph only matches itself
    const isGraphMatched = this.isUnionOfGraphs ||
      (this.pattern.graph.termType === 'DefaultGraph') === (head.graph.termType === 'DefaultGraph');
    if (!isGraphMatched || !matchedPositions.every(position => this.unify(this.pattern[position], head[position]))) {
      return;
    }

    // 3. Keep the solutions that generate a matching quad, and bind the pattern variables that are not named yet
    let operation = mapOperationVariables(body, variable => this.renameBodyVariable(variable));
    if (this.conditions.length > 0) {
      operation = this.algebraFactory.createFilter(operation, and(this.algebraFactory, this.conditions));
    }
    for (const [ variable, value ] of this.patternVariableBinds) {
      operation = this.algebraFactory.createExtend(operation, variable, this.toExpression(value));
    }
    if (graphVariable && head.graph.termType !== 'DefaultGraph') {
      operation = this.algebraFactory.createExtend(operation, graphVariable, this.toExpression(head.graph));
    }
    return operation;
  }

  /**
   * Name a head variable after the pattern variable at its position, if neither is named yet, also within triple terms.
   * @param patternTerm A term of the pattern.
   * @param headTerm The term of the head at the same position.
   */
  private nameAfterPattern(patternTerm: RDF.Term, headTerm: RDF.Term): void {
    if (patternTerm.termType === 'Variable' && headTerm.termType === 'Variable' &&
      !this.patternVariableValues.has(patternTerm.value) && !this.bodyVariableNames.has(headTerm.value)) {
      this.patternVariableValues.set(patternTerm.value, patternTerm);
      this.bodyVariableNames.set(headTerm.value, patternTerm);
    } else if (patternTerm.termType === 'Quad' && headTerm.termType === 'Quad') {
      for (const position of TRIPLE_TERM_NAMES) {
        this.nameAfterPattern(patternTerm[position], headTerm[position]);
      }
    }
  }

  /**
   * Get the new name of a variable of the view definition, which is a fresh variable unless it is named already.
   * @param variable A variable of the view definition.
   * @return Its new name.
   */
  private renameBodyVariable(variable: RDF.Variable): RDF.Variable {
    let name = this.bodyVariableNames.get(variable.value);
    if (!name) {
      name = this.createVariable();
      this.bodyVariableNames.set(variable.value, name);
    }
    return name;
  }

  /**
   * Unify a term of the pattern with the value of the renamed body at its position.
   * @param patternTerm A term of the pattern.
   * @param value The value at the same position: a renamed head term, or a part of a triple term.
   * @return False if they can not be the same in any solution.
   */
  private unify(patternTerm: RDF.Term, value: BodyValue): boolean {
    if (patternTerm.termType === 'Variable') {
      const previousValue = this.patternVariableValues.get(patternTerm.value);
      if (previousValue) {
        return this.requireSame(previousValue, value);
      }
      this.patternVariableValues.set(patternTerm.value, value);
      this.patternVariableBinds.push([ patternTerm, value ]);
      return true;
    }
    if (patternTerm.termType === 'Quad' && !isGround(patternTerm)) {
      if (isTerm(value) && value.termType === 'Quad') {
        return TRIPLE_TERM_NAMES.every(position => this.unify(patternTerm[position], value[position]));
      }
      if (isTerm(value) && value.termType !== 'Variable') {
        return false;
      }
      // A value that may be a triple term is taken apart in the body
      this.conditions.push(this.createCall('istriple', [ value ]));
      return TRIPLE_TERM_NAMES
        .every(position => this.unify(patternTerm[position], this.createCall(position, [ value ])));
    }
    return this.requireSame(patternTerm, value);
  }

  /**
   * Require two values of the renamed body to be the same term.
   * @param left A value.
   * @param right Another value.
   * @return False if they are different constants, or a triple term and a constant that is none.
   */
  private requireSame(left: BodyValue, right: BodyValue): boolean {
    if (isTerm(left) && isTerm(right)) {
      if (left.equals(right)) {
        return true;
      }
      if (isGround(left) && isGround(right)) {
        return false;
      }
      if (left.termType === 'Quad' && right.termType === 'Quad') {
        return TRIPLE_TERM_NAMES.every(position => this.requireSame(left[position], right[position]));
      }
      if ((left.termType === 'Quad' && right.termType !== 'Variable') ||
        (right.termType === 'Quad' && left.termType !== 'Variable')) {
        return false;
      }
    }
    this.conditions.push(this.createCall('sameterm', [ left, right ]));
    return true;
  }

  /**
   * Create the call of a SPARQL function.
   * @param operator The name of the function.
   * @param args The values to call it on.
   * @return The expression.
   */
  private createCall(operator: string, args: BodyValue[]): Algebra.Expression {
    return this.algebraFactory.createOperatorExpression(operator, args.map(arg => this.toExpression(arg)));
  }

  /**
   * Get the expression of a value of the renamed body.
   * @param value A value.
   * @return The value itself if it is an expression, or else the expression of the term, which builds a triple term
   *   with variables with TRIPLE.
   */
  private toExpression(value: BodyValue): Algebra.Expression {
    if (!isTerm(value)) {
      return value;
    }
    if (value.termType === 'Quad' && !isGround(value)) {
      return this.createCall('triple', TRIPLE_TERM_NAMES.map(position => value[position]));
    }
    return this.algebraFactory.createTermExpression(value);
  }
}
