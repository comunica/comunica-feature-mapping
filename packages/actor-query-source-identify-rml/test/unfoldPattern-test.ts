import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { datatypeString, FUNCTION_MAPPING_TO_IRI, FUNCTION_MAPPING_TO_LITERAL } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import type { IUnfoldPatternOptions } from '../lib/unfold/unfoldPattern';
import { unfoldPattern } from '../lib/unfold/unfoldPattern';
import type { IViewDefinition } from '../lib/unfold/ViewDefinition';
import { createViewDefinitionConstructs, createViewDefinitions } from '../lib/unfold/ViewDefinition';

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
 * Create a call of a mapping function.
 * @param name The name of the function.
 * @param args Its arguments.
 * @return The call.
 */
function mappingCall(name: string, ...args: Value[]): Algebra.Expression {
  return AF.createNamedExpression(DF.namedNode(name), args.map(toExpression));
}

/**
 * Create a call of to-iri, as a lowered mapping binds the IRIs of a template.
 * @param prefix The fixed text of the template before its reference.
 * @param reference The variable of the referenced value.
 * @return The call, with the base IRI http://example.org/ and the iri encoding.
 */
function toIri(prefix: string, reference: string): Algebra.Expression {
  return mappingCall(FUNCTION_MAPPING_TO_IRI, DF.literal('http://example.org/'), DF.literal('iri'), DF.literal(prefix), reference);
}

/**
 * Create a call of to-literal, as a lowered mapping binds the literals of a template.
 * @param prefix The fixed text of the template before its reference.
 * @param reference The variable of the referenced value.
 * @return The call, with the datatype xsd:string.
 */
