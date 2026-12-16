import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import type { IUnfoldPatternOptions } from '../lib/unfold/unfoldPattern';
import { unfoldPattern } from '../lib/unfold/unfoldPattern';
import { createViewDefinitions } from '../lib/unfold/ViewDefinition';

const DF = new DataFactory();
// Creates triple terms whose parts can be any term, also those that make them invalid
const TRIPLE_TERM_FACTORY = new DataFactory<RDF.BaseQuad>();
const AF = new AlgebraFactory(DF);
// The empty union is how Comunica writes an operation without solutions
const EMPTY = AF.createUnion([]);

/**
 * A term, or its shorthand: `?x` is the variable x, and any other string is the example IRI with that local name.
 */
type TermLike = RDF.Term | string;
type Value = TermLike | Algebra.Expression;

const toVariable = (shorthand: string): RDF.Variable => DF.variable(shorthand.slice(1));

function toTerm(value: TermLike): RDF.Term {
  if (typeof value !== 'string') {
    return value;
  }
  return value.startsWith('?') ? toVariable(value) : DF.namedNode(`http://example.org/${value}`);
}

function toExpression(value: Value): Algebra.Expression {
  return typeof value === 'string' || 'termType' in value ? AF.createTermExpression(toTerm(value)) : value;
}

function quad(subject: TermLike, predicate: TermLike, object: TermLike, graph?: TermLike): Algebra.Pattern {
  const graphTerm = graph === undefined ? undefined : toTerm(graph);
  return AF.createPattern(toTerm(subject), toTerm(predicate), toTerm(object), graphTerm);
}

function tripleTerm(subject: TermLike, predicate: TermLike, object: TermLike): RDF.BaseQuad {
  return TRIPLE_TERM_FACTORY.quad(toTerm(subject), toTerm(predicate), toTerm(object));
}

function call(operator: string, ...args: Value[]): Algebra.Expression {
  return AF.createOperatorExpression(operator, args.map(toExpression));
}

const bound = (variable: string): Algebra.Expression => call('bound', variable);
const iri = (variable: string): Algebra.Expression => call('isiri', variable);
const resource = (variable: string): Algebra.Expression => call('||', iri(variable), call('isblank', variable));
const sameTerm = (left: Value, right: Value): Algebra.Expression => call('sameterm', left, right);

/**
 * Create a filter that only keeps the solutions for which all conditions hold.
 * @param input The operation to filter.
 * @param conditions The conditions, at least one.
 * @return The filter on the conjunction of the conditions.
 */
function filter(input: Algebra.Operation, ...conditions: Algebra.Expression[]): Algebra.Operation {
  return AF.createFilter(input, conditions.reduce((left, right) => call('&&', left, right)));
}

function bind(input: Algebra.Operation, variable: string, value: Value): Algebra.Operation {
  return AF.createExtend(input, toVariable(variable), toExpression(value));
}

/**
 * Create the body of a view definition, over the data that the view is defined on.
 * @param subject The variable that the body binds to subjects.
 * @param object The variable that the body binds to objects.
 * @param other A variable that the body binds, but the head does not use.
 * @return The operation of the body.
 */
function body(subject: string, object: string, other: string): Algebra.Operation {
  return AF.createJoin([ quad(subject, 'data', object), quad(subject, 'other', other) ]);
}

