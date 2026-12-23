import { AlgebraFactory } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { createTransformationContext, DF, getKnownBindingOfTerm, getKnownStringValue } from '../../lib';
import { BindingClusterSet } from '../../lib/cpVars/BindingClusterSet';
import { RangeSet } from '../../lib/cpVars/RangeSet';
import { datatypeBoolean, datatypeInteger } from '../../lib/cpVars/rdfDatatypes';
import { parseQuery } from './sparql-util';

const c = createTransformationContext(new AlgebraFactory());
const prefixes = 'PREFIX : <ex://>\nPREFIX map: <internal://mapping/>\nPREFIX xsd: <http://www.w3.org/2001/XMLSchema#>\n';

/**
 * Get the groups that the BINDs of a group graph pattern give, and that its filter equates.
 * @param pattern The BINDs, and optionally a filter on one `sameTerm`.
 * @param stringLiteralNames The variables that are known to be bound to xsd:string literals.
 * @return The groups.
 */
function groupsOf(pattern: string, stringLiteralNames: string[] = []): BindingClusterSet {
  const groups = new BindingClusterSet(c);
  for (const name of stringLiteralNames) {
    groups.assertKnownBinding(name, getKnownStringValue());
  }
  const bindAll = (operation: Algebra.Operation): void => {
    if (operation.type === 'extend') {
      bindAll(operation.input);
      groups.bind(operation.variable, operation.expression);
    } else if (operation.type === 'filter') {
      bindAll(operation.input);
      const [ left, right ] = (<Algebra.OperatorExpression> operation.expression).args;
      groups.equate(left, right);
    }
  };
  bindAll((<Algebra.Project> parseQuery(`${prefixes}SELECT * WHERE { ${pattern} }`)).input);
  return groups;
}

/**
 * Check if a set binds two variables to the same term.
 * @param groups The set.
 * @param left The name of a variable.
 * @param right The name of another variable.
 * @return If they are in one group.
 */
function areEqual(groups: BindingClusterSet, left: string, right: string): boolean {
  return groups.getGroup(left) === groups.getGroup(right);
}

/**
 * Get the term that a set binds a variable to.
 * @param groups The set.
 * @param name The name of the variable.
 * @return The term, if it is known.
 */
function termOf(groups: BindingClusterSet, name: string): RDF.Term | undefined {
  return groups.termOf(groups.getGroup(name));
}

/**
 * Create the expression of a variable or constant.
 * @param term The term.
 * @return The expression.
 */
function expressionOf(term: RDF.Term): Algebra.Expression {
  return c.AF.createTermExpression(term);
}

