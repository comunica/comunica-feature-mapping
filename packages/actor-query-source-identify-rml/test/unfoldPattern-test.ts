import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import type { IUnfoldPatternOptions } from '../lib/unfold/unfoldPattern';
import { unfoldPattern } from '../lib/unfold/unfoldPattern';
import { createViewDefinitions } from '../lib/unfold/ViewDefinition';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const variable = (name: string): RDF.Variable => DF.variable(name);
const ex = (localName: string): RDF.NamedNode => DF.namedNode(`http://example.org/${localName}`);
const term = (value: RDF.Term): Algebra.Expression => AF.createTermExpression(value);
// The empty union is how Comunica writes an operation without solutions
const EMPTY = AF.createUnion([]);

/**
 * Create the call of a SPARQL function.
 * @param operator The name of the function.
 * @param args The expressions to call it on.
 * @return The expression.
 */
function call(operator: string, ...args: Algebra.Expression[]): Algebra.Expression {
  return AF.createOperatorExpression(operator, args);
}

const bound = (name: string): Algebra.Expression => call('bound', term(variable(name)));
const iri = (name: string): Algebra.Expression => call('isiri', term(variable(name)));

/**
 * Create the condition that a variable is an IRI or a blank node.
 * @param name The name of the variable.
 * @return The expression.
 */
function resource(name: string): Algebra.Expression {
  return call('||', iri(name), call('isblank', term(variable(name))));
}

/**
 * Create the expression that tests if two terms are the same.
 * @param left A term.
 * @param right Another term.
 * @return The expression.
 */
function sameTerm(left: RDF.Term, right: RDF.Term): Algebra.Expression {
  return call('sameterm', term(left), term(right));
}

/**
 * Create the conjunction of expressions.
 * @param conditions The expressions, at least one.
 * @return The expression that holds if all of them do.
 */
function and(...conditions: Algebra.Expression[]): Algebra.Expression {
  return conditions.reduce((left, right) => AF.createOperatorExpression('&&', [ left, right ]));
}

/**
 * Create the body of a view definition, over the data that the view is defined on.
 * @param subject The name of the variable that the body binds to subjects.
 * @param object The name of the variable that the body binds to objects.
 * @param other The name of a variable that the body binds, but the head does not use.
 * @return The operation of the body.
 */
function body(subject: string, object: string, other: string): Algebra.Operation {
  return AF.createJoin([
    AF.createPattern(variable(subject), ex('data'), variable(object)),
    AF.createPattern(variable(subject), ex('other'), variable(other)),
  ]);
}

/**
 * Create a construct operation that generates one quad per solution of a body over the variables x, y and z.
 * @param head The quad to generate.
 * @return The construct operation.
 */
function constructOf(head: Algebra.Pattern): Algebra.Construct {
  return AF.createConstruct(body('x', 'y', 'z'), [ head ]);
}

/**
 * The match of `?s ex:name ?n` with head `?x ex:name ?y`, which binds an unused body variable to a fresh one.
 */
const NAME_MATCH = AF.createFilter(body('s', 'n', 'view0'), and(resource('s'), bound('n')));

