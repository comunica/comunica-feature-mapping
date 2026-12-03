import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import { unfoldPattern } from '../lib/unfoldPattern';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const variable = (name: string): RDF.Variable => DF.variable(name);
const ex = (localName: string): RDF.NamedNode => DF.namedNode(`http://example.org/${localName}`);
const term = (value: RDF.Term): Algebra.Expression => AF.createTermExpression(value);
const bound = (name: string): Algebra.Expression => AF.createOperatorExpression('bound', [ term(variable(name)) ]);

/**
 * Create the expression that tests if two terms are the same.
 * @param left A term.
 * @param right Another term.
 * @return The expression.
 */
function sameTerm(left: RDF.Term, right: RDF.Term): Algebra.Expression {
  return AF.createOperatorExpression('sameterm', [ term(left), term(right) ]);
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
 * Create a view definition that generates one quad per solution of a body over the variables x, y and z.
 * @param head The quad to generate.
 * @return The construct operation.
 */
function viewDefinition(head: Algebra.Pattern): Algebra.Construct {
  return AF.createConstruct(body('x', 'y', 'z'), [ head ]);
}

describe('unfoldPattern', () => {
  /**
   * Unfold a pattern over view definitions.
   * @param pattern The pattern.
   * @param viewDefinitions The view definitions.
   * @return The unfolded operation.
   */
  function unfold(pattern: Algebra.Pattern, ...viewDefinitions: Algebra.Construct[]): Algebra.Operation {
    return unfoldPattern(pattern, viewDefinitions, DF);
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
      viewDefinition(AF.createPattern(variable('x'), ex('name'), variable('y'))),
    )).toEqual(unfolded([ 's', 'n' ], AF.createFilter(body('s', 'n', 'view0'), and(bound('s'), bound('n')))));
  });

  it('should name the variables of a view definition apart from those of the pattern', () => {
    expect(unfold(
      AF.createPattern(variable('view0'), ex('name'), variable('view2')),
      viewDefinition(AF.createPattern(ex('alice'), ex('name'), variable('y'))),
    )).toEqual(unfolded([ 'view0', 'view2' ], AF.createExtend(
      AF.createFilter(body('view1', 'view2', 'view3'), bound('view2')),
      variable('view0'),
      term(ex('alice')),
    )));
  });

  it('should not let a fresh variable capture a variable of the body', () => {
    // The body has a variable with the name that the first fresh variable gets
    const construct = AF.createConstruct(
      AF.createJoin([ body('x', 'y', 'z'), AF.createPattern(variable('x'), ex('more'), variable('view0')) ]),
      [ AF.createPattern(variable('x'), ex('name'), variable('y')) ],
    );
    expect(unfold(AF.createPattern(variable('s'), ex('name'), variable('n')), construct)).toEqual(unfolded(
      [ 's', 'n' ],
      AF.createFilter(
        AF.createJoin([ body('s', 'n', 'view0'), AF.createPattern(variable('s'), ex('more'), variable('view1')) ]),
        and(bound('s'), bound('n')),
      ),
    ));
  });

  it('should be empty if no generated quad can match', () => {
    const empty = AF.createUnion([]);
    const head = AF.createPattern(variable('x'), ex('name'), variable('y'));
    expect(unfold(AF.createPattern(variable('s'), ex('age'), variable('n')), viewDefinition(head))).toEqual(empty);
    expect(unfold(AF.createPattern(variable('s'), ex('name'), variable('n')))).toEqual(empty);
  });

  it('should select the generated quads with the terms of the pattern', () => {
    expect(unfold(
      AF.createPattern(ex('alice'), ex('name'), DF.literal('Alice')),
      viewDefinition(AF.createPattern(variable('x'), ex('name'), DF.literal('Alice'))),
    )).toEqual(unfolded([], AF.createFilter(
      body('view0', 'view1', 'view2'),
      and(bound('view0'), sameTerm(ex('alice'), variable('view0'))),
    )));
  });

  it('should bind the variables of the pattern to the terms of the head', () => {
    expect(unfold(
      AF.createPattern(variable('s'), variable('p'), variable('o')),
      viewDefinition(AF.createPattern(ex('alice'), ex('name'), variable('y'))),
    )).toEqual(unfolded([ 's', 'p', 'o' ], AF.createExtend(
      AF.createExtend(
        AF.createFilter(body('view0', 'o', 'view1'), bound('o')),
        variable('s'),
        term(ex('alice')),
      ),
      variable('p'),
      term(ex('name')),
    )));
  });

  it('should bind a pattern variable to another one if the head generates the same term for both', () => {
    expect(unfold(
      AF.createPattern(variable('s'), ex('same'), variable('o')),
      viewDefinition(AF.createPattern(variable('x'), ex('same'), variable('x'))),
    )).toEqual(unfolded([ 's', 'o' ], AF.createExtend(
      AF.createFilter(body('s', 'view0', 'view1'), bound('s')),
      variable('o'),
      term(variable('s')),
    )));
  });

  it('should select the generated quads with the same term for a repeated pattern variable', () => {
    const pattern = AF.createPattern(variable('s'), variable('s'), variable('s'));
    expect(unfold(pattern, viewDefinition(AF.createPattern(variable('x'), ex('p'), variable('y')))))
      .toEqual(unfolded([ 's' ], AF.createFilter(
        body('s', 'view0', 'view1'),
        and(bound('s'), bound('view0'), sameTerm(variable('s'), ex('p')), sameTerm(variable('s'), variable('view0'))),
      )));
    expect(unfold(pattern, viewDefinition(AF.createPattern(ex('p'), ex('p'), ex('p')))))
      .toEqual(unfolded(
        [ 's' ],
        AF.createExtend(body('view1', 'view0', 'view2'), variable('s'), term(ex('p'))),
      ));
    expect(unfold(pattern, viewDefinition(AF.createPattern(ex('p'), ex('p'), ex('q'))))).toEqual(AF.createUnion([]));
  });

  it('should name a head variable after a pattern variable in any of its positions', () => {
    expect(unfold(
      AF.createPattern(variable('s'), ex('p'), variable('o')),
      viewDefinition(AF.createPattern(variable('x'), variable('y'), variable('y'))),
    )).toEqual(unfolded([ 's', 'o' ], AF.createFilter(
      body('s', 'o', 'view0'),
      and(bound('s'), bound('o'), sameTerm(ex('p'), variable('o'))),
    )));
  });

  it('should only match the default graph with the default graph', () => {
    const inGraph = (graph: RDF.Term): Algebra.Pattern =>
      AF.createPattern(variable('x'), ex('name'), variable('y'), graph);
    const pattern = (graph: RDF.Term): Algebra.Pattern =>
      AF.createPattern(variable('s'), ex('name'), variable('n'), graph);
    const empty = AF.createUnion([]);
    expect(unfold(pattern(DF.defaultGraph()), viewDefinition(inGraph(variable('y'))))).toEqual(empty);
    expect(unfold(pattern(DF.defaultGraph()), viewDefinition(inGraph(ex('graph'))))).toEqual(empty);
    expect(unfold(pattern(variable('g')), viewDefinition(inGraph(DF.defaultGraph())))).toEqual(empty);
    expect(unfold(pattern(variable('g')), viewDefinition(inGraph(ex('graph'))))).toEqual(unfolded(
      [ 's', 'n', 'g' ],
      AF.createExtend(
        AF.createFilter(body('s', 'n', 'view0'), and(bound('s'), bound('n'))),
        variable('g'),
        term(ex('graph')),
      ),
    ));
  });

  it('should match the quads of all graphs with the default graph if that is their union', () => {
    const pattern = AF.createPattern(variable('s'), ex('name'), variable('n'));
    const inGraph = (graph: RDF.Term): Algebra.Construct =>
      viewDefinition(AF.createPattern(variable('x'), ex('name'), variable('z'), graph));
    expect(unfoldPattern(
      pattern,
      [ inGraph(variable('y')), inGraph(ex('graph')), inGraph(DF.defaultGraph()) ],
      DF,
      { unionDefaultGraph: true },
    )).toEqual(unfolded(
      [ 's', 'n' ],
      // A quad is only generated if its graph is bound
      AF.createFilter(body('s', 'view0', 'n'), and(bound('s'), bound('n'), bound('view0'))),
      AF.createFilter(body('s', 'view1', 'n'), and(bound('s'), bound('n'))),
      AF.createFilter(body('s', 'view2', 'n'), and(bound('s'), bound('n'))),
    ));
    // A named graph is still only that graph
    expect(unfoldPattern(
      AF.createPattern(variable('s'), ex('name'), variable('n'), ex('other')),
      [ inGraph(ex('graph')) ],
      DF,
      { unionDefaultGraph: true },
    )).toEqual(AF.createUnion([]));
  });

  it('should keep the solutions that generate the same quad for a view that is a bag', () => {
    expect(unfoldPattern(
      AF.createPattern(variable('s'), ex('name'), variable('n')),
      [ viewDefinition(AF.createPattern(variable('x'), ex('name'), variable('y'))) ],
      DF,
      { asVirtualBag: true },
    )).toEqual(AF.createProject(
      AF.createFilter(body('s', 'n', 'view0'), and(bound('s'), bound('n'))),
      [ variable('s'), variable('n') ],
    ));
  });

  it('should not match triple terms', () => {
    const tripleTerm = DF.quad(variable('a'), ex('b'), variable('c'));
    expect(unfold(
      AF.createPattern(variable('s'), ex('name'), tripleTerm),
      viewDefinition(AF.createPattern(variable('x'), ex('name'), variable('y'))),
    )).toEqual(AF.createUnion([]));
  });

  it('should unite the matches of all heads of all view definitions', () => {
    const construct = viewDefinition(AF.createPattern(variable('x'), ex('name'), variable('y')));
    construct.template.push(AF.createPattern(variable('y'), ex('nameOf'), variable('x')));
    const match = (subject: string, object: string, other: string): Algebra.Operation =>
      AF.createFilter(body(subject, object, other), and(bound('s'), bound('o')));
    expect(unfold(
      AF.createPattern(variable('s'), variable('p'), variable('o')),
      construct,
      viewDefinition(AF.createPattern(variable('x'), ex('age'), variable('y'))),
    )).toEqual(unfolded(
      [ 's', 'p', 'o' ],
      AF.createExtend(match('s', 'o', 'view0'), variable('p'), term(ex('name'))),
      AF.createExtend(match('o', 's', 'view1'), variable('p'), term(ex('nameOf'))),
      AF.createExtend(match('s', 'o', 'view2'), variable('p'), term(ex('age'))),
    ));
  });
});