describe('BindingClusterSet', () => {
  it('tells apart constants that are written alike', () => {
    // An unsafe template does not check its IRIs, so it may give one that is written as a literal is
    const groups = groupsOf('BIND(map:to-iri("", "unsafe", "\\"a\\"") AS ?iri) BIND("a" AS ?literal)');
    expect(termOf(groups, 'iri')).toEqual(DF.namedNode('"a"'));
    expect(termOf(groups, 'literal')).toEqual(DF.literal('a'));
    expect(areEqual(groups, 'iri', 'literal')).toBe(false);
  });

  describe('groups the variables bound to the same term', () => {
    it('for copies, with the variable bound first as representative', () => {
      const groups = groupsOf('BIND(?z AS ?y) BIND(?y AS ?x)');
      expect(groups.valuesOf(groups.getGroup('x'))).toEqual([ 'z', 'y', 'x' ]);
      expect(groups.representativeOf(groups.getGroup('x'))).toBe('z');
    });

    it('for calls of the same function on equal arguments, also once those become equal', () => {
      expect(areEqual(groupsOf('BIND(UCASE(?a) AS ?x) BIND(?a AS ?b) BIND(UCASE(?b) AS ?y)'), 'x', 'y')).toBe(true);
      expect(areEqual(groupsOf('BIND(UCASE(?a) AS ?x) BIND(UCASE(?b) AS ?y)'), 'x', 'y')).toBe(false);
      expect(areEqual(groupsOf('BIND(UCASE(?a) AS ?x) BIND(LCASE(?a) AS ?y)'), 'x', 'y')).toBe(false);
      const nested = 'BIND(:f(UCASE(?a), ?c) AS ?x) BIND(:f(UCASE(?b), ?c) AS ?y)';
      expect(areEqual(groupsOf(nested), 'x', 'y')).toBe(false);
      expect(areEqual(groupsOf(`${nested} FILTER(sameTerm(?a, ?b))`), 'x', 'y')).toBe(true);
    });

    it('for the same constants', () => {
      const groups = groupsOf('BIND(:a AS ?x) BIND(:b AS ?y) BIND(:a AS ?z)');
      expect(areEqual(groups, 'x', 'z')).toBe(true);
      expect(areEqual(groups, 'x', 'y')).toBe(false);
    });

    it('for an expression over the variables of another set, which it creates once', () => {
      const groups = groupsOf('BIND(UCASE(STR(?a)) AS ?x) BIND(map:to-literal(xsd:string, "stop ", ?a, "!") AS ?y)');
      const groupOfVariable = (name: string): number => groups.getGroup(name === 'other' ? 'a' : name);
      const groupOf = (expression: string): number => groups.getGroupOfExpression((<Algebra.Extend>
        (<Algebra.Project> parseQuery(`${prefixes}SELECT * WHERE { BIND(${expression} AS ?bound) }`)).input).expression, groupOfVariable);
      expect(groupOf('UCASE(STR(?other))')).toBe(groups.getGroup('x'));
      expect(groupOf('map:to-literal(xsd:string, "stop ", ?other, "!")')).toBe(groups.getGroup('y'));
      expect(groupOf('map:to-literal(xsd:string, "stop ", STR(?other), "!")')).toBe(groups.getGroup('y'));
      const tripleTermGroup = groupOf('<<( ?other :p :b )>>');
      const { revision } = groups;
      expect(groupOf('TRIPLE(?other, :p, :b)')).toBe(tripleTermGroup);
      expect(groups.revision).toBe(revision);
    });

    it('for triple terms, whose positions are equal in turn', () => {
      const pattern = 'BIND(TRIPLE(?a, :p, ?b) AS ?x) BIND(TRIPLE(?c, :p, ?d) AS ?y)';
      expect(areEqual(groupsOf(`${pattern} FILTER(sameTerm(?x, ?y))`), 'b', 'd')).toBe(true);
      const upward = groupsOf('BIND(TRIPLE(?a, :p, ?b) AS ?x) BIND(<<( ?a :p ?b )>> AS ?y)');
      expect(areEqual(upward, 'x', 'y')).toBe(true);
    });

    it('for triple terms of constants, also where one holds another', () => {
      const nested = groupsOf('BIND(TRIPLE(:a, :p, :b) AS ?y) BIND(TRIPLE(:a, :p, ?y) AS ?x) BIND(OBJECT(?x) AS ?z)');
      expect(areEqual(nested, 'y', 'z')).toBe(true);
      const equated = groupsOf('BIND(TRIPLE(:a, :p, ?y) AS ?x) FILTER(sameTerm(?y, <<( :a :p :b )>>))');
      expect(equated.isContradictory).toBe(false);
      expect(termOf(equated, 'y')?.termType).toBe('Quad');
    });

    it('for term generators, whose part texts are equal in turn if their values split in one way', () => {
      const split = groupsOf(
        `BIND(map:to-literal(xsd:string, "stop ", ?a) AS ?x) BIND(map:to-literal(xsd:string, "stop ", ?b) AS ?y)
        BIND(STR(?a) AS ?s) BIND(STR(?b) AS ?t) FILTER(sameTerm(?x, ?y))`,
      );
      expect(areEqual(split, 's', 't')).toBe(true);
      expect(areEqual(split, 'a', 'b')).toBe(false);
      const ambiguous = 'BIND(map:to-literal(xsd:string, ?a, ?b) AS ?x) BIND(map:to-literal(xsd:string, ?a, ?c) AS ?y)';
      expect(areEqual(groupsOf(`${ambiguous} FILTER(sameTerm(?x, ?y))`, [ 'b', 'c' ]), 'b', 'c')).toBe(false);
      expect(areEqual(groupsOf(`${ambiguous} FILTER(sameTerm(?b, ?c))`), 'x', 'y')).toBe(true);
    });

    it('for templates whose encoded values are equal', () => {
      const templatesOf = (encoding: string): string =>
        `BIND(map:to-iri("ex://", "${encoding}", "ex://s/", ?a) AS ?x)
        BIND(map:to-iri("ex://", "${encoding}", "ex://t/", ?a) AS ?y)
        BIND(map:to-iri("ex://", "${encoding}", "ex://s/", ?b) AS ?z) FILTER(sameTerm(?a, ?b))`;
      for (const encoding of [ 'iri', 'uri' ]) {
        const groups = groupsOf(templatesOf(encoding));
        expect(areEqual(groups, 'x', 'z')).toBe(true);
        expect(areEqual(groups, 'x', 'y')).toBe(false);
      }
      const nested = groupsOf(
        `BIND(map:iri-safe(?a) AS ?safe) BIND(map:to-iri("ex://", "iri", "ex://s/", ?safe) AS ?x)
        BIND(map:to-iri("ex://", "iri", "ex://s/", map:iri-safe(?a)) AS ?y)
        BIND(map:to-iri("ex://", "iri", "ex://s/", ?a) AS ?z)`,
      );
      expect(areEqual(nested, 'y', 'z')).toBe(true);
      // The template encodes the encoded value again
      expect(areEqual(nested, 'x', 'z')).toBe(false);
    });

    it('for xsd:string literals and their string values', () => {
      const pattern = 'BIND(STR(?a) AS ?x) BIND(map:to-literal(xsd:string, ?a) AS ?y)';
      expect(areEqual(groupsOf(pattern), 'x', 'y')).toBe(true);
      expect(areEqual(groupsOf(pattern), 'a', 'x')).toBe(false);
      expect(areEqual(groupsOf(pattern, [ 'a' ]), 'a', 'x')).toBe(true);
      // Whichever is known first
      for (const equation of [ 'sameTerm(?a, ?b)', 'sameTerm(?b, ?a)' ]) {
        expect(areEqual(groupsOf(`${pattern} FILTER(${equation})`, [ 'b' ]), 'b', 'x')).toBe(true);
      }
      const later = groupsOf(pattern);
      later.assertKnownBinding('a', getKnownStringValue());
      expect(areEqual(later, 'a', 'x')).toBe(true);
    });
  });

  describe('knows terms', () => {
    it('of calls on constants, also once their arguments become constants', () => {
      expect(termOf(groupsOf('BIND(STR(:a) AS ?x)'), 'x')).toEqual(DF.literal('ex://a'));
      const later = groupsOf(
        `BIND(STR(?a) AS ?x) BIND(isLITERAL(?a) AS ?l) BIND(UCASE(?a) AS ?u)
        BIND(map:to-iri("ex://", "iri", "ex://s/", ?a) AS ?y) FILTER(sameTerm(?a, "b c"))`,
      );
      expect(termOf(later, 'x')).toEqual(DF.literal('b c'));
      expect(termOf(later, 'y')).toEqual(DF.namedNode('ex://s/b%20c'));
      expect(termOf(later, 'l')).toEqual(DF.literal('true', datatypeBoolean));
      // Not evaluated here
      expect(termOf(later, 'u')).toBeUndefined();
    });

    it('of the parts of a shape that is a constant', () => {
      const pattern = 'BIND(map:to-literal(xsd:string, "stop ", ?a) AS ?x) FILTER(sameTerm(?x, "stop 2"))';
      expect(termOf(groupsOf(pattern), 'a')).toBeUndefined();
      expect(termOf(groupsOf(pattern, [ 'a' ]), 'a')).toEqual(DF.literal('2'));
      const triple = groupsOf('BIND(TRIPLE(?a, :p, ?b) AS ?x) FILTER(sameTerm(?x, <<( :s :p "o" )>>))');
      expect(termOf(triple, 'b')).toEqual(DF.literal('o'));
    });

    it('as what a variable is known to be bound to', () => {
      const groups = groupsOf('BIND(map:to-literal(xsd:string, "stop ", ?a) AS ?x) BIND(:a AS ?y)');
      expect(groups.knownBindingOf('x')).toEqual([{ termKind: DF.literal(''), words: [[ 'stop ', undefined ]]}]);
      expect(groups.knownBindingOf('y')).toEqual(getKnownBindingOfTerm(DF.namedNode('ex://a')));
      expect(groups.knownBindingOf('a')).toBeUndefined();
      expect(groups.knownBindingOf('unbound')).toBeUndefined();
      // The first is kept
      groups.assertKnownBinding('x', getKnownStringValue());
      expect(groups.knownBindingOf('x')).toMatchObject([{ words: [[ 'stop ', undefined ]]}]);
      // Unless another says more
      groups.assertKnownBinding('z', [ DF.literal(''), DF.literal('', datatypeInteger) ]
        .map(termKind => ({ termKind, words: [[ undefined ]]})));
      groups.assertKnownBinding('z', getKnownStringValue());
      expect(groups.knownBindingOf('z')).toEqual(getKnownStringValue());
    });
  });

  describe('is contradictory', () => {
    it('where no term is bound to a variable', () => {
      const contradictory = [
        'BIND(:a AS ?x) FILTER(sameTerm(?x, :b))',
        'BIND(map:to-literal(xsd:string, "stop ", ?a) AS ?x) FILTER(sameTerm(?x, "route 2"))',
        'BIND(map:to-iri("ex://", "iri", "ex://s/", ?a) AS ?x) FILTER(sameTerm(?x, "ex://s/1"))',
        'BIND(TRIPLE(?a, :p, ?b) AS ?x) FILTER(sameTerm(?x, :a))',
        'BIND(TRIPLE(?a, :p, ?b) AS ?x) FILTER(sameTerm(?x, ?b))',
        `BIND(map:to-iri("ex://", "iri", "ex://s/", ?a) AS ?x)
        BIND(map:to-iri("ex://", "iri", "ex://t/", ?b) AS ?y) FILTER(sameTerm(?x, ?y))`,
        `BIND(TRIPLE(?a, :p, ?b) AS ?x) BIND(map:to-literal(xsd:string, "stop ", ?a) AS ?y) FILTER(sameTerm(?x, ?y))`,
      ];
      for (const pattern of contradictory) {
        expect({ pattern, isContradictory: groupsOf(pattern).isContradictory })
          .toEqual({ pattern, isContradictory: true });
      }
      expect(groupsOf('BIND(:a AS ?x) FILTER(sameTerm(?x, ?y))').isContradictory).toBe(false);
    });

    it('where a variable is bound to a term of another term type', () => {
      const groups = groupsOf('BIND(map:to-iri("ex://", "iri", "ex://s/", ?a) AS ?x)');
      groups.assertTermTypeRange('x', new RangeSet([ 'NamedNode', 'BlankNode' ]));
      expect(groups.isContradictory).toBe(false);
      groups.assertTermTypeRange('x', new RangeSet([ 'Literal' ]));
      expect(groups.isContradictory).toBe(true);
    });

    it('where a variable is known to be bound to another term, and stays so', () => {
      const integer = [{ termKind: DF.literal('', datatypeInteger), words: [[ undefined ]]}];
      const constant = groupsOf('BIND("a" AS ?x)');
      constant.assertKnownBinding('x', integer);
      expect(constant.isContradictory).toBe(true);
      const known = groupsOf('', [ 'x' ]);
      known.equate(expressionOf(DF.variable('x')), expressionOf(DF.literal('1', datatypeInteger)));
      expect(known.isContradictory).toBe(true);
      known.equate(expressionOf(DF.variable('y')), expressionOf(DF.variable('z')));
      expect(known.isContradictory).toBe(true);
    });
  });

  it('forgets the variables that a projection hides, but not what it knows of the others', () => {
    const groups = groupsOf('BIND(:a AS ?x) BIND(?x AS ?y) BIND(UCASE(?z) AS ?u)').restrictedTo(new Set([ 'y', 'u' ]));
    groups.bind(DF.variable('x'), expressionOf(DF.namedNode('ex://b')));
    expect(groups.isContradictory).toBe(false);
    expect(termOf(groups, 'x')).toEqual(DF.namedNode('ex://b'));
    expect(termOf(groups, 'y')).toEqual(DF.namedNode('ex://a'));
    expect(groups.groupOf('z')).toBeUndefined();
    expect(groups.namesDeterminedBy([ 'u' ])).toEqual(new Set([ 'u', 'x', 'y' ]));
  });

  it('copies all it knows into a clone, which changes on its own', () => {
    const groups = groupsOf('BIND(:a AS ?x) BIND(UCASE(?a) AS ?y)');
    const clone = groups.clone();
    clone.bind(DF.variable('z'), c.AF.createOperatorExpression('ucase', [ expressionOf(DF.variable('a')) ]));
    expect(areEqual(clone, 'y', 'z')).toBe(true);
    expect(termOf(clone, 'x')).toEqual(DF.namedNode('ex://a'));
    expect(groups.groupOf('z')).toBeUndefined();

    // The clone finds the calls that read ?a and ?b, which become equal in it only
    const calls = groupsOf('BIND(UCASE(?a) AS ?x) BIND(UCASE(?b) AS ?y)');
    const equated = calls.clone();
    equated.equate(c.AF.createTermExpression(DF.variable('a')), c.AF.createTermExpression(DF.variable('b')));
    expect(areEqual(equated, 'x', 'y')).toBe(true);
    expect(areEqual(calls, 'x', 'y')).toBe(false);
  });

  describe('gives the variables that others determine', () => {
    it('upwards through calls, and downwards through shapes', () => {
      const pattern = `BIND(map:to-literal(xsd:string, "stop ", ?a) AS ?key) BIND(UCASE(?a) AS ?name)
        BIND(:f(?name, ?b) AS ?other)`;
      expect(groupsOf(pattern, [ 'a' ]).namesDeterminedBy([ 'key' ])).toEqual(new Set([ 'key', 'a', 'name' ]));
      expect(groupsOf(pattern).namesDeterminedBy([ 'key' ])).toEqual(new Set([ 'key' ]));
      expect(groupsOf(pattern).namesDeterminedBy([ 'a', 'b' ])).toEqual(new Set([ 'a', 'b', 'key', 'name', 'other' ]));
    });

    it('with constants, which nothing needs to determine', () => {
      const pattern = 'BIND("en" AS ?language) BIND(TRIPLE(?a, :p, <<( ?b :p ?language )>>) AS ?t)';
      expect(groupsOf(pattern).namesDeterminedBy([ 't' ])).toEqual(new Set([ 't', 'a', 'b', 'language' ]));
      expect(groupsOf(pattern).namesDeterminedBy([])).toEqual(new Set([ 'language' ]));
    });
  });
});