// The body of the view definitions, of which the heads only use x and y.
// It certainly binds x to a subject and y to an object, so a head with them there needs no test of its term types.
const BODY = body('?x', '?y', '?z');
const constructOf = (...heads: Algebra.Pattern[]): Algebra.Construct => AF.createConstruct(BODY, heads);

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
   * @param patternVariables The variables of the pattern.
   * @param matches The operations of the quads that match the pattern.
   * @return The distinct solutions of the matches for the variables of the pattern.
   */
  function unfolded(patternVariables: string[], ...matches: Algebra.Operation[]): Algebra.Operation {
    return AF.createDistinct(AF.createProject(
      matches.length === 1 ? matches[0] : AF.createUnion(matches),
      patternVariables.map(toVariable),
    ));
  }

  describe('naming variables', () => {
    it('should name the variables of the head after those of the pattern, and all others apart', () => {
      expect(unfold(quad('?s', 'name', '?n'), [ constructOf(quad('?x', 'name', '?y')) ]))
        .toEqual(unfolded([ '?s', '?n' ], body('?s', '?n', '?view0')));
    });

    it('should not let a fresh variable capture a variable of the pattern or the body', () => {
      // The body has a variable with the name that the first fresh variable gets, and the pattern one of the second
      const construct = AF.createConstruct(
        AF.createJoin([ BODY, quad('?x', 'more', '?view0') ]),
        [ quad('?x', 'name', '?y') ],
      );
      expect(unfold(quad('?view1', 'name', '?n'), [ construct ])).toEqual(unfolded(
        [ '?view1', '?n' ],
        AF.createJoin([ body('?view1', '?n', '?view0'), quad('?view1', 'more', '?view2') ]),
      ));
    });

    it('should name a head variable after a pattern variable in any of its positions', () => {
      expect(unfold(quad('?s', 'p', '?o'), [ constructOf(quad('?x', '?y', '?y')) ]))
        .toEqual(unfolded(
          [ '?s', '?o' ],
          filter(filter(body('?s', '?o', '?view0'), iri('?o')), sameTerm('p', '?o')),
        ));
    });

    it('should bind a pattern variable to another one if the head generates the same term for both', () => {
      expect(unfold(quad('?s', 'same', '?o'), [ constructOf(quad('?x', 'same', '?x')) ]))
        .toEqual(unfolded([ '?s', '?o' ], bind(body('?s', '?view0', '?view1'), '?o', '?s')));
    });

    it('should select the generated quads with the same term for a repeated pattern variable', () => {
      const pattern = quad('?s', '?s', '?s');
      expect(unfold(pattern, [ constructOf(quad('?x', 'p', '?y')) ])).toEqual(unfolded(
        [ '?s' ],
        filter(body('?s', '?view0', '?view1'), sameTerm('?s', 'p'), sameTerm('?s', '?view0')),
      ));
      expect(unfold(pattern, [ constructOf(quad('p', 'p', 'p')) ]))
        .toEqual(unfolded([ '?s' ], bind(body('?view1', '?view0', '?view2'), '?s', 'p')));
      expect(unfold(pattern, [ constructOf(quad('p', 'p', 'q')) ])).toEqual(EMPTY);
    });
  });

  describe('matching constants', () => {
    it('should select the generated quads with the terms of the pattern, and bind the others', () => {
      const alice = DF.literal('Alice');
      expect(unfold(quad('alice', '?p', alice), [ constructOf(quad('?x', 'name', '?y')) ]))
        .toEqual(unfolded([ '?p' ], bind(
          filter(body('?view0', '?view1', '?view2'), sameTerm('alice', '?view0'), sameTerm(alice, '?view1')),
          '?p',
          'name',
        )));
    });

    it('should be empty if no generated quad can match', () => {
      expect(unfold(quad('?s', 'age', '?n'), [ constructOf(quad('?x', 'name', '?y')) ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'name', '?n'), [])).toEqual(EMPTY);
    });
  });

  describe('matching graphs', () => {
    it('should only match the default graph with the default graph', () => {
      const inGraph = (graph: TermLike): Algebra.Construct => constructOf(quad('?x', 'name', '?y', graph));
      expect(unfold(quad('?s', 'name', '?n'), [ inGraph('?y') ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'name', '?n'), [ inGraph('graph') ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'name', '?n', '?g'), [ inGraph(DF.defaultGraph()) ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'name', '?n', '?g'), [ inGraph('graph') ]))
        .toEqual(unfolded([ '?s', '?n', '?g' ], bind(body('?s', '?n', '?view0'), '?g', 'graph')));
    });

    it('should match the quads of all graphs with the default graph if that is their union, once per graph', () => {
      const inGraph = (graph: TermLike): Algebra.Construct => constructOf(quad('?x', 'name', '?z', graph));
      const match = (fresh: string): Algebra.Operation => body('?s', fresh, '?n');
      expect(unfold(
        quad('?s', 'name', '?n'),
        [ inGraph('?y'), inGraph('graph'), inGraph(DF.defaultGraph()) ],
        { unionDefaultGraph: true },
      )).toEqual(AF.createProject(AF.createDistinct(AF.createProject(
        AF.createUnion([
          // A quad is only generated if its graph is valid
          bind(filter(body('?s', '?view1', '?n'), resource('?view1')), '?view0', '?view1'),
          bind(match('?view2'), '?view0', 'graph'),
          match('?view3'),
        ]),
        [ '?s', '?n', '?view0' ].map(toVariable),
      )), [ '?s', '?n' ].map(toVariable)));
      // A named graph is still only that graph
      expect(unfold(quad('?s', 'name', '?n', 'other'), [ inGraph('graph') ], { unionDefaultGraph: true }))
        .toEqual(EMPTY);
    });
  });

  describe('matching triple terms', () => {
    it('should take apart a head variable that may be a triple term', () => {
      expect(unfold(quad('?s', 'name', tripleTerm('?a', 'q', '?a')), [ constructOf(quad('?x', 'name', '?y')) ]))
        .toEqual(unfolded([ '?s', '?a' ], bind(
          filter(
            body('?s', '?view0', '?view1'),
            call('istriple', '?view0'),
            sameTerm('q', call('predicate', '?view0')),
            sameTerm(call('subject', '?view0'), call('object', '?view0')),
          ),
          '?a',
          call('subject', '?view0'),
        )));
    });

    it('should build a head triple term with variables, and match it part by part', () => {
      const one = DF.literal('1');
      const construct = constructOf(quad('?x', 'name', tripleTerm('?x', 'q', '?y')));
      const validBody = body('?s', '?view0', '?view1');
      expect(unfold(quad('?s', 'name', '?o'), [ construct ]))
        .toEqual(unfolded([ '?s', '?o' ], bind(validBody, '?o', call('triple', '?s', 'q', '?view0'))));
      expect(unfold(quad('?s', 'name', tripleTerm('?a', 'q', one)), [ construct ]))
        .toEqual(unfolded([ '?s', '?a' ], bind(filter(validBody, sameTerm(one, '?view0')), '?a', '?s')));
      // A triple term without variables is matched part by part too
      expect(unfold(quad('?s', 'name', tripleTerm('alice', 'q', one)), [ construct ]))
        .toEqual(unfolded([ '?s' ], filter(validBody, sameTerm('alice', '?s'), sameTerm(one, '?view0'))));
      expect(unfold(quad('?s', 'name', tripleTerm('alice', 'other', one)), [ construct ])).toEqual(EMPTY);
    });

    it('should only match a triple term with a triple term', () => {
      expect(unfold(quad('?s', 'name', 'o'), [ constructOf(quad('?x', 'name', tripleTerm('?x', 'q', '?y'))) ]))
        .toEqual(EMPTY);
      expect(unfold(quad('?s', 'name', tripleTerm('?a', 'q', '?b')), [ constructOf(quad('?x', 'name', 'o')) ]))
        .toEqual(EMPTY);
    });
  });

  describe('over view definitions', () => {
    it('should unite the matches of all heads of all view definitions', () => {
      expect(unfold(quad('?s', '?p', '?o'), [
        constructOf(quad('?x', 'name', '?y'), quad('?y', 'nameOf', '?x')),
        constructOf(quad('?x', 'age', '?y')),
      ])).toEqual(unfolded(
        [ '?s', '?p', '?o' ],
        bind(body('?s', '?o', '?view0'), '?p', 'name'),
        // The body binds y to any term, of which only resources are subjects
        bind(filter(body('?o', '?s', '?view1'), resource('?s')), '?p', 'nameOf'),
        bind(body('?s', '?o', '?view2'), '?p', 'age'),
      ));
    });

    it.each([
      [ 'a literal as subject', quad(DF.literal('subject'), 'name', '?y') ],
      [ 'a triple term as subject', quad(tripleTerm('a', 'b', 'c'), 'name', '?y') ],
      // RDF 1.2 has no triple terms as subjects, also not within a triple term
      [ 'an invalid triple term', quad('?x', 'name', tripleTerm(tripleTerm('a', 'b', 'c'), 'b', 'c')) ],
      // The body only binds l to a literal
      [ 'a variable that is never a subject', quad('?l', 'name', '?y') ],
    ])('should not generate the invalid quads of a head with %s', (_, head) => {
      const construct = AF.createConstruct(bind(BODY, '?l', DF.literal('l')), [ head ]);
      expect(unfold(quad('?s', '?p', '?o'), [ construct ])).toEqual(EMPTY);
    });

    it('should test the term types of a head where its body does not guarantee them', () => {
      // An OPTIONAL may leave z unbound, and an unknown function gives any term
      const construct = AF.createConstruct(
        bind(AF.createLeftJoin(quad('?x', 'data', '?y'), quad('?x', 'other', '?z')), '?w', call('ex:f', '?y')),
        [ quad('?w', 'name', '?z') ],
      );
      expect(unfold(quad('?s', 'name', '?o'), [ construct ])).toEqual(unfolded([ '?s', '?o' ], filter(
        bind(
          AF.createLeftJoin(quad('?view1', 'data', '?view0'), quad('?view1', 'other', '?o')),
          '?s',
          call('ex:f', '?view0'),
        ),
        resource('?s'),
        bound('?o'),
      )));
    });

    it('should reject a head with a blank node', () => {
      const head = quad('?x', 'name', tripleTerm(DF.blankNode('b'), 'q', 'o'));
      expect(() => unfold(quad('?s', '?p', '?o'), [ constructOf(head) ]))
        .toThrow('A view definition can not generate blank nodes in its head, only terms of its body.');
    });

    it.each([ 'bnode', 'rand', 'uuid', 'struuid' ])('should reject a body that calls %s', (operator) => {
      // Every call gives another term, so the quads of a view definition would differ for every unfolded pattern
      const construct = AF.createConstruct(bind(BODY, '?w', call(operator)), [
        quad('?x', 'name', '?w'),
      ]);
      expect(() => unfold(quad('?s', 'name', '?o'), [ construct ]))
        .toThrow(`A view definition can not call ${operator.toUpperCase()} in its body, as every call gives another term.`);
    });
  });
});