function toLiteral(prefix: string, reference: string): Algebra.Expression {
  return mappingCall(FUNCTION_MAPPING_TO_LITERAL, datatypeString, DF.literal(prefix), reference);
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

// The body of the view definitions, of which the heads only use x and y
const BODY = body('?x', '?y', '?z');
const constructOf = (...heads: Algebra.Pattern[]): Algebra.Construct => AF.createConstruct(BODY, heads);

/**
 * Create the renamed body of the view definition with head `?x ex:name ?y`, which only keeps valid quads.
 * @param subject The new name of x.
 * @param object The new name of y.
 * @param other The new name of z.
 * @return The body, filtered on subjects and objects that give a valid quad.
 */
function nameBody(subject: string, object: string, other: string): Algebra.Operation {
  return filter(body(subject, object, other), resource(subject), bound(object));
}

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
    return unfoldPattern(pattern, createViewDefinitions(createViewDefinitionConstructs(constructs, DF)), DF, options);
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
        .toEqual(unfolded([ '?s', '?n' ], nameBody('?s', '?n', '?view0')));
    });

    it('should not let a fresh variable capture a variable of the pattern or the body', () => {
      // The body has a variable with the name that the first fresh variable gets, and the pattern one of the second
      const construct = AF.createConstruct(
        AF.createJoin([ BODY, quad('?x', 'more', '?view0') ]),
        [ quad('?x', 'name', '?y') ],
      );
      expect(unfold(quad('?view1', 'name', '?n'), [ construct ])).toEqual(unfolded([ '?view1', '?n' ], filter(
        AF.createJoin([ body('?view1', '?n', '?view0'), quad('?view1', 'more', '?view2') ]),
        resource('?view1'),
        bound('?n'),
      )));
    });

    it('should name a head variable after a pattern variable in any of its positions', () => {
      expect(unfold(quad('?s', 'p', '?o'), [ constructOf(quad('?x', '?y', '?y')) ]))
        .toEqual(unfolded(
          [ '?s', '?o' ],
          filter(filter(body('?s', '?o', '?view0'), resource('?s'), iri('?o')), sameTerm('p', '?o')),
        ));
    });

    it('should bind a pattern variable to another one if the head generates the same term for both', () => {
      expect(unfold(quad('?s', 'same', '?o'), [ constructOf(quad('?x', 'same', '?x')) ]))
        .toEqual(unfolded([ '?s', '?o' ], bind(filter(body('?s', '?view0', '?view1'), resource('?s')), '?o', '?s')));
    });

    it('should select the generated quads with the same term for a repeated pattern variable', () => {
      const pattern = quad('?s', '?s', '?s');
      expect(unfold(pattern, [ constructOf(quad('?x', 'p', '?y')) ])).toEqual(unfolded(
        [ '?s' ],
        filter(nameBody('?s', '?view0', '?view1'), sameTerm('?s', 'p'), sameTerm('?s', '?view0')),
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
          filter(nameBody('?view0', '?view1', '?view2'), sameTerm('alice', '?view0'), sameTerm(alice, '?view1')),
          '?p',
          'name',
        )));
    });

    it('should be empty if no generated quad can match', () => {
      expect(unfold(quad('?s', 'age', '?n'), [ constructOf(quad('?x', 'name', '?y')) ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'name', '?n'), [])).toEqual(EMPTY);
    });
  });

  /**
   * Count the view definitions that a pattern unfolds into.
   * @param operation The unfolded pattern over the default graph.
   * @return The number of branches of its union, which is 1 without a union.
   */
  function countMatches(operation: Algebra.Operation): number {
    const solutions = (<Algebra.Project> (<Algebra.Distinct> operation).input).input;
    return solutions.type === 'union' ? (<Algebra.Union> solutions).input.length : 1;
  }

  describe('matching constants of the body', () => {
    // A lowered mapping binds the constant of a term map in the body, such as the class of a triples map
    const ofClass = (name: string): Algebra.Construct =>
      AF.createConstruct(bind(BODY, '?c', name), [ quad('?x', 'type', '?c') ]);
    const classBody = (subject: string, object: string, other: string, theClass: string): Algebra.Operation =>
      filter(bind(body(subject, object, other), theClass, 'Person'), resource(subject), bound(theClass));

    it('should select the generated quads with the constant of the pattern', () => {
      expect(unfold(quad('?s', 'type', 'Person'), [ ofClass('Person') ])).toEqual(unfolded(
        [ '?s' ],
        filter(classBody('?s', '?view1', '?view2', '?view0'), sameTerm('Person', '?view0')),
      ));
    });

    it('should not unfold a view definition whose body binds a head variable to another constant', () => {
      expect(unfold(quad('?s', 'type', 'Animal'), [ ofClass('Person') ])).toEqual(EMPTY);
      // Its head is named before the unification finds that, so the next one gets the next fresh variables
      expect(unfold(quad('?s', 'type', 'Person'), [ ofClass('Animal'), ofClass('Person') ])).toEqual(unfolded(
        [ '?s' ],
        filter(classBody('?s', '?view2', '?view3', '?view1'), sameTerm('Person', '?view1')),
      ));
    });

    it('should leave a variable of the pattern to the unification', () => {
      expect(unfold(quad('?s', 'type', '?o'), [ ofClass('Person') ]))
        .toEqual(unfolded([ '?s', '?o' ], classBody('?s', '?view0', '?view1', '?o')));
    });

    it('should know the constants of the variables of a triple term of the head', () => {
      const construct = AF.createConstruct(bind(BODY, '?c', 'Person'), [
        quad('?x', 'name', tripleTerm('?c', 'q', '?y')),
      ]);
      expect(unfold(quad('?s', 'name', tripleTerm('Animal', 'q', '?o')), [ construct ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'name', tripleTerm('Person', 'q', '?o')), [ construct ])).not.toEqual(EMPTY);
    });

    it('should not match a triple term with a variable that the body binds to another constant', () => {
      expect(unfold(quad('?s', 'type', tripleTerm('?a', 'q', '?b')), [ ofClass('Person') ])).toEqual(EMPTY);
    });
  });

  describe('matching constants of the head that are no IRIs', () => {
    // The optimizers write the constants that a body binds into its head
    const one = DF.literal('1');
    const counted = constructOf(quad('?x', 'count', one));
    const about = constructOf(quad('?x', 'about', tripleTerm('a', 'q', 'b')));

    it('should only match a literal with the same literal', () => {
      expect(unfold(quad('?s', 'count', one), [ counted ])).not.toEqual(EMPTY);
      expect(unfold(quad('?s', 'count', DF.literal('2')), [ counted ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'count', 'one'), [ counted ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'count', tripleTerm('?a', 'q', '?b')), [ counted ])).toEqual(EMPTY);
    });

    it('should match a triple term of the pattern with a constant triple term of the head part by part', () => {
      expect(unfold(quad('?s', 'about', tripleTerm('?a', 'q', '?b')), [ about ])).not.toEqual(EMPTY);
    });

    it('should only take apart a variable that the body binds to a constant if it is a triple term', () => {
      // A caller can know the constants of a body, which the optimizers would write into the head
      const knowing = (constant: RDF.Term): IViewDefinition =>
        ({ head: quad('?x', 'p', '?c'), body: BODY, bindings: new Map([[ 'c', { term: constant }]]) });
      const pattern = quad('?s', 'p', tripleTerm('?a', 'q', '?b'));
      expect(unfoldPattern(pattern, [ knowing(one) ], DF)).toEqual(EMPTY);
      expect(unfoldPattern(pattern, [ knowing(tripleTerm('a', 'q', 'b')) ], DF)).not.toEqual(EMPTY);
    });
  });

  describe('matching IRI templates of the body', () => {
    // A lowered mapping binds the IRI of a template with to-iri, such as the subject of a triples map
    const named = (prefix: string, head = quad('?i', 'name', '?y')): Algebra.Construct =>
      AF.createConstruct(bind(BODY, '?i', toIri(prefix, '?x')), [ head ]);

    it('should match an IRI that the template may give', () => {
      expect(unfold(quad('person/1', 'name', '?n'), [ named('http://example.org/person/') ])).not.toEqual(EMPTY);
      // A relative template gives the IRI after the base IRI
      expect(unfold(quad('person/1', 'name', '?n'), [ named('person/') ])).not.toEqual(EMPTY);
    });

    it('should not unfold a view definition whose template gives none of the term of the pattern', () => {
      expect(unfold(quad('city/1', 'name', '?n'), [ named('http://example.org/person/') ])).toEqual(EMPTY);
      const pattern = quad('person/1', 'name', '?n');
      expect(countMatches(unfold(pattern, [ named('http://example.org/city/'), named('http://example.org/person/') ])))
        .toBe(1);
    });

    it('should not match a template with a literal or a triple term, as it only gives IRIs', () => {
      const ofHead = quad('?y', 'of', '?i');
      expect(unfold(quad('?s', 'of', DF.literal('person/1')), [ named('http://example.org/person/', ofHead) ]))
        .toEqual(EMPTY);
      expect(unfold(quad('?s', 'of', tripleTerm('?a', 'q', '?b')), [ named('http://example.org/person/', ofHead) ]))
        .toEqual(EMPTY);
    });
  });

  describe('matching literal templates of the body', () => {
    // A lowered mapping binds the literal of a template with to-literal, such as the object of a predicate-object map
    const labelled = (prefix: string): Algebra.Construct =>
      AF.createConstruct(bind(BODY, '?l', toLiteral(prefix, '?y')), [ quad('?x', 'label', '?l') ]);

    it('should match a literal that the template may give', () => {
      expect(unfold(quad('?s', 'label', DF.literal('stop 1')), [ labelled('stop ') ])).not.toEqual(EMPTY);
    });

    it('should not unfold a view definition whose template gives none of the term of the pattern', () => {
      expect(unfold(quad('?s', 'label', DF.literal('route 1')), [ labelled('stop ') ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'label', DF.literal('stop 1', 'en')), [ labelled('stop ') ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'label', 'stop 1'), [ labelled('stop ') ])).toEqual(EMPTY);
    });
  });

  describe('matching the values of a repeated pattern variable', () => {
    // A pattern ?s :p ?s only matches a quad whose subject and object are the same term
    const pattern = quad('?s', 'p', '?s');
    const notEx = toIri('notEx://', '?y');

    it('should not unfold a view definition whose body binds them to terms that are never the same', () => {
      // The body binds the subject to a constant, and the object to a template that never gives it
      expect(unfold(pattern, [ AF.createConstruct(bind(bind(BODY, '?c', 'myIri'), '?i', notEx), [
        quad('?c', 'p', '?i'),
      ]) ])).toEqual(EMPTY);
      // The subject is a constant of the head
      expect(unfold(pattern, [ AF.createConstruct(bind(BODY, '?i', notEx), [ quad('myIri', 'p', '?i') ]) ]))
        .toEqual(EMPTY);
    });

    it('should unfold a view definition whose body may bind them to the same term', () => {
      const construct = AF.createConstruct(bind(bind(BODY, '?c', 'myIri'), '?i', toIri('http://example.org/', '?y')), [
        quad('?c', 'p', '?i'),
      ]);
      expect(unfold(pattern, [ construct ])).not.toEqual(EMPTY);
    });

    it('should leave a value with variables of a triple term to the unification', () => {
      // Nothing is known of a triple term with variables of the head, so its group may hold the same term
      const construct = constructOf(quad('?x', 'name', tripleTerm('?x', 'q', '?y')));
      expect(unfold(quad('?o', 'name', '?o'), [ construct ])).not.toEqual(EMPTY);
    });

    it('should compare every value of the variable with every other one', () => {
      // Nothing is known of the subject, so only the predicate and the object are never the same
      const construct = AF.createConstruct(bind(bind(BODY, '?q', 'myIri'), '?i', notEx), [ quad('?x', '?q', '?i') ]);
      expect(unfold(quad('?s', '?s', '?s'), [ construct ])).toEqual(EMPTY);
    });
  });

  describe('matching graphs', () => {
    it('should only match the default graph with the default graph', () => {
      const inGraph = (graph: TermLike): Algebra.Construct => constructOf(quad('?x', 'name', '?y', graph));
      expect(unfold(quad('?s', 'name', '?n'), [ inGraph('?y') ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'name', '?n'), [ inGraph('graph') ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'name', '?n', '?g'), [ inGraph(DF.defaultGraph()) ])).toEqual(EMPTY);
      expect(unfold(quad('?s', 'name', '?n', '?g'), [ inGraph('graph') ]))
        .toEqual(unfolded([ '?s', '?n', '?g' ], bind(nameBody('?s', '?n', '?view0'), '?g', 'graph')));
    });

    it('should match the quads of all graphs with the default graph if that is their union, once per graph', () => {
      const inGraph = (graph: TermLike): Algebra.Construct => constructOf(quad('?x', 'name', '?z', graph));
      const match = (fresh: string): Algebra.Operation =>
        filter(body('?s', fresh, '?n'), resource('?s'), bound('?n'));
      expect(unfold(
        quad('?s', 'name', '?n'),
        [ inGraph('?y'), inGraph('graph'), inGraph(DF.defaultGraph()) ],
        { unionDefaultGraph: true },
      )).toEqual(AF.createProject(AF.createDistinct(AF.createProject(
        AF.createUnion([
          // A quad is only generated if its graph is valid
          bind(
            filter(body('?s', '?view1', '?n'), resource('?s'), bound('?n'), resource('?view1')),
            '?view0',
            '?view1',
          ),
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
            nameBody('?s', '?view0', '?view1'),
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
      const validBody = filter(body('?s', '?view0', '?view1'), resource('?s'), bound('?view0'));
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
      const match = (subject: string, object: string, other: string): Algebra.Operation =>
        filter(body(subject, object, other), resource('?s'), bound('?o'));
      expect(unfold(quad('?s', '?p', '?o'), [
        constructOf(quad('?x', 'name', '?y'), quad('?y', 'nameOf', '?x')),
        constructOf(quad('?x', 'age', '?y')),
      ])).toEqual(unfolded(
        [ '?s', '?p', '?o' ],
        bind(match('?s', '?o', '?view0'), '?p', 'name'),
        bind(match('?o', '?s', '?view1'), '?p', 'nameOf'),
        bind(match('?s', '?o', '?view2'), '?p', 'age'),
      ));
    });

    it.each([
      [ 'a literal as subject', quad(DF.literal('subject'), 'name', '?y') ],
      [ 'a triple term as subject', quad(tripleTerm('a', 'b', 'c'), 'name', '?y') ],
      // RDF 1.2 has no triple terms as subjects, also not within a triple term
      [ 'an invalid triple term', quad('?x', 'name', tripleTerm(tripleTerm('a', 'b', 'c'), 'b', 'c')) ],
    ])('should not generate the invalid quads of a head with %s', (_, head) => {
      expect(unfold(quad('?s', '?p', '?o'), [ constructOf(head) ])).toEqual(EMPTY);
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
        .toThrow('A view definition can not call BNODE, RAND, UUID or STRUUID in its body');
    });
  });
});
