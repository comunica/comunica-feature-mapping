import { AlgebraFactory } from '@comunica/utils-algebra';
import {
  cpMetaOf,
  createTransformationContext,
  expressionsEqual,
  FUNCTION_INTERNAL_BLANK_NODE,
  isStableExpression,
  peelExtends,
} from '@comunica/utils-mapping';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { algebraUtils } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { generateValidQuery, parseQuery } from '../../utils-mapping/test/cpVars/sparql-util';
import { pullUpExtends } from '../lib/pullUpExtends';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const context = createTransformationContext(AF);

const prefixes = `PREFIX : <ex://>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
`;

describe('pullUpExtends', () => {
  function pullUp<T extends Algebra.Operation>(operation: T): T {
    return pullUpExtends(createTransformationContext(AF), operation);
  }

  function transform(query: string): string {
    return generateValidQuery(pullUp(parseQuery(prefixes + query)));
  }

  function transformTwice(query: string): string {
    return generateValidQuery(pullUp(pullUp(parseQuery(prefixes + query))));
  }

  function bindsAtTopOf(operation: Algebra.Operation): string[] {
    return peelExtends(context, operation).binds.map(bind => bind.variable.value);
  }

  function scopeOf(operation: Algebra.Operation): { cVars: string[]; pVars: string[] } {
    const { cVars, vRanges } = cpMetaOf(createTransformationContext(AF), operation);
    return { cVars: [ ...cVars ].sort(), pVars: [ ...vRanges.keys() ].sort() };
  }

  /**
   * Check the rewritten query, that it keeps the scope of the query, and that rewriting it again changes nothing.
   * @param query The query, without prefixes.
   * @param expected The rewritten query.
   */
  function expectTransform(query: string, expected: string): void {
    const output = pullUp(parseQuery(prefixes + query));
    expect(generateValidQuery(output)).toEqual(expected.trim());
    expect(scopeOf(output)).toEqual(scopeOf(parseQuery(prefixes + query)));
    expect(generateValidQuery(pullUp(output))).toEqual(expected.trim());
  }

  describe('congruent operations', () => {
    it('rises past a FILTER whose condition does not mention the variable', () => {
      expectTransform(
        'SELECT * WHERE { ?s :p ?o BIND(:a AS ?x) FILTER(?o > 2) }',
        `SELECT ?o ?s ( <ex://a> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  FILTER ( ( ?o > "2"^^<http://www.w3.org/2001/XMLSchema#integer> ) )
}`,
      );
    });

    it('rises past a FILTER that reads it, writing the term into the condition', () => {
      expectTransform(
        'SELECT * WHERE { ?s :p ?o BIND(:a AS ?x) FILTER(?x = :a) }',
        `SELECT ?o ?s ( <ex://a> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  FILTER ( ( <ex://a> = <ex://a> ) )
}`,
      );
    });

    it('folds bound(?x) to true for a certain bind', () => {
      expectTransform(
        'SELECT * WHERE { ?s :p ?o BIND(:a AS ?x) FILTER(BOUND(?x)) }',
        `SELECT ?o ?s ( <ex://a> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  FILTER ( TRUE )
}`,
      );
    });

    it('rises past a DISTINCT of a sub-SELECT', () => {
      expectTransform(
        'SELECT * WHERE { { SELECT DISTINCT ?s ?x WHERE { ?s :p ?o BIND(:a AS ?x) } } ?s :q ?w }',
        `SELECT ?s ?w ( <ex://a> AS ?x ) WHERE {
  {
    SELECT DISTINCT ?s WHERE {
      ?s <ex://p> ?o .
    }
  }
  ?s <ex://q> ?w .
}`,
      );
    });

    it('rises past a REDUCED of a sub-SELECT', () => {
      expectTransform(
        'SELECT * WHERE { { SELECT REDUCED ?s ?x WHERE { ?s :p ?o BIND(:a AS ?x) } } ?s :q ?w }',
        `SELECT ?s ?w ( <ex://a> AS ?x ) WHERE {
  {
    SELECT REDUCED ?s WHERE {
      ?s <ex://p> ?o .
    }
  }
  ?s <ex://q> ?w .
}`,
      );
    });

    it('rises past a SLICE, which the pushdown may not pass', () => {
      expectTransform(
        'SELECT * WHERE { { SELECT ?s ?x WHERE { ?s :p ?o BIND(:a AS ?x) } LIMIT 5 } ?s :q ?w }',
        `SELECT ?s ?w ( <ex://a> AS ?x ) WHERE {
  {
    SELECT ?s WHERE {
      ?s <ex://p> ?o .
    }
    LIMIT 5
  }
  ?s <ex://q> ?w .
}`,
      );
    });

    it('rises past an ORDER BY that does not mention it', () => {
      expectTransform(
        'SELECT * WHERE { { SELECT ?s ?x WHERE { ?s :p ?o BIND(:a AS ?x) } ORDER BY ?s } ?s :q ?w }',
        `SELECT ?s ?w ( <ex://a> AS ?x ) WHERE {
  {
    SELECT ?s WHERE {
      ?s <ex://p> ?o .
    }
    ORDER BY ASC ( ?s )
  }
  ?s <ex://q> ?w .
}`,
      );
    });

    it('stops below the query\'s own solution modifiers', () => {
      // The bind rises out of the join, and then stops: SPARQL has nowhere to write a BIND above a SELECT
      // or between it and its ORDER BY and LIMIT, so the sealed chain decides nothing and returns early.
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } { ?a :r ?b } } ORDER BY ?o LIMIT 5',
        `SELECT ?a ?b ?o ?s ( <ex://a> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  ?a <ex://r> ?b .
}
ORDER BY ASC ( ?o )
LIMIT 5`,
      );
    });

    it('rises past a FROM, whose place in a query no parser puts a hoist target above', () => {
      // Built by hand: `FROM` only occurs at the top of a query, where the modifier chain seals it.
      const scan = AF.createBgp([ AF.createPattern(DF.variable('s'), DF.namedNode('ex://p'), DF.variable('o')) ]);
      const from = AF.createFrom(
        AF.createExtend(scan, DF.variable('x'), AF.createTermExpression(DF.namedNode('ex://a'))),
        [ DF.namedNode('ex://g') ],
        [],
      );
      const other = AF.createBgp([ AF.createPattern(DF.variable('a'), DF.namedNode('ex://q'), DF.variable('b')) ]);
      const result = pullUp(AF.createJoin([ from, other ], false));
      expect(bindsAtTopOf(result)).toEqual([ 'x' ]);
      expect(scopeOf(result)).toEqual(scopeOf(AF.createJoin([ from, other ], false)));
    });
  });

  describe('ordering that decides nothing', () => {
    it('drops a comparator over a variable a BIND fixes, and then the bind', () => {
      // `?x` holds one value across the whole sequence, so it compares equal on every pair and decides no
      // ordering. Once the comparator is gone nothing in the ordering reads `?x`, so the bind rises past
      // it - an ordering is not sealed, being below the projection rather than above it - and the
      // projection, which never asked for `?x`, drops it.
      expectTransform(
        'SELECT ?s ?p ?o WHERE { ?s ?p ?o . BIND(<ex://a> AS ?x) } ORDER BY ?s ?x ?o',
        `SELECT ?s ?p ?o WHERE {
  ?s ?p ?o .
}
ORDER BY ASC ( ?s ) ASC ( ?o )`,
      );
    });

    it('re-plants a bind the projection does ask for above the ordering', () => {
      // The same rise, with nothing to drop it: `toAst` writes an EXTEND between a PROJECT and its
      // ORDER_BY as a SELECT expression, which is exactly where SPARQL puts one.
      expectTransform(
        'SELECT ?s ?x WHERE { ?s :p ?o . BIND(:a AS ?x) } ORDER BY ?s',
        `SELECT ?s ( <ex://a> AS ?x ) WHERE {
  ?s <ex://p> ?o .
}
ORDER BY ASC ( ?s )`,
      );
    });

    it('drops the ordering itself when no comparator decides anything', () => {
      // And then the projection sees an EXTEND chain where it saw an ORDER BY, so the drop rule reaches a
      // bind it could not before - the two rewrites cascade in one post-order pass.
      expectTransform(
        'SELECT ?s WHERE { ?s :p ?o . BIND(:a AS ?x) } ORDER BY ?x',
        `SELECT ?s WHERE {
  ?s <ex://p> ?o .
}`,
      );
    });

    it('keeps a comparator over a variable no BIND fixes', () => {
      // The comparator is `?x`, and what decides it is the expression *below*: `RAND()` is unstable, so
      // `?x` holds a different value on every row and the ordering is a real one. Nothing moves either -
      // an unstable expression cannot rise - so this is the untouched tree, printed. `toAst` writes a
      // BIND at the top of a WHERE as a SELECT expression, which is where SPARQL's own algebra puts it
      // (§18.3.4.4 extends before §18.3.5 orders), so the string re-parses to exactly this tree - which
      // means an expected output like this one is no evidence either way. The assertion below is.
      const query = 'SELECT * WHERE { ?s :p ?o . BIND(RAND() AS ?x) } ORDER BY ?x';
      expectTransform(
        query,
        `SELECT ?o ?s ( RAND( ) AS ?x ) WHERE {
  ?s <ex://p> ?o .
}
ORDER BY ASC ( ?x )`,
      );
      const result = <Algebra.Project> pullUp(parseQuery(prefixes + query));
      expect(bindsAtTopOf(result.input)).toEqual([]);
    });

    it('drops a comparator over a bind that stays but has one value, such as NOW()', () => {
      expectTransform(
        'SELECT ?s WHERE { ?s :p ?o . BIND(NOW() AS ?x) } ORDER BY ?x',
        `SELECT ?s WHERE {
  ?s <ex://p> ?o .
}`,
      );
    });

    it('keeps a comparator over a bind of a variable that differs per solution', () => {
      expectTransform(
        'SELECT ?s WHERE { ?s :p ?o . BIND(STR(?o) AS ?x) } ORDER BY ?x',
        `SELECT ?s WHERE {
  ?s <ex://p> ?o .
  BIND( STR( ?o ) AS ?x )
}
ORDER BY ASC ( ?x )`,
      );
    });

    it('cleans what the substitution made constant', () => {
      // The sub-SELECT is not sealed, so `?x` rises and the comparator over it becomes the term it read -
      // which is then a comparator this can throw away.
      expectTransform(
        'SELECT * WHERE { { SELECT ?s ?x WHERE { ?s :p ?o BIND(:a AS ?x) } ORDER BY ?x ?s } ?s :q ?w }',
        `SELECT ?s ?w ( <ex://a> AS ?x ) WHERE {
  {
    SELECT ?s WHERE {
      ?s <ex://p> ?o .
    }
    ORDER BY ASC ( ?s )
  }
  ?s <ex://q> ?w .
}`,
      );
    });
  });

  describe('a named graph', () => {
    // A GRAPH evaluates its pattern against each named graph and joins `{?g ↦ u}` on *outside* it, so `?g`
    // is bound above where the pattern below may leave it unbound.
    it('rises out of a GRAPH with a named graph', () => {
      expectTransform(
        'SELECT * WHERE { GRAPH :g { ?s :p ?o BIND(:a AS ?x) } ?a :b ?c }',
        `SELECT ?a ?c ?o ?s ( <ex://a> AS ?x ) WHERE {
  GRAPH <ex://g> {
    ?s <ex://p> ?o .
  }
  ?a <ex://b> ?c .
}`,
      );
    });

    it('rises out of a GRAPH when it does not read the graph variable', () => {
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?s :p ?o BIND(:a AS ?x) } }',
        `SELECT ?g ?o ?s ( <ex://a> AS ?x ) WHERE {
  GRAPH ?g {
    ?s <ex://p> ?o .
  }
}`,
      );
    });

    it('rises when the pattern binds the graph variable certainly', () => {
      // The escape hatch: `?g` reads the same inside as out, because the pattern binds it in every
      // solution, so `e` is asked about the same value either side of the GRAPH.
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?g :q ?w BIND(?g AS ?x) } }',
        `SELECT ?g ?w ( ?g AS ?x ) WHERE {
  GRAPH ?g {
    ?g <ex://q> ?w .
  }
}`,
      );
    });

    it('stays when it reads a graph variable the pattern does not certainly bind', () => {
      // The OPTIONAL leaves `?g` unbound on the rows it misses, where above the GRAPH it is always the
      // graph name - so the bind would read a different value if it rose.
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { { ?s :p ?o } OPTIONAL { ?g :q ?w } BIND(?g AS ?x) } }',
        `SELECT ?g ?o ?s ?w ?x WHERE {
  GRAPH ?g {
    {
      ?s <ex://p> ?o .
      OPTIONAL {
        ?g <ex://q> ?w .
      }
      BIND( ?g AS ?x )
    }
  }
}`,
      );
    });

    it('stays when it writes the graph variable itself', () => {
      // (C1) with the operation as the other binder: the GRAPH puts `?g` in every solution above it.
      // TODO(phase 4): this bind is an *assertion* in disguise and phase 4 should read it as one. `?g` is
      //  unbound inside the pattern, so the join with `{?g ↦ u}` that a GRAPH ends with keeps only the
      //  graph named `:a` - which is to say `Graph(?g, Extend(P, ?g, :a)) ≡ Extend(Graph(:a, P), ?g, :a)`,
      //  turning a scan of every named graph into one graph and letting the bind rise after all.
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?s :p ?o BIND(:a AS ?g) } }',
        `SELECT ?g ?o ?s WHERE {
  GRAPH ?g {
    {
      ?s <ex://p> ?o .
      BIND( <ex://a> AS ?g )
    }
  }
}`,
      );
    });
  });

  describe('the drop sites', () => {
    it('drops a bind a PROJECT does not project', () => {
      expectTransform(
        'SELECT ?y WHERE { ?y :p ?o . BIND(:a AS ?x) }',
        `SELECT ?y WHERE {
  ?y <ex://p> ?o .
}`,
      );
    });

    it('rises out of a sub-SELECT that projects it, striking the column', () => {
      expectTransform(
        'SELECT * WHERE { { SELECT ?s ?x WHERE { ?s :p ?o BIND(:a AS ?x) } } ?s :q ?w }',
        `SELECT ?s ?w ( <ex://a> AS ?x ) WHERE {
  {
    SELECT ?s WHERE {
      ?s <ex://p> ?o .
    }
  }
  ?s <ex://q> ?w .
}`,
      );
    });

    it('stays in a sub-SELECT that does not project what the expression reads', () => {
      expectTransform(
        'SELECT * WHERE { { SELECT ?s ?x WHERE { ?s :p ?o BIND(?o AS ?x) } } ?s :q ?w }',
        `SELECT ?s ?w ?x WHERE {
  {
    SELECT ?s ( ?o AS ?x ) WHERE {
      ?s <ex://p> ?o .
    }
  }
  ?s <ex://q> ?w .
}`,
      );
    });

    it('drops a bind a GROUP sees in neither its keys nor its aggregates', () => {
      expectTransform(
        'SELECT * WHERE { SELECT (COUNT(?o) AS ?n) WHERE { ?s :p ?o BIND(:a AS ?x) } GROUP BY ?s }',
        `SELECT ?n WHERE {
  SELECT ( COUNT( ?o ) AS ?n ) WHERE {
    ?s <ex://p> ?o .
  }
  GROUP BY ?s
}`,
      );
    });

    it('keeps a bind an aggregate expression reads, which is neither a key nor a target', () => {
      expectTransform(
        'SELECT * WHERE { SELECT ?s (SUM(?x) AS ?n) WHERE { ?s :p ?o BIND(?o AS ?x) } GROUP BY ?s }',
        `SELECT ?n ?s WHERE {
  SELECT ?s ( SUM( ?x ) AS ?n ) WHERE {
    ?s <ex://p> ?o .
    BIND( ?o AS ?x )
  }
  GROUP BY ?s
}`,
      );
    });

    it('keeps a bind of a grouping key', () => {
      expectTransform(
        'SELECT * WHERE { SELECT ?x (COUNT(?o) AS ?n) WHERE { ?s :p ?o BIND(:a AS ?x) } GROUP BY ?x }',
        `SELECT ?n ?x WHERE {
  SELECT ?x ( COUNT( ?o ) AS ?n ) WHERE {
    ?s <ex://p> ?o .
  }
  GROUP BY ( <ex://a> AS ?x )
}`,
      );
    });

    it('writes a constant term into a CONSTRUCT template, and drops a bind the template does not read', () => {
      expectTransform(
        'CONSTRUCT { ?s ?p ?o } WHERE { ?s :q ?o BIND(:p AS ?p) BIND(STR(?o) AS ?g) }',
        `CONSTRUCT {
  ?s <ex://p> ?o .
}
WHERE {
  ?s <ex://q> ?o .
}`,
      );
    });

    it('writes a ground triple term into a CONSTRUCT template', () => {
      expectTransform(
        'CONSTRUCT { ?s :p ?o } WHERE { ?s :q ?x BIND(<<( :a :b :c )>> AS ?o) }',
        `CONSTRUCT {
  ?s <ex://p> <<( <ex://a> <ex://b> <ex://c> )>> .
}
WHERE {
  ?s <ex://q> ?x .
}`,
      );
    });

    it('keeps a bind a CONSTRUCT template reads that is not a ground term', () => {
      expectTransform(
        'CONSTRUCT { ?s :p ?o ; :r ?t } WHERE { ?s :q ?x BIND(STR(?x) AS ?o) BIND(TRIPLE(?s, :b, :c) AS ?t) }',
        `CONSTRUCT {
  ?s <ex://p> ?o .
  ?s <ex://r> ?t .
}
WHERE {
  ?s <ex://q> ?x .
  BIND( STR( ?x ) AS ?o )
  BIND( TRIPLE( ?s , <ex://b> , <ex://c> ) AS ?t )
}`,
      );
    });

    it('writes the term a CONSTRUCT takes into the bind that stays above it', () => {
      expectTransform(
        'CONSTRUCT { ?s :p ?y } WHERE { ?s :q ?o BIND(:a AS ?x) BIND(CONCAT(STR(?x), ?o) AS ?y) }',
        `CONSTRUCT {
  ?s <ex://p> ?y .
}
WHERE {
  ?s <ex://q> ?o .
  BIND( CONCAT( STR( <ex://a> ) , ?o ) AS ?y )
}`,
      );
    });

    it('writes the term into a bind that stays above it past a bind below it that leaves', () => {
      expectTransform(
        'CONSTRUCT { ?s :p ?y } WHERE { ?s :q ?o BIND(:b AS ?w) BIND(:a AS ?x) BIND(CONCAT(STR(?x), ?o) AS ?y) }',
        `CONSTRUCT {
  ?s <ex://p> ?y .
}
WHERE {
  ?s <ex://q> ?o .
  BIND( CONCAT( STR( <ex://a> ) , ?o ) AS ?y )
}`,
      );
    });

    it('keeps a bind below a bind that stays if its term reads a bind below it that leaves', () => {
      // ?w leaves into the template, so it is unbound where ?y stays: TRIPLE(?w, :p, :o) can not be written into ?y
      const query = 'CONSTRUCT { ?s :p ?y . ?s :r ?w } WHERE { ?s :q ?o BIND(:b AS ?w) ' +
        'BIND(TRIPLE(?w, :p, :o) AS ?x) BIND(CONCAT(STR(?x), ?o) AS ?y) }';
      expect(transform(query)).toBe(`CONSTRUCT {
  ?s <ex://p> ?y .
  ?s <ex://r> <ex://b> .
}
WHERE {
  ?s <ex://q> ?o .
  BIND( TRIPLE( <ex://b> , <ex://p> , <ex://o> ) AS ?x )
  BIND( CONCAT( STR( ?x ) , ?o ) AS ?y )
}`);
      // Only a second pass writes the term in, as ?w is written into it in the first
      expect(transformTwice(query))
        .toContain('BIND( CONCAT( STR( <<( <ex://b> <ex://p> <ex://o> )>> ) , ?o ) AS ?y )');
    });

    it('writes a renamed variable into a CONSTRUCT template, in every position', () => {
      expectTransform(
        `CONSTRUCT { ?s ?p ?o . ?s :r <<( ?s ?p ?o )>> } WHERE {
          ?a ?q ?b BIND(IRI(STR(?a)) AS ?s) BIND(?q AS ?p) BIND(?b AS ?o) }`,
        `CONSTRUCT {
  ?s ?q ?b .
  ?s <ex://r> <<( ?s ?q ?b )>> .
}
WHERE {
  ?a ?q ?b .
  BIND( IRI( STR( ?a ) ) AS ?s )
}`,
      );
    });

    it('writes a chain of renamings into a CONSTRUCT template, one link per pass', () => {
      const query = `CONSTRUCT { ?s ?p ?o . ?s :r <<( ?s ?p ?o )>> } WHERE {
          ?a ?q ?b BIND(IRI(STR(?a)) AS ?s) BIND(?q AS ?p) BIND(?p AS ?o) }`;
      // ?o reads ?p, which leaves, so the first pass writes ?q into ?o rather than ?p into the template
      expect(transform(query)).toBe(`CONSTRUCT {
  ?s ?q ?o .
  ?s <ex://r> <<( ?s ?q ?o )>> .
}
WHERE {
  ?a ?q ?b .
  BIND( IRI( STR( ?a ) ) AS ?s )
  BIND( ?q AS ?o )
}`);
      expect(transformTwice(query)).toBe(`CONSTRUCT {
  ?s ?q ?q .
  ?s <ex://r> <<( ?s ?q ?q )>> .
}
WHERE {
  ?a ?q ?b .
  BIND( IRI( STR( ?a ) ) AS ?s )
}`);
    });

    it('writes the term of a renamed constant into a CONSTRUCT template, one link per pass', () => {
      const query = 'CONSTRUCT { ?s :p ?o } WHERE { ?s :q ?x BIND(:a AS ?a) BIND(?a AS ?o) }';
      expect(transform(query)).toBe(`CONSTRUCT {
  ?s <ex://p> ?o .
}
WHERE {
  ?s <ex://q> ?x .
  BIND( <ex://a> AS ?o )
}`);
      expect(transformTwice(query)).toBe(`CONSTRUCT {
  ?s <ex://p> <ex://a> .
}
WHERE {
  ?s <ex://q> ?x .
}`);
    });

    it('keeps a renaming into a CONSTRUCT template of a variable a bind above it binds', () => {
      // ?s is unbound where ?o is bound, but bound where the template reads it
      const query = 'CONSTRUCT { ?o :p :q . ?s :p :q } WHERE { ?x :q ?y BIND(?s AS ?o) BIND(:a AS ?s) }';
      expect(transform(query)).toBe(`CONSTRUCT {
  ?o <ex://p> <ex://q> .
  <ex://a> <ex://p> <ex://q> .
}
WHERE {
  ?x <ex://q> ?y .
  BIND( ?s AS ?o )
}`);
    });

    it('writes a constant a sub-SELECT directly under a CONSTRUCT projects into the template', () => {
      expectTransform(
        'CONSTRUCT { ?s ?p ?o } WHERE { SELECT ?s ?o (:p AS ?p) WHERE { ?s :q ?o } }',
        `CONSTRUCT {
  ?s <ex://p> ?o .
}
WHERE {
  SELECT ?s ?o WHERE {
    ?s <ex://q> ?o .
  }
}`,
      );
    });

    it('keeps a bind of a term a CONSTRUCT template cannot write in the position that reads it', () => {
      expectTransform(
        'CONSTRUCT { ?s ?p ?o } WHERE { ?s :q ?o BIND("lit" AS ?p) }',
        `CONSTRUCT {
  ?s ?p ?o .
}
WHERE {
  ?s <ex://q> ?o .
  BIND( "lit" AS ?p )
}`,
      );
    });

    it('keeps a bind of a blank node a CONSTRUCT template reads, which instantiates it anew per solution', () => {
      const [ s, p, o ] = [ DF.variable('s'), DF.namedNode('ex://p'), DF.variable('o') ];
      for (const blankNode of [ DF.blankNode(), DF.quad(DF.blankNode(), p, p) ]) {
        const construct = AF.createConstruct(
          AF.createExtend(AF.createPattern(s, p, p), o, AF.createTermExpression(blankNode)),
          [ AF.createPattern(s, p, o) ],
        );
        expect(pullUp(construct)).toEqual(construct);
      }
    });
  });

  describe('joins', () => {
    it('rises out of the one operand that binds the variable - the worked example', () => {
      expectTransform(
        'SELECT * WHERE { { ?s ?p ?o . BIND(<ex://a> AS ?x) } { ?a ?b ?c } }',
        `SELECT ?a ?b ?c ?o ?p ?s ( <ex://a> AS ?x ) WHERE {
  ?s ?p ?o .
  ?a ?b ?c .
}`,
      );
    });

    it('stays when a sibling has the variable in scope but never binds it (C1)', () => {
      // `BIND` requires `?x` out of scope, so an all-UNDEF VALUES column blocks the hoist.
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } { VALUES ?x { UNDEF } ?a :q ?b } }',
        `SELECT ?a ?b ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( <ex://a> AS ?x )
  }
  VALUES ?x {
    UNDEF
  }
  ?a <ex://q> ?b .
}`,
      );
    });

    it('stays when a sibling has the variable in scope only under a !bound filter (C1)', () => {
      // It has to stay: parsers reject a `BIND` on scope alone, not on whether `?x` can ever be bound.
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } { ?a :q ?b OPTIONAL { ?b :r ?x } FILTER(!bound(?x)) } }',
        `SELECT ?a ?b ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( <ex://a> AS ?x )
  }
  {
    ?a <ex://q> ?b .
    OPTIONAL {
      ?b <ex://r> ?x .
    }
    FILTER ( ! BOUND( ?x ) )
  }
}`,
      );
    });

    it('stays when a sibling sub-SELECT lists the variable without binding it (C1)', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } { SELECT ?s ?x WHERE { ?s :q ?w } } }',
        `SELECT ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( <ex://a> AS ?x )
  }
  {
    SELECT ?s ?x WHERE {
      ?s <ex://q> ?w .
    }
  }
}`,
      );
    });

    it('rises when a variable it reads is uncertain but bound by no other operand (C2)', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o OPTIONAL { ?s :q ?w } BIND(<<( ?s :r ?w )>> AS ?x) } { ?a :b ?c } }',
        `SELECT ?a ?c ?o ?s ?w ( <<( ?s <ex://r> ?w )>> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  OPTIONAL {
    ?s <ex://q> ?w .
  }
  ?a <ex://b> ?c .
}`,
      );
    });

    it('stays when a sibling can bind the variable (C1)', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } { ?a :q ?x } }',
        `SELECT ?a ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( <ex://a> AS ?x )
  }
  ?a <ex://q> ?x .
}`,
      );
    });

    it('stays when a non-term expression has a single carrier (the cost gate)', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(CONCAT(STR(?s), "z") AS ?x) } { ?a :q ?w } }',
        `SELECT ?a ?o ?s ?w ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( CONCAT( STR( ?s ) , "z" ) AS ?x )
  }
  ?a <ex://q> ?w .
}`,
      );
    });

    it('deletes the duplicate of a non-term bind but leaves the survivor in place', () => {
      // The copies are provably one value, so one of them is redundant - but hoisting the survivor would
      // trade `|A| + |B|` evaluations for `|A ⋈ B|`, which a join that fans out makes far worse. Deleting
      // the duplicate and leaving the rest alone is the half of that with no downside.
      expectTransform(
        `SELECT * WHERE {
          { ?s :p ?o BIND(CONCAT(STR(?s), "z") AS ?x) }
          { ?s :q ?w BIND(CONCAT(STR(?s), "z") AS ?x) }
        }`,
        `SELECT ?o ?s ?w ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( CONCAT( STR( ?s ) , "z" ) AS ?x )
  }
  ?s <ex://q> ?w .
}`,
      );
    });

    it('hoists the survivor when re-evaluating it is free', () => {
      // A construction costs nothing to ask again, so there is no cardinality bet to lose and the
      // survivor goes all the way up.
      expectTransform(
        `SELECT * WHERE {
          { ?s :p ?o BIND(<<( ?s :q ?s )>> AS ?x) }
          { ?s :r ?w BIND(<<( ?s :q ?s )>> AS ?x) }
        }`,
        `SELECT ?o ?s ?w ( <<( ?s <ex://q> ?s )>> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  ?s <ex://r> ?w .
}`,
      );
    });

    it('merges two carriers of one ground bind', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } { ?s :q ?w BIND(:a AS ?x) } }',
        `SELECT ?o ?s ?w ( <ex://a> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  ?s <ex://q> ?w .
}`,
      );
    });

    it('does not merge when a carrier does not certainly bind what the expression reads', () => {
      // `?o` is bound in the first operand and nowhere in the second, so the two copies of the bind are
      // not the same value and the compatibility test on `?x` is not a tautology.
      expectTransform(
        `SELECT * WHERE {
          { ?s :p ?o BIND(CONCAT(STR(?o), "z") AS ?x) }
          { ?s :q ?w BIND(CONCAT(STR(?o), "z") AS ?x) }
        }`,
        `SELECT ?o ?s ?w ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( CONCAT( STR( ?o ) , "z" ) AS ?x )
  }
  {
    ?s <ex://q> ?w .
    BIND( CONCAT( STR( ?o ) , "z" ) AS ?x )
  }
}`,
      );
    });
  });

  describe('VALUES', () => {
    it('rises a column that holds the same term in every row as a bind, which an identical bind stands for', () => {
      expectTransform(
        'SELECT * WHERE { VALUES ?x { :c } { :c :p ?o BIND(:c AS ?x) } }',
        `SELECT ?o ( <ex://c> AS ?x ) WHERE {
  <ex://c> <ex://p> ?o .
}`,
      );
    });

    it('keeps the other columns, and the rows of a VALUES without columns left', () => {
      expectTransform(
        'SELECT * WHERE { VALUES (?x ?y) { (:c 1) (:c 2) } ?y :p ?o }',
        `SELECT ?o ( <ex://c> AS ?x ) ?y WHERE {
  VALUES ?y {
    "1"^^<http://www.w3.org/2001/XMLSchema#integer>
    "2"^^<http://www.w3.org/2001/XMLSchema#integer>
  }
  ?y <ex://p> ?o .
}`,
      );
      expectTransform(
        'SELECT * WHERE { VALUES ?x { :c :c } ?s :p ?o }',
        `SELECT ?o ?s ( <ex://c> AS ?x ) WHERE {
  VALUES( ){
    ( )
    ( )
  }
  ?s <ex://p> ?o .
}`,
      );
    });

    it('keeps one empty solution of a join whose VALUES all left as binds, rather than an empty BGP', () => {
      // An engine that only evaluates the operations of a mapping, such as the materialization, has no empty BGP
      expectTransform(
        'SELECT * WHERE { VALUES ?x { :c } VALUES ?y { :d } }',
        `SELECT ( <ex://c> AS ?x ) ( <ex://d> AS ?y ) WHERE {
  VALUES( ){
    ( )
  }
}`,
      );
    });

    it('keeps a column of different terms or UNDEF', () => {
      expectTransform(
        'SELECT * WHERE { VALUES (?x ?y) { (:c 1) (:d 2) (UNDEF 3) } ?y :p ?o }',
        `SELECT ?o ?x ?y WHERE {
  VALUES( ?x ?y ){
    ( <ex://c> "1"^^<http://www.w3.org/2001/XMLSchema#integer> )
    ( <ex://d> "2"^^<http://www.w3.org/2001/XMLSchema#integer> )
    ( UNDEF "3"^^<http://www.w3.org/2001/XMLSchema#integer> )
  }
  ?y <ex://p> ?o .
}`,
      );
    });

    it('only keeps the columns in an EXISTS of the variables that its solution may bind', () => {
      expectTransform(
        `SELECT * WHERE {
          ?s :p ?x OPTIONAL { ?s :q ?y }
          FILTER EXISTS { VALUES (?x ?y ?z) { (:c :d :e) } ?z :p ?x }
        }`,
        `SELECT ?s ?x ?y WHERE {
  ?s <ex://p> ?x .
  OPTIONAL {
    ?s <ex://q> ?y .
  }
  FILTER ( EXISTS {
    {
      VALUES( ?x ?y ){
        ( <ex://c> <ex://d> )
      }
      BIND( <ex://e> AS ?z )
    }
    ?z <ex://p> ?x .
  }
  )
}`,
      );
    });
  });

  describe('triple term constructions', () => {
    // `<<( s p o )>>` and `TRIPLE(s, p, o)` are one construction the parser keeps as two shapes - a term
    // expression holding a Quad, and an operator expression - so every rule that asks "is this a term"
    // has to read through {@link constructedTermOf} or the two spellings get different answers.
    it('rises past a join for either spelling of the construction', () => {
      const built = 'SELECT * WHERE { { ?s :p ?o BIND(%s AS ?x) } { ?a :r ?b } }';
      const expected = `SELECT ?a ?b ?o ?s ( %s AS ?x ) WHERE {
  ?s <ex://p> ?o .
  ?a <ex://r> ?b .
}`;
      expectTransform(
        built.replace('%s', '<<( ?s :q ?o )>>'),
        expected.replace('%s', '<<( ?s <ex://q> ?o )>>'),
      );
      expectTransform(
        built.replace('%s', 'TRIPLE(?s, :q, ?o)'),
        expected.replace('%s', 'TRIPLE( ?s , <ex://q> , ?o )'),
      );
    });

    it('rises past a join for every spelling of a nested construction', () => {
      // A nested `TRIPLE()` is read through as well, so it is the same construction as the other two.
      const built = 'SELECT * WHERE { { ?s :p ?o BIND(%s AS ?x) } { ?a :r ?b } }';
      const expected = `SELECT ?a ?b ?o ?s ( %s AS ?x ) WHERE {
  ?s <ex://p> ?o .
  ?a <ex://r> ?b .
}`;
      expectTransform(
        built.replace('%s', '<<( ?s :q <<( ?s :r ?o )>> )>>'),
        expected.replace('%s', '<<( ?s <ex://q> <<( ?s <ex://r> ?o )>> )>>'),
      );
      expectTransform(
        built.replace('%s', 'TRIPLE(?s, :q, <<( ?s :r ?o )>>)'),
        expected.replace('%s', 'TRIPLE( ?s , <ex://q> , <<( ?s <ex://r> ?o )>> )'),
      );
      expectTransform(
        built.replace('%s', 'TRIPLE(?s, :q, TRIPLE(?s, :r, ?o))'),
        expected.replace('%s', 'TRIPLE( ?s , <ex://q> , TRIPLE( ?s , <ex://r> , ?o ) )'),
      );
    });

    it('reads a position out of the construction it wrote in', () => {
      // `SUBJECT(?x)` of a construction that cannot fail is the component itself, so the reader is left
      // with the variable rather than with an accessor over a triple term it has to build first.
      expectTransform(
        'SELECT * WHERE { ?s :p ?o BIND(<<( ?s :q ?o )>> AS ?x) FILTER(SUBJECT(?x) = :a) }',
        `SELECT ?o ?s ( <<( ?s <ex://q> ?o )>> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  FILTER ( ( ?s = <ex://a> ) )
}`,
      );
    });

    it('reads through a nested position', () => {
      expectTransform(
        `SELECT * WHERE {
          ?s :p ?o BIND(<<( ?s :q <<( ?s :r ?s )>> )>> AS ?x) FILTER(SUBJECT(OBJECT(?x)) = :a)
        }`,
        `SELECT ?o ?s ( <<( ?s <ex://q> <<( ?s <ex://r> ?s )>> )>> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  FILTER ( ( ?s = <ex://a> ) )
}`,
      );
    });

    it('writes the whole term in when the construction can fail', () => {
      // `?o` occupies the subject position, and an object may be a literal, so the construction may raise
      // and leave `?x` unbound - where `SUBJECT(?x)` is an error and the component would not be.
      expectTransform(
        'SELECT * WHERE { ?s :p ?o BIND(<<( ?o :q ?s )>> AS ?x) FILTER(SUBJECT(?x) = :a) }',
        `SELECT ?o ?s ( <<( ?o <ex://q> ?s )>> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  FILTER ( ( SUBJECT( <<( ?o <ex://q> ?s )>> ) = <ex://a> ) )
}`,
      );
    });

    it('stays below a reader that would get a literal in the subject of a triple term', () => {
      const query = 'SELECT * WHERE { ?s :p ?o BIND("a" AS ?x) FILTER(isTRIPLE(<<( ?x :q :r )>>)) }';
      const result = <Algebra.Project> pullUp(parseQuery(prefixes + query));
      expect(bindsAtTopOf((<Algebra.Filter> result.input).input)).toEqual([ 'x' ]);
    });

    it('leaves a TRIPLE() no triple term could spell', () => {
      // A literal cannot be a subject, so this raises rather than constructing - and there is no
      // `<<( … )>>` for it, so it stays an operator expression and the cost gate keeps it put.
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(TRIPLE("lit", :q, ?o) AS ?x) } { ?a :r ?b } }',
        `SELECT ?a ?b ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( TRIPLE( "lit" , <ex://q> , ?o ) AS ?x )
  }
  ?a <ex://r> ?b .
}`,
      );
    });

    it('leaves a nested TRIPLE() in a position no triple term can take', () => {
      // Only the object of a triple term may be one, so this raises however its components are bound.
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(TRIPLE(TRIPLE(?s, :r, ?o), :q, ?o) AS ?x) } { ?a :r ?b } }',
        `SELECT ?a ?b ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( TRIPLE( TRIPLE( ?s , <ex://r> , ?o ) , <ex://q> , ?o ) AS ?x )
  }
  ?a <ex://r> ?b .
}`,
      );
    });
  });

  describe('optionals, minus and unions', () => {
    it('rises out of the left of an OPTIONAL', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } OPTIONAL { ?a :q ?b } }',
        `SELECT ?a ?b ?o ?s ( <ex://a> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  OPTIONAL {
    ?a <ex://q> ?b .
  }
}`,
      );
    });

    it('keeps an OPTIONAL without condition without one', () => {
      const result = pullUp(parseQuery(`${prefixes}SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } OPTIONAL { ?a :q ?b } }`));
      const leftJoin = (<Algebra.Extend> (<Algebra.Project> result).input).input;
      expect(leftJoin.type).toBe('leftjoin');
      expect('expression' in leftJoin).toBe(false);
    });

    it('writes the term into the condition of the OPTIONAL it rises past', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } OPTIONAL { ?s :q ?w FILTER(?x = :a) } }',
        `SELECT ?o ?s ?w ( <ex://a> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  OPTIONAL {
    ?s <ex://q> ?w .
    FILTER ( ( <ex://a> = <ex://a> ) )
  }
}`,
      );
    });

    it('never rises out of the right of an OPTIONAL', () => {
      expectTransform(
        'SELECT * WHERE { ?s :p ?o OPTIONAL { ?a :q ?b BIND(:a AS ?x) } }',
        `SELECT ?a ?b ?o ?s ?x WHERE {
  ?s <ex://p> ?o .
  OPTIONAL {
    {
      ?a <ex://q> ?b .
      BIND( <ex://a> AS ?x )
    }
  }
}`,
      );
    });

    it('stays on the left of an OPTIONAL whose right has the variable under a !bound filter', () => {
      expectTransform(
        `SELECT * WHERE { 
          { ?s :p ?o BIND(:a AS ?x) }
          OPTIONAL { ?a :q ?b { ?b :r ?c OPTIONAL { ?c :r ?x } FILTER(!bound(?x)) } }
        }`,
        `SELECT ?a ?b ?c ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( <ex://a> AS ?x )
  }
  OPTIONAL {
    ?a <ex://q> ?b .
    {
      ?b <ex://r> ?c .
      OPTIONAL {
        ?c <ex://r> ?x .
      }
      FILTER ( ! BOUND( ?x ) )
    }
  }
}`,
      );
    });

    it('rises out of the left of a MINUS', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } MINUS { ?a :q ?b } }',
        `SELECT ?o ?s ( <ex://a> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  MINUS {
    ?a <ex://q> ?b .
  }
}`,
      );
    });

    it('stays on the left of a MINUS whose right can bind the variable', () => {
      // `?x` is in both the compatibility and the domain-disjointness test, neither of which the hoisted
      // bind would be above.
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } MINUS { ?a :q ?x } }',
        `SELECT ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( <ex://a> AS ?x )
  }
  MINUS {
    ?a <ex://q> ?x .
  }
}`,
      );
    });

    it('rises out of the left of a MINUS whose right has the variable in scope but never binds it', () => {
      // The right's scope does not reach above the MINUS, so only binding `?x` there blocks the hoist.
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } MINUS { VALUES ?x { UNDEF } ?a :q ?b } }',
        `SELECT ?o ?s ( <ex://a> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  MINUS {
    VALUES ?x {
      UNDEF
    }
    ?a <ex://q> ?b .
  }
}`,
      );
    });

    it('keeps the graph scope of a MINUS it rises out of', () => {
      const scan = AF.createBgp([ AF.createPattern(DF.variable('s'), DF.namedNode('ex://p'), DF.variable('o')) ]);
      const other = AF.createBgp([ AF.createPattern(DF.variable('s'), DF.namedNode('ex://q'), DF.variable('w')) ]);
      const minus = AF.createMinus(AF.createExtend(scan, DF.variable('x'), AF.createTermExpression(DF.namedNode('ex://a'))), other);
      minus.graphScopeVar = DF.variable('g');
      const result = <Algebra.Extend> <Algebra.Operation> pullUp(minus);
      expect(bindsAtTopOf(result)).toEqual([ 'x' ]);
      expect((<Algebra.Minus> result.input).graphScopeVar).toEqual(DF.variable('g'));
    });

    it('never rises out of the right of a MINUS', () => {
      expectTransform(
        'SELECT * WHERE { ?s :p ?o MINUS { ?s :q ?w BIND(:a AS ?x) } }',
        `SELECT ?o ?s WHERE {
  ?s <ex://p> ?o .
  MINUS {
    {
      ?s <ex://q> ?w .
      BIND( <ex://a> AS ?x )
    }
  }
}`,
      );
    });

    it('hoists out of a UNION every branch of which carries the same bind', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } UNION { ?s :q ?o BIND(:a AS ?x) } }',
        `SELECT ?o ?s ( <ex://a> AS ?x ) WHERE {
  {
    ?s <ex://p> ?o .
  }
  UNION {
    ?s <ex://q> ?o .
  }
}`,
      );
    });

    it('hoists out of a three-branch UNION', () => {
      expectTransform(
        `SELECT * WHERE {
          { ?s :p ?o BIND(:a AS ?x) } UNION { ?s :q ?o BIND(:a AS ?x) } UNION { ?s :r ?o BIND(:a AS ?x) }
        }`,
        `SELECT ?o ?s ( <ex://a> AS ?x ) WHERE {
  {
    ?s <ex://p> ?o .
  }
  UNION {
    ?s <ex://q> ?o .
  }
  UNION {
    ?s <ex://r> ?o .
  }
}`,
      );
    });

    it('leaves a UNION whose branches bind the variable to different terms', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } UNION { ?s :q ?o BIND(:b AS ?x) } }',
        `SELECT ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( <ex://a> AS ?x )
  }
  UNION {
    ?s <ex://q> ?o .
    BIND( <ex://b> AS ?x )
  }
}`,
      );
    });

    it('leaves a UNION one branch of which does not carry the bind', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) } UNION { ?s :q ?o } }',
        `SELECT ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( <ex://a> AS ?x )
  }
  UNION {
    ?s <ex://q> ?o .
  }
}`,
      );
    });
  });

  describe('barriers', () => {
    it('leaves an unstable expression where it is', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(RAND() AS ?x) } { ?a :q ?b } }',
        `SELECT ?a ?b ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( RAND( ) AS ?x )
  }
  ?a <ex://q> ?b .
}`,
      );
    });

    it('leaves a bind a FILTER reads through a non-term expression', () => {
      expectTransform(
        'SELECT * WHERE { ?s :p ?o BIND(CONCAT(STR(?o), "z") AS ?x) FILTER(?x = "q") }',
        `SELECT ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    BIND( CONCAT( STR( ?o ) , "z" ) AS ?x )
  }
  FILTER ( ( ?x = "q" ) )
}`,
      );
    });

    it('rises past a FILTER whose EXISTS does not read the variable', () => {
      // The nested pattern is evaluated against a solution mapping that does not hold `?x` either way, so
      // nothing about the EXISTS changes. What stays forbidden is *writing* into one, below.
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) FILTER(EXISTS { ?s :q ?z }) } { ?a :q ?b } }',
        `SELECT ?a ?b ?o ?s ( <ex://a> AS ?x ) WHERE {
  {
    ?s <ex://p> ?o .
    FILTER ( EXISTS {
      ?s <ex://q> ?z .
    }
    )
  }
  ?a <ex://q> ?b .
}`,
      );
    });

    it('leaves a bind in an EXISTS whose target a sibling binds to the solution of the EXISTS', () => {
      // `COALESCE(?y)` gives the ?y of that solution, so ?t is bound on the left and the bind may not rise past it.
      expectTransform(
        `SELECT * WHERE {
          ?x :p ?y FILTER EXISTS { { ?a :p ?b BIND(COALESCE(?y) AS ?t) } { ?c :q ?d BIND(:k AS ?t) } }
        }`,
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( EXISTS {
    {
      ?a <ex://p> ?b .
      BIND( COALESCE( ?y ) AS ?t )
    }
    {
      ?c <ex://q> ?d .
      BIND( <ex://k> AS ?t )
    }
  }
  )
}`,
      );
    });

    it('leaves a bind in an EXISTS of a variable the solution of the EXISTS binds', () => {
      // The engine leaves that bind out, so ?y keeps the value of the solution, which `sameTerm(?z, ?z)` misses.
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER EXISTS { ?z :q ?w BIND(?z AS ?y) FILTER(sameTerm(?y, ?z)) } }',
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( EXISTS {
    {
      {
        ?z <ex://q> ?w .
        BIND( ?z AS ?y )
      }
      FILTER ( SAMETERM( ?y , ?z ) )
    }
  }
  )
}`,
      );
    });

    it('is a barrier at a FILTER whose EXISTS reads the variable', () => {
      // A term may not be written into a nested pattern: an unbound `?x` there is a variable matching
      // anything, where the term it would be replaced by matches one thing.
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) FILTER(EXISTS { ?s :q ?x }) } { ?a :q ?b } }',
        `SELECT ?a ?b ?o ?s ?x WHERE {
  {
    {
      ?s <ex://p> ?o .
      BIND( <ex://a> AS ?x )
    }
    FILTER ( EXISTS {
      ?s <ex://q> ?x .
    }
    )
  }
  ?a <ex://q> ?b .
}`,
      );
    });

    it('blocks a hoist past bound(?x) when the bind is not certain', () => {
      // `?z` is only bound where the OPTIONAL matched, so `?x` is uncertain and `bound(?x)` cannot fold:
      // writing the term in would emit the ungrammatical `bound(<ex://a>)`.
      expectTransform(
        'SELECT * WHERE { ?s :p ?o OPTIONAL { ?s :q ?z } BIND(?z AS ?x) FILTER(BOUND(?x)) }',
        `SELECT ?o ?s ?x ?z WHERE {
  {
    ?s <ex://p> ?o .
    OPTIONAL {
      ?s <ex://q> ?z .
    }
    BIND( ?z AS ?x )
  }
  FILTER ( BOUND( ?x ) )
}`,
      );
    });

    it('moves nothing within a SERVICE, whose endpoint gets its pattern as SPARQL without empty projections', () => {
      expectTransform(
        'SELECT * WHERE { SERVICE <ex://e> { ?s :q ?w { SELECT ?x WHERE { ?s :p ?o BIND(:a AS ?x) } } } }',
        `SELECT ?s ?w ?x WHERE {
  SERVICE <ex://e> {
    ?s <ex://q> ?w .
    {
      SELECT ( <ex://a> AS ?x ) WHERE {
        ?s <ex://p> ?o .
      }
    }
  }
}`,
      );
    });

    it('is a barrier at a SERVICE', () => {
      expectTransform(
        'SELECT * WHERE { { SERVICE <ex://e> { ?s :p ?o BIND(:a AS ?x) } } { ?a :q ?b } }',
        `SELECT ?a ?b ?o ?s ?x WHERE {
  SERVICE <ex://e> {
    {
      ?s <ex://p> ?o .
      BIND( <ex://a> AS ?x )
    }
  }
  ?a <ex://q> ?b .
}`,
      );
    });
  });

  describe('order within a chain', () => {
    it('writes a bind that to-iri reads as a part as the text it inserts, which it encodes', () => {
      expectTransform(
        'SELECT ?i WHERE { ?s :p ?o BIND("a b" AS ?x) BIND(<internal://mapping/to-iri>("ex:", "iri", ?x) AS ?i) }',
        `SELECT ( <internal://mapping/to-iri> ( "ex:" , "iri" , "a%20b" ) AS ?i ) WHERE {
  ?s <ex://p> ?o .
}`,
      );
    });

    it('keeps a bind that to-iri reads as a part, if it has no text for its term', () => {
      expectTransform(
        'SELECT ?i WHERE { ?s :p ?o BIND(<<( :a :b :c )>> AS ?x) BIND(<internal://mapping/to-iri>("ex:", "iri", ?x) AS ?i) }',
        `SELECT ( <internal://mapping/to-iri> ( "ex:" , "iri" , ?x ) AS ?i ) WHERE {
  ?s <ex://p> ?o .
  BIND( <<( <ex://a> <ex://b> <ex://c> )>> AS ?x )
}`,
      );
    });

    it('writes a risen term into the bind that stays above it', () => {
      expectTransform(
        'SELECT * WHERE { { ?s :p ?o BIND(:a AS ?x) BIND(CONCAT(STR(?x), STR(RAND())) AS ?y) } { ?a :q ?b } }',
        `SELECT ?a ?b ?o ?s ( <ex://a> AS ?x ) ?y WHERE {
  {
    ?s <ex://p> ?o .
    BIND( CONCAT( STR( <ex://a> ) , STR( RAND( ) ) ) AS ?y )
  }
  ?a <ex://q> ?b .
}`,
      );
    });

    it('pins a riser the bind above it reads but cannot take the value of', () => {
      // `?x` is not a term expression, so it cannot be written into `?y`; and `?y` is unstable, so it
      // cannot follow `?x` up. The only partition left is both staying.
      expectTransform(
        `SELECT * WHERE {
          ?s :p ?o
          BIND(CONCAT(STR(?o), "z") AS ?x)
          BIND(CONCAT(STR(?x), STR(RAND())) AS ?y)
          FILTER(?o > 2)
        }`,
        `SELECT ?o ?s ?x ?y WHERE {
  {
    ?s <ex://p> ?o .
    BIND( CONCAT( STR( ?o ) , "z" ) AS ?x )
    BIND( CONCAT( STR( ?x ) , STR( RAND( ) ) ) AS ?y )
  }
  FILTER ( ( ?o > "2"^^<http://www.w3.org/2001/XMLSchema#integer> ) )
}`,
      );
    });
  });

  describe('discipline', () => {
    it('leaves the input tree untouched', () => {
      const algebra = parseQuery(`${prefixes}SELECT * WHERE {
        { ?s :p ?o BIND(:a AS ?x) } { ?a :q ?b } FILTER(?x = :a)
      }`);
      const before = JSON.stringify(algebraUtils.objectify(algebra));
      pullUp(algebra);
      expect(JSON.stringify(algebraUtils.objectify(algebra))).toEqual(before);
    });
  });

  describe('isStableExpression', () => {
    it('accepts NOW, which one query execution answers once', () => {
      expect(isStableExpression(context, AF.createOperatorExpression('now', []))).toBe(true);
    });

    it('accepts an expression over variables', () => {
      expect(isStableExpression(context, AF.createOperatorExpression('str', [
        AF.createTermExpression(DF.variable('s')),
      ]))).toBe(true);
    });

    it.each([ 'rand', 'uuid', 'struuid', 'bnode' ])('rejects %s', (operator) => {
      expect(isStableExpression(context, AF.createOperatorExpression('concat', [
        AF.createTermExpression(DF.literal('a')),
        AF.createOperatorExpression(operator, []),
      ]))).toBe(false);
    });

    it('accepts the one allowlisted extension function', () => {
      expect(isStableExpression(context, AF.createNamedExpression(DF.namedNode(FUNCTION_INTERNAL_BLANK_NODE), [
        AF.createTermExpression(DF.variable('s')),
      ]))).toBe(true);
    });

    it('rejects an extension function nothing declares stable', () => {
      expect(isStableExpression(context, AF.createNamedExpression(DF.namedNode('ex://f'), []))).toBe(false);
    });

    it('rejects an EXISTS', () => {
      expect(isStableExpression(context, AF.createExistenceExpression(false, AF.createBgp([])))).toBe(false);
    });

    it('rejects an aggregate', () => {
      expect(isStableExpression(context, AF.createAggregateExpression(
        'sum',
        AF.createTermExpression(DF.variable('o')),
        false,
      ))).toBe(false);
    });
  });

  describe('expressionsEqual', () => {
    it('is true of two spellings of one term expression', () => {
      expect(expressionsEqual(
        AF.createTermExpression(DF.namedNode('ex://a')),
        AF.createTermExpression(DF.namedNode('ex://a')),
      )).toBe(true);
    });

    it('is false of two different terms', () => {
      expect(expressionsEqual(
        AF.createTermExpression(DF.namedNode('ex://a')),
        AF.createTermExpression(DF.namedNode('ex://b')),
      )).toBe(false);
    });

    it('compares operator arguments pairwise and in order', () => {
      const arguments_ = [ DF.variable('s'), DF.literal('z') ].map(term => AF.createTermExpression(term));
      expect(expressionsEqual(
        AF.createOperatorExpression('concat', arguments_),
        AF.createOperatorExpression('concat', [ ...arguments_ ]),
      )).toBe(true);
      expect(expressionsEqual(
        AF.createOperatorExpression('concat', arguments_),
        AF.createOperatorExpression('concat', [ ...arguments_ ].reverse()),
      )).toBe(false);
    });

    it('is false across sub-types and across operators', () => {
      expect(expressionsEqual(
        AF.createOperatorExpression('str', [ AF.createTermExpression(DF.variable('s')) ]),
        AF.createTermExpression(DF.variable('s')),
      )).toBe(false);
      expect(expressionsEqual(
        AF.createOperatorExpression('str', [ AF.createTermExpression(DF.variable('s')) ]),
        AF.createOperatorExpression('ucase', [ AF.createTermExpression(DF.variable('s')) ]),
      )).toBe(false);
    });

    it('compares the name of an extension function', () => {
      expect(expressionsEqual(
        AF.createNamedExpression(DF.namedNode('ex://f'), []),
        AF.createNamedExpression(DF.namedNode('ex://f'), []),
      )).toBe(true);
      expect(expressionsEqual(
        AF.createNamedExpression(DF.namedNode('ex://f'), []),
        AF.createNamedExpression(DF.namedNode('ex://g'), []),
      )).toBe(false);
    });

    it('never walks into an EXISTS, so two of them are never equal', () => {
      const exists = (): Algebra.Expression => AF.createExistenceExpression(false, AF.createBgp([]));
      expect(expressionsEqual(exists(), exists())).toBe(false);
    });
  });

  it('transforms the query the design opens with', () => {
    expect(transform('SELECT * { { ?s ?p ?o . BIND(<ex://a> AS ?x) } { ?a ?b ?c } }')).toBe(
      `SELECT ?a ?b ?c ?o ?p ?s ( <ex://a> AS ?x ) WHERE {
  ?s ?p ?o .
  ?a ?b ?c .
}`,
    );
  });
});