describe('unfoldPattern', () => {
  /**
   * Unfold a pattern over the view definitions of construct operations.
   * @param pattern The pattern.
   * @param constructs The construct operations.
   * @param options How the quads of the view are matched.
   * @return The unfolded operation.
   */
  function unfold(
    pattern: Algebra.Pattern,
    constructs: Algebra.Construct[],
    options?: IUnfoldPatternOptions,
  ): Algebra.Operation {
    return unfoldPattern(pattern, createViewDefinitions(constructs, DF), DF, options);
  }

  /**
   * Create the operation that a pattern unfolds into.
   * @param patternVariables The names of the variables of the pattern.
   * @param matches The operations of the quads that match the pattern.
   * @return The distinct solutions of the matches for the variables of the pattern.
   */
  function unfolded(patternVariables: string[], ...matches: Algebra.Operation[]): Algebra.Operation {
    return AF.createDistinct(AF.createProject(
      matches.length === 1 ? matches[0] : AF.createUnion(matches),
      patternVariables.map(variable),
    ));
  }

  it('should name the variables of the head after those of the pattern, and all others apart', () => {
    expect(unfold(
      AF.createPattern(variable('s'), ex('name'), variable('n')),
      [ constructOf(AF.createPattern(variable('x'), ex('name'), variable('y'))) ],
    )).toEqual(unfolded([ 's', 'n' ], NAME_MATCH));
  });

  it('should not let a fresh variable capture a variable of the pattern or the body', () => {
    // The body has a variable with the name that the first fresh variable gets, and the pattern one of the second
    const construct = AF.createConstruct(
      AF.createJoin([ body('x', 'y', 'z'), AF.createPattern(variable('x'), ex('more'), variable('view0')) ]),
      [ AF.createPattern(variable('x'), ex('name'), variable('y')) ],
    );
    expect(unfold(AF.createPattern(variable('view1'), ex('name'), variable('n')), [ construct ])).toEqual(unfolded(
      [ 'view1', 'n' ],
      AF.createFilter(
        AF.createJoin([
          body('view1', 'n', 'view0'),
          AF.createPattern(variable('view1'), ex('more'), variable('view2')),
        ]),
        and(resource('view1'), bound('n')),
      ),
    ));
  });

  it('should be empty if no generated quad can match', () => {
    const head = AF.createPattern(variable('x'), ex('name'), variable('y'));
    expect(unfold(AF.createPattern(variable('s'), ex('age'), variable('n')), [ constructOf(head) ])).toEqual(EMPTY);
    expect(unfold(AF.createPattern(variable('s'), ex('name'), variable('n')), [])).toEqual(EMPTY);
    // A head that generates no valid quad matches nothing
    expect(unfold(
      AF.createPattern(variable('s'), variable('p'), variable('o')),
      [ constructOf(AF.createPattern(DF.literal('subject'), ex('name'), variable('y'))) ],
    )).toEqual(EMPTY);
  });

  it('should select the generated quads with the terms of the pattern, and bind the others', () => {
    expect(unfold(
      AF.createPattern(ex('alice'), variable('p'), DF.literal('Alice')),
      [ constructOf(AF.createPattern(variable('x'), ex('name'), variable('y'))) ],
    )).toEqual(unfolded([ 'p' ], AF.createExtend(
      AF.createFilter(
        AF.createFilter(body('view0', 'view1', 'view2'), and(resource('view0'), bound('view1'))),
        and(sameTerm(ex('alice'), variable('view0')), sameTerm(DF.literal('Alice'), variable('view1'))),
      ),
      variable('p'),
      term(ex('name')),
    )));
  });

  it('should bind a pattern variable to another one if the head generates the same term for both', () => {
    expect(unfold(
      AF.createPattern(variable('s'), ex('same'), variable('o')),
      [ constructOf(AF.createPattern(variable('x'), ex('same'), variable('x'))) ],
    )).toEqual(unfolded([ 's', 'o' ], AF.createExtend(
      AF.createFilter(body('s', 'view0', 'view1'), resource('s')),
      variable('o'),
      term(variable('s')),
    )));
  });

  it('should select the generated quads with the same term for a repeated pattern variable', () => {
    const pattern = AF.createPattern(variable('s'), variable('s'), variable('s'));
    expect(unfold(pattern, [ constructOf(AF.createPattern(variable('x'), ex('p'), variable('y'))) ]))
      .toEqual(unfolded([ 's' ], AF.createFilter(
        AF.createFilter(body('s', 'view0', 'view1'), and(resource('s'), bound('view0'))),
        and(sameTerm(variable('s'), ex('p')), sameTerm(variable('s'), variable('view0'))),
      )));
    expect(unfold(pattern, [ constructOf(AF.createPattern(ex('p'), ex('p'), ex('p'))) ]))
      .toEqual(unfolded([ 's' ], AF.createExtend(body('view1', 'view0', 'view2'), variable('s'), term(ex('p')))));
    expect(unfold(pattern, [ constructOf(AF.createPattern(ex('p'), ex('p'), ex('q'))) ])).toEqual(EMPTY);
  });

  it('should name a head variable after a pattern variable in any of its positions', () => {
    expect(unfold(
      AF.createPattern(variable('s'), ex('p'), variable('o')),
      [ constructOf(AF.createPattern(variable('x'), variable('y'), variable('y'))) ],
    )).toEqual(unfolded([ 's', 'o' ], AF.createFilter(
      AF.createFilter(body('s', 'o', 'view0'), and(resource('s'), iri('o'))),
      sameTerm(ex('p'), variable('o')),
    )));
  });

  it('should only match the default graph with the default graph', () => {
    const inGraph = (graph: RDF.Term): Algebra.Construct =>
      constructOf(AF.createPattern(variable('x'), ex('name'), variable('y'), graph));
    const pattern = (graph: RDF.Term): Algebra.Pattern =>
      AF.createPattern(variable('s'), ex('name'), variable('n'), graph);
    expect(unfold(pattern(DF.defaultGraph()), [ inGraph(variable('y')) ])).toEqual(EMPTY);
    expect(unfold(pattern(DF.defaultGraph()), [ inGraph(ex('graph')) ])).toEqual(EMPTY);
    expect(unfold(pattern(variable('g')), [ inGraph(DF.defaultGraph()) ])).toEqual(EMPTY);
    expect(unfold(pattern(variable('g')), [ inGraph(ex('graph')) ])).toEqual(unfolded(
      [ 's', 'n', 'g' ],
      AF.createExtend(
        NAME_MATCH,
        variable('g'),
        term(ex('graph')),
      ),
    ));
  });

  it('should match the quads of all graphs with the default graph if that is their union, once per graph', () => {
    const inGraph = (graph: RDF.Term): Algebra.Construct =>
      constructOf(AF.createPattern(variable('x'), ex('name'), variable('z'), graph));
    const match = (fresh: string): Algebra.Operation =>
      AF.createFilter(body('s', fresh, 'n'), and(resource('s'), bound('n')));
    expect(unfold(
      AF.createPattern(variable('s'), ex('name'), variable('n')),
      [ inGraph(variable('y')), inGraph(ex('graph')), inGraph(DF.defaultGraph()) ],
      { unionDefaultGraph: true },
    )).toEqual(AF.createProject(AF.createDistinct(AF.createProject(
      AF.createUnion([
        // A quad is only generated if its graph is valid
        AF.createExtend(
          AF.createFilter(body('s', 'view1', 'n'), and(resource('s'), bound('n'), resource('view1'))),
          variable('view0'),
          term(variable('view1')),
        ),
        AF.createExtend(match('view2'), variable('view0'), term(ex('graph'))),
        match('view3'),
      ]),
      [ variable('s'), variable('n'), variable('view0') ],
    )), [ variable('s'), variable('n') ]));
    // A named graph is still only that graph
    expect(unfold(
      AF.createPattern(variable('s'), ex('name'), variable('n'), ex('other')),
      [ inGraph(ex('graph')) ],
      { unionDefaultGraph: true },
    )).toEqual(EMPTY);
  });

  it('should take apart a head variable that may be a triple term', () => {
    expect(unfold(
      AF.createPattern(variable('s'), ex('name'), DF.quad(variable('a'), ex('q'), variable('a'))),
      [ constructOf(AF.createPattern(variable('x'), ex('name'), variable('y'))) ],
    )).toEqual(unfolded([ 's', 'a' ], AF.createExtend(
      AF.createFilter(AF.createFilter(body('s', 'view0', 'view1'), and(resource('s'), bound('view0'))), and(
        call('istriple', term(variable('view0'))),
        call('sameterm', term(ex('q')), call('predicate', term(variable('view0')))),
        call('sameterm', call('subject', term(variable('view0'))), call('object', term(variable('view0')))),
      )),
      variable('a'),
      call('subject', term(variable('view0'))),
    )));
  });

  it('should build a head triple term with variables, and match it part by part', () => {
    const tripleTerm = DF.quad(variable('x'), ex('q'), variable('y'));
    const construct = constructOf(AF.createPattern(variable('x'), ex('name'), tripleTerm));
    expect(unfold(AF.createPattern(variable('s'), ex('name'), variable('o')), [ construct ])).toEqual(unfolded(
      [ 's', 'o' ],
      AF.createExtend(
        AF.createFilter(body('s', 'view0', 'view1'), and(resource('s'), bound('view0'))),
        variable('o'),
        call('triple', term(variable('s')), term(ex('q')), term(variable('view0'))),
      ),
    ));
    const literalObject = DF.quad(variable('a'), ex('q'), DF.literal('1'));
    const groundObjectPattern = AF.createPattern(variable('s'), ex('name'), literalObject);
    expect(unfold(groundObjectPattern, [ construct ]))
      .toEqual(unfolded([ 's', 'a' ], AF.createExtend(
        AF.createFilter(
          AF.createFilter(body('s', 'view0', 'view1'), and(resource('s'), bound('view0'))),
          sameTerm(DF.literal('1'), variable('view0')),
        ),
        variable('a'),
        term(variable('s')),
      )));
    // A triple term only matches a triple term
    expect(unfold(AF.createPattern(variable('s'), ex('name'), ex('o')), [ construct ])).toEqual(EMPTY);
    expect(unfold(
      AF.createPattern(variable('s'), ex('name'), DF.quad(variable('a'), ex('q'), variable('b'))),
      [ constructOf(AF.createPattern(variable('x'), ex('name'), ex('o'))) ],
    )).toEqual(EMPTY);
  });

  it('should only generate a triple term as object, of a valid triple', () => {
    const pattern = AF.createPattern(variable('s'), variable('p'), variable('o'));
    const groundTripleTerm = DF.quad(ex('a'), ex('b'), ex('c'));
    expect(unfold(pattern, [ constructOf(AF.createPattern(groundTripleTerm, ex('name'), variable('y'))) ]))
      .toEqual(EMPTY);
    // RDF 1.2 has no triple terms as subjects
    const invalidTripleTerm = DF.quad(groundTripleTerm, ex('b'), ex('c'));
    expect(unfold(pattern, [ constructOf(AF.createPattern(variable('x'), ex('name'), invalidTripleTerm)) ]))
      .toEqual(EMPTY);
  });

  it('should reject a head with a blank node', () => {
    expect(() => unfold(
      AF.createPattern(variable('s'), variable('p'), variable('o')),
      [ constructOf(AF.createPattern(variable('x'), ex('name'), DF.quad(DF.blankNode('b'), ex('q'), ex('o')))) ],
    )).toThrow('A view definition can not generate blank nodes in its head, only terms of its body.');
  });

  it.each([ 'bnode', 'rand', 'uuid', 'struuid' ])('should reject a body that calls %s', (operator) => {
    // Every call gives another term, so the quads of a view definition would differ for every unfolded pattern
    const freshTerm = AF.createExtend(body('x', 'y', 'z'), variable('w'), call(operator));
    expect(() => unfold(
      AF.createPattern(variable('s'), ex('name'), variable('o')),
      [ AF.createConstruct(freshTerm, [ AF.createPattern(variable('x'), ex('name'), variable('w')) ]) ],
    )).toThrow('A view definition can not call BNODE, RAND, UUID or STRUUID in its body');
  });

  it('should unite the matches of all heads of all view definitions', () => {
    const construct = constructOf(AF.createPattern(variable('x'), ex('name'), variable('y')));
    construct.template.push(AF.createPattern(variable('y'), ex('nameOf'), variable('x')));
    const match = (subject: string, object: string, other: string): Algebra.Operation =>
      AF.createFilter(body(subject, object, other), and(resource('s'), bound('o')));
    expect(unfold(
      AF.createPattern(variable('s'), variable('p'), variable('o')),
      [ construct, constructOf(AF.createPattern(variable('x'), ex('age'), variable('y'))) ],
    )).toEqual(unfolded(
      [ 's', 'p', 'o' ],
      AF.createExtend(match('s', 'o', 'view0'), variable('p'), term(ex('name'))),
      AF.createExtend(match('o', 's', 'view1'), variable('p'), term(ex('nameOf'))),
      AF.createExtend(match('s', 'o', 'view2'), variable('p'), term(ex('age'))),
    ));
  });
});
