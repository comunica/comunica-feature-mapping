import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QueryEngineBase, QueryEngineFactoryBase } from '@comunica/actor-init-query';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { createTransformationContext, DF } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { Algebra as AlgebraTypes } from '@traqula/algebra-transformations-1-2';
import { Parser } from 'n3';
import { RdfStore } from 'rdf-stores';
import { termToString } from 'rdf-string';
import { generateValidQuery, parseQuery } from '../../utils-mapping/test/cpVars/sparql-util';
import { pushDownAssertions } from '../lib/pushDownAssertions';

const prefixes = `PREFIX : <ex://>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
`;

describe('pushDownAssertions', () => {
  const AF = new AlgebraFactory();

  /**
   * Pushes down the assertions of a query.
   * @param query - The query, without prefixes
   * @param quads - Whether a GRAPH is the graph of each pattern in it, the only shape in which one pattern carries
   * both a graph and a triple term
   * @returns the rewritten query
   */
  function transform(query: string, quads = false): string {
    return generateValidQuery(pushDownAssertions(createTransformationContext(AF), parseQuery(prefixes + query, quads)));
  }

  function expectTransform(query: string, expected: string, quads = false): void {
    expect(transform(query, quads)).toEqual(expected.trim());
  }

  /**
   * Filters an operation on `sameTerm(?x, term)`, for a plan that no query text spells.
   * @param input - The operation to filter
   * @param term - The term `?x` has to be
   * @returns the filter
   */
  function filterOnX(input: AlgebraTypes.Operation, term: RDF.Term): AlgebraTypes.Filter {
    return AF.createFilter(input, AF.createOperatorExpression('sameterm', [
      AF.createTermExpression(DF.variable('x')),
      AF.createTermExpression(term),
    ]));
  }

  /**
   * The pattern `?x predicate ?y`, as a source assignment leaves it in a BGP.
   * @param predicate - The IRI of its predicate
   * @returns the pattern
   */
  function patternFromXToY(predicate: string): AlgebraTypes.Pattern {
    return AF.createPattern(DF.variable('x'), DF.namedNode(predicate), DF.variable('y'));
  }

  /**
   * Checks that a second run of the pass changes nothing, over the algebra the first one left and over the query it
   * prints.
   * @param query - The query to transform
   */
  function expectIdempotent(query: string): void {
    const once = transform(query);
    const rewrite = createTransformationContext(AF);
    const twice = pushDownAssertions(rewrite, pushDownAssertions(rewrite, parseQuery(prefixes + query)));
    expect(generateValidQuery(twice)).toEqual(once);
    expect(transform(once)).toEqual(once);
  }

  /**
   * {@link expectTransform}, and {@link expectIdempotent} of the same query.
   * @param query - The query to transform
   * @param expected - The query it has to come to
   */
  function expectStableTransform(query: string, expected: string): void {
    expectTransform(query, expected);
    expectIdempotent(query);
  }

  describe('base cases', () => {
    it('substitutes the term into a BGP and re-binds the variable', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y . ?y :q ?z FILTER(sameTerm(?x, :c)) }',
        `SELECT ( <ex://c> AS ?x ) ?y ?z WHERE {
  <ex://c> <ex://p> ?y .
  ?y <ex://q> ?z .
}`,
      );
    });

    it('empties a BGP that would need a literal in the subject position', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, "lit")) }',
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( FALSE )
}`,
      );
    });

    it('substitutes the exact term, keeping a non-canonical lexical form (sameTerm, not =)', () => {
      expectTransform(
        'SELECT * WHERE { ?s :p ?x FILTER(sameTerm(?x, "01"^^xsd:integer)) }',
        `SELECT ?s ( "01"^^<http://www.w3.org/2001/XMLSchema#integer> AS ?x ) WHERE {
  ?s <ex://p> "01"^^<http://www.w3.org/2001/XMLSchema#integer> .
}`,
      );
    });

    it('substitutes into a property path', () => {
      expectTransform(
        'SELECT * WHERE { ?x :step+ ?y FILTER(sameTerm(?x, :a)) }',
        `SELECT ( <ex://a> AS ?x ) ?y WHERE {
  <ex://a> (<ex://step>+) ?y .
}`,
      );
    });

    // From a fixed term, a zero-length match yields that term even where the graph lacks it, while from a
    // variable it ranges over the nodes of the graph only.
    it.each([
      ':step?',
      ':step*',
      '^(:step?)',
      '(:step?)+',
      '(:step?/:onwards*)+',
      ':step|(:onwards?)',
    ])('keeps a term asserted on an end of %s, which can match zero steps, a filter', (path) => {
      const query = `SELECT * WHERE { ?x ${path} ?y FILTER(sameTerm(?x, :a)) }`;
      const transformed = transform(query);
      expect(transformed).toContain('FILTER ( SAMETERM( ?x , <ex://a> ) )');
      expect(transformed).not.toContain('<ex://a> (');
      expectIdempotent(query);
    });

    it.each([ '!:step', '^(:step+)', '(:step?/:onwards)+', ':step|:onwards' ])(
      'substitutes a term into an end of %s, which cannot match zero steps',
      (path) => {
        expect(transform(`SELECT * WHERE { ?x ${path} ?y FILTER(sameTerm(?x, :a)) }`)).not.toContain('FILTER');
      },
    );

    it('unifies the ends of a zero-length-capable path, keeping their asserted term a filter', () => {
      expectStableTransform(
        'SELECT * WHERE { ?x :step* ?y FILTER(sameTerm(?x, ?y) && sameTerm(?x, :a)) }',
        `SELECT ?x ( ?x AS ?y ) WHERE {
  ?x (<ex://step>*) ?x .
  FILTER ( SAMETERM( ?x , <ex://a> ) )
}`,
      );
    });

    it('substitutes a term into the end of a path that can match zero steps from a term', () => {
      expectStableTransform(
        'SELECT * WHERE { :a :step* ?y FILTER(sameTerm(?y, :b)) }',
        `SELECT ( <ex://b> AS ?y ) WHERE {
  <ex://a> (<ex://step>*) <ex://b> .
}`,
      );
    });

    it('keeps a shape asserted on an end of a path that can match zero steps a filter', () => {
      expectStableTransform(
        'SELECT * WHERE { ?x :step* ?y FILTER(sameTerm(subject(?x), :a)) }',
        `SELECT ?x ?y WHERE {
  ?x (<ex://step>*) ?y .
  FILTER ( SAMETERM( SUBJECT( ?x ) , <ex://a> ) )
}`,
      );
    });

    it('substitutes the graph of a path that can match zero steps', () => {
      expectStableTransform(
        'SELECT * WHERE { GRAPH ?g { ?x :step* ?y } FILTER(sameTerm(?g, :g) && sameTerm(?x, :a)) }',
        `SELECT ( <ex://g> AS ?g ) ?x ?y WHERE {
  GRAPH <ex://g> {
    {
      ?x (<ex://step>*) ?y .
      FILTER ( SAMETERM( ?x , <ex://a> ) )
    }
  }
}`,
      );
    });

    it('drops the VALUES rows that contradict the assertion, UNDEF included', () => {
      expectTransform(
        'SELECT * WHERE { VALUES (?x ?y) { (:c :a) (UNDEF :b) (:d :e) } FILTER(sameTerm(?x, :c)) }',
        `SELECT ( <ex://c> AS ?x ) ?y WHERE {
  VALUES ?y {
    <ex://a>
  }
}`,
      );
    });

    it('replaces a VALUES the assertions leave one empty row of by the empty BGP', () => {
      expectTransform(
        'SELECT * WHERE { VALUES (?x) { (:c) (:d) } FILTER(sameTerm(?x, :c)) }',
        `SELECT ( <ex://c> AS ?x ) WHERE {
}`,
      );
    });

    it('keeps a VALUES the assertions leave several empty rows of, one solution per row', () => {
      // `VALUES () { () () }` is two empty solution mappings, which the empty BGP cannot express.
      expectTransform(
        'SELECT * WHERE { VALUES (?x) { (:c) (:c) (:d) } FILTER(sameTerm(?x, :c)) }',
        `SELECT ( <ex://c> AS ?x ) WHERE {
  VALUES( ){
    ( )
    ( )
  }
}`,
      );
    });

    it('empties a VALUES no row of which satisfies the assertion', () => {
      expectTransform(
        'SELECT * WHERE { VALUES (?x ?y) { (:d :e) } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?x ?y WHERE {
  VALUES( ?x ?y ){
    ( <ex://d> <ex://e> )
  }
  FILTER ( FALSE )
}`,
      );
      // Also where only the terms of a row together do not
      expectStableTransform(
        'SELECT * WHERE { VALUES (?x ?y) { (:a :b) (:b :a) } FILTER(sameTerm(?x, ?y)) }',
        `SELECT ?x ?y WHERE {
  VALUES( ?x ?y ){
    ( <ex://a> <ex://b> )
    ( <ex://b> <ex://a> )
  }
  FILTER ( FALSE )
}`,
      );
    });
  });

  describe('structural rules', () => {
    it('sends the assertion into both UNION branches, emptying the one that cannot bind it', () => {
      // The worked example of the design: `?x ∉ cVars(A₁)` fails the first disjunct of L, but
      // `?x ∉ pVars(A₂)` holds, so the assertion gets below the join and (FUPush) reaches the branches.
      expectTransform(
        `SELECT * WHERE {
          { { ?x :p ?y } UNION { ?z :q ?w } }
          { SELECT ?a ?b WHERE { ?a :r ?b } }
          FILTER(sameTerm(?x, :c))
        }`,
        `SELECT ?a ?b ?w ?x ?y ?z WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  UNION {
    ?z <ex://q> ?w .
    FILTER ( FALSE )
  }
  {
    SELECT ?a ?b WHERE {
      ?a <ex://r> ?b .
    }
  }
}`,
      );
    });

    it('replicates the assertion into both sides of a join that both bind it certainly', () => {
      expectTransform(
        'SELECT * WHERE { { ?x :p ?y } { ?x :q ?z } FILTER(sameTerm(?x, :c)) }',
        `SELECT ( <ex://c> AS ?x ) ?y ?z WHERE {
  <ex://c> <ex://p> ?y .
  <ex://c> <ex://q> ?z .
}`,
      );
    });

    it('turns an OPTIONAL over an optional-only variable into a plain join', () => {
      const result = transform('SELECT * WHERE { ?s :p ?o OPTIONAL { ?s :q ?x } FILTER(sameTerm(?x, :c)) }');
      expect(result).toBe(`SELECT ?o ?s ( <ex://c> AS ?x ) WHERE {
  ?s <ex://p> ?o .
  ?s <ex://q> <ex://c> .
}`);
      expect(result).not.toContain('OPTIONAL');
    });

    it('keeps the MINUS and prunes its right hand side only weakly', () => {
      // The right hand side may not take the strong assertion: `∖` is anti-monotone in it, so the row
      // binding no ?x at all has to stay, and the whole MINUS has to stay.
      expectTransform(
        `SELECT * WHERE {
          ?x :p ?y
          MINUS { VALUES (?x ?y) { (:c :a) (UNDEF :b) (:d :e) } }
          FILTER(sameTerm(?x, :c))
        }`,
        `SELECT ?x ?y WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  MINUS {
    VALUES( ?x ?y ){
      ( <ex://c> <ex://a> )
      ( UNDEF <ex://b> )
    }
  }
}`,
      );
    });

    it('leaves a MINUS right hand side that cannot bind the variable alone', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y MINUS { ?z :q ?y } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?x ?y WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  MINUS {
    ?z <ex://q> ?y .
  }
}`,
      );
    });

    it('prunes a MINUS right hand side that binds the asserted variable certainly', () => {
      // Only the weak form enters the right hand side, but `?y ∈ cVars` there promotes it back to the
      // strong one - and that is sound for the very reason the weak form was sent in: every surviving
      // left hand side mapping binds ?y to :c, so a right hand side mapping binding it to anything else
      // is incompatible with all of them and never removed anything.
      expectTransform(
        'SELECT * WHERE { ?x :p ?y MINUS { ?z :q ?y } FILTER(sameTerm(?y, :c)) }',
        `SELECT ?x ?y WHERE {
  {
    ?x <ex://p> <ex://c> .
    BIND( <ex://c> AS ?y )
  }
  MINUS {
    {
      ?z <ex://q> <ex://c> .
      BIND( <ex://c> AS ?y )
    }
  }
}`,
      );
    });

    it('collapses the weak assertion per branch inside a MINUS right hand side', () => {
      // W becomes the strong assertion in the branch that certainly binds ?x, and `true` - dropped,
      // never empty - in the branch that cannot bind it at all.
      expectTransform(
        `SELECT * WHERE {
          ?x :p ?y
          MINUS { { ?x :q ?y } UNION { ?z :r ?y } }
          FILTER(sameTerm(?x, :c))
        }`,
        `SELECT ?x ?y WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  MINUS {
    {
      <ex://c> <ex://q> ?y .
      BIND( <ex://c> AS ?x )
    }
    UNION {
      ?z <ex://r> ?y .
    }
  }
}`,
      );
    });

    it('keeps the weak assertion above an OPTIONAL inside a MINUS right hand side', () => {
      // ?x is possible but not certain there, and pushing W into the right argument of a left join is
      // unsound, so it stays on top of it in its weak form.
      expectTransform(
        `SELECT * WHERE {
          ?x :p ?y
          MINUS { ?y :s ?w OPTIONAL { ?y :q ?x } }
          FILTER(sameTerm(?x, :c))
        }`,
        `SELECT ?x ?y WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  MINUS {
    {
      ?y <ex://s> ?w .
      OPTIONAL {
        ?y <ex://q> ?x .
      }
      FILTER ( ( ! BOUND( ?x ) || SAMETERM( ?x , <ex://c> ) ) )
    }
  }
}`,
      );
    });

    it('is transparent for GRAPH, and selects the single graph when asserting its name', () => {
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?x :p ?y } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?g ( <ex://c> AS ?x ) ?y WHERE {
  GRAPH ?g {
    <ex://c> <ex://p> ?y .
  }
}`,
        true,
      );
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?x :p ?y } FILTER(sameTerm(?g, :g1)) }',
        `SELECT ( <ex://g1> AS ?g ) ?x ?y WHERE {
  GRAPH <ex://g1> {
    ?x <ex://p> ?y .
  }
}`,
        true,
      );
    });

    it('travels into a GRAPH operation the conjunction says nothing about the name of', () => {
      // A GRAPH that is an operation of its own, rather than the graph component of the quads below
      // it: the conjunction has no assertion on `?g` to read, and every rule here is about the ones
      // it does carry.
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?x :p ?y } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?g ?x ?y WHERE {
  GRAPH ?g {
    {
      <ex://c> <ex://p> ?y .
      BIND( <ex://c> AS ?x )
    }
  }
}`,
      );
    });

    it('selects the single graph of a GRAPH operation whose name is asserted', () => {
      // `?g` is certainly bound by the GRAPH, so it leaves the pattern in the weak form and is
      // promoted back on arrival - and the binding it stood for has to be put back on top.
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?x :p ?y } FILTER(sameTerm(?g, :g1)) }',
        `SELECT ( <ex://g1> AS ?g ) ?x ?y WHERE {
  GRAPH <ex://g1> {
    ?x <ex://p> ?y .
  }
}`,
      );
    });

    it('empties a GRAPH operation whose name is asserted to be a literal', () => {
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?x :p ?y } FILTER(sameTerm(?g, "lit")) }',
        `SELECT ?g ?x ?y WHERE {
  GRAPH ?g {
    ?x <ex://p> ?y .
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('empties a quad pattern whose graph is asserted to be a literal', () => {
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?s :p ?o } FILTER(sameTerm(?g, "lit")) }',
        `SELECT ?g ?o ?s WHERE {
  GRAPH ?g {
    {
      ?s <ex://p> ?o .
      FILTER ( FALSE )
    }
  }
}`,
        true,
      );
    });

    it('empties a quad path whose graph is asserted to be a literal', () => {
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?s :p+ ?o } FILTER(sameTerm(?g, "lit")) }',
        `SELECT ?g ?o ?s WHERE {
  GRAPH ?g {
    {
      ?s (<ex://p>+) ?o .
      FILTER ( FALSE )
    }
  }
}`,
        true,
      );
    });

    describe('a triple term no triple can hold, which only a plan built directly can assert', () => {
      const literalSubject = <RDF.Quad_Subject> <unknown> DF.literal('l');
      const illFormed = DF.quad(literalSubject, DF.namedNode('ex://p'), DF.namedNode('ex://o'));

      /**
       * Push `sameTerm(?x, <<( "l" :p :o )>>)` into the WHERE clause of a query.
       * @param query The query, without prefixes.
       * @return The WHERE clause it comes to.
       */
      function pushIllFormed(query: string): AlgebraTypes.Operation {
        const project = <AlgebraTypes.Project> parseQuery(prefixes + query);
        const filter = filterOnX(project.input, illFormed);
        return pushDownAssertions(createTransformationContext(AF), AF.createProject(filter, project.variables)).input;
      }

      it('empties a pattern holding it in a triple term', () => {
        expect(pushIllFormed('SELECT * WHERE { ?s :p <<( :a :q ?x )>> }')).toMatchObject({
          type: 'extend',
          input: { type: 'filter', input: { type: 'bgp' }, expression: { term: { value: 'false' }}},
        });
      });

      it('empties a path ending in it', () => {
        expect(pushIllFormed('SELECT * WHERE { ?s :p+ ?x }')).toMatchObject({
          type: 'extend',
          input: { type: 'filter', input: { type: 'path' }, expression: { term: { value: 'false' }}},
        });
      });
    });

    it('travels into a GRAPH operation with a constant name', () => {
      expectStableTransform(
        'SELECT * WHERE { GRAPH :g { ?x :p ?y } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?x ?y WHERE {
  GRAPH <ex://g> {
    {
      <ex://c> <ex://p> ?y .
      BIND( <ex://c> AS ?x )
    }
  }
}`,
      );
    });

    it('selects the single graph of a GRAPH whose pattern certainly binds its name, joining nothing back', () => {
      expectStableTransform(
        'SELECT * WHERE { GRAPH ?g { ?s :p ?g } FILTER(sameTerm(?g, :c)) }',
        `SELECT ?g ?s WHERE {
  GRAPH <ex://c> {
    {
      ?s <ex://p> <ex://c> .
      BIND( <ex://c> AS ?g )
    }
  }
}`,
      );
    });

    it('joins the name back onto a GRAPH whose pattern may bind it', () => {
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?s :p ?o OPTIONAL { ?s :q ?g } } FILTER(sameTerm(?g, :c)) }',
        `SELECT ?g ?o ?s WHERE {
  GRAPH <ex://c> {
    {
      ?s <ex://p> ?o .
      OPTIONAL {
        ?s <ex://q> ?g .
      }
      FILTER ( ( ! BOUND( ?g ) || SAMETERM( ?g , <ex://c> ) ) )
    }
  }
  {
    BIND( <ex://c> AS ?g )
  }
}`,
      );
    });

    it('joins the name back onto a GRAPH whose sub-SELECT lists it without binding it', () => {
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { SELECT ?s ?g WHERE { ?s :p ?o } } FILTER(sameTerm(?g, :c)) }',
        `SELECT ?g ?s WHERE {
  GRAPH <ex://c> {
    {
      SELECT ?s ?g WHERE {
        ?s <ex://p> ?o .
      }
    }
  }
  {
    BIND( <ex://c> AS ?g )
  }
}`,
      );
    });

    it('keeps a term type test of the name of a GRAPH above it', () => {
      expectStableTransform(
        'SELECT * WHERE { GRAPH ?g { ?s :p ?o } FILTER(isIRI(?g)) }',
        `SELECT ?g ?o ?s WHERE {
  GRAPH ?g {
    ?s <ex://p> ?o .
  }
  FILTER ( ISIRI( ?g ) )
}`,
      );
    });

    it('passes a DISTINCT', () => {
      expectStableTransform(
        'SELECT * WHERE { { SELECT DISTINCT ?x ?y WHERE { ?x :p ?y } } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?x ?y WHERE {
  SELECT DISTINCT ( <ex://c> AS ?x ) ?y WHERE {
    <ex://c> <ex://p> ?y .
  }
}`,
      );
    });

    it('passes a REDUCED', () => {
      expectStableTransform(
        'SELECT * WHERE { { SELECT REDUCED ?x ?y WHERE { ?x :p ?y } } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?x ?y WHERE {
  SELECT REDUCED ( <ex://c> AS ?x ) ?y WHERE {
    <ex://c> <ex://p> ?y .
  }
}`,
      );
    });

    it('passes an ORDER BY', () => {
      expectStableTransform(
        'SELECT * WHERE { { SELECT ?x ?y WHERE { ?x :p ?y } ORDER BY ?y } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?x ?y WHERE {
  SELECT ( <ex://c> AS ?x ) ?y WHERE {
    <ex://c> <ex://p> ?y .
  }
  ORDER BY ASC ( ?y )
}`,
      );
    });

    it('passes a FROM', () => {
      // A filter above a FROM is not reachable from query text, so the plan is built directly here.
      const from = <AlgebraTypes.From> parseQuery(`${prefixes}SELECT * FROM <ex://g> WHERE { ?x :p ?y }`);
      expect(generateValidQuery(pushDownAssertions(createTransformationContext(AF), filterOnX(from, DF.namedNode('ex://c')))))
        .toBe(`\
SELECT ( <ex://c> AS ?x ) ?y FROM <ex://g> WHERE {
  <ex://c> <ex://p> ?y .
}`);
    });

    it('merges the BGP operands of a join where the first of them stood, keeping the other operands', () => {
      expectStableTransform(
        'SELECT * WHERE { { ?x :p ?y } { VALUES ?w { :a } } { ?y :q ?z } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?w ?x ?y ?z WHERE {
  {
    <ex://c> <ex://p> ?y .
    ?y <ex://q> ?z .
    BIND( <ex://c> AS ?x )
  }
  VALUES ?w {
    <ex://a>
  }
}`,
      );
    });

    it('stops above a SLICE', () => {
      expectTransform(
        'SELECT * WHERE { { SELECT ?x ?y WHERE { ?x :p ?y } LIMIT 3 } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?x ?y WHERE {
  {
    SELECT ?x ?y WHERE {
      ?x <ex://p> ?y .
    }
    LIMIT 3
  }
  FILTER ( SAMETERM( ?x , <ex://c> ) )
}`,
      );
    });

    it('pushes into a SERVICE, selecting the endpoint that its name is asserted to be', () => {
      expectStableTransform(
        'SELECT * WHERE { SERVICE ?e { ?x :p ?y } FILTER(sameTerm(?x, :c) && sameTerm(?e, <ex://endpoint>)) }',
        `SELECT ( <ex://endpoint> AS ?e ) ?x ?y WHERE {
  SERVICE <ex://endpoint> {
    {
      <ex://c> <ex://p> ?y .
      BIND( <ex://c> AS ?x )
    }
  }
}`,
      );
    });

    it('leaves a SERVICE to the join with what binds its name', () => {
      expectStableTransform(
        'SELECT * WHERE { ?d :at ?e SERVICE ?e { ?x :p ?y } FILTER(sameTerm(?e, <ex://endpoint>)) }',
        `SELECT ?d ?e ?x ?y WHERE {
  {
    ?d <ex://at> <ex://endpoint> .
    BIND( <ex://endpoint> AS ?e )
  }
  SERVICE ?e {
    ?x <ex://p> ?y .
  }
}`,
      );
    });

    it('never selects the endpoint of a SERVICE by the term that an operand it is joined with binds', () => {
      const query = `SELECT ?d ?e ?x ?y WHERE {
  {
    ?d <ex://p> ?y .
    BIND( <ex://endpoint> AS ?e )
  }
  {
    SERVICE ?e {
      ?x <ex://p> ?y .
    }
  }
  UNION {
    ?x <ex://at> ?e .
  }
}`;
      expectStableTransform(query, query);
    });

    it('keeps one variable bound above a SILENT SERVICE, whose failure gives the solution binding nothing', () => {
      expectStableTransform(
        'SELECT * WHERE { SERVICE SILENT ?e { ?x :p ?y } FILTER(sameTerm(?e, <ex://endpoint>) && sameTerm(?x, :c)) }',
        `SELECT ( <ex://endpoint> AS ?e ) ?x ?y WHERE {
  SERVICE SILENT <ex://endpoint> {
    {
      <ex://c> <ex://p> ?y .
      BIND( <ex://c> AS ?x )
    }
  }
  FILTER ( BOUND( ?x ) )
}`,
      );
      expectStableTransform(
        'SELECT * WHERE { SERVICE SILENT <ex://endpoint> { ?x :p ?y } FILTER(!bound(?x) || sameTerm(?x, :c)) }',
        `SELECT ?x ?y WHERE {
  SERVICE SILENT <ex://endpoint> {
    {
      <ex://c> <ex://p> ?y .
      BIND( <ex://c> AS ?x )
    }
  }
}`,
      );
    });

    it('keeps pushing the assertions it finds below a barrier', () => {
      expectTransform(
        `SELECT * WHERE {
          { SELECT ?x ?y WHERE { ?x :p ?y FILTER(sameTerm(?y, :d)) } LIMIT 3 }
          FILTER(sameTerm(?x, :c))
        }`,
        `SELECT ?x ?y WHERE {
  {
    SELECT ?x ( <ex://d> AS ?y ) WHERE {
      ?x <ex://p> <ex://d> .
    }
    LIMIT 3
  }
  FILTER ( SAMETERM( ?x , <ex://c> ) )
}`,
      );
    });

    it('pushes below a GROUP BY for a grouping key', () => {
      expectTransform(
        `SELECT ?x (COUNT(?y) AS ?count) WHERE { ?x :p ?y }
         GROUP BY ?x HAVING(sameTerm(?x, :c))`,
        `SELECT ?x ( COUNT( ?y ) AS ?count ) WHERE {
  <ex://c> <ex://p> ?y .
}
GROUP BY ( <ex://c> AS ?x )`,
      );
    });

    it('stops above a GROUP BY for a variable that is not a grouping key', () => {
      // Filtering an aggregate before the aggregation would change it. Not reachable from query text -
      // a HAVING over an aggregate references the internal variable the translation coins for it - so
      // the plan is built directly here.
      const group = AF.createGroup(
        AF.createBgp([ AF.createPattern(DF.variable('x'), DF.namedNode('ex://p'), DF.variable('y')) ]),
        [ DF.variable('x') ],
        [ AF.createBoundAggregate(
          DF.variable('total'),
          'count',
          AF.createTermExpression(DF.variable('y')),
          false,
        ) ],
      );
      const rewrite = createTransformationContext(AF);
      const pushed = pushDownAssertions(rewrite, AF.createFilter(group, AF.createOperatorExpression('sameterm', [
        AF.createTermExpression(DF.variable('total')),
        AF.createTermExpression(DF.namedNode('ex://c')),
      ])));

      expect(pushed.type).toBe('filter');
      expect((pushed).input.type).toBe('group');
      expect((<AlgebraTypes.Group> (pushed).input).input.type).toBe('bgp');
    });
  });

  describe('the weak form', () => {
    it('is discharged by the left hand side where the right can never bind the variable', () => {
      // `σ_W(A₁ ⟕ A₂) ≡ σ_W(σ_W(A₁) ⟕ A₂)` keeps W on top because `A₂` may bind `?y` to something else
      // and the merged solution is the one W discards. Where `A₂` has no `?y` to bind, every solution
      // takes it from `A₁` alone, so pushing it there settles it and nothing is restated above.
      expectTransform(
        `SELECT * WHERE {
          { { ?s :p ?y } UNION { ?s :r ?d } }
          OPTIONAL { ?s :q ?w }
          FILTER(!bound(?y) || sameTerm(?y, :c))
        }`,
        `SELECT ?d ?s ?w ?y WHERE {
  {
    ?s <ex://p> <ex://c> .
    BIND( <ex://c> AS ?y )
  }
  UNION {
    ?s <ex://r> ?d .
  }
  OPTIONAL {
    ?s <ex://q> ?w .
  }
}`,
      );
    });

    it('stays above the left join whose right hand side can bind the variable', () => {
      // The same query with `?y` on the right of the OPTIONAL: a `μ₂` binding it to another term makes a
      // merged solution W discards, and pruning `A₂` would instead let the unmatched `μ₁` through the
      // anti-join half. So the LHS takes it and it is restated above as well.
      expectTransform(
        `SELECT * WHERE {
          { { ?s :p ?y } UNION { ?s :r ?d } }
          OPTIONAL { ?s :q ?y }
          FILTER(!bound(?y) || sameTerm(?y, :c))
        }`,
        `SELECT ?d ?s ?y WHERE {
  {
    ?s <ex://p> <ex://c> .
    BIND( <ex://c> AS ?y )
  }
  UNION {
    ?s <ex://r> ?d .
  }
  OPTIONAL {
    ?s <ex://q> ?y .
  }
  FILTER ( ( ! BOUND( ?y ) || SAMETERM( ?y , <ex://c> ) ) )
}`,
      );
    });

    it('demotes into the join operand the strong form may not enter', () => {
      // L fails for the union: ?x is not certain in it, and it is possible in the subquery. Left at
      // that, the union keeps both of its branches. Demoted, the assertion reaches them, becomes strong
      // again in the branch that binds ?x certainly, and is dropped by the one that cannot bind it.
      expectTransform(
        `SELECT * WHERE {
          { { ?x :p ?y } UNION { ?z :q ?w } }
          { SELECT ?x ?d WHERE { ?x :r ?d } }
          FILTER(sameTerm(?x, :c))
        }`,
        `SELECT ?d ?w ?x ?y ?z WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  UNION {
    ?z <ex://q> ?w .
  }
  {
    SELECT ( <ex://c> AS ?x ) ?d WHERE {
      <ex://c> <ex://r> ?d .
    }
  }
}`,
      );
    });

    it('demotes into the left hand side of an OPTIONAL that may bind the variable', () => {
      // The strong assertion stays on top - the OPTIONAL can still bind ?x to something else - but the
      // weak one reaches the union below and prunes it.
      expectTransform(
        `SELECT * WHERE {
          { { ?x :p ?y } UNION { ?u :s ?v } }
          OPTIONAL { ?x :q ?z }
          FILTER(sameTerm(?x, :c))
        }`,
        `SELECT ?u ?v ?x ?y ?z WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  UNION {
    ?u <ex://s> ?v .
  }
  OPTIONAL {
    ?x <ex://q> ?z .
  }
  FILTER ( SAMETERM( ?x , <ex://c> ) )
}`,
      );
    });

    it('promotes back to the strong form at a GRAPH, which binds its variable certainly', () => {
      // The right hand side of the MINUS takes the weak form. A GRAPH binds ?g certainly, so it is the
      // strong assertion again by the time it gets there - which is what lets it select the graph
      // rather than park on top of it.
      expectTransform(
        `SELECT * WHERE {
          GRAPH ?g { ?x :p ?y }
          MINUS { GRAPH ?g { ?x :q ?z } }
          FILTER(sameTerm(?g, :g1))
        }`,
        `SELECT ?g ?x ?y WHERE {
  {
    GRAPH <ex://g1> {
      ?x <ex://p> ?y .
    }
    BIND( <ex://g1> AS ?g )
  }
  MINUS {
    {
      GRAPH <ex://g1> {
        ?x <ex://q> ?z .
      }
      BIND( <ex://g1> AS ?g )
    }
  }
}`,
      );
    });

    it('reads two weak assertions about one variable as `!bound`', () => {
      // `(¬b ∨ ?x ≡ :c) ∧ (¬b ∨ ?x ≡ :d)` is `¬b ∨ (?x ≡ :c ∧ ?x ≡ :d)`, and for two distinct terms
      // that is exactly `!bound(?x)`. Without the unbound form there would be nothing to merge the
      // second conjunct into - it has no term - and it would be stranded as a residual.
      expectTransform(
        `SELECT * WHERE {
          ?a :p ?b
          OPTIONAL { ?a :q ?x }
          FILTER((!bound(?x) || sameTerm(?x, :c)) && (!bound(?x) || sameTerm(?x, :d)))
        }`,
        `SELECT ?a ?b ?x WHERE {
  ?a <ex://p> ?b .
  OPTIONAL {
    ?a <ex://q> ?x .
  }
  FILTER ( ! BOUND( ?x ) )
}`,
      );
    });

    it('empties the plan where that `!bound` meets a variable that is certainly bound', () => {
      // A BGP binds ?x certainly, so `!bound(?x)` cannot hold and the whole plan is empty. Substituting
      // :c and stranding the second conjunct above it would be correct too, but it is a plan that does
      // work to return nothing.
      expectTransform(
        `SELECT * WHERE {
          ?x :p ?y
          FILTER((!bound(?x) || sameTerm(?x, :c)) && (!bound(?x) || sameTerm(?x, :d)))
        }`,
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( FALSE )
}`,
      );
    });

    it('empties the plan where `!bound` meets a strong assertion', () => {
      // The strong form implies `bound(?x)`, so the two cannot both hold whatever the operation binds.
      expectTransform(
        `SELECT * WHERE {
          ?a :p ?b
          OPTIONAL { ?a :q ?x }
          FILTER(!bound(?x) && sameTerm(?x, :c))
        }`,
        `SELECT ?a ?b ?x WHERE {
  ?a <ex://p> ?b .
  OPTIONAL {
    ?a <ex://q> ?x .
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('contradicts a weak assertion it meets on a variable it knows is bound', () => {
      // Inside the MINUS the conjunction is weak, but the pattern binds ?x certainly, so it is the
      // strong `?x ≡ :c` there - and `!bound(?x) || ?x ≡ :d` cannot hold of that.
      expectTransform(
        `SELECT * WHERE {
          ?x :p ?y
          MINUS { ?x :q ?z FILTER(!bound(?x) || sameTerm(?x, :d)) }
          FILTER(sameTerm(?x, :c))
        }`,
        `SELECT ?x ?y WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  MINUS {
    {
      {
        ?x <ex://q> ?z .
        FILTER ( ( ! BOUND( ?x ) || SAMETERM( ?x , <ex://d> ) ) )
      }
      FILTER ( FALSE )
    }
  }
}`,
      );
    });
  });

  describe('the condition of an OPTIONAL', () => {
    it('stays on the join an OPTIONAL over an optional-only variable collapses into', () => {
      expectStableTransform(
        'SELECT * WHERE { ?s :p ?o OPTIONAL { ?s :q ?x FILTER(?x != :d) } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?o ?s ?x WHERE {
  {
    ?s <ex://p> ?o .
    ?s <ex://q> <ex://c> .
    BIND( <ex://c> AS ?x )
  }
  FILTER ( ( <ex://c> != <ex://d> ) )
}`,
      );
    });

    it('gets the term an assertion pushed into the left hand side fixes a variable to', () => {
      expectStableTransform(
        'SELECT * WHERE { ?s :p ?o OPTIONAL { ?o :q ?x FILTER(?x != ?s) } FILTER(sameTerm(?s, :c)) }',
        `SELECT ?o ?s ?x WHERE {
  {
    <ex://c> <ex://p> ?o .
    BIND( <ex://c> AS ?s )
  }
  OPTIONAL {
    ?o <ex://q> ?x .
    FILTER ( ( ?x != <ex://c> ) )
  }
}`,
      );
    });
  });

  describe('conditions that are no assertion', () => {
    it('leaves a sameTerm with a compound expression a residual, on either side', () => {
      expectStableTransform(
        'SELECT * WHERE { ?s :p ?o FILTER(sameTerm(?s, STR(?o))) }',
        `SELECT ?o ?s WHERE {
  ?s <ex://p> ?o .
  FILTER ( SAMETERM( ?s , STR( ?o ) ) )
}`,
      );
      expectStableTransform(
        'SELECT * WHERE { ?s :p ?o FILTER(sameTerm(STR(?o), ?s)) }',
        `SELECT ?o ?s WHERE {
  ?s <ex://p> ?o .
  FILTER ( SAMETERM( STR( ?o ) , ?s ) )
}`,
      );
    });

    it('leaves the weak form of a condition that is no assertion a residual', () => {
      expectStableTransform(
        'SELECT * WHERE { OPTIONAL { ?s :p ?o } FILTER(!BOUND(?o) || ?o > 3) }',
        `SELECT ?o ?s WHERE {
  OPTIONAL {
    ?s <ex://p> ?o .
  }
  FILTER ( ( ! BOUND( ?o ) || ( ?o > "3"^^<http://www.w3.org/2001/XMLSchema#integer> ) ) )
}`,
      );
    });

    it('transfers nothing through a triple term construction with a compound position', () => {
      expectStableTransform(
        'SELECT * WHERE { ?s :p ?o BIND(TRIPLE(?s, :p, STR(?o)) AS ?t) FILTER(sameTerm(?t, <<( :a :p "b" )>>)) }',
        `SELECT ?o ?s ( <<( <ex://a> <ex://p> "b" )>> AS ?t ) WHERE {
  ?s <ex://p> ?o .
  FILTER ( SAMETERM( TRIPLE( ?s , <ex://p> , STR( ?o ) ) , <<( <ex://a> <ex://p> "b" )>> ) )
}`,
      );
    });
  });

  describe('the unbound form', () => {
    it('empties the union branch that binds the variable certainly', () => {
      // `FILTER(!bound(?x))` is SPARQL's negation idiom, so this is the form assertions most often
      // start in. It distributes over a union like the others, and the branch that cannot leave ?x
      // unbound is empty.
      expectTransform(
        `SELECT * WHERE {
          { { ?a :p ?b OPTIONAL { ?a :q ?x } } UNION { ?c :r ?x } }
          FILTER(!bound(?x))
        }`,
        `SELECT ?a ?b ?c ?x WHERE {
  {
    ?a <ex://p> ?b .
    OPTIONAL {
      ?a <ex://q> ?x .
    }
    FILTER ( ! BOUND( ?x ) )
  }
  UNION {
    ?c <ex://r> ?x .
    FILTER ( FALSE )
  }
}`,
      );
    });

    it('drops the VALUES rows that bind the variable, and its column with them', () => {
      // The column has to go: a VALUES declares its own `pVars`, so leaving an all-UNDEF column would
      // put ?x back in scope - which is what `!bound(?x)` took it out of.
      expectTransform(
        `SELECT * WHERE {
          VALUES (?x ?y) { (:a 1) (UNDEF 2) (UNDEF 3) }
          FILTER(!bound(?x))
        }`,
        `SELECT ?x ?y WHERE {
  VALUES ?y {
    "2"^^<http://www.w3.org/2001/XMLSchema#integer>
    "3"^^<http://www.w3.org/2001/XMLSchema#integer>
  }
}`,
      );
    });

    it('stays where the negation idiom put it when nothing below can take it', () => {
      // The plain shape: the OPTIONAL is the only thing that binds ?x, and pushing into the right hand
      // side of a left join is exactly what no form of assertion may do.
      expectTransform(
        'SELECT * WHERE { ?a :p ?b OPTIONAL { ?a :q ?x } FILTER(!bound(?x)) }',
        `SELECT ?a ?b ?x WHERE {
  ?a <ex://p> ?b .
  OPTIONAL {
    ?a <ex://q> ?x .
  }
  FILTER ( ! BOUND( ?x ) )
}`,
      );
    });
  });

  describe('the bound form', () => {
    it('disappears where the variable is certainly bound', () => {
      // `bound(?x)` fixes no term, so all it can do is decide whether a solution exists at all - and a
      // BGP binds every variable of it, so it decides nothing here.
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(bound(?x)) }',
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
}`,
      );
    });

    it('turns an OPTIONAL over an optional-only variable into a plain join', () => {
      // The structural rule the strong form triggers, on the half of it that has nothing to do with the
      // term: the anti-join half of the left join leaves ?x unbound, so `bound(?x)` discards all of it.
      expectTransform(
        'SELECT * WHERE { ?a :p ?b OPTIONAL { ?a :q ?x } FILTER(bound(?x)) }',
        `SELECT ?a ?b ?x WHERE {
  ?a <ex://p> ?b .
  ?a <ex://q> ?x .
}`,
      );
    });

    it('empties the union branch that can never bind the variable', () => {
      // (FBndII) reads off `bound(?x)` alone: the branch that has no ?x to bind contributes nothing.
      expectTransform(
        'SELECT * WHERE { { { ?a :p ?b } UNION { ?c :r ?x } } FILTER(bound(?x)) }',
        `SELECT ?a ?b ?c ?x WHERE {
  {
    ?a <ex://p> ?b .
    FILTER ( FALSE )
  }
  UNION {
    ?c <ex://r> ?x .
  }
}`,
      );
    });

    it('drops the VALUES rows that leave the variable UNDEF, and keeps its column', () => {
      // The column stays where an `!bound` or a strong assertion would have taken it out: the rows still
      // decide which term ?x takes, this only says there has to be one.
      expectTransform(
        'SELECT * WHERE { VALUES (?x ?y) { (:a 1) (UNDEF 2) } FILTER(bound(?x)) }',
        `SELECT ?x ?y WHERE {
  VALUES( ?x ?y ){
    ( <ex://a> "1"^^<http://www.w3.org/2001/XMLSchema#integer> )
  }
}`,
      );
    });

    it('completes a weak assertion it meets into a strong one', () => {
      // `b ∧ (¬b ∨ ?x ≡ c) ≡ ?x ≡ c`: the two together are what neither is on its own, and the strong
      // assertion they come to then does everything a strong assertion does - here turning the OPTIONAL
      // into a join and substituting :c into the pattern below it.
      expectTransform(
        `SELECT * WHERE {
          ?a :p ?b
          OPTIONAL { ?a :q ?x }
          FILTER(bound(?x) && (!bound(?x) || sameTerm(?x, :c)))
        }`,
        `SELECT ?a ?b ( <ex://c> AS ?x ) WHERE {
  ?a <ex://p> ?b .
  ?a <ex://q> <ex://c> .
}`,
      );
    });

    it('completes the weak assertion of a filter it passes on its way down', () => {
      // The same merge, but between two filters the conjunction only meets one after the other.
      expectTransform(
        `SELECT * WHERE {
          { ?a :p ?b OPTIONAL { ?a :q ?x } FILTER(!bound(?x) || sameTerm(?x, :c)) }
          FILTER(bound(?x))
        }`,
        `SELECT ?a ?b ( <ex://c> AS ?x ) WHERE {
  ?a <ex://p> ?b .
  ?a <ex://q> <ex://c> .
}`,
      );
    });

    it('empties the plan where it meets the `!bound` of the same variable', () => {
      expectTransform(
        'SELECT * WHERE { ?a :p ?b OPTIONAL { ?a :q ?x } FILTER(bound(?x) && !bound(?x)) }',
        `SELECT ?a ?b ?x WHERE {
  ?a <ex://p> ?b .
  OPTIONAL {
    ?a <ex://q> ?x .
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('enters the one join operand that can bind the variable', () => {
      // The licence of the strong form, on an assertion carrying no term: the right operand has no ?x,
      // so `bound(?x)` on the join is `bound(?x)` on the left one - where it turns the OPTIONAL into a join.
      expectTransform(
        `SELECT * WHERE {
          { ?a :p ?b OPTIONAL { ?a :q ?x } }
          { ?c :r ?d }
          FILTER(bound(?x))
        }`,
        `SELECT ?a ?b ?c ?d ?x WHERE {
  ?a <ex://p> ?b .
  ?a <ex://q> ?x .
  ?c <ex://r> ?d .
}`,
      );
    });

    it('stays above a join both operands may bind the variable in', () => {
      // Where the weak form would be demoted into both operands, this one may not go anywhere: a merged
      // mapping binds ?x as soon as *one* half does, so an operand leaving it unbound still contributes.
      expectTransform(
        `SELECT * WHERE {
          { ?a :p ?b OPTIONAL { ?a :q ?x } }
          { ?c :r ?d OPTIONAL { ?c :s ?x } }
          FILTER(bound(?x))
        }`,
        `SELECT ?a ?b ?c ?d ?x WHERE {
  ?a <ex://p> ?b .
  OPTIONAL {
    ?a <ex://q> ?x .
  }
  {
    ?c <ex://r> ?d .
    OPTIONAL {
      ?c <ex://s> ?x .
    }
  }
  FILTER ( BOUND( ?x ) )
}`,
      );
    });

    it('stays above an OPTIONAL whose right hand side may bind the variable', () => {
      // The same reason on a left join: the right hand side is what may bind ?x, so the left one may not
      // be pruned - and there is no weaker form to demote to.
      expectTransform(
        `SELECT * WHERE {
          { ?a :p ?b OPTIONAL { ?a :q ?x } }
          OPTIONAL { ?c :s ?x }
          FILTER(bound(?x))
        }`,
        `SELECT ?a ?b ?c ?x WHERE {
  ?a <ex://p> ?b .
  OPTIONAL {
    ?a <ex://q> ?x .
  }
  OPTIONAL {
    ?c <ex://s> ?x .
  }
  FILTER ( BOUND( ?x ) )
}`,
      );
    });

    it('pushes below a GROUP BY for a grouping key', () => {
      // Selecting the groups whose key is bound selects exactly the solutions binding it, the group of
      // the unbound key included - and below the GROUP the assertion still turns the OPTIONAL into a join.
      expectTransform(
        `SELECT ?x (COUNT(?y) AS ?cnt) WHERE {
          ?a :p ?b OPTIONAL { ?a :q ?x } . ?a :t ?y
          FILTER(bound(?x))
        } GROUP BY ?x`,
        `SELECT ?x ( COUNT( ?y ) AS ?cnt ) WHERE {
  ?a <ex://p> ?b .
  ?a <ex://q> ?x .
  ?a <ex://t> ?y .
}
GROUP BY ?x`,
      );
    });

    it('stops above a SLICE', () => {
      // A barrier for every form: filtering before the slice changes which rows fall in the window.
      expectTransform(
        'SELECT * WHERE { { SELECT * WHERE { ?a :p ?b OPTIONAL { ?a :q ?x } } LIMIT 5 } FILTER(bound(?x)) }',
        `SELECT ?a ?b ?x WHERE {
  {
    SELECT ?a ?b ?x WHERE {
      ?a <ex://p> ?b .
      OPTIONAL {
        ?a <ex://q> ?x .
      }
    }
    LIMIT 5
  }
  FILTER ( BOUND( ?x ) )
}`,
      );
    });
  });

  describe('variable unification', () => {
    it('unifies a pattern onto the representative of the clique and re-binds the other member', () => {
      // The representative is the lexicographically first member, so `{?s, ?o}` unifies onto `?o`.
      // The BIND is mandatory: substituting takes `?s` out of the pattern, and `pVars` is preserved.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(?s, ?o)) }',
          `SELECT ?o ?p ( ?o AS ?s ) WHERE {
  ?o ?p ?o .
}`,
      );
    });

    it('drags a term met above a unification onto every variable it unified', () => {
      // The interop case: the left branch pins `?s`, the unification above hands that term to `?o` as
      // well, and the right branch - which learns no term - unifies onto its representative instead.
      expectTransform(
        `SELECT * WHERE {
          { ?s ?p ?o FILTER(sameTerm(?s, :x)) } UNION { ?s :p ?o }
          FILTER(sameTerm(?s, ?o))
        }`,
        `SELECT ?o ?p ?s WHERE {
  {
    <ex://x> ?p <ex://x> .
    BIND( <ex://x> AS ?s )
    BIND( <ex://x> AS ?o )
  }
  UNION {
    ?o <ex://p> ?o .
    BIND( ?o AS ?s )
  }
}`,
      );
    });

    it('collapses a three way unification onto one variable', () => {
      expectTransform(
        'SELECT * WHERE { ?b :p ?c . ?c :q ?a FILTER(sameTerm(?a, ?b) && sameTerm(?b, ?c)) }',
        `SELECT ?a ( ?a AS ?b ) ( ?a AS ?c ) WHERE {
  ?a <ex://p> ?a .
  ?a <ex://q> ?a .
}`,
      );
    });

    it('substitutes the term into every member once the clique is pinned', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, ?y) && sameTerm(?y, :c)) }',
        `SELECT ( <ex://c> AS ?x ) ( <ex://c> AS ?y ) WHERE {
  <ex://c> <ex://p> <ex://c> .
}`,
      );
    });

    it('empties the plan where the clique is pinned to two distinct terms', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, ?y) && sameTerm(?x, :c) && sameTerm(?y, :d)) }',
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( FALSE )
}`,
      );
    });

    it('empties the plan where `!bound` meets a clique member, which is always strong', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, ?y) && !bound(?x)) }',
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( FALSE )
}`,
      );
    });

    it('completes a weak assertion it meets, membership implying bound', () => {
      // `sameTerm(?x, ?y)` says `?x` is bound, which promotes W⟨?x ≡ :c⟩ to the strong form; that pins
      // the clique, and the `bound(?x)` it entails turns the OPTIONAL into a join on the way.
      expectTransform(
        `SELECT * WHERE {
          ?s :p ?y OPTIONAL { ?s :r ?x }
          FILTER(sameTerm(?x, ?y) && (!bound(?x) || sameTerm(?x, :c)))
        }`,
        `SELECT ?s ( <ex://c> AS ?x ) ( <ex://c> AS ?y ) WHERE {
  ?s <ex://p> <ex://c> .
  ?s <ex://r> <ex://c> .
}`,
      );
    });

    it('prunes the VALUES rows whose two columns differ, and re-binds the column it drops', () => {
      // Three ways for a row to go: the columns differ, one of them is UNDEF where the clique requires
      // it bound, or they agree - in which case only the representative's column has to stay.
      expectTransform(
        `SELECT * WHERE {
          VALUES (?s ?o ?k) { (:a :a 1) (:a :b 2) (UNDEF :c 3) (:d :d 4) }
          FILTER(sameTerm(?s, ?o))
        }`,
        `SELECT ?k ?o ( ?o AS ?s ) WHERE {
  VALUES( ?o ?k ){
    ( <ex://a> "1"^^<http://www.w3.org/2001/XMLSchema#integer> )
    ( <ex://d> "4"^^<http://www.w3.org/2001/XMLSchema#integer> )
  }
}`,
      );
    });

    it('splits the clique over a join, keeping one edge to span what it pushed', () => {
      // No operand is licensed for the whole clique, but each is for half of it, and one edge between
      // the halves puts it back together: `σ_{y≡w}( σ_{w≡x}(L) ⋈ σ_{y≡z}(R) )`.
      expectTransform(
        `SELECT * WHERE {
          { SELECT ?w ?x WHERE { ?w :p ?x } }
          { SELECT ?y ?z WHERE { ?y :q ?z } }
          FILTER(sameTerm(?w, ?x) && sameTerm(?x, ?y) && sameTerm(?y, ?z))
        }`,
        `SELECT ?w ?x ?y ?z WHERE {
  {
    SELECT ?w ( ?w AS ?x ) WHERE {
      ?w <ex://p> ?w .
    }
  }
  {
    SELECT ?y ( ?y AS ?z ) WHERE {
      ?y <ex://q> ?y .
    }
  }
  FILTER ( SAMETERM( ?y , ?w ) )
}`,
      );
    });

    it('needs no spanning edge when the two halves share a variable', () => {
      // `?y` is certain on both sides, so join compatibility *is* the equality that would connect them.
      expectTransform(
        `SELECT * WHERE {
          { SELECT ?x ?y WHERE { ?x :p ?y } }
          { SELECT ?y ?z WHERE { ?y :q ?z } }
          FILTER(sameTerm(?x, ?y) && sameTerm(?y, ?z))
        }`,
        `SELECT ?x ?y ?z WHERE {
  {
    SELECT ?x ( ?x AS ?y ) WHERE {
      ?x <ex://p> ?x .
    }
  }
  {
    SELECT ?y ( ?y AS ?z ) WHERE {
      ?y <ex://q> ?y .
    }
  }
}`,
      );
    });

    it('empties the plan where one member of the clique is not a grouping key', () => {
      // The edge stays above the GROUP, where `?y` is out of scope, and a strong assertion on a variable
      // outside `pVars` is (FBndII). Splitting the clique per *variable* would have lost that.
      expectTransform(
        'SELECT ?x (COUNT(?y) AS ?n) WHERE { ?x :p ?y } GROUP BY ?x HAVING(sameTerm(?x, ?y))',
        `SELECT ?x ( COUNT( ?y ) AS ?n ) WHERE {
  ?x <ex://p> ?y .
}
GROUP BY ?x
HAVING ( FALSE )`,
      );
    });

    it('pushes below a GROUP BY whose keys hold the whole clique', () => {
      expectTransform(
        'SELECT ?x ?y (COUNT(?z) AS ?n) WHERE { ?x :p ?y . ?y :q ?z } GROUP BY ?x ?y HAVING(sameTerm(?x, ?y))',
        `SELECT ?x ?y ( COUNT( ?z ) AS ?n ) WHERE {
  ?x <ex://p> ?x .
  ?x <ex://q> ?z .
}
GROUP BY ?x ( ?x AS ?y )`,
      );
    });

    it('transfers the clique of a BIND target to the variable it copies', () => {
      // `?t` has to leave Θ before descending, but its edges do not: below the EXTEND `?z` is what `?t`
      // was, so A⟨?t ≡ ?y⟩ becomes A⟨?z ≡ ?y⟩ there - and `?y` is the representative of what is left.
      expectTransform(
        'SELECT * WHERE { ?z :p ?y BIND(?z AS ?t) FILTER(sameTerm(?t, ?y)) }',
        `SELECT ( ?y AS ?z ) ?y ( ?y AS ?t ) WHERE {
  ?y <ex://p> ?y .
}`,
      );
    });

    it('pins the clique to the term a constant BIND fixes its target to', () => {
      // The other direction of the same transfer: `?t` is `:c` above the EXTEND, so `?t ≡ ?y` there is
      // `?y ≡ :c` below - a constant BIND is what gives a clique the term the assertions never found.
      expectTransform(
        'SELECT * WHERE { ?y :p ?w BIND(:c AS ?t) FILTER(sameTerm(?t, ?y)) }',
        `SELECT ( <ex://c> AS ?y ) ?w ( <ex://c> AS ?t ) WHERE {
  <ex://c> <ex://p> ?w .
}`,
      );
    });

    it('pins every member of the clique, not just the one the BIND met', () => {
      expectTransform(
        'SELECT * WHERE { ?y :p ?w BIND(:c AS ?t) FILTER(sameTerm(?t, ?y) && sameTerm(?y, ?w)) }',
        `SELECT ( <ex://c> AS ?y ) ( <ex://c> AS ?w ) ( <ex://c> AS ?t ) WHERE {
  <ex://c> <ex://p> <ex://c> .
}`,
      );
    });

    it('empties the plan where a constant BIND contradicts the term of the clique', () => {
      expectTransform(
        'SELECT * WHERE { ?y :p ?w BIND(:c AS ?t) FILTER(sameTerm(?t, ?y) && sameTerm(?y, :d)) }',
        `SELECT ?t ?w ?y WHERE {
  {
    ?y <ex://p> ?w .
    BIND( <ex://c> AS ?t )
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('empties the plan where the term it pins the clique to cannot occupy its position', () => {
      // `?y ≡ "a"` cannot hold: `?y` is a subject, and no triple has a literal one. The *group* carries
      // that range, so the contradiction is decided where the BIND hands the clique its term - before the
      // term ever reaches the pattern that `canOccupy` would have refused it at.
      expectTransform(
        'SELECT * WHERE { ?y :p ?w BIND("a" AS ?t) FILTER(sameTerm(?t, ?y)) }',
        `SELECT ?t ?w ?y WHERE {
  {
    ?y <ex://p> ?w .
    BIND( "a" AS ?t )
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('empties a clique whose BIND gives a term type no other member can take', () => {
      // CONCAT gives a literal, which the subject ?y is never.
      expectTransform(
        'SELECT * WHERE { ?y :p ?w BIND(CONCAT(?w, "x") AS ?t) FILTER(sameTerm(?t, ?y)) }',
        `SELECT ?t ?w ?y WHERE {
  {
    ?y <ex://p> ?w .
    BIND( CONCAT( ?w , "x" ) AS ?t )
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('keeps a clique above a BIND whose expression is compound', () => {
      // `sameTerm(e, ?y)` over a compound `e` is a multi-variable condition, which this pass has no
      // licence for - so nothing transfers and the edge stays where it was.
      expectTransform(
        'SELECT * WHERE { ?y :p ?w BIND(IRI(CONCAT(?w, "x")) AS ?t) FILTER(sameTerm(?t, ?y)) }',
        `SELECT ?t ?w ?y WHERE {
  {
    ?y <ex://p> ?w .
    BIND( IRI( CONCAT( ?w , "x" ) ) AS ?t )
  }
  FILTER ( SAMETERM( ?y , ?t ) )
}`,
      );
    });

    it('turns an OPTIONAL over a right-only member into a join, and unifies over the merged BGP', () => {
      // The B⟨?z⟩ the edge entails rules out the anti-join half. The edge itself is licensed for neither
      // operand of the join that leaves - a join enforces nothing between `?y` and `?z` - so it only
      // travels because the two BGPs are merged into the one that binds both of its endpoints, which is
      // the plan the same query written without the OPTIONAL has all along.
      expectTransform(
        'SELECT * WHERE { ?s :p ?y OPTIONAL { ?s :r ?z } FILTER(sameTerm(?y, ?z)) }',
        `SELECT ?s ?y ( ?y AS ?z ) WHERE {
  ?s <ex://p> ?y .
  ?s <ex://r> ?y .
}`,
      );
    });

    it('sends nothing into the right hand side of a MINUS, which has no term to agree on', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y MINUS { ?z :q ?y } FILTER(sameTerm(?x, ?y)) }',
        `SELECT ?x ?y WHERE {
  {
    ?x <ex://p> ?x .
    BIND( ?x AS ?y )
  }
  MINUS {
    ?z <ex://q> ?y .
  }
}`,
      );
    });

    it('leaves a GRAPH whose name is only unified alone, naming no graph statically', () => {
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?s :p ?o } FILTER(sameTerm(?g, ?s)) }',
        `SELECT ?g ?o ?s WHERE {
  GRAPH ?g {
    ?s <ex://p> ?o .
  }
  FILTER ( SAMETERM( ?s , ?g ) )
}`,
      );
    });

    it('splits a clique over a GRAPH name into the pattern and back together on top', () => {
      // `?a` is the representative, so the star of the clique {a, b, g} is `?b ≡ ?a` and `?g ≡ ?a`. Only
      // the first mentions no `?g` and travels into the pattern; the second stays above, and the two
      // together still span the clique - `?b ≡ ?g` is what neither of them states on its own.
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?a :p ?b } FILTER(sameTerm(?a, ?g) && sameTerm(?a, ?b)) }',
        `SELECT ?a ?b ?g WHERE {
  GRAPH ?g {
    {
      ?a <ex://p> ?a .
      BIND( ?a AS ?b )
    }
  }
  FILTER ( SAMETERM( ?g , ?a ) )
}`,
      );
    });

    it('splits a clique whose representative is the GRAPH name', () => {
      // `?g` is the representative here, so no edge of the star `?s ≡ ?g`, `?t ≡ ?g` may travel as it
      // stands. The sub-clique over the members that are not `?g` still can: `?s ≡ ?t` - an edge the
      // star never states, only entails - goes into the pattern, and one edge back to `?g` stays here
      // to span the clique again.
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?s :p ?t } FILTER(sameTerm(?g, ?s) && sameTerm(?g, ?t)) }',
        `SELECT ?g ?s ?t WHERE {
  GRAPH ?g {
    {
      ?s <ex://p> ?s .
      BIND( ?s AS ?t )
    }
  }
  FILTER ( SAMETERM( ?s , ?g ) )
}`,
      );
    });

    it('unifies a property path onto its representative', () => {
      expectTransform(
        'SELECT * WHERE { ?x :step* ?y FILTER(sameTerm(?x, ?y)) }',
        `SELECT ?x ( ?x AS ?y ) WHERE {
  ?x (<ex://step>*) ?x .
}`,
      );
    });

    it('leaves the input tree untouched', () => {
      const algebra = parseQuery(`${prefixes}SELECT * WHERE {
        { SELECT ?w ?x WHERE { ?w :p ?x } }
        { SELECT ?y ?z WHERE { ?y :q ?z } }
        OPTIONAL { ?x :s ?t }
        FILTER(sameTerm(?w, ?x) && sameTerm(?x, ?y) && sameTerm(?y, ?z))
      }`);
      const before = JSON.stringify(algebra);
      pushDownAssertions(createTransformationContext(AF), algebra);
      expect(JSON.stringify(algebra)).toEqual(before);
    });

    it('applying the transformation twice yields the same result as once', () => {
      // What the deterministic representative buys: re-reading `SAMETERM(?y, ?w)` rebuilds the same
      // clique, picks the same representative, and folds the `SAMETERM(?w, ?w)` it re-derives away.
      for (const query of [
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(?s, ?o)) }',
        `SELECT * WHERE {
          { SELECT ?w ?x WHERE { ?w :p ?x } }
          { SELECT ?y ?z WHERE { ?y :q ?z } }
          FILTER(sameTerm(?w, ?x) && sameTerm(?x, ?y) && sameTerm(?y, ?z))
        }`,
        'SELECT * WHERE { ?s :p ?y OPTIONAL { ?s :r ?z } FILTER(sameTerm(?y, ?z)) }',
        'SELECT * WHERE { ?z :p ?y BIND(?z AS ?t) FILTER(sameTerm(?t, ?y)) }',
        'SELECT * WHERE { ?y :p ?w BIND(:c AS ?t) FILTER(sameTerm(?t, ?y)) }',
        `SELECT * WHERE {
          { ?s ?p ?o FILTER(sameTerm(?s, :x)) } UNION { ?s :p ?o }
          FILTER(sameTerm(?s, ?o))
        }`,
        // The accessor folds are what make these idempotent: the condition the assertion was read from
        // is written back over the operation it was pushed into, and has to collapse there.
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(subject(?o), ?s)) }',
        'SELECT * WHERE { ?s ?p ?o FILTER(isTRIPLE(?o)) }',
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(?o, <<( :a :b :c )>>)) }',
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(?o, TRIPLE(?s, ?p, ?s))) }',
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(?o, <<( ?s ?p ?s )>>)) }',
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(?o, TRIPLE(?s, ?p, <<( ?s ?p ?s )>>))) }',
        'SELECT * WHERE { ?s ?p ?o OPTIONAL { ?o :q ?z } FILTER(isTRIPLE(?z)) }',
        'SELECT * WHERE { ?s ?p ?o FILTER(isLITERAL(?o)) }',
        'SELECT * WHERE { ?s ?p ?o FILTER(isIRI(object(?o))) }',
        'SELECT * WHERE { ?s ?p ?o FILTER(subject(object(?o)) = :subj) }',
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(subject(?o), subject(?o))) }',
        'SELECT * WHERE { ?s ?p ?o FILTER(isTRIPLE(?o) && sameTerm(subject(?o), :a)) }',
        // And the materialisation on top of them: the plan a shape leaves behind holds no condition for
        // the pass to read a second time, and what it does leave - a kind of term, a position no
        // pattern reached - has to survive the second run unchanged rather than coin a second name.
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(subject(?o), :a) && isIRI(object(?o))) }',
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(subject(object(?o)), ?s)) }',
        `SELECT * WHERE {
          { { ?t :p ?o } UNION { ?t :q ?o } }
          ?s :r ?o
          FILTER(sameTerm(subject(?o), :a))
        }`,
        // The transfer through a BIND: what it leaves below has to be what the next run derives again,
        // which is what the residual of a materialisation being written against the values the pattern
        // holds buys - an accessor over the re-bound variable is one the next run would push through the
        // re-binding and write differently.
        'SELECT * WHERE { ?s ?p ?o BIND(<<( ?s ?p ?o )>> AS ?t) FILTER(sameTerm(subject(?t), :a)) }',
        'SELECT * WHERE { ?s ?p ?o BIND(subject(?o) AS ?x) FILTER(sameTerm(?x, ?s)) }',
        'SELECT * WHERE { ?a :p ?b OPTIONAL { ?a :q ?z } BIND(?z AS ?x) FILTER(bound(?x)) }',
        // A VALUES discharges what it is handed, so the second run finds no condition to read at all -
        // which it only does where the first one left the rows saying everything the condition said.
        'SELECT * WHERE { VALUES (?o ?s) { (<<( :a :b :c )>> :a) } FILTER(sameTerm(subject(?o), ?s)) }',
      ]) {
        expectIdempotent(query);
      }
    });
  });

  describe('condition handling', () => {
    it('keeps `bound` on a renamed variable, which collapses the OPTIONAL below', () => {
      // B⟨?x⟩ is about the value the expression produced, so it transfers like everything else: below
      // `BIND(?z AS ?x)` it is B⟨?z⟩, which is what turns the OPTIONAL binding `?z` into a join.
      // Dropping it instead - which is what happens when a transfer only carries what the target was
      // *equal to* - keeps the solutions where the expression errored, and those are the ones
      // `bound(?x)` rules out.
      expectTransform(
        'SELECT * WHERE { ?a :p ?b OPTIONAL { ?a :q ?z } BIND(?z AS ?x) FILTER(bound(?x)) }',
        `SELECT ?a ?b ( ?z AS ?x ) ?z WHERE {
  ?a <ex://p> ?b .
  ?a <ex://q> ?z .
}`,
      );
    });

    it('propagates the assertion through a renaming BIND', () => {
      expectTransform(
        'SELECT * WHERE { { SELECT ?x ?y WHERE { ?z :p ?y BIND(?z AS ?x) } } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?x ?y WHERE {
  SELECT ( <ex://c> AS ?x ) ?y WHERE {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?z )
  }
}`,
      );
    });

    it('empties the plan where a BIND gives a term type the assertion rules out', () => {
      expectTransform(
        'SELECT * WHERE { { SELECT ?x ?a WHERE { ?a :p ?b BIND(?a + ?b AS ?x) } } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?a ?x WHERE {
  {
    SELECT ( ( ?a + ?b ) AS ?x ) ?a WHERE {
      ?a <ex://p> ?b .
    }
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('turns the assertion on a fallible BIND target into a condition on its expression', () => {
      expectTransform(
        'SELECT * WHERE { { SELECT ?x ?a WHERE { ?a :p ?b BIND(IRI(?b) AS ?x) } } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?a ?x WHERE {
  SELECT ( <ex://c> AS ?x ) ?a WHERE {
    ?a <ex://p> ?b .
    FILTER ( SAMETERM( IRI( ?b ) , <ex://c> ) )
  }
}`,
      );
    });

    it('propagates an assertion between two variables asserted equal', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, :c) && sameTerm(?y, ?x)) }',
        `SELECT ( <ex://c> AS ?x ) ( <ex://c> AS ?y ) WHERE {
  <ex://c> <ex://p> <ex://c> .
}`,
      );
    });

    it('folds bound(?x) of an asserted variable to true instead of substituting it', () => {
      // Substituting would produce the ungrammatical `BOUND(<ex://c>)`.
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, :c) && (BOUND(?x) && ?y > 2)) }',
        `SELECT ?x ?y WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  FILTER ( ( ?y > "2"^^<http://www.w3.org/2001/XMLSchema#integer> ) )
}`,
      );
    });

    it('folds sameTerm(?y, ?y) inside a residual for a variable the operation below binds', () => {
      // Under the `||` it is no conjunct of the top level, so nothing reads it as an assertion and
      // nothing substitutes for ?y: it is the `cVars` of the BGP that decide the fold, `sameTerm(?y, ?y)`
      // being `true` of a bound ?y and an error of an unbound one. Folding it makes the `||` true, which
      // takes the whole residual with it.
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, :c) && (sameTerm(?y, ?y) || ?y > 2)) }',
        `SELECT ( <ex://c> AS ?x ) ?y WHERE {
  <ex://c> <ex://p> ?y .
}`,
      );
    });

    it('collapses the !bound(?x) negation idiom to the empty result', () => {
      expectTransform(
        `SELECT * WHERE {
          { ?s :p ?o OPTIONAL { ?s :q ?x } }
          FILTER(sameTerm(?x, :c) && !BOUND(?x))
        }`,
        `SELECT ?o ?s ?x WHERE {
  ?s <ex://p> ?o .
  OPTIONAL {
    ?s <ex://q> ?x .
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('empties a filter asserting one variable to be two distinct terms', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, :c) && sameTerm(?x, :d)) }',
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( FALSE )
}`,
      );
    });

    it('leaves the pattern of an EXISTS alone', () => {
      // Nothing travels into an EXISTS. The assertion still holds of every solution the condition is
      // evaluated against - the BIND keeps ?x bound to :c - and `substitute()` inlines it at evaluation
      // time, so this is a missed optimisation rather than a missed rewrite. See the TODO in
      // `substituteInExpression` for why neither obvious way of doing it is right.
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, :c) && EXISTS { ?x :q ?w }) }',
        `SELECT ?x ?y WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  FILTER ( EXISTS {
    ?x <ex://q> ?w .
  }
  )
}`,
      );
    });

    it('keeps a condition on a variable the solution of an EXISTS binds inside its pattern', () => {
      // SPARQL 1.2 joins that solution into the pattern, so ?y is bound there, and a BIND of it is undefined.
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER EXISTS { ?z :q ?w FILTER(sameTerm(?w, ?y)) } }',
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( EXISTS {
    {
      ?z <ex://q> ?w .
      FILTER ( SAMETERM( ?y , ?w ) )
    }
  }
  )
}`,
      );
    });

    it('still pushes a condition on a variable only the pattern of an EXISTS binds', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER EXISTS { ?z :q ?w FILTER(sameTerm(?w, :c)) } }',
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( EXISTS {
    {
      ?z <ex://q> <ex://c> .
      BIND( <ex://c> AS ?w )
    }
  }
  )
}`,
      );
    });

    it('pushes into an EXISTS whose filter the pushdown rebuilt', () => {
      expectTransform(
        'SELECT * WHERE { { ?x :p ?y FILTER EXISTS { ?z :q ?w FILTER(sameTerm(?w, :d)) } } FILTER(sameTerm(?x, :c)) }',
        `SELECT ?x ?y WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  FILTER ( EXISTS {
    {
      ?z <ex://q> <ex://d> .
      BIND( <ex://d> AS ?w )
    }
  }
  )
}`,
      );
    });

    it('decides a condition on a variable of the solution of an EXISTS by its range', () => {
      // ?y is a subject outside, so no solution the EXISTS is evaluated for makes it a literal.
      expectTransform(
        'SELECT * WHERE { ?y :p ?o FILTER EXISTS { ?z :q ?w FILTER(isLiteral(?y)) } }',
        `SELECT ?o ?y WHERE {
  ?y <ex://p> ?o .
  FILTER ( EXISTS {
    {
      ?z <ex://q> ?w .
      FILTER ( FALSE )
    }
  }
  )
}`,
      );
    });

    it('re-serialises to valid SPARQL, never emitting BOUND of a term', () => {
      // What may not happen is substituting the term into the `BOUND` - `BOUND(<ex://c>)` does not parse -
      // so it folds to `true` instead, and that is what takes the whole `BOUND(?z) || BOUND(?x)` conjunct
      // with it: `X || true` is `true` whatever `X` is. That ?z may be unbound is precisely what does not
      // matter here; the fold is licensed by the *sibling* conjunct `sameTerm(?x, :c)`, since a solution
      // this filter keeps has to satisfy that one too, and it implies `bound(?x)`. The test below shows
      // the disjunction surviving where no assertion decides one of its sides.
      // The `FILTER(BOUND(?x))` inside the EXISTS is a bound assertion of its own, met by the traversal
      // in the pattern it stands in: the BGP there binds ?x certainly, so it holds of every solution and
      // disappears. The assertion on ?x outside says nothing about it - EXISTS is scoped separately.
      const result = transform(`SELECT * WHERE {
        ?x :p ?y
        OPTIONAL { ?y :q ?z }
        FILTER(sameTerm(?x, :c) && (BOUND(?z) || BOUND(?x)) && EXISTS { ?w :r ?x FILTER(BOUND(?x)) })
      }`);
      expect(result).toBe(`SELECT ?x ?y ?z WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  OPTIONAL {
    ?y <ex://q> ?z .
  }
  FILTER ( EXISTS {
    ?w <ex://r> ?x .
  }
  )
}`);
      // A round trip over the whole plan is the real check: the generated query has to parse again.
      expect(() => parseQuery(result)).not.toThrow();
    });

    it('leaves a BOUND the assertions do not decide alone', () => {
      // The counterpart of the fold above: nothing is asserted about ?y, so neither disjunct is decided
      // and the condition stays exactly as it was written.
      expectTransform(
        `SELECT * WHERE {
          ?x :p ?y
          OPTIONAL { ?y :q ?z }
          FILTER(sameTerm(?x, :c) && (BOUND(?z) || BOUND(?y)))
        }`,
        `SELECT ?x ?y ?z WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  OPTIONAL {
    ?y <ex://q> ?z .
  }
  FILTER ( ( BOUND( ?z ) || BOUND( ?y ) ) )
}`,
      );
    });
  });

  describe('equality against an IRI', () => {
    // `=` raises a type error only when both of its arguments are literals, so against an IRI it is
    // term identity - the very function `sameTerm` is - and it may travel as an assertion.
    it('is an assertion, and reaches the pattern like sameTerm does', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(?x = :c) }',
        `SELECT ( <ex://c> AS ?x ) ?y WHERE {
  <ex://c> <ex://p> ?y .
}`,
      );
    });

    it('reads the IRI on either side', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(:c = ?x) }',
        `SELECT ( <ex://c> AS ?x ) ?y WHERE {
  <ex://c> <ex://p> ?y .
}`,
      );
    });

    it('joins the conjunction, and contradicts it like any other assertion', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(?x = :c && sameTerm(?x, :d)) }',
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( FALSE )
}`,
      );
    });

    it('decides two IRIs against each other, false included', () => {
      // The general `=` may only fold to true: comparing literals of unsupported datatypes raises an
      // error, and an error is not false everywhere. Between IRIs it may fold either way.
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(:c = :d) }',
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( FALSE )
}`,
      );
    });

    it('leaves an equality against a literal alone', () => {
      // The case the two functions genuinely differ in, so it stays a value comparison on top.
      expectTransform(
        'SELECT * WHERE { ?s :value ?o FILTER(?o = "01"^^xsd:integer) }',
        `SELECT ?o ?s WHERE {
  ?s <ex://value> ?o .
  FILTER ( ( ?o = "01"^^<http://www.w3.org/2001/XMLSchema#integer> ) )
}`,
      );
    });
  });

  describe('the conjunction that travels', () => {
    it('substitutes a conjunction of assertions in one go', () => {
      expectTransform(
        'SELECT * WHERE { ?x :p ?y . ?y :q ?z FILTER(sameTerm(?x, :c) && sameTerm(?y, :d)) }',
        `SELECT ( <ex://c> AS ?x ) ( <ex://d> AS ?y ) ?z WHERE {
  <ex://c> <ex://p> <ex://d> .
  <ex://d> <ex://q> ?z .
}`,
      );
    });

    it('absorbs the assertions of a filter it passes', () => {
      // The second filter is met on the way down, and its assertion joins the conjunction rather than
      // starting a traversal of its own.
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, :c)) FILTER(sameTerm(?y, :d)) }',
        `SELECT ( <ex://c> AS ?x ) ( <ex://d> AS ?y ) WHERE {
  <ex://c> <ex://p> <ex://d> .
}`,
      );
    });

    it('absorbs the weak form of something it already knows strongly', () => {
      // A ∧ W is A for the same term, so the weak conjunct adds nothing and disappears rather than
      // staying behind as a residual.
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, :c) && (!bound(?x) || sameTerm(?x, :c))) }',
        `SELECT ( <ex://c> AS ?x ) ?y WHERE {
  <ex://c> <ex://p> ?y .
}`,
      );
    });

    it('empties the plan where the weak form contradicts what it knows strongly', () => {
      // The strong assertion says ?x is bound to :c; the weak one allows only unbound or :d. Neither
      // form alone is contradictory, which is why the two have to be read as one conjunction.
      expectTransform(
        'SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, :c) && (!bound(?x) || sameTerm(?x, :d))) }',
        `SELECT ?x ?y WHERE {
  ?x <ex://p> ?y .
  FILTER ( FALSE )
}`,
      );
    });

    it('re-running it changes nothing', () => {
      // A filter the conjunction passes is absorbed, not swapped with, so a second run re-derives the
      // same conjunction and merges it away instead of stacking a second copy of it.
      expectIdempotent(`SELECT * WHERE {
        { { ?x :p ?y } UNION { ?z :q ?w } }
        { SELECT ?x ?d WHERE { ?x :r ?d } }
        FILTER(sameTerm(?x, :c))
      }`);
    });

    it('empties the plan where a passed assertion contradicts the conjunction', () => {
      // ?x cannot be both, so everything below is skipped rather than rewritten - the inner filter is
      // left exactly as it was.
      expectTransform(
        `SELECT * WHERE {
          { SELECT * WHERE { ?x :p ?y FILTER(sameTerm(?x, :d)) } }
          FILTER(sameTerm(?x, :c))
        }`,
        `SELECT ?x ?y WHERE {
  SELECT ?x ?y WHERE {
    {
      ?x <ex://p> ?y .
      FILTER ( SAMETERM( ?x , <ex://d> ) )
    }
    FILTER ( FALSE )
  }
}`,
      );
    });
  });

  describe('soundness guards', () => {
    it('demotes rather than pushes into a join operand whose BIND may leave the variable unbound', () => {
      // ?x is not certainly bound in the left operand (`IRI(?b)` errors when ?b is a blank node), and it is
      // possible in the right one, so L fails for the left: only the right operand may take the strong
      // assertion. The left still gets the weak one, which is what prunes it - and which stops above
      // the BIND, since it does not say `IRI(?b)` evaluated to anything.
      expectTransform(
        `SELECT * WHERE {
          { SELECT ?x ?a ?b WHERE { ?a :p ?b BIND(IRI(?b) AS ?x) } }
          { SELECT ?x ?d WHERE { ?x :q ?d } }
          FILTER(sameTerm(?x, :c))
        }`,
        `SELECT ?a ?b ?d ?x WHERE {
  {
    SELECT ?x ?a ?b WHERE {
      {
        ?a <ex://p> ?b .
        BIND( IRI( ?b ) AS ?x )
      }
      FILTER ( ( ! BOUND( ?x ) || SAMETERM( ?x , <ex://c> ) ) )
    }
  }
  {
    SELECT ( <ex://c> AS ?x ) ?d WHERE {
      <ex://c> <ex://q> ?d .
    }
  }
}`,
      );
    });

    it('keeps sameTerm(?z, ?z) for a variable an OPTIONAL may leave unbound', () => {
      // The counterpart of the fold in 'condition handling': ?z is only *possibly* bound, so
      // `sameTerm(?z, ?z)` is an error rather than `true` there - and there is nothing to rewrite it into
      // either, since `COALESCE` tells that error apart from the `false` of `bound(?z)`.
      expectTransform(
        `SELECT * WHERE {
          ?x :p ?y
          OPTIONAL { ?x :q ?z }
          FILTER(sameTerm(?x, :c) && (sameTerm(?z, ?z) || ?z > 2))
        }`,
        `SELECT ?x ?y ?z WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  OPTIONAL {
    {
      <ex://c> <ex://q> ?z .
      BIND( <ex://c> AS ?x )
    }
  }
  FILTER ( ( SAMETERM( ?z , ?z ) || ( ?z > "2"^^<http://www.w3.org/2001/XMLSchema#integer> ) ) )
}`,
      );
    });

    it('keeps a weak assertion above the OPTIONAL that may bind its variable', () => {
      // The weak form goes into the left hand side of a left join, never into the right: if the left
      // leaves ?z unbound and the right binds it to another term, the merged solution is the one the
      // assertion discards - and pruning the right would instead let the unmatched left row through.
      expectTransform(
        `SELECT * WHERE {
          ?x :p ?y
          OPTIONAL { ?x :q ?z }
          FILTER((!bound(?z) || sameTerm(?z, :c)) && sameTerm(?x, :a))
        }`,
        `SELECT ?x ?y ?z WHERE {
  {
    <ex://a> <ex://p> ?y .
    BIND( <ex://a> AS ?x )
  }
  OPTIONAL {
    {
      <ex://a> <ex://q> ?z .
      BIND( <ex://a> AS ?x )
    }
  }
  FILTER ( ( ! BOUND( ?z ) || SAMETERM( ?z , <ex://c> ) ) )
}`,
      );
    });

    it('empties a pattern that would need a triple term in the subject position', () => {
      // A ground triple term is a term like any other, so it pins `?t` - and `?t` only ever occurs in a
      // subject position, whose range holds no `Quad`, so this asks for a triple that cannot exist rather
      // than for a filter. `normalisedFor` proves that off the range before the assertion reaches the
      // pattern; `canOccupy` refusing to substitute it there says the same thing one step later.
      expectTransform(
        'SELECT * WHERE { ?t :p ?w FILTER(sameTerm(?t, <<( :a :b :c )>>)) }',
        `SELECT ?t ?w WHERE {
  ?t <ex://p> ?w .
  FILTER ( FALSE )
}`,
      );
    });

    it('lets a ground triple term BIND pin the clique of its target', () => {
      // The construction is infallible for ground components, so `?t` is certainly bound and the term
      // travels onto `?y` - which the pattern restricts to a subject, a position holding no triple term,
      // so the operation is empty. The *fallible* version is the test below, where the rows leaving `?t`
      // unbound are real.
      expectTransform(
        'SELECT * WHERE { ?y :p ?w BIND(<<( :a :b :c )>> AS ?t) FILTER(sameTerm(?t, ?y)) }',
        `SELECT ?t ?w ?y WHERE {
  {
    ?y <ex://p> ?w .
    BIND( <<( <ex://a> <ex://b> <ex://c> )>> AS ?t )
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('does not let a fallible triple term BIND pin the clique of its target', () => {
      // `?w` may be a literal, in which case the construction errors and leaves `?t` unbound - so nothing
      // *transfers* onto the expression, and the edge stays an edge.
      //
      // The plan is still empty, and for a reason that has nothing to do with the transfer: the edge
      // implies both of its endpoints are bound, `?t` bound is a triple term ({Quad}), and `?y` is a
      // subject. Those two ranges meet in nothing, so the group holds no value at all.
      expectTransform(
        'SELECT * WHERE { ?y :p ?w BIND(<<( ?w :b :c )>> AS ?t) FILTER(sameTerm(?t, ?y)) }',
        `SELECT ?t ?w ?y WHERE {
  {
    ?y <ex://p> ?w .
    BIND( <<( ?w <ex://b> <ex://c> )>> AS ?t )
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('substitutes a ground triple term into the object position it can occupy', () => {
      expectTransform(
        'SELECT * WHERE { ?s :p ?t FILTER(sameTerm(?t, <<( :a :b :c )>>)) }',
        `SELECT ?s ( <<( <ex://a> <ex://b> <ex://c> )>> AS ?t ) WHERE {
  ?s <ex://p> <<( <ex://a> <ex://b> <ex://c> )>> .
}`,
      );
    });

    it('substitutes it into a pattern carrying a graph of its own', () => {
      // Parsed in quad mode, so a GRAPH clause is the *graph component* of the patterns below it rather
      // than an operation - the one shape where a pattern holds both a graph and a triple term at once.
      // The two positions have to stay apart: the term lands in the object, and the graph is left to say
      // which graph the triple is in.
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?s :p ?t } FILTER(sameTerm(?t, <<( :a :b :c )>>)) }',
        `SELECT ?g ?s ( <<( <ex://a> <ex://b> <ex://c> )>> AS ?t ) WHERE {
  GRAPH ?g {
    ?s <ex://p> <<( <ex://a> <ex://b> <ex://c> )>> .
  }
}`,
        true,
      );
    });

    it('empties a graph-carrying pattern that would need one in its subject position', () => {
      // The other half: the graph component does not make the subject any more accommodating.
      expectTransform(
        'SELECT * WHERE { GRAPH ?g { ?t :p ?w } FILTER(sameTerm(?t, <<( :a :b :c )>>)) }',
        `SELECT ?g ?t ?w WHERE {
  GRAPH ?g {
    {
      ?t <ex://p> ?w .
      FILTER ( FALSE )
    }
  }
}`,
        true,
      );
    });

    it('meets no blank node, because the parse turned them into variables', () => {
      // What lets `isAssertableTerm` admit a blank node - and so lets the constant folding decide
      // `sameTerm` between two of them. A blank node label in an expression would be a fresh label
      // rather than a reference to one in the data, so nothing could be concluded from it.
      expect(transform(`SELECT * WHERE {
        ?x :p [ :q ?y ]
        FILTER(sameTerm(?x, :c))
      }`)).toBe(`SELECT ( <ex://c> AS ?x ) ?y WHERE {
  ?g_0 <ex://q> ?y .
  <ex://c> <ex://p> ?g_0 .
}`);
    });

    it('leaves the input tree untouched', () => {
      const algebra = parseQuery(`${prefixes}SELECT * WHERE {
        { { ?x :p ?y } UNION { ?z :q ?w } }
        ?x :r ?b
        OPTIONAL { ?x :s ?t }
        FILTER(sameTerm(?x, :c))
      }`);
      const before = JSON.stringify(algebra);
      pushDownAssertions(createTransformationContext(AF), algebra);
      expect(JSON.stringify(algebra)).toEqual(before);
    });

    it('applying the transformation twice yields the same result as once', () => {
      expectIdempotent(`SELECT * WHERE {
        { { ?x :p ?y } UNION { ?z :q ?w } }
        OPTIONAL { ?x :s ?t }
        { SELECT ?x ?b WHERE { ?x :r ?b } LIMIT 5 }
        FILTER(sameTerm(?x, :c))
      }`);
    });
  });

  describe('structural assertions', () => {
    it('materialises a shape into a triple term pattern, re-binding the variable', () => {
      // The pattern is what states the shape: `?s` written into the subject position is the equality the
      // condition carried, and the two coined variables are what the pattern binds the other positions
      // to. The `BIND` hands `?o` back the value the substitution took out of the pattern.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(subject(?o), ?s)) }',
        `SELECT ( <<( ?s ?o_p ?o_o )>> AS ?o ) ?p ?s WHERE {
  ?s ?p <<( ?s ?o_p ?o_o )>> .
}`,
      );
    });

    it('materialises the same shape into every operand a join gives it to', () => {
      // Both operands write the *same* names for the positions, which is what keeps them joining on the
      // triple term after both have been rewritten: the positions are functionally determined by the
      // value the two already joined on, so agreeing on `?o` is agreeing on `?o_p` and `?o_o`.
      expectTransform(
        `SELECT * WHERE {
          { { ?t :holds ?o } UNION { ?t :mirrors ?o } }
          ?s :holds ?o
          FILTER(sameTerm(subject(?o), :a))
        }`,
        `SELECT ?o ?s ?t WHERE {
  {
    ?t <ex://holds> <<( <ex://a> ?o_p ?o_o )>> .
    BIND( <<( <ex://a> ?o_p ?o_o )>> AS ?o )
  }
  UNION {
    ?t <ex://mirrors> <<( <ex://a> ?o_p ?o_o )>> .
    BIND( <<( <ex://a> ?o_p ?o_o )>> AS ?o )
  }
  {
    ?s <ex://holds> <<( <ex://a> ?o_p ?o_o )>> .
    BIND( <<( <ex://a> ?o_p ?o_o )>> AS ?o )
  }
}`,
      );
    });

    it('coins a name the query does not already use', () => {
      // The candidate `?o_p` is taken by a variable of the query, so the position takes the first free
      // suffix instead - and the one nothing collides with keeps its plain name.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o . ?a :q ?o_p FILTER(sameTerm(subject(?o), ?s)) }',
        `SELECT ?a ( <<( ?s ?o_p0 ?o_o )>> AS ?o ) ?o_p ?p ?s WHERE {
  ?s ?p <<( ?s ?o_p0 ?o_o )>> .
  ?a <ex://q> ?o_p .
}`,
      );
    });

    it('materialises a shape into a property path', () => {
      expectTransform(
        'SELECT * WHERE { ?x :step+ ?y FILTER(sameTerm(subject(?x), :a)) }',
        `SELECT ( <<( <ex://a> ?x_p ?x_o )>> AS ?x ) ?y WHERE {
  <<( <ex://a> ?x_p ?x_o )>> (<ex://step>+) ?y .
}`,
      );
    });

    it('keeps the kind of a position over the pattern that materialised it', () => {
      // A pattern states which term a position holds and which positions the value has; which *kind* of
      // term a variable takes is not something it states, so that conjunct stays a condition - read
      // against the value the pattern wrote for the position rather than through the accessor Θ names it
      // by, so it sits on the pattern itself, below the re-binding, and asks a variable an engine can
      // push into the scan instead of an accessor it has to evaluate.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(subject(?o), :a) && isIRI(object(?o))) }',
        `SELECT ( <<( <ex://a> ?o_p ?o_o )>> AS ?o ) ?p ?s WHERE {
  ?s ?p <<( <ex://a> ?o_p ?o_o )>> .
  FILTER ( ISIRI( ?o_o ) )
}`,
      );
    });

    it('reads a chain as deep as the pattern wrote it, in the one run', () => {
      // Below a shape that is written, every nested one is written with it, so both steps of the chain
      // resolve: `OBJECT(OBJECT(?o))` is the variable the inner shape put in its object position. The
      // condition never mentions an accessor again, and it takes one run of the pass to get there.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(subject(?o), :a) && isIRI(object(object(?o)))) }',
        `SELECT ( <<( <ex://a> ?o_p <<( ?o_o_s ?o_o_p ?o_o_o )>> )>> AS ?o ) ?p ?s WHERE {
  ?s ?p <<( <ex://a> ?o_p <<( ?o_o_s ?o_o_p ?o_o_o )>> )>> .
  FILTER ( ISIRI( ?o_o_o ) )
}`,
      );
    });

    it('drops the kind of a position the term written there already decides', () => {
      // The other side of the test above: `isIRI` says which kind of term the subject is, and the
      // pattern writes *which* term it is - a NamedNode, which is the kind. A term decides its own kind,
      // so the conjunct states nothing the pattern does not and is not written back, exactly as it is
      // not written back into a condition (`termTypesToState`).
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(subject(?o), :a) && isIRI(subject(?o))) }',
          `SELECT ( <<( <ex://a> ?o_p ?o_o )>> AS ?o ) ?p ?s WHERE {
  ?s ?p <<( <ex://a> ?o_p ?o_o )>> .
}`,
      );
    });

    it('leaves a shape no position of which says anything as the condition it is', () => {
      // Writing it would coin three variables to state that the value is a triple term, which is what
      // `isTRIPLE(?o)` states without coining any - and the two have to be the one plan, being the one
      // fact reached two ways.
      const expected = `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ISTRIPLE( ?o ) )
}`;
      expectTransform('SELECT * WHERE { ?s ?p ?o FILTER(isTRIPLE(?o)) }', expected);
      expectTransform('SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(subject(?o), subject(?o))) }', expected);
    });

    it('substitutes a shape every position of which is decided, being a term after all', () => {
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(?o, TRIPLE(:a, :b, :c))) }',
        `SELECT ( <<( <ex://a> <ex://b> <ex://c> )>> AS ?o ) ?p ?s WHERE {
  ?s ?p <<( <ex://a> <ex://b> <ex://c> )>> .
}`,
      );
    });

    it('reads a triple term construction as one conjunct per position', () => {
      // Not written back as itself: as *conjuncts of a FILTER* the two agree, differing only where one is
      // `false` and the other an error, which a FILTER discards either way.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(?o, TRIPLE(?s, ?p, :c))) }',
        `SELECT ( <<( ?s ?p <ex://c> )>> AS ?o ) ?p ?s WHERE {
  ?s ?p <<( ?s ?p <ex://c> )>> .
}`,
      );
    });

    it('reads a construction the same whichever way it is written', () => {
      // `TRIPLE(?s, ?p, :c)` is an operator and `<<( ?s ?p :c )>>` parses to a term holding a quad. They
      // are the one fact, so a condition may no more care which was typed than a BIND does.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(?o, <<( ?s ?p :c )>>)) }',
        `SELECT ( <<( ?s ?p <ex://c> )>> AS ?o ) ?p ?s WHERE {
  ?s ?p <<( ?s ?p <ex://c> )>> .
}`,
      );
    });

    it('reads a construction holding a construction as deep as it is written', () => {
      // A conjunct is about an access and an access is a chain, so the inner one is `?o.object.subject`
      // and the two levels materialise together.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(?o, TRIPLE(:a, ?p, <<( ?s ?p :c )>>))) }',
        `SELECT ( <<( <ex://a> ?p <<( ?s ?p <ex://c> )>> )>> AS ?o ) ?p ?s WHERE {
  ?s ?p <<( <ex://a> ?p <<( ?s ?p <ex://c> )>> )>> .
}`,
      );
    });

    it('empties the plan where the position a shape lands in holds no triple term', () => {
      // No triple has a triple term as its subject, which the *group* range decides before anything
      // downstream has to type-check a term.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isTRIPLE(?s)) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( FALSE )
}`,
      );
    });

    it('collapses an OPTIONAL over a structurally asserted variable into a join (FLBndII)', () => {
      // A shape implies `bnd(?z)`, and `?z ∉ pVars` of the left hand side, so the anti-join half of the
      // left join produces nothing the assertion keeps.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o OPTIONAL { ?o :q ?z } FILTER(isTRIPLE(?z)) }',
        `SELECT ?o ?p ?s ?z WHERE {
  ?s ?p ?o .
  ?o <ex://q> ?z .
  FILTER ( ISTRIPLE( ?z ) )
}`,
      );
    });

    it('deletes the UNION branch that can never bind what the shape is about', () => {
      expectTransform(
        'SELECT * WHERE { { ?s ?p ?o } UNION { ?s ?p ?q } FILTER(sameTerm(subject(?o), :a)) }',
        `SELECT ?o ?p ?q ?s WHERE {
  {
    ?s ?p <<( <ex://a> ?o_p ?o_o )>> .
    BIND( <<( <ex://a> ?o_p ?o_o )>> AS ?o )
  }
  UNION {
    ?s ?p ?q .
    FILTER ( FALSE )
  }
}`,
      );
    });

    it('transfers a shape onto the components the BIND builds its triple term out of', () => {
      // The shape is taken apart by the construction that carries it: what Θ said about the subject of
      // `?t` is what it says about the variable the BIND writes there, so it reaches the pattern binding
      // that variable as an ordinary term assertion - and the construction above keeps building the same
      // value, with `:a` written into it rather than the `?s` it is proven equal to. `?s` is still
      // re-bound beside it, which is what keeps `pVars` exact, but nothing reads it any more.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o BIND(<<( ?s ?p ?o )>> AS ?t) FILTER(sameTerm(subject(?t), :a)) }',
        `SELECT ?o ?p ( <ex://a> AS ?s ) ( <<( <ex://a> ?p ?o )>> AS ?t ) WHERE {
  <ex://a> ?p ?o .
}`,
      );
    });

    it('empties the plan for a triple term built into a position no triple term has one in', () => {
      // The construction is read as one wherever it is written, and that is what decides it: the
      // transfer opens a shape on the subject position of `?t`, whose range refuses a triple term the
      // way it refuses a Literal. Right rather than lucky - `TRIPLE(TRIPLE(…), …)` raises, so `?t` is
      // unbound in every solution, and the assertion the transfer was made for implies it is bound.
      expectTransform(
        `SELECT * WHERE {
          ?s ?p ?o
          BIND(TRIPLE(TRIPLE(?s, ?p, ?o), ?p, ?o) AS ?t)
          FILTER(sameTerm(subject(?t), :a))
        }`,
        `SELECT ?o ?p ?s ?t WHERE {
  {
    ?s ?p ?o .
    BIND( TRIPLE( TRIPLE( ?s , ?p , ?o ) , ?p , ?o ) AS ?t )
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('transfers onto the access a BIND reads, which then shapes the variable it reads through', () => {
      // `BIND(SUBJECT(?o) AS ?x)` under A⟨?x ≡ ?s⟩ leaves `SUBJECT(?o) ≡ ?s` below, which is a shape on
      // `?o` and materialises into the pattern - where the assertion had nowhere to go before, `?x`
      // being bound by the BIND alone.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o BIND(subject(?o) AS ?x) FILTER(sameTerm(?x, ?s)) }',
        `SELECT ( <<( ?s ?o_p ?o_o )>> AS ?o ) ?p ?s ( ?s AS ?x ) WHERE {
  ?s ?p <<( ?s ?o_p ?o_o )>> .
}`,
      );
    });

    it('keeps an edge reading through an accessor above a join no operand licenses it for', () => {
      // `?s` is bound by the union and `?o` by the pattern, so no single operand is licensed for the edge
      // - and dropping it rather than keeping it would be a wrong answer, not a missed optimisation.
      //
      // What each operand does get is what *reading* the reading it is licensed for entails (S6): the
      // pattern binding `?o` is told that it holds a triple term, which is strictly weaker than the edge
      // and so travels where the edge cannot. The union learns nothing it did not already state, `?s`
      // being bound in it by construction.
      expectTransform(
        `SELECT * WHERE {
          { { ?s :q ?x } UNION { ?s :q2 ?x } }
          ?y :r ?o
          FILTER(sameTerm(subject(?o), ?s))
        }`,
        `SELECT ?o ?s ?x ?y WHERE {
  {
    ?s <ex://q> ?x .
  }
  UNION {
    ?s <ex://q2> ?x .
  }
  {
    ?y <ex://r> ?o .
    FILTER ( ISTRIPLE( ?o ) )
  }
  FILTER ( SAMETERM( SUBJECT( ?o ) , ?s ) )
}`,
      );
    });

    it('splits a group of both kinds of reading over the operands of a join', () => {
      // The mixed case: `?s ≡ ?t ≡ SUBJECT(?o)` is one group read three ways, and it splits over the
      // operands exactly as a clique of variables does - the left takes the edge between the two readings
      // it binds, the right takes what reading the third entails, and one edge back to the representative spans
      // what neither could connect.
      expectTransform(
        `SELECT * WHERE {
          { SELECT ?s ?t WHERE { ?s :q ?t } }
          { SELECT ?o WHERE { ?y :r ?o } }
          FILTER(sameTerm(subject(?o), ?s) && sameTerm(?s, ?t))
        }`,
        `SELECT ?o ?s ?t WHERE {
  {
    SELECT ?s ( ?s AS ?t ) WHERE {
      ?s <ex://q> ?s .
    }
  }
  {
    SELECT ?o WHERE {
      ?y <ex://r> ?o .
      FILTER ( ISTRIPLE( ?o ) )
    }
  }
  FILTER ( SAMETERM( SUBJECT( ?o ) , ?s ) )
}`,
      );
    });

    it('sends nothing into the right hand side of a MINUS that Θ holds only weakly', () => {
      // The argument for the RHS needs the surviving `μ₁` to *bind* `?o`: a compatible `μ₂` then either
      // misses `?o` or agrees with it on the value. Under the weak form `μ₁` may leave `?o` unbound, and
      // an RHS `μ₂` binding it to anything is still compatible - so filtering that `μ₂` out would keep a
      // `μ₁` the MINUS removes. The RHS is left alone.
      expectTransform(
        `SELECT * WHERE {
          ?s :p ?y
          OPTIONAL { ?s :nosuch ?o }
          MINUS { ?s :value ?o }
          FILTER(!bound(?o) || isIRI(?o))
        }`,
        `SELECT ?o ?s ?y WHERE {
  {
    ?s <ex://p> ?y .
    OPTIONAL {
      ?s <ex://nosuch> ?o .
    }
    FILTER ( ( ! BOUND( ?o ) || ISIRI( ?o ) ) )
  }
  MINUS {
    ?s <ex://value> ?o .
  }
}`,
      );
    });

    it('sends the weak form of a shape into the right hand side of a MINUS', () => {
      // A unary predicate on the value is admissible there: the argument turns on the two sides agreeing
      // on that value. Here the RHS binds `?o` to a subject, which no triple term is, so it empties.
      expectTransform(
        'SELECT * WHERE { ?y :r ?o MINUS { ?o :q ?z } FILTER(isTRIPLE(?o)) }',
        `SELECT ?o ?y WHERE {
  {
    ?y <ex://r> ?o .
    FILTER ( ISTRIPLE( ?o ) )
  }
  MINUS {
    {
      ?o <ex://q> ?z .
      FILTER ( FALSE )
    }
  }
}`,
      );
    });

    it('leaves the weak form of a shape weak where the variable may be unbound', () => {
      expectTransform(
        'SELECT * WHERE { ?y :r ?o OPTIONAL { ?o :q ?z } FILTER(!bound(?z) || isTRIPLE(?z)) }',
        `SELECT ?o ?y ?z WHERE {
  ?y <ex://r> ?o .
  OPTIONAL {
    ?o <ex://q> ?z .
  }
  FILTER ( ( ! BOUND( ?z ) || ISTRIPLE( ?z ) ) )
}`,
      );
    });

    it('empties the plan where a position cannot be the kind of term asserted', () => {
      // The predicate of a triple term is an IRI, so no solution has a literal there - the same rule for
      // a position of a shape that `isLITERAL(?s)` is for a subject of a pattern.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isLITERAL(predicate(?o))) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( FALSE )
}`,
      );
    });

    it('states the kind of term without restating that it is a triple term', () => {
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isIRI(subject(?o))) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ISIRI( SUBJECT( ?o ) ) )
}`,
      );
    });

    it('empties the plan on a kind of term the position of a pattern cannot hold', () => {
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isLITERAL(?s)) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( FALSE )
}`,
      );
    });

    it('reads `isURI` as the synonym of `isIRI` that it is', () => {
      // Written back as `isIRI`, which is the same non-verbatim round trip the other forms make.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isURI(?o)) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ISIRI( ?o ) )
}`,
      );
    });

    it('prunes the VALUES rows holding another kind of term', () => {
      // A row decides which kind of term its column holds, so the assertion is discharged here rather
      // than left on top - as is everything else it decides, a row being a solution mapping.
      expectTransform(
        'SELECT * WHERE { VALUES (?o) { (:a) ("l") (:b) } FILTER(isIRI(?o)) }',
        `SELECT ?o WHERE {
  VALUES ?o {
    <ex://a>
    <ex://b>
  }
}`,
      );
    });

    it('prunes the VALUES rows a shape rules out, keeping the column it cannot rebuild', () => {
      // The row holds the whole value, so it decides the positions of it as readily as the term: the
      // triple term whose subject is not the row's `?s` goes, and so does the row holding no triple term
      // at all. The column stays - the rows disagree about `?o`, so nothing left rebuilds it - and
      // nothing of the condition stays with it, the surviving rows being exactly the ones it selected.
      expectTransform(
        `SELECT * WHERE {
          VALUES (?o ?s) { (<<( :a :b :c )>> :a) (<<( :d :e :f )>> :x) (:notATripleTerm :a) }
          FILTER(sameTerm(subject(?o), ?s))
        }`,
        `SELECT ?o ?s WHERE {
  VALUES( ?o ?s ){
    ( <<( <ex://a> <ex://b> <ex://c> )>> <ex://a> )
  }
}`,
      );
    });

    it('drops the VALUES column a shape rebuilds out of the ones that stay', () => {
      // Every position of the shape is a column of its own, so what the dropped column held is written
      // again by the re-binding below - the case a per-column reading cannot reach, no single column
      // holding the value and no term being known for it.
      expectTransform(
        `SELECT * WHERE {
          VALUES (?o ?s ?q ?v) { (<<( :a :b :c )>> :a :b :c) (<<( :a :b :c )>> :a :b :x) }
          FILTER(sameTerm(?o, TRIPLE(?s, ?q, ?v)))
        }`,
        `SELECT ( <<( ?s ?q ?v )>> AS ?o ) ?q ?s ?v WHERE {
  VALUES( ?s ?q ?v ){
    ( <ex://a> <ex://b> <ex://c> )
  }
}`,
      );
    });

    it('drops an `isTRIPLE` the position read beside it already entails', () => {
      // `SUBJECT(?o)` cannot be read of anything but a triple term, so `isTRIPLE(?o)` beside it states a
      // second time what the row already has to satisfy. Writing both back would grow the condition on
      // every run of the pass, which is why the shape states it only where no position of it says
      // anything at all.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isTRIPLE(?o) && sameTerm(subject(?o), :a)) }',
        `SELECT ( <<( <ex://a> ?o_p ?o_o )>> AS ?o ) ?p ?s WHERE {
  ?s ?p <<( <ex://a> ?o_p ?o_o )>> .
}`,
      );
    });

    it('drops it whichever way round the two are met', () => {
      // The order they arrive in is not the order Θ decomposes into, so neither spelling can keep it -
      // including the one where they arrive as two filters and the second is absorbed into the first.
      const expected = `SELECT ( <<( <ex://a> ?o_p ?o_o )>> AS ?o ) ?p ?s WHERE {
  ?s ?p <<( <ex://a> ?o_p ?o_o )>> .
}`;
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(subject(?o), :a) && isTRIPLE(?o)) }',
        expected,
      );
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isTRIPLE(?o)) FILTER(sameTerm(subject(?o), :a)) }',
        expected,
      );
    });

    it('reads and writes back a chain of accessors', () => {
      // Two levels down, which is where a chain can go at all: only the object of a triple term holds
      // another one. Written back as the chain it was read from, and it re-parses as one.
      expectTransform(
        'SELECT * WHERE { { ?s ?p ?o } UNION { ?x ?y ?z } FILTER(sameTerm(subject(object(?o)), :subj)) }',
        `SELECT ?o ?p ?s ?x ?y ?z WHERE {
  {
    ?s ?p <<( ?o_s ?o_p <<( <ex://subj> ?o_o_p ?o_o_o )>> )>> .
    BIND( <<( ?o_s ?o_p <<( <ex://subj> ?o_o_p ?o_o_o )>> )>> AS ?o )
  }
  UNION {
    ?x ?y ?z .
    FILTER ( FALSE )
  }
}`,
      );
    });

    it('reads an `=` against an IRI over a chain as the `sameTerm` it is', () => {
      // `=` and `sameTerm` coincide against an IRI - `=` only raises a type error where both sides are
      // literals - so the fold rewrites it before the recognisers ever see it.
      expectTransform(
        'SELECT * WHERE { { ?s ?p ?o } UNION { ?x ?y ?z } FILTER(subject(object(?o)) = :subj) }',
        `SELECT ?o ?p ?s ?x ?y ?z WHERE {
  {
    ?s ?p <<( ?o_s ?o_p <<( <ex://subj> ?o_o_p ?o_o_o )>> )>> .
    BIND( <<( ?o_s ?o_p <<( <ex://subj> ?o_o_p ?o_o_o )>> )>> AS ?o )
  }
  UNION {
    ?x ?y ?z .
    FILTER ( FALSE )
  }
}`,
      );
    });

    it('reads `sameTerm(a, a)` over an accessor as what it reads *through* being a triple term', () => {
      // Not that `SUBJECT(?o)` is a triple term - that would be unsatisfiable, no subject being one.
      // Asserting the access shapes the groups on the way to it and leaves the one it names alone.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(subject(?o), subject(?o))) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ISTRIPLE( ?o ) )
}`,
      );
    });

    it('empties the plan where a chain would make a value its own position', () => {
      // `OBJECT(?o) ≡ OBJECT(OBJECT(?o))` asks a triple term to be its own object, which the occurs
      // check refuses: a triple term is strictly larger than each of its positions.
      expectTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(sameTerm(object(object(?o)), object(?o))) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( FALSE )
}`,
      );
    });

    it('leaves the input tree untouched', () => {
      const algebra = parseQuery(`${prefixes}SELECT * WHERE {
        ?s ?p ?o
        OPTIONAL { ?o :q ?z }
        FILTER(sameTerm(subject(?o), ?s) && isTRIPLE(?z) && isIRI(?p))
      }`);
      const before = JSON.stringify(algebra);
      pushDownAssertions(createTransformationContext(AF), algebra);
      expect(JSON.stringify(algebra)).toEqual(before);
    });
  });

  describe('term type tests', () => {
    describe('below a clique they make a range of', () => {
      // The filter confines `?o` to an IRI or a blank node, so its operation does too, which an equality met above
      // it must not carry down as known: it would fold the very test that made it true to `true`.
      it('keeps a test on the representative', () => {
        expectStableTransform(
          'SELECT * { { ?t :x ?o . ?t :y ?o2 FILTER(isIRI(?o) || isBLANK(?o)) } FILTER(sameTerm(?o, ?o2)) }',
          `SELECT ?o ( ?o AS ?o2 ) ?t WHERE {
  ?t <ex://x> ?o .
  ?t <ex://y> ?o .
  FILTER ( ( ISIRI( ?o ) || ISBLANK( ?o ) ) )
}`,
        );
      });

      it('keeps a test on the other member', () => {
        expectStableTransform(
          'SELECT * { { ?t :x ?o . ?t :y ?o2 FILTER(isIRI(?o2)) } FILTER(sameTerm(?o, ?o2)) }',
          `SELECT ?o ( ?o AS ?o2 ) ?t WHERE {
  ?t <ex://x> ?o .
  ?t <ex://y> ?o .
  FILTER ( ISIRI( ?o ) )
}`,
        );
      });

      it('keeps a test the operation made redundant above it', () => {
        // The outer `isIRI(?o)` is forgotten at the filter that guarantees it, which has to forget it as known too.
        expectStableTransform(
          'SELECT * { { ?t :x ?o . ?t :y ?o2 FILTER(isIRI(?o)) } FILTER(isIRI(?o) && sameTerm(?o, ?o2)) }',
          `SELECT ?o ( ?o AS ?o2 ) ?t WHERE {
  ?t <ex://x> ?o .
  ?t <ex://y> ?o .
  FILTER ( ISIRI( ?o ) )
}`,
        );
      });

      it('keeps a test below a subquery', () => {
        expectStableTransform(
          'SELECT * { { SELECT * { ?t :x ?o . ?t :y ?o2 FILTER(isIRI(?o)) } } FILTER(sameTerm(?o, ?o2)) }',
          `SELECT ?o ?o2 ?t WHERE {
  SELECT ?o ( ?o AS ?o2 ) ?t WHERE {
    ?t <ex://x> ?o .
    ?t <ex://y> ?o .
    FILTER ( ISIRI( ?o ) )
  }
}`,
        );
      });
    });

    it('reads a disjunction of tests over one variable as one assertion, in a fixed order', () => {
      // `isBLANK(?o) || isIRI(?o)` holds of a row exactly when ?o is one of two kinds of term, which is a
      // statement about ?o alone: T⟨?o : {IRI, BlankNode}⟩. It is written back one test per term type, in the
      // order isIRI, isBLANK, isLITERAL, isTRIPLE, so that one range is always written the one way.
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isBLANK(?o) || isIRI(?o)) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ( ISIRI( ?o ) || ISBLANK( ?o ) ) )
}`,
      );
    });

    it('reads `isURI` in a disjunction as the `isIRI` it is a synonym of', () => {
      // Which also makes a disjunction of the two the one test it is.
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isLITERAL(?o) || isURI(?o)) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ( ISIRI( ?o ) || ISLITERAL( ?o ) ) )
}`,
      );
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isIRI(?o) || isURI(?o)) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ISIRI( ?o ) )
}`,
      );
    });

    it('reads a disjunction the same however its `||` nests', () => {
      // The parentheses group the tests without changing which term types they admit between them, so both
      // spellings are the one assertion, and the one plan.
      const expected = `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ( ( ISBLANK( ?o ) || ISLITERAL( ?o ) ) || ISTRIPLE( ?o ) ) )
}`;
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER((isTRIPLE(?o) || isLITERAL(?o)) || isBLANK(?o)) }',
        expected,
      );
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isTRIPLE(?o) || (isLITERAL(?o) || isBLANK(?o))) }',
        expected,
      );
    });

    it('reads = as sameTerm where an operand is no literal or triple term, as it then compares terms', () => {
      expectStableTransform(
        `SELECT * WHERE { ?s :p ?n . ?t :q ?o FILTER(?s = ?t) }`,
        `SELECT ?n ?o ?s ( ?s AS ?t ) WHERE {
  ?s <ex://p> ?n .
  ?s <ex://q> ?o .
}`,
      );
      // An object may be a literal, which = compares by value
      expectStableTransform(
        `SELECT * WHERE { ?s :p ?n . ?t :q ?o FILTER(?n = ?o) }`,
        `SELECT ?n ?o ?s ?t WHERE {
  ?s <ex://p> ?n .
  ?t <ex://q> ?o .
  FILTER ( ( ?n = ?o ) )
}`,
      );
      // So may a variable of the solution that an EXISTS is evaluated for
      expect(transform('SELECT * WHERE { ?s :p ?n FILTER EXISTS { ?t :q ?o FILTER(?n = 1) } }'))
        .toContain('( ?n = "1"');
    });

    it('leaves a disjunction over two different accesses where it is', () => {
      // A row the condition keeps need satisfy only one of the disjuncts, so it says nothing about either
      // access on its own - and an accessor is an access other than the variable it reads. So it stays above
      // the UNION an assertion would have gone into both branches of.
      expectStableTransform(
        'SELECT * WHERE { { ?s :p ?o } UNION { ?s :q ?o } FILTER(isIRI(?s) || isIRI(?o)) }',
        `SELECT ?o ?s WHERE {
  {
    ?s <ex://p> ?o .
  }
  UNION {
    ?s <ex://q> ?o .
  }
  FILTER ( ( ISIRI( ?s ) || ISIRI( ?o ) ) )
}`,
      );
      expectStableTransform(
        'SELECT * WHERE { { ?s :p ?o } UNION { ?s :q ?o } FILTER(isIRI(?o) || isIRI(SUBJECT(?o))) }',
        `SELECT ?o ?s WHERE {
  {
    ?s <ex://p> ?o .
  }
  UNION {
    ?s <ex://q> ?o .
  }
  FILTER ( ( ISIRI( ?o ) || ISIRI( SUBJECT( ?o ) ) ) )
}`,
      );
    });

    it('drops a disjunction the position of a pattern entails, and keeps one it does not', () => {
      // A subject is an IRI or a blank node and a predicate is an IRI, so the tests on ?s and ?p hold of
      // every row the pattern matches: all they still ask is that the variable is bound, which the pattern
      // sees to. An object may be any term, so the test on ?o still selects.
      expectStableTransform(
        `SELECT * WHERE {
          ?s ?p ?o
          FILTER((isIRI(?s) || isBLANK(?s)) && (isIRI(?p) || isLITERAL(?p)) && (isBLANK(?o) || isIRI(?o)))
        }`,
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ( ISIRI( ?o ) || ISBLANK( ?o ) ) )
}`,
      );
    });

    it('narrows two disjunctions about one variable to the term types they share', () => {
      // Two tests of one access meet in the term types they share, as any two assertions about one variable do.
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER((isIRI(?o) || isBLANK(?o)) && (isBLANK(?o) || isLITERAL(?o))) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ISBLANK( ?o ) )
}`,
      );
    });

    it('empties the plan where a disjunction contradicts a single term type', () => {
      // The meet of the two is empty, so no term passes both.
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isLITERAL(?o) && (isIRI(?o) || isBLANK(?o))) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( FALSE )
}`,
      );
    });

    it('empties the plan where a disjunction admits nothing the position of a pattern holds', () => {
      // No subject is a literal or a triple term, which the range of the group decides before any term is
      // asked to occupy the position.
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isLITERAL(?s) || isTRIPLE(?s)) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( FALSE )
}`,
      );
    });

    it('keeps the weak form of a disjunction weak above the OPTIONAL that may bind it', () => {
      // `!bound(?z) || isBLANK(?z) || isIRI(?z)` is the weak form of the assertion, whichever end of the
      // disjunction the `!bound` is written at, and it is written back with the `!bound` first and the test
      // after it in its own order. Only the right hand side of the OPTIONAL binds ?z, and no form of
      // assertion may enter that.
      const expected = `SELECT ?a ?b ?z WHERE {
  ?a <ex://p> ?b .
  OPTIONAL {
    ?a <ex://q> ?z .
  }
  FILTER ( ( ! BOUND( ?z ) || ( ISIRI( ?z ) || ISBLANK( ?z ) ) ) )
}`;
      expectStableTransform(
        'SELECT * WHERE { ?a :p ?b OPTIONAL { ?a :q ?z } FILTER(!bound(?z) || isBLANK(?z) || isIRI(?z)) }',
        expected,
      );
      expectStableTransform(
        'SELECT * WHERE { ?a :p ?b OPTIONAL { ?a :q ?z } FILTER((isIRI(?z) || isBLANK(?z)) || !bound(?z)) }',
        expected,
      );
    });

    it('promotes the weak form of a disjunction where the variable is certainly bound', () => {
      // The pattern binds ?z in every row, so `!bound(?z)` holds of none of them and what is left is the
      // strong form - which the object position does not entail, so it stays.
      expectStableTransform(
        'SELECT * WHERE { ?a :p ?z FILTER(!bound(?z) || isIRI(?z) || isBLANK(?z)) }',
        `SELECT ?a ?z WHERE {
  ?a <ex://p> ?z .
  FILTER ( ( ISIRI( ?z ) || ISBLANK( ?z ) ) )
}`,
      );
    });

    it('drops the weak form of a disjunction the position it may be bound in entails', () => {
      // Wherever the OPTIONAL binds ?z it binds it as a subject, so ?z is either unbound or an IRI or a blank
      // node: the condition holds of every row, and nothing of it is left to state.
      expectStableTransform(
        'SELECT * WHERE { ?a :p ?b OPTIONAL { ?z :q ?b } FILTER(!bound(?z) || isIRI(?z) || isBLANK(?z)) }',
        `SELECT ?a ?b ?z WHERE {
  ?a <ex://p> ?b .
  OPTIONAL {
    ?z <ex://q> ?b .
  }
}`,
      );
    });

    it('reads the weak form of a disjunction that position rules out as `!bound`', () => {
      // The other side of the test above: no subject is a literal or a triple term, so the rows the condition
      // keeps are exactly the ones the OPTIONAL leaves ?z unbound in.
      expectStableTransform(
        'SELECT * WHERE { ?a :p ?b OPTIONAL { ?z :q ?b } FILTER(!bound(?z) || isLITERAL(?z) || isTRIPLE(?z)) }',
        `SELECT ?a ?b ?z WHERE {
  ?a <ex://p> ?b .
  OPTIONAL {
    ?z <ex://q> ?b .
  }
  FILTER ( ! BOUND( ?z ) )
}`,
      );
    });

    it('reads a test of every term type as `bound`', () => {
      // Every term passes it, and an unbound variable fails it - by an error, which a FILTER discards all
      // the same. So it disappears over the pattern binding ?o, and turns the OPTIONAL binding ?z into a
      // join, the rows leaving ?z unbound being the only ones it rules out.
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isIRI(?o) || isBLANK(?o) || isLITERAL(?o) || isTRIPLE(?o)) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
}`,
      );
      expectStableTransform(
        `SELECT * WHERE {
          ?a :p ?b
          OPTIONAL { ?a :q ?z }
          FILTER(isIRI(?z) || isBLANK(?z) || isLITERAL(?z) || isTRIPLE(?z))
        }`,
        `SELECT ?a ?b ?z WHERE {
  ?a <ex://p> ?b .
  ?a <ex://q> ?z .
}`,
      );
    });

    it('reads the weak form of a test of every term type as nothing at all', () => {
      // `!bound(?z)` or any term at all holds of every row, so beside another assertion it adds nothing
      // to the conjunction: `isIRI(?b)` is all that is left, and it goes into the left hand side.
      expectStableTransform(
        `SELECT * WHERE {
          ?a :p ?b
          OPTIONAL { ?a :q ?z }
          FILTER((!bound(?z) || isIRI(?z) || isBLANK(?z) || isLITERAL(?z) || isTRIPLE(?z)) && isIRI(?b))
        }`,
        `SELECT ?a ?b ?z WHERE {
  {
    ?a <ex://p> ?b .
    FILTER ( ISIRI( ?b ) )
  }
  OPTIONAL {
    ?a <ex://q> ?z .
  }
}`,
      );
    });

    it('reads an accessor disjunction admitting all its position holds as `isTRIPLE`', () => {
      // Every subject is an IRI or a blank node, so all that is left to ask of `SUBJECT(?o)` is that it can
      // be read - that ?o is a triple term - and the weak form asks the weak form of that.
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isIRI(SUBJECT(?o)) || isBLANK(SUBJECT(?o))) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ISTRIPLE( ?o ) )
}`,
      );
      expectStableTransform(
        `SELECT * WHERE {
          ?a :p ?b
          OPTIONAL { ?a :q ?o }
          FILTER(!bound(?o) || isIRI(SUBJECT(?o)) || isBLANK(SUBJECT(?o)))
        }`,
        `SELECT ?a ?b ?o WHERE {
  ?a <ex://p> ?b .
  OPTIONAL {
    ?a <ex://q> ?o .
  }
  FILTER ( ( ! BOUND( ?o ) || ISTRIPLE( ?o ) ) )
}`,
      );
    });

    it('decides an accessor test admitting all its position holds where `isTRIPLE` is decided', () => {
      // The test is `isTRIPLE(?t)`, and the BIND binds ?t to a triple term wherever it binds it at all: the weak
      // form holds of every row in either spelling, so the one plan is the one with no condition left.
      const expected = `SELECT ?o ?s ( <<( ?s <ex://p> ?x )>> AS ?t ) ?x WHERE {
  ?s <ex://p> ?o .
  OPTIONAL {
    ?s <ex://q> ?x .
  }
}`;
      const bind = '?s :p ?o OPTIONAL { ?s :q ?x } BIND(<<( ?s :p ?x )>> AS ?t)';
      expectStableTransform(
        `SELECT * WHERE { ${bind} FILTER(!bound(?t) || isIRI(SUBJECT(?t)) || isBLANK(SUBJECT(?t))) }`,
        expected,
      );
      expectStableTransform(`SELECT * WHERE { ${bind} FILTER(!bound(?t) || isTRIPLE(?t)) }`, expected);
    });

    it('states a type of a position only as far as the position does not decide it', () => {
      // A subject is an IRI or a blank node, so `isIRI(SUBJECT(?o)) || isLITERAL(SUBJECT(?o))` asks no more than
      // `isIRI(SUBJECT(?o))` does.
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isIRI(SUBJECT(?o)) || isLITERAL(SUBJECT(?o))) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ISIRI( SUBJECT( ?o ) ) )
}`,
      );
    });

    it('restates no type the edge to a position decides, giving each reading what it learns of it', () => {
      // ?a is equal to the subject of ?z, which makes it an IRI or a blank node: the edge left above says all the
      // type does. Below, the left operand binds ?a as a subject, which decides it, and the right one learns of
      // `SUBJECT(?z)` - an IRI or a blank node, whatever the subject of a triple term is - that ?z is one.
      expectStableTransform(
        `SELECT * WHERE {
          { SELECT ?a WHERE { ?a :p ?b } }
          { SELECT ?z WHERE { ?y :q ?z } }
          FILTER(sameTerm(SUBJECT(?z), ?a) && (isIRI(?a) || isBLANK(?a)))
        }`,
        `SELECT ?a ?z WHERE {
  {
    SELECT ?a WHERE {
      ?a <ex://p> ?b .
    }
  }
  {
    SELECT ?z WHERE {
      ?y <ex://q> ?z .
      FILTER ( ISTRIPLE( ?z ) )
    }
  }
  FILTER ( SAMETERM( SUBJECT( ?z ) , ?a ) )
}`,
      );
    });

    it('gives both readings of an edge into a position a type the position does not decide', () => {
      // A subject may also be a blank node, so `isIRI(?a)` says more than the edge does: each operand learns it of
      // the reading it binds, ?a on the left and `SUBJECT(?z)` on the right, and the edge above joins the two.
      expectStableTransform(
        `SELECT * WHERE {
          { SELECT ?a WHERE { ?a :p ?b } }
          { SELECT ?z WHERE { ?y :q ?z } }
          FILTER(sameTerm(SUBJECT(?z), ?a) && (isIRI(?a)))
        }`,
        `SELECT ?a ?z WHERE {
  {
    SELECT ?a WHERE {
      ?a <ex://p> ?b .
      FILTER ( ISIRI( ?a ) )
    }
  }
  {
    SELECT ?z WHERE {
      ?y <ex://q> ?z .
      FILTER ( ISIRI( SUBJECT( ?z ) ) )
    }
  }
  FILTER ( SAMETERM( SUBJECT( ?z ) , ?a ) )
}`,
      );
    });

    it('writes an accessor disjunction its position does not entail back over the accessor', () => {
      // The object of a triple term may be any term, so the test still selects, written in the order a test
      // over a variable is.
      expectStableTransform(
        'SELECT * WHERE { ?s ?p ?o FILTER(isBLANK(OBJECT(?o)) || isIRI(OBJECT(?o))) }',
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ( ISIRI( OBJECT( ?o ) ) || ISBLANK( OBJECT( ?o ) ) ) )
}`,
      );
    });

    it('sends a disjunction into every UNION branch, dropping it where the branch entails it', () => {
      // (FUPush): the left branch binds ?o as an object and keeps the test, the right one binds it as a
      // subject, which is an IRI or a blank node already.
      expectStableTransform(
        'SELECT * WHERE { { ?s :p ?o } UNION { ?o :q ?s } FILTER(isBLANK(?o) || isIRI(?o)) }',
        `SELECT ?o ?s WHERE {
  {
    ?s <ex://p> ?o .
    FILTER ( ( ISIRI( ?o ) || ISBLANK( ?o ) ) )
  }
  UNION {
    ?o <ex://q> ?s .
  }
}`,
      );
    });

    it('empties the UNION branch whose pattern holds none of the term types', () => {
      expectStableTransform(
        'SELECT * WHERE { { ?s :p ?o } UNION { ?o :q ?s } FILTER(isLITERAL(?o) || isTRIPLE(?o)) }',
        `SELECT ?o ?s WHERE {
  {
    ?s <ex://p> ?o .
    FILTER ( ( ISLITERAL( ?o ) || ISTRIPLE( ?o ) ) )
  }
  UNION {
    ?o <ex://q> ?s .
    FILTER ( FALSE )
  }
}`,
      );
    });

    it('prunes the VALUES rows holding a term type the disjunction rules out', () => {
      // A row decides the term type of every column it binds, and an UNDEF satisfies the weak form alone.
      expectStableTransform(
        'SELECT * WHERE { VALUES (?o) { (:a) ("l") (<<( :a :b :c )>>) (UNDEF) } FILTER(isIRI(?o) || isTRIPLE(?o)) }',
        `SELECT ?o WHERE {
  VALUES ?o {
    <ex://a>
    <<( <ex://a> <ex://b> <ex://c> )>>
  }
}`,
      );
      expectStableTransform(
        'SELECT * WHERE { VALUES (?o) { (:a) ("l") (UNDEF) } FILTER(!bound(?o) || isLITERAL(?o) || isBLANK(?o)) }',
        `SELECT ?o WHERE {
  VALUES ?o {
    "l"
    UNDEF
  }
}`,
      );
    });

    it('decides what it can of a type test in a condition it passes by the term types it knows', () => {
      // Below the assertion ?o is an IRI or a blank node, so in the condition it meets on the way down
      // `isBLANK(?o) || isIRI(?o)` is true - which takes the whole disjunction with it - and
      // `isLITERAL(?o) || isTRIPLE(?o)` is false, which leaves the remaining disjunct to decide. Where ?o is a
      // literal or a blank node instead, `isBLANK(?o) || isIRI(?o)` is decided only in part: `isIRI(?o)` drops out.
      expectStableTransform(
        `SELECT * WHERE {
          { ?s ?p ?o FILTER(isBLANK(?o) || isIRI(?o) || CONTAINS(STR(?o), "x")) }
          FILTER(isIRI(?o) || isBLANK(?o))
        }`,
        `SELECT ?o ?p ?s WHERE {
  ?s ?p ?o .
  FILTER ( ( ISIRI( ?o ) || ISBLANK( ?o ) ) )
}`,
      );
      expectStableTransform(
        `SELECT * WHERE {
          { ?s ?p ?o FILTER(isLITERAL(?o) || isTRIPLE(?o) || CONTAINS(STR(?o), "x")) }
          FILTER(isIRI(?o) || isBLANK(?o))
        }`,
        `SELECT ?o ?p ?s WHERE {
  {
    ?s ?p ?o .
    FILTER ( ( ISIRI( ?o ) || ISBLANK( ?o ) ) )
  }
  FILTER ( CONTAINS( STR( ?o ) , "x" ) )
}`,
      );
      expectStableTransform(
        `SELECT * WHERE {
          { ?s ?p ?o FILTER(isBLANK(?o) || isIRI(?o) || CONTAINS(STR(?o), "x")) }
          FILTER(isLiteral(?o) || isBLANK(?o))
        }`,
        `SELECT ?o ?p ?s WHERE {
  {
    ?s ?p ?o .
    FILTER ( ( ISBLANK( ?o ) || ISLITERAL( ?o ) ) )
  }
  FILTER ( ( ISBLANK( ?o ) || CONTAINS( STR( ?o ) , "x" ) ) )
}`,
      );
    });

    it('gives each operand of a join the type of the reading it binds, keeping the edge above', () => {
      // The term types of a group hold of every reading of it, so each operand learns them of the member it
      // is licensed for (FJPush). Neither binds both members, so the edge stays above, and it is what carries
      // the type from either member to the other.
      expectStableTransform(
        `SELECT * WHERE {
          { SELECT ?a ?b WHERE { ?a :p ?b } }
          { SELECT ?c ?d WHERE { ?c :q ?d } }
          FILTER(sameTerm(?b, ?d) && (isLITERAL(?b) || isBLANK(?b)))
        }`,
        `SELECT ?a ?b ?c ?d WHERE {
  {
    SELECT ?a ?b WHERE {
      ?a <ex://p> ?b .
      FILTER ( ( ISBLANK( ?b ) || ISLITERAL( ?b ) ) )
    }
  }
  {
    SELECT ?c ?d WHERE {
      ?c <ex://q> ?d .
      FILTER ( ( ISBLANK( ?d ) || ISLITERAL( ?d ) ) )
    }
  }
  FILTER ( SAMETERM( ?d , ?b ) )
}`,
      );
    });

    it('does the same for a type written on the member that is not the representative', () => {
      // The type belongs to the group rather than to the member the condition wrote it on: ?b is the
      // representative, and the operand binding it learns the type all the same.
      expectStableTransform(
        `SELECT * WHERE {
          { SELECT ?a ?b WHERE { ?a :p ?b } }
          { SELECT ?c ?d WHERE { ?c :q ?d } }
          FILTER(sameTerm(?b, ?d) && (isLITERAL(?d) || isBLANK(?d)))
        }`,
        `SELECT ?a ?b ?c ?d WHERE {
  {
    SELECT ?a ?b WHERE {
      ?a <ex://p> ?b .
      FILTER ( ( ISBLANK( ?b ) || ISLITERAL( ?b ) ) )
    }
  }
  {
    SELECT ?c ?d WHERE {
      ?c <ex://q> ?d .
      FILTER ( ( ISBLANK( ?d ) || ISLITERAL( ?d ) ) )
    }
  }
  FILTER ( SAMETERM( ?d , ?b ) )
}`,
      );
    });

    it('reads a type test spread over the members of a clique as the type of the clique', () => {
      // `sameTerm(?b, ?d)` writes ?d as ?b in the rest of the condition, which makes `isLITERAL(?b) || isBLANK(?d)` a
      // test of the one value - whichever comes first, and whether or not the two share a FILTER.
      const expected = `SELECT ?a ?b ?c ?d WHERE {
  {
    SELECT ?a ?b WHERE {
      ?a <ex://p> ?b .
      FILTER ( ( ISBLANK( ?b ) || ISLITERAL( ?b ) ) )
    }
  }
  {
    SELECT ?c ?d WHERE {
      ?c <ex://q> ?d .
      FILTER ( ( ISBLANK( ?d ) || ISLITERAL( ?d ) ) )
    }
  }
  FILTER ( SAMETERM( ?d , ?b ) )
}`;
      for (const filters of [
        'FILTER(sameTerm(?b, ?d) && (isLITERAL(?b) || isBLANK(?d)))',
        'FILTER((isLITERAL(?b) || isBLANK(?d)) && sameTerm(?b, ?d))',
        'FILTER(isLITERAL(?b) || isBLANK(?d)) FILTER(sameTerm(?b, ?d))',
        'FILTER(sameTerm(?b, ?d)) FILTER(isLITERAL(?b) || isBLANK(?d))',
      ]) {
        expectStableTransform(`SELECT * WHERE {
          { SELECT ?a ?b WHERE { ?a :p ?b } }
          { SELECT ?c ?d WHERE { ?c :q ?d } }
          ${filters}
        }`, expected);
      }
    });

    it('types every piece of a clique of three split over two operands', () => {
      // The right operand binds two of the members, so it takes the edge between them - written into its
      // pattern - and the type of what is left of them; the left takes the type of the third. One edge
      // between the two pieces stays above.
      expectStableTransform(
        `SELECT * WHERE {
          { SELECT ?a ?b WHERE { ?a :p ?b } }
          { SELECT ?c ?d WHERE { ?e :q ?c . ?e :r ?d } }
          FILTER(sameTerm(?b, ?c) && sameTerm(?c, ?d) && (isLITERAL(?d) || isBLANK(?d)))
        }`,
        `SELECT ?a ?b ?c ?d WHERE {
  {
    SELECT ?a ?b WHERE {
      ?a <ex://p> ?b .
      FILTER ( ( ISBLANK( ?b ) || ISLITERAL( ?b ) ) )
    }
  }
  {
    SELECT ?c ( ?c AS ?d ) WHERE {
      ?e <ex://q> ?c .
      ?e <ex://r> ?c .
      FILTER ( ( ISBLANK( ?c ) || ISLITERAL( ?c ) ) )
    }
  }
  FILTER ( SAMETERM( ?c , ?b ) )
}`,
      );
    });

    it('demotes the type of a reading no operand is licensed for into the ones that may bind it', () => {
      // Both operands may bind ?b and neither does so certainly, so neither is licensed for it. The left one
      // binds ?d in every row, though, and takes the type of that strongly - below its OPTIONAL. Of ?b each
      // operand that may bind it takes the weak form, which a join consumes:
      // `σ_W(A₁ ⋈ A₂) ≡ σ_W(A₁) ⋈ σ_W(A₂)`. Nothing of the type is restated above: the left enforces it of
      // ?d, and the edge carries it to ?b.
      expectStableTransform(
        `SELECT * WHERE {
          { ?a :p ?d OPTIONAL { ?a :r ?b } }
          { ?c :q ?e OPTIONAL { ?c :s ?b } }
          FILTER(sameTerm(?b, ?d) && (isLITERAL(?b) || isBLANK(?b)))
        }`,
        `SELECT ?a ?b ?c ?d ?e WHERE {
  {
    {
      ?a <ex://p> ?d .
      FILTER ( ( ISBLANK( ?d ) || ISLITERAL( ?d ) ) )
    }
    OPTIONAL {
      ?a <ex://r> ?b .
    }
    FILTER ( ( ! BOUND( ?b ) || ( ISBLANK( ?b ) || ISLITERAL( ?b ) ) ) )
  }
  {
    ?c <ex://q> ?e .
    OPTIONAL {
      ?c <ex://s> ?b .
    }
    FILTER ( ( ! BOUND( ?b ) || ( ISBLANK( ?b ) || ISLITERAL( ?b ) ) ) )
  }
  FILTER ( SAMETERM( ?d , ?b ) )
}`,
      );
    });

    it('gives the right of an OPTIONAL the type only of a reading both sides certainly bind', () => {
      // (FLPush) puts the whole clique into the left hand side, which binds both members. The right may take a
      // copy of what is about a variable both sides bind in every row - ?b - but not of ?c, which it may leave
      // unbound: pruning the rows that do would let the left row through the anti-join half unmatched.
      expectStableTransform(
        `SELECT * WHERE {
          { SELECT ?b ?c WHERE { ?a :p ?b . ?a :p2 ?c } }
          OPTIONAL { SELECT ?b ?c ?d WHERE { ?d :q ?b OPTIONAL { ?d :r ?c } } }
          FILTER(sameTerm(?b, ?c) && (isLITERAL(?c) || isBLANK(?c)))
        }`,
        `SELECT ?b ?c ?d WHERE {
  {
    SELECT ?b ( ?b AS ?c ) WHERE {
      ?a <ex://p> ?b .
      ?a <ex://p2> ?b .
      FILTER ( ( ISBLANK( ?b ) || ISLITERAL( ?b ) ) )
    }
  }
  OPTIONAL {
    {
      SELECT ?b ?c ?d WHERE {
        {
          ?d <ex://q> ?b .
          FILTER ( ( ISBLANK( ?b ) || ISLITERAL( ?b ) ) )
        }
        OPTIONAL {
          ?d <ex://r> ?c .
        }
      }
    }
  }
}`,
      );
    });

    it('sends the weak type of every reading of a clique into the right hand side of a MINUS', () => {
      // A row of the left hand side binds ?a and ?b to one value of those term types, so a right hand side
      // row binding either of them to a term of another type is compatible with none of them. The edge may
      // not go there, having no weak form. The weak type becomes the strong one where the pattern binds ?a,
      // and stays weak above the OPTIONAL that may bind ?b.
      expectStableTransform(
        `SELECT * WHERE {
          ?s :p ?a . ?s :q ?b
          MINUS { ?t :r ?a OPTIONAL { ?t :s ?b } }
          FILTER(sameTerm(?a, ?b) && (isLITERAL(?b) || isBLANK(?b)))
        }`,
        `SELECT ?a ?b ?s WHERE {
  {
    {
      ?s <ex://p> ?a .
      ?s <ex://q> ?a .
      FILTER ( ( ISBLANK( ?a ) || ISLITERAL( ?a ) ) )
    }
    BIND( ?a AS ?b )
  }
  MINUS {
    {
      {
        ?t <ex://r> ?a .
        FILTER ( ( ISBLANK( ?a ) || ISLITERAL( ?a ) ) )
      }
      OPTIONAL {
        ?t <ex://s> ?b .
      }
      FILTER ( ( ! BOUND( ?b ) || ( ISBLANK( ?b ) || ISLITERAL( ?b ) ) ) )
    }
  }
}`,
      );
    });

    it('puts the type below a BIND the clique cannot pass, onto the member bound there', () => {
      // `COALESCE(...)` is nothing Θ can name, so the edge stays above the BIND. The type holds of ?o as much as
      // of the target, and ?o is bound below - whether or not the target is the representative of the group,
      // which ?t is not and ?a is.
      expectStableTransform(
        `SELECT * WHERE {
          ?s :p ?o
          BIND(COALESCE(?s, "x") AS ?t)
          FILTER(sameTerm(?t, ?o) && (isIRI(?t) || isLITERAL(?t)))
        }`,
        `SELECT ?o ?s ?t WHERE {
  {
    {
      ?s <ex://p> ?o .
      FILTER ( ( ISIRI( ?o ) || ISLITERAL( ?o ) ) )
    }
    BIND( COALESCE( ?s , "x" ) AS ?t )
  }
  FILTER ( SAMETERM( ?t , ?o ) )
}`,
      );
      expectStableTransform(
        `SELECT * WHERE {
          ?s :p ?o
          BIND(COALESCE(?s, "x") AS ?a)
          FILTER(sameTerm(?a, ?o) && (isIRI(?a) || isLITERAL(?a)))
        }`,
        `SELECT ?a ?o ?s WHERE {
  {
    {
      ?s <ex://p> ?o .
      FILTER ( ( ISIRI( ?o ) || ISLITERAL( ?o ) ) )
    }
    BIND( COALESCE( ?s , "x" ) AS ?a )
  }
  FILTER ( SAMETERM( ?o , ?a ) )
}`,
      );
    });

    it('gives the operand binding a triple term the type of the position an edge reads', () => {
      // `OBJECT(?o)` is a reading of the group as much as ?s is, so the operand binding ?o learns the type of
      // its object position, written over the accessor - which says ?o is a triple term besides.
      expectStableTransform(
        `SELECT * WHERE {
          { SELECT ?s WHERE { ?x :p ?s } }
          { SELECT ?o WHERE { ?t :says ?o } }
          FILTER(sameTerm(object(?o), ?s) && (isIRI(?s) || isBLANK(?s)))
        }`,
        `SELECT ?o ?s WHERE {
  {
    SELECT ?s WHERE {
      ?x <ex://p> ?s .
      FILTER ( ( ISIRI( ?s ) || ISBLANK( ?s ) ) )
    }
  }
  {
    SELECT ?o WHERE {
      ?t <ex://says> ?o .
      FILTER ( ( ISIRI( OBJECT( ?o ) ) || ISBLANK( OBJECT( ?o ) ) ) )
    }
  }
  FILTER ( SAMETERM( OBJECT( ?o ) , ?s ) )
}`,
      );
    });

    it('takes the type below a GROUP onto the key, leaving the edge to an aggregate above', () => {
      // The HAVING equates the key with an aggregate, so the type it writes on the aggregate holds of the key,
      // and selecting the groups whose key has it selects exactly the solutions those groups are formed from.
      // The edge names a value the GROUP computes, and stays above it.
      expectStableTransform(
        `SELECT ?y (SAMPLE(?x) AS ?n) WHERE { ?x :p ?y }
         GROUP BY ?y HAVING(sameTerm(?y, SAMPLE(?x)) && (isIRI(SAMPLE(?x)) || isLITERAL(SAMPLE(?x))))`,
        `SELECT ?y ( SAMPLE( ?x ) AS ?n ) WHERE {
  ?x <ex://p> ?y .
  FILTER ( ( ISIRI( ?y ) || ISLITERAL( ?y ) ) )
}
GROUP BY ?y
HAVING SAMETERM( ?y , SAMPLE( ?x ) )`,
      );
    });

    it('drops the type of a clique the position of one member already confines', () => {
      // ?a is a subject, so wherever the join binds the group it binds an IRI or a blank node: the type says
      // nothing the edge does not, once the edge holds, and the edge is all that is kept.
      expectStableTransform(
        `SELECT * WHERE {
          { SELECT ?a ?b WHERE { ?a :p ?b } }
          { SELECT ?c ?d WHERE { ?c :q ?d } }
          FILTER(sameTerm(?a, ?d) && (isIRI(?d) || isBLANK(?d)))
        }`,
        `SELECT ?a ?b ?c ?d WHERE {
  {
    SELECT ?a ?b WHERE {
      ?a <ex://p> ?b .
    }
  }
  {
    SELECT ?c ?d WHERE {
      ?c <ex://q> ?d .
    }
  }
  FILTER ( SAMETERM( ?d , ?a ) )
}`,
      );
    });

    it('gives the pattern of a GRAPH the type of the member it binds, keeping the edge above', () => {
      // The pattern is licensed for every variable but the name, so it takes the type of ?o; the edge reads
      // ?g and stays above, where it carries the type to the name.
      expectStableTransform(
        'SELECT * WHERE { GRAPH ?g { ?s :p ?o } FILTER(sameTerm(?g, ?o) && (isLITERAL(?o) || isBLANK(?o))) }',
        `SELECT ?g ?o ?s WHERE {
  GRAPH ?g {
    {
      ?s <ex://p> ?o .
      FILTER ( ( ISBLANK( ?o ) || ISLITERAL( ?o ) ) )
    }
  }
  FILTER ( SAMETERM( ?o , ?g ) )
}`,
      );
    });

    it('empties the UNION branch that cannot bind what a BIND copies into a clique', () => {
      // Below `BIND(?z AS ?t)` the edge `?t ≡ ?z` is `?z ≡ ?z`: that ?z is bound. The right branch never binds
      // it, so it has no row the condition keeps - in each of them ?z and ?t are unbound and `sameTerm`
      // errors - and it is emptied rather than left to contribute those rows.
      expectStableTransform(
        'SELECT * WHERE { { ?a :p ?z } UNION { ?b :q ?c } BIND(?z AS ?t) FILTER(sameTerm(?t, ?z)) }',
        `SELECT ?a ?b ?c ( ?z AS ?t ) ?z WHERE {
  {
    ?a <ex://p> ?z .
  }
  UNION {
    ?b <ex://q> ?c .
    FILTER ( FALSE )
  }
}`,
      );
    });

    it('keeps what a triple term construction needs of a component for its target to be bound', () => {
      // `<<( ?b :q ?a )>>` raises where ?b is no term a subject can be, and leaves ?t unbound there. So
      // `bound(?t)` - and `isTRIPLE(?t)` with it, a construction only ever yielding a triple term - is, below
      // the BIND, that ?b is an IRI or a blank node. ?a is in the object position, which admits any term, so
      // nothing is asked of it but being bound, which the pattern sees to.
      const expected = `SELECT ?a ?b ( <<( ?b <ex://q> ?a )>> AS ?t ) WHERE {
  ?a <ex://value> ?b .
  FILTER ( ( ISIRI( ?b ) || ISBLANK( ?b ) ) )
}`;
      expectStableTransform(
        'SELECT * WHERE { ?a :value ?b BIND(<<( ?b :q ?a )>> AS ?t) FILTER(bound(?t)) }',
        expected,
      );
      expectStableTransform(
        'SELECT * WHERE { ?a :value ?b BIND(<<( ?b :q ?a )>> AS ?t) FILTER(isTRIPLE(?t)) }',
        expected,
      );
    });

    it('leaves the input tree untouched', () => {
      const algebra = parseQuery(`${prefixes}SELECT * WHERE {
        { SELECT ?a ?b WHERE { ?a :p ?b } }
        { ?c :q ?d OPTIONAL { ?c :s ?e } }
        FILTER(sameTerm(?b, ?d) && sameTerm(?d, ?e) && (isLITERAL(?e) || isBLANK(?e)) && (!bound(?c) || isIRI(?c)))
      }`);
      const before = JSON.stringify(algebra);
      pushDownAssertions(createTransformationContext(AF), algebra);
      expect(JSON.stringify(algebra)).toEqual(before);
    });

    it('applying the transformation twice yields the same result as once', () => {
      // Every range is written in the one order, which reads back as the same range, and the types handed to the
      // readings of a group are read back into the one group - so the second run finds what the first left and
      // places it the same way. The cases above check that of their own queries; these are only checked here.
      expectIdempotent(`SELECT * WHERE {
        { ?a :p ?x OPTIONAL { ?a :r ?b } OPTIONAL { ?a :r2 ?d } }
        { ?c :q ?y OPTIONAL { ?c :s ?b } OPTIONAL { ?c :s2 ?d } }
        FILTER(sameTerm(?b, ?d) && (isLITERAL(?d) || isBLANK(?d)))
      }`);
      expectIdempotent(`SELECT * WHERE {
        { SELECT ?a WHERE { ?a :p ?b } }
        { SELECT ?z WHERE { ?y :q ?z } }
        FILTER(sameTerm(SUBJECT(?z), ?a) && (isIRI(?a) || isLITERAL(?a)))
      }`);
    });
  });

  describe('mapping functions', () => {
    const toIri = '<internal://mapping/to-iri>("ex://", "iri", "ex://s/", ?v)';

    it('drops the term type test of a certainly bound target the mapping function gives a term of that type', () => {
      expectStableTransform(
        `SELECT * WHERE { VALUES ?v { "v" } BIND(${toIri} AS ?x) FILTER(isIRI(?x) || isBLANK(?x)) }`,
        `SELECT ?v ( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://s/" , ?v ) AS ?x ) WHERE {
  VALUES ?v {
    "v"
  }
}`,
      );
    });

    it('keeps the test of being bound of a target over a variable that may be unbound', () => {
      expectStableTransform(
        `SELECT * WHERE { OPTIONAL { ?s :p ?v } BIND(${toIri} AS ?x) FILTER(isIRI(?x) || isBLANK(?x)) }`,
        `SELECT ?s ?v ?x WHERE {
  {
    OPTIONAL {
      ?s <ex://p> ?v .
    }
    BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://s/" , ?v ) AS ?x )
  }
  FILTER ( BOUND( ?x ) )
}`,
      );
    });

    it('writes a term into a part to-iri encodes as the text it inserts, and folds the IRI', () => {
      expectStableTransform(
        `SELECT * WHERE { ?s :p ?v BIND(${toIri} AS ?x) FILTER(sameTerm(?v, "a b")) }`,
        `SELECT ?s ( "a b" AS ?v ) ( <ex://s/a%20b> AS ?x ) WHERE {
  ?s <ex://p> "a b" .
}`,
      );
    });

    it('empties a template whose referenced value is asserted to give another IRI', () => {
      expectStableTransform(
        `SELECT * WHERE { ?s :p ?v BIND(${toIri} AS ?x) FILTER(sameTerm(?x, <ex://s/c>) && sameTerm(?v, "a b")) }`,
        `SELECT ?s ?v ?x WHERE {
  {
    ?s <ex://p> ?v .
    BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://s/" , ?v ) AS ?x )
  }
  FILTER ( FALSE )
}`,
      );
    });

    it('drops the condition of a template whose referenced value is asserted to give the IRI', () => {
      expectStableTransform(
        `SELECT * WHERE { ?s :p ?v BIND(${toIri} AS ?x) FILTER(sameTerm(?x, <ex://s/c>) && sameTerm(?v, "c")) }`,
        `SELECT ?s ( "c" AS ?v ) ( <ex://s/c> AS ?x ) WHERE {
  ?s <ex://p> "c" .
}`,
      );
    });

    it('reads the asserted IRI of a template as the string value of its reference, or empties the branch', () => {
      expectStableTransform(
        `SELECT * WHERE {
          { ?s :p ?v BIND(${toIri} AS ?x) }
          UNION { ?s :q ?v BIND(<internal://mapping/to-iri>("ex://", "iri", "ex://t/", ?v) AS ?x) }
          FILTER(sameTerm(?x, <ex://s/c>))
        }`,
        `SELECT ?s ?v ?x WHERE {
  {
    {
      ?s <ex://p> ?v .
      FILTER ( SAMETERM( STR( ?v ) , "c" ) )
    }
    BIND( <ex://s/c> AS ?x )
  }
  UNION {
    {
      ?s <ex://q> ?v .
      BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://t/" , ?v ) AS ?x )
    }
    FILTER ( FALSE )
  }
}`,
      );
    });
  });

  describe('groups of equal terms in the branches of a join', () => {
    it('shares the IRI of a template whose reference is a constant', () => {
      expectStableTransform(
        `SELECT * WHERE {
          { VALUES ?v { "1" } BIND(<internal://mapping/to-iri>("ex://", "iri", "ex://stops/", ?v) AS ?x) }
          { ?x :p ?o }
        }`,
        `SELECT ?o ?v ?x WHERE {
  {
    VALUES ?v {
      "1"
    }
    BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://stops/" , ?v ) AS ?x )
  }
  {
    <ex://stops/1> <ex://p> ?o .
    BIND( <ex://stops/1> AS ?x )
  }
}`,
      );
    });

    it('shares the constant that a copy is', () => {
      expectStableTransform(
        'SELECT * WHERE { { VALUES ?v { :c } BIND(?v AS ?x) } { ?x :p ?o } }',
        `SELECT ?o ?v ?x WHERE {
  {
    VALUES ?v {
      <ex://c>
    }
    BIND( ?v AS ?x )
  }
  {
    <ex://c> <ex://p> ?o .
    BIND( <ex://c> AS ?x )
  }
}`,
      );
    });
  });

  describe('regressions', () => {
    it('keeps the cast to a boolean of a neutral operand in a BIND', () => {
      expectStableTransform(
        `SELECT ?x WHERE {
          ?s :p ?v OPTIONAL { ?s :q ?y } BIND((sameTerm(?y, :y) && ?v) AS ?x) FILTER(sameTerm(?y, :y))
        }`,
        `SELECT ( ( TRUE && ?v ) AS ?x ) WHERE {
  ?s <ex://p> ?v .
  ?s <ex://q> <ex://y> .
  BIND( <ex://y> AS ?y )
}`,
      );
    });

    it('writes no variable into a part to-iri inserts as is', () => {
      expectStableTransform(
        `SELECT * WHERE {
          ?s :p ?o . ?q :r ?z
          BIND(<internal://mapping/to-iri>("b", "iri", SUBJECT(?o)) AS ?x)
          FILTER(sameTerm(SUBJECT(?o), ?q))
        }`,
        `SELECT ( <<( ?q ?o_p ?o_o )>> AS ?o ) ?q ?s ( <internal://mapping/to-iri> ( "b" , "iri" , SUBJECT( ?o ) ) AS ?x ) \
?z WHERE {
  ?s <ex://p> <<( ?q ?o_p ?o_o )>> .
  ?q <ex://r> ?z .
}`,
      );
    });

    it('renames a part to-iri encodes', () => {
      expectStableTransform(
        'SELECT * WHERE { ?a :p ?b BIND(<internal://mapping/to-iri>("b", "iri", ?b) AS ?x) FILTER(sameTerm(?a, ?b)) }',
        `SELECT ?a ( ?a AS ?b ) ( <internal://mapping/to-iri> ( "b" , "iri" , ?a ) AS ?x ) WHERE {
  ?a <ex://p> ?a .
}`,
      );
    });

    it('pushes a filter below one that asserts nothing the operation does not bind', () => {
      const query = `${prefixes}SELECT * WHERE { { ?x :p ?y { ?y :q ?z FILTER(sameTerm(?z, :c)) } } FILTER(bound(?x)) }`;
      const operation = parseQuery(query);
      const input = JSON.stringify(operation);
      expect(generateValidQuery(pushDownAssertions(createTransformationContext(AF), operation))).toBe(`SELECT ?x ?y ?z WHERE {
  ?x <ex://p> ?y .
  {
    ?y <ex://q> <ex://c> .
    BIND( <ex://c> AS ?z )
  }
}`);
      expect(JSON.stringify(operation)).toBe(input);
    });

    it('joins the union of a pattern per source that a BGP holds', () => {
      const bgp = AF.createBgp([
        <any> AF.createUnion([ patternFromXToY('ex://p'), patternFromXToY('ex://q') ]),
        patternFromXToY('ex://r'),
      ]);
      expect(generateValidQuery(AF.createProject(
        pushDownAssertions(createTransformationContext(AF), filterOnX(bgp, DF.namedNode('ex://c'))),
        [ DF.variable('y') ],
      ))).toBe(`SELECT ?y WHERE {
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  UNION {
    <ex://c> <ex://q> ?y .
    BIND( <ex://c> AS ?x )
  }
  {
    <ex://c> <ex://r> ?y .
    BIND( <ex://c> AS ?x )
  }
}`);
    });
  });

  describe('residuals over a union', () => {
    const condition = 'STR(?o) = "a"';
    // The condition is an assertion in the first branch, as that binds ?o to strings, and the other has no solutions
    const union = '{ { VALUES ?o { "a" "b" } ?s :p ?o } UNION { VALUES ?o { :b } ?s :q ?o } }';

    /**
     * Apply the pass to a group graph pattern.
     * @param where - The group graph pattern
     * @returns if the condition is still written as it is, and if something is found to have no solutions
     */
    function transformPattern(where: string): { keepsCondition: boolean; isEmptied: boolean } {
      const transformed = transform(`SELECT * WHERE { ${where} }`);
      return { keepsCondition: transformed.includes('( STR( ?o ) ='), isEmptied: transformed.includes('( FALSE )') };
    }

    it('go to the branches that decide them, and the others stay on top', () => {
      expectTransform(
        `SELECT * WHERE { ${union} FILTER(${condition} && STRLEN(?o) > ?s) }`,
        `SELECT ?o ?s WHERE {
  {
    {
      BIND( "a" AS ?o )
    }
    {
      ?s <ex://p> "a" .
      BIND( "a" AS ?o )
    }
  }
  UNION {
    {
      VALUES ?o {
        <ex://b>
      }
      FILTER ( FALSE )
    }
    {
      ?s <ex://q> ?o .
      FILTER ( FALSE )
    }
  }
  FILTER ( ( STRLEN( ?o ) > ?s ) )
}`,
      );
    });

    it('go to the branches that decide them, and stay on top too if another branch does not', () => {
      expectTransform(
        `SELECT * WHERE { { { ?s :p ?o } UNION { VALUES ?o { :b :c } } } FILTER(${condition}) }`,
        `SELECT ?o ?s WHERE {
  {
    ?s <ex://p> ?o .
  }
  UNION {
    VALUES ?o {
      <ex://b>
      <ex://c>
    }
    FILTER ( FALSE )
  }
  FILTER ( ( STR( ?o ) = "a" ) )
}`,
      );
    });

    it('go through what a filter on their variables swaps places with', () => {
      for (const where of [
        `{ SELECT DISTINCT ?s ?o WHERE { ${union} } ORDER BY ?s }`,
        `{ SELECT REDUCED ?s ?o WHERE { ${union} } }`,
        `{ SELECT ?o (COUNT(*) AS ?n) WHERE { ${union} } GROUP BY ?o }`,
        `${union} BIND(STRLEN(?s) AS ?n)`,
        `${union} ?s :r ?t`,
        `${union} OPTIONAL { ?s :r ?t }`,
        `${union} MINUS { ?s :r ?o }`,
        `${union} FILTER(?s != ?o)`,
        `${union} FILTER(sameTerm(?s, :c))`,
        `{ ${union} UNION { VALUES ?o { "a" } ?s :r ?o } }`,
      ]) {
        expect(transformPattern(`${where} FILTER(${condition})`)).toEqual({ keepsCondition: false, isEmptied: true });
      }
    });

    it('go to every operand of a join that binds their variables', () => {
      const values = '{ { VALUES ?o { "a" "c" } } UNION { VALUES ?o { :c } } }';
      expectTransform(
        `SELECT * WHERE { ${values} ${values} FILTER(${condition}) }`,
        `SELECT ?o WHERE {
  {
    BIND( "a" AS ?o )
  }
  UNION {
    VALUES ?o {
      <ex://c>
    }
    FILTER ( FALSE )
  }
  {
    BIND( "a" AS ?o )
  }
  UNION {
    VALUES ?o {
      <ex://c>
    }
    FILTER ( FALSE )
  }
}`,
      );
    });

    it('go below an assertion, whichever filter or join gives it', () => {
      for (const where of [
        `{ ${union} FILTER(${condition}) } FILTER(sameTerm(?s, :c))`,
        `{ ${union} FILTER(sameTerm(?s, :c)) } FILTER(${condition})`,
        `VALUES ?s { :c } { ${union} FILTER(${condition}) }`,
      ]) {
        expect(transformPattern(where)).toEqual({ keepsCondition: false, isEmptied: true });
      }
    });

    it('stay above what gives their variables other values', () => {
      for (const where of [
        `?s :r ?t { SELECT ?s WHERE { ${union} } }`,
        `{ SELECT ?s ?o WHERE { ${union} } LIMIT 1 }`,
        `{ SELECT (SAMPLE(?o) AS ?o) WHERE { ${union} } GROUP BY ?s }`,
        `?s :r ?t OPTIONAL ${union}`,
        `?s :r ?o MINUS ${union}`,
        '{ { ?s :p ?t } UNION { VALUES ?o { :b } } } { { ?s :p ?t } UNION { ?s :r ?o } }',
      ]) {
        expect(transformPattern(`${where} FILTER(${condition})`)).toEqual({ keepsCondition: true, isEmptied: false });
      }
      // Below the BIND, ?o is never bound
      expect(transformPattern('{ { ?s :p ?t } UNION { ?s :q ?t } } BIND(STRLEN(?t) AS ?o) FILTER(?o = 7)').isEmptied)
        .toBe(false);
    });

    it('stay on top if they only equate variables in a branch, or are above a SERVICE that a variable names', () => {
      expectTransform(
        'SELECT * WHERE { { { ?s :p ?o ; :q ?t } UNION { ?t :p ?o } } FILTER(?t = ?o) }',
        `SELECT ?o ?s ?t WHERE {
  {
    ?s <ex://p> ?o .
    ?s <ex://q> ?t .
  }
  UNION {
    ?t <ex://p> ?o .
  }
  FILTER ( ( ?t = ?o ) )
}`,
      );
      expect(transformPattern(`VALUES ?e { :e :f }
        { { SERVICE ?e { ?s :p ?t } VALUES ?o { :b } } UNION { ?s :p ?o } } FILTER(${condition})`))
        .toEqual({ keepsCondition: true, isEmptied: false });
    });

    it('stay on top if they may differ between evaluations, or read a variable of the solution of an EXISTS', () => {
      for (const where of [
        `${union} FILTER(sameTerm(?o, STR(RAND())))`,
        '?x :r ?w FILTER EXISTS { { { ?w :p ?v } UNION { ?s :q ?w } } FILTER(?w = 1) }',
      ]) {
        expect(transformPattern(where).isEmptied).toBe(false);
      }
    });

    it('keep the metadata of their filter, by which a join knows the one of an OPTIONAL', () => {
      const input = AF.createBgp([ AF.createPattern(DF.variable('s'), DF.namedNode('ex://p'), DF.variable('o')) ]);
      const expression = AF.createOperatorExpression('strlen', [ AF.createTermExpression(DF.variable('o')) ]);
      const filter = { ...AF.createFilter(input, expression), metadata: { isHoistedLeftJoinFilter: true }};
      expect(pushDownAssertions(createTransformationContext(AF), filter)).toEqual(filter);
      // An assertion from above may have made a join of that OPTIONAL
      const asserted = AF.createFilter(filter, AF.createOperatorExpression('isiri', [
        AF.createTermExpression(DF.variable('o')),
      ]));
      expect(JSON.stringify(pushDownAssertions(createTransformationContext(AF), asserted)))
        .not.toContain('isHoistedLeftJoinFilter');
    });
  });

  describe('semantic equivalence (evaluation)', () => {
    /** Comunica without the optimizations of mappings, which would rewrite the original query too. */
    let engine: QueryEngineBase;
    beforeAll(async() => {
      engine = await new QueryEngineFactoryBase(
        join(__dirname, '../../..'),
        require.resolve('@comunica/config-query-sparql/config/config-default.json'),
        actorInitQuery => new QueryEngineBase(actorInitQuery),
      ).create();
    }, 60_000);
    /**
     * An IRI, a blank node, a literal and a triple term in each of the places the term type tests tell
     * apart. A file of its own, the tests counting the rows of the default one being left as they were.
     */
    const termTypeData = join(__dirname, 'statics/termTypePushdown.ttl');

    /** The store of each data file, parsed once, so that a blank node keeps its label. */
    const stores = new Map<string, RdfStore>();
    function storeOf(source: string): RdfStore {
      let store = stores.get(source);
      if (store === undefined) {
        store = RdfStore.createDefault(true);
        for (const quad of new Parser().parse(readFileSync(source, 'utf8'))) {
          store.addQuad(quad);
        }
        stores.set(source, store);
      }
      return store;
    }

    const defaultData = join(__dirname, 'statics/assertionPushdown.ttl');

    async function bindings(query: string, source = defaultData): Promise<string[]> {
      const rows = await (await engine.queryBindings(query, { sources: [ storeOf(source) ]})).toArray();
      // Sorted, but duplicates kept: the multiplicity of every row is part of the answer.
      return rows
        .map(row => [ ...row ].map(([ key, value ]) => `${key.value}=${termToString(value)}`).sort().join('|'))
        .sort();
    }

    async function assertEquivalent(
      query: string,
      expectedRows: number,
      source?: string,
    ): Promise<void> {
      const original = await bindings(prefixes + query, source);
      const transformed = await bindings(transform(query), source);
      expect(transformed).toEqual(original);
      expect(original).toHaveLength(expectedRows);
    }

    it('still yields one solution when the VALUES collapses to the empty BGP', async() => {
      await assertEquivalent(`SELECT * WHERE {
        VALUES (?x) { (:a) (:b) }
        FILTER(sameTerm(?x, :a))
      }`, 1);
    });

    it('gives the same solutions for a condition in the branches of a union', async() => {
      const union = '{ { ?x :p ?y } UNION { ?x :q ?y } UNION { ?x :r ?z } }';
      for (const [ where, count ] of <const> [
        [ `${union} FILTER(STRLEN(STR(?y)) > 0)`, 2 ],
        [ `${union} FILTER(!BOUND(?y))`, 1 ],
        [ `${union} FILTER(COALESCE(?y, ?x) = ?x)`, 1 ],
        [ `${union} OPTIONAL { ?x :step ?y } FILTER(STRLEN(STR(?y)) > 0)`, 4 ],
        [ `${union} ?x :step ?y FILTER(COALESCE(STR(?z), "") != STR(?y))`, 2 ],
        [ `{ SELECT DISTINCT ?x ?y WHERE { ${union} } } FILTER(?x != ?y || !BOUND(?y))`, 3 ],
      ]) {
        await assertEquivalent(`SELECT * WHERE { ${where} }`, count);
      }
    });

    it('matches a condition in an EXISTS against the solution it is evaluated for', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?x :p ?y
        FILTER EXISTS { ?z :q ?w FILTER(sameTerm(?w, ?y)) }
      }`, 1);
    });

    it('rejects a solution that matches no row of the pattern of an EXISTS', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?x :r ?y
        FILTER EXISTS { ?z :q ?w FILTER(sameTerm(?w, ?y)) }
      }`, 0);
    });

    it('writes no term for a variable of the pattern of an EXISTS the solution binds too', async() => {
      // The engine leaves out a BIND of ?w, so `BIND(:shared AS ?w)` would stop comparing it to the ?w of the solution.
      await assertEquivalent(`SELECT * WHERE {
        ?x :r ?w
        FILTER EXISTS { ?z :q ?w FILTER(sameTerm(?w, :shared)) }
      }`, 0);
    });

    it('reads a BIND in an EXISTS over a variable of the solution with its range', async() => {
      // `COALESCE(?y, "x")` gives the IRI ?y holds, which a literal range would rule out as a subject.
      await assertEquivalent(`SELECT * WHERE {
        ?x :step ?y
        FILTER EXISTS { ?z :onwards ?w BIND(COALESCE(?y, "x") AS ?t) FILTER(sameTerm(?t, ?z)) }
      }`, 4);
    });

    it('keeps a condition on a variable a sub-SELECT in an EXISTS does not project above it', async() => {
      // The ?y of the sub-SELECT is its own, and the condition reads the one of the solution, which the OPTIONAL leaves
      // unbound for :a.
      await assertEquivalent(`SELECT * WHERE {
        ?x :p ?o OPTIONAL { ?x :q ?y }
        FILTER EXISTS { { SELECT ?a WHERE { ?a :r ?y } } FILTER(!bound(?y)) }
      }`, 1);
      await assertEquivalent(`SELECT * WHERE {
        ?x :p ?o OPTIONAL { ?x :q ?y }
        FILTER EXISTS { { SELECT ?a WHERE { ?a :r ?y } } FILTER(sameTerm(?y, :rd)) }
      }`, 0);
    });

    it('keeps a condition on a BIND in an EXISTS of a variable the solution binds above it', async() => {
      // SPARQL 1.2 leaves that BIND undefined, and the engine leaves it out, so ?y keeps the value of the solution.
      await assertEquivalent(`SELECT * WHERE {
        ?x :p ?y
        FILTER EXISTS { ?z :q ?w BIND(?z AS ?y) FILTER(sameTerm(?y, :b)) }
      }`, 0);
      await assertEquivalent(`SELECT * WHERE {
        ?x :p ?y
        FILTER EXISTS { ?z :q ?w BIND(?z AS ?y) FILTER(sameTerm(?y, :shared)) }
      }`, 1);
      await assertEquivalent(`SELECT * WHERE {
        ?y :p ?o
        FILTER EXISTS { ?z :q ?w BIND("l" AS ?y) FILTER(isIRI(?y)) }
      }`, 1);
      // So does a copy of it
      await assertEquivalent(`SELECT * WHERE {
        ?y :p ?o
        FILTER EXISTS { ?z :q ?w BIND("l" AS ?y) BIND(?y AS ?t) FILTER(STR(?t) = STR(:a)) }
      }`, 1);
    });

    it('reads a VALUES in an EXISTS for a solution that binds a variable to no term', async() => {
      await assertEquivalent(`SELECT * WHERE {
        { ?x :p ?o } { ?s ?q ?y FILTER(isLiteral(?y)) } { ?y :p ?w }
        FILTER EXISTS { { VALUES ?v { :a } } ?v :p ?z }
      }`, 0);
    });

    it('matches a condition in a nested EXISTS against the outermost solution', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?x :p ?y
        FILTER EXISTS { ?z :q ?w FILTER EXISTS { ?a :q ?b FILTER(sameTerm(?b, ?y)) } }
      }`, 1);
    });

    it('matches a condition in an EXISTS of an OPTIONAL against both of its sides', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?x :p ?y
        OPTIONAL { ?x :r ?v FILTER EXISTS { ?z :q ?w FILTER(sameTerm(?w, ?y)) } }
      }`, 1);
    });

    it('keeps one solution per row of a VALUES the assertion strips every column from', async() => {
      // The empty BGP is one empty solution mapping, so it may only replace a *single* remaining row.
      await assertEquivalent(`SELECT * WHERE {
        VALUES (?x) { (:a) (:a) (:b) }
        FILTER(sameTerm(?x, :a))
      }`, 2);
    });

    it('keeps the multiplicities a UNION produces', async() => {
      await assertEquivalent(`SELECT * WHERE {
        { { ?x :p ?y } UNION { ?x :p ?y } }
        FILTER(sameTerm(?x, :a))
      }`, 2);
    });

    it('does not match a zero-length path from a term the graph lacks', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?x :step? ?y
        FILTER(sameTerm(?x, :absent))
      }`, 0);
    });

    it('keeps the per-pair witness count of a property path', async() => {
      await assertEquivalent(`SELECT ?x ?y WHERE {
        ?x :step/:onwards ?y
        FILTER(sameTerm(?x, :a))
      }`, 2);
    });

    it('matches the ground triple term it substituted into the object position', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?t
        FILTER(sameTerm(?t, <<( :a :p :shared )>>))
      }`, 1);
    });

    it('keeps a MINUS whose right hand side shares only the object variable', async() => {
      // The trap: a strong prune empties the right hand side by (FBndII), `A ∖ Empty ≡ A` deletes the
      // MINUS, and the query returns everything where the answer is nothing.
      await assertEquivalent(`SELECT * WHERE {
        ?x :p ?y
        MINUS { ?z :q ?y }
        FILTER(sameTerm(?x, :a))
      }`, 0);
    });

    it('still removes the row when the right hand side of a MINUS is pruned strongly', async() => {
      // The other side of the previous test: here the right hand side binds the asserted variable
      // certainly, so the weak form promotes and the prune *is* strong. It has to keep `:b :q :shared`,
      // which is what removes the only answer - pruning one term too many would yield a row.
      await assertEquivalent(`SELECT * WHERE {
        ?x :p ?y
        MINUS { ?z :q ?y }
        FILTER(sameTerm(?y, :shared))
      }`, 0);
    });

    it('keeps the UNDEF row of a VALUES on the right of a MINUS', async() => {
      // The UNDEF row is what excludes the only answer: dropping it - as a strong prune would - turns
      // the empty answer into one row.
      await assertEquivalent(`SELECT * WHERE {
        ?x :p ?y
        MINUS { VALUES (?x ?y) { (:d :shared) (UNDEF :shared) } }
        FILTER(sameTerm(?x, :a))
      }`, 0);
    });

    it('keeps the join rows whose operand never bound the asserted variable', async() => {
      // The trap the demotion has to avoid: the right branch of the union does not bind ?x, so a
      // *strong* push into the union would empty it by (FBndII) and lose the row it contributes. The
      // weak form keeps it, because an unbound ?x satisfies it.
      await assertEquivalent(`SELECT * WHERE {
        { { ?x :p ?y } UNION { ?z :q ?w } }
        { SELECT ?x ?d WHERE { ?x :r ?d } }
        FILTER(sameTerm(?x, :a))
      }`, 2);
    });

    it('keeps the OPTIONAL rows whose left hand side never bound the asserted variable', async() => {
      // The same trap on the left of a left join, where the row survives by being completed from the
      // right hand side instead.
      await assertEquivalent(`SELECT * WHERE {
        { { ?x :p ?y } UNION { ?z :q ?w } }
        OPTIONAL { ?x :r ?d }
        FILTER(sameTerm(?x, :a))
      }`, 2);
    });

    it('keeps the union branch an `!bound` leaves alone while emptying the other', async() => {
      // The left branch binds ?y certainly and becomes empty; the right one cannot bind it at all and
      // is untouched. Getting either direction of that backwards changes the answer.
      await assertEquivalent(`SELECT * WHERE {
        { { ?x :p ?y } UNION { ?a :r ?d } }
        FILTER(!bound(?y))
      }`, 1);
    });

    it('keeps the UNDEF rows when `!bound` takes the column out of a VALUES', async() => {
      await assertEquivalent(`SELECT * WHERE {
        VALUES (?x ?y) { (:a 1) (UNDEF 2) }
        FILTER(!bound(?x))
      }`, 1);
    });

    it('does not match a literal with another lexical form (sameTerm, not =)', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?s :value ?o
        FILTER(sameTerm(?o, "01"^^xsd:integer))
      }`, 0);
      // The very same query under `=` does match, which is why this pass may never generalise to `=`.
      await expect(bindings(`${prefixes}SELECT * WHERE {
        ?s :value ?o
        FILTER(?o = "01"^^xsd:integer)
      }`)).resolves.toHaveLength(1);
    });

    it('keeps the row an equality against a literal matches', async() => {
      // The regression the IRI case has to stay clear of: reading this `=` as an assertion would
      // substitute "01"^^xsd:integer into the pattern and lose the row holding "1"^^xsd:integer.
      await assertEquivalent(`SELECT * WHERE {
        ?s :value ?o
        FILTER(?o = "01"^^xsd:integer)
      }`, 1);
    });

    it('matches what an equality against an IRI matched', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?x :p ?y
        FILTER(?x = :a)
      }`, 1);
    });

    it('keeps an OPTIONAL turned into a join equivalent', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?x :step ?m
        OPTIONAL { ?m :onwards ?y }
        FILTER(sameTerm(?y, :end))
      }`, 2);
    });

    it('keeps the OPTIONAL rows a `bound` turns into a join', async() => {
      // Only the subjects `:r` reaches survive, and they survive exactly once.
      await assertEquivalent(`SELECT * WHERE {
        ?s ?p2 ?o
        OPTIONAL { ?s :r ?d }
        FILTER(bound(?d))
      }`, 6);
    });

    it('keeps the join rows whose operand never bound the variable `bound` asserts', async() => {
      // The trap the missing weak form of `bound(?x)` avoids: the right operand leaves ?x unbound, and
      // the merged mapping still binds it from the left one. Pruning that operand would lose the row.
      await assertEquivalent(`SELECT * WHERE {
        { ?s :p ?y OPTIONAL { ?s :r ?x } }
        { SELECT ?z ?w ?x WHERE { ?z :q ?w OPTIONAL { ?z :r ?x } } }
        FILTER(bound(?x))
      }`, 1);
    });

    it('keeps the union branch a `bound` leaves alone while emptying the other', async() => {
      await assertEquivalent(`SELECT * WHERE {
        { { ?s :p ?y } UNION { ?z :r ?x } }
        FILTER(bound(?x))
      }`, 1);
    });

    it('keeps exactly the rows whose two variables are the same term', async() => {
      // `:loop` is its own object twice and `:other` once, so a rewrite that changed multiplicities -
      // or that matched the pairs `:loop :self :other` too - would show here.
      await assertEquivalent(`SELECT * WHERE {
        ?s ?p ?o
        FILTER(sameTerm(?s, ?o))
      }`, 3);
    });

    it('keeps the multiplicities a UNION produces over a unification', async() => {
      await assertEquivalent(`SELECT * WHERE {
        { { ?s :self ?o } UNION { ?s :self ?o } }
        FILTER(sameTerm(?s, ?o))
      }`, 4);
    });

    it('keeps the MINUS a unification must not be pushed into', async() => {
      // The trap the missing weak form of a clique avoids: pruning the right hand side by `?s ≡ ?o` -
      // which it has no term for - would stop it removing the `:loop` row, and yield two rows here.
      await assertEquivalent(`SELECT * WHERE {
        ?s :self ?o
        MINUS { ?o :twice ?x }
        FILTER(sameTerm(?s, ?o))
      }`, 1);
    });

    it('keeps the per-pair witness count of a path whose two ends are unified', async() => {
      // `:cyc` reaches itself through two intermediate witnesses, so the pair has multiplicity two.
      await assertEquivalent(`SELECT ?x ?y WHERE {
        ?x :step/:onwards ?y
        FILTER(sameTerm(?x, ?y))
      }`, 2);
    });

    it('keeps the rows an OPTIONAL turned into a join by a unification selects', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?s :self ?o
        OPTIONAL { ?o :twice ?x }
        FILTER(sameTerm(?x, ?o))
      }`, 1);
    });

    it('keeps the rows a clique split over a join selects', async() => {
      await assertEquivalent(`SELECT * WHERE {
        { SELECT ?w ?x WHERE { ?w :self ?x } }
        { SELECT ?y ?z WHERE { ?y :twice ?z } }
        FILTER(sameTerm(?w, ?x) && sameTerm(?x, ?y) && sameTerm(?y, ?z))
      }`, 1);
    });

    it('keeps the VALUES rows whose two columns agree', async() => {
      await assertEquivalent(`SELECT * WHERE {
        VALUES (?s ?o) { (:a :a) (:a :b) (UNDEF :c) (:d :d) }
        FILTER(sameTerm(?s, ?o))
      }`, 2);
    });

    it('keeps the rows a unification transferred through a BIND selects', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?z :self ?y
        BIND(?z AS ?t)
        FILTER(sameTerm(?t, ?y))
      }`, 2);
    });

    it('keeps the rows a constant BIND pinning a unification selects', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?y :self ?w
        BIND(:loop AS ?t)
        FILTER(sameTerm(?t, ?y))
      }`, 2);
    });

    it('keeps the rows a term meeting a unification selects', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?s :self ?o
        FILTER(sameTerm(?s, ?o) && sameTerm(?o, :loop))
      }`, 1);
    });

    it('keeps the rows a `bound` completing a weak assertion selects', async() => {
      // The two conjuncts come to `sameTerm(?y, :end)`, which the OPTIONAL then becomes a join for.
      await assertEquivalent(`SELECT * WHERE {
        ?s :step ?m
        OPTIONAL { ?m :onwards ?y }
        FILTER(bound(?y) && (!bound(?y) || sameTerm(?y, :end)))
      }`, 2);
    });

    it('keeps the rows the subject of a triple term agrees with its own subject on', async() => {
      // The target of this whole feature: `:a` and `:c` say a triple term whose subject is themselves,
      // `:b` says one whose subject is someone else, and `:d` says something that is not a triple term
      // at all - where the accessor errors, and the FILTER discards the row rather than the query
      // failing.
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        FILTER(sameTerm(subject(?o), ?s))
      }`, 2);
    });

    it('returns nothing rather than erroring where the variable is no triple term', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        FILTER(sameTerm(subject(?o), :notATripleTerm))
      }`, 0);
    });

    it('keeps the rows a shape selects, the parts of it decided one at a time', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        FILTER(sameTerm(predicate(?o), :p) && sameTerm(object(?o), :shared))
      }`, 1);
    });

    it('keeps the rows a triple term construction selects', async() => {
      // Read as one conjunct per position, which is not how it was written - and equivalent to it as a
      // conjunct of a FILTER, where `false` and an error both discard the row.
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        FILTER(sameTerm(?o, TRIPLE(?s, :p, :shared)))
      }`, 1);
    });

    it('keeps the rows a bare shape selects', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        FILTER(isTRIPLE(?o))
      }`, 3);
    });

    it('keeps the rows a shape pushed weakly into a join operand selects', async() => {
      // `?o` is bound by one operand only, so the other takes the *weak* form - and the rows it leaves
      // `?o` unbound in have to survive that.
      await assertEquivalent(`SELECT * WHERE {
        { ?s :says ?o } UNION { ?s :p ?y }
        ?s :says ?any
        FILTER(!bound(?o) || isTRIPLE(?o))
      }`, 4);
    });

    it('keeps the rows a shape over a VALUES with an UNDEF column selects', async() => {
      // The UNDEF row leaves `?s` to the pattern, so it contributes every triple term whose subject is
      // the subject that says it; `:d` says something that is no triple term, and drops.
      await assertEquivalent(`SELECT * WHERE {
        VALUES (?s ?x) { (:a :one) (UNDEF :two) (:d :three) }
        ?s :says ?o
        FILTER(sameTerm(subject(?o), ?s))
      }`, 3);
    });

    it('keeps the rows a shape on the right hand side of a MINUS removes', async() => {
      // The RHS takes the weak form, which is what keeps it from removing the rows the LHS binds `?o`
      // in and the RHS does not.
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        MINUS { ?z :says ?o FILTER(sameTerm(?z, :a)) }
        FILTER(isTRIPLE(?o))
      }`, 2);
    });

    it('keeps the rows a kind of term selects', async() => {
      // `:a :value "1"^^xsd:integer` is the only literal object in the fixture.
      await assertEquivalent(`SELECT * WHERE {
        ?s ?p ?o
        FILTER(isLITERAL(?o))
      }`, 1);
    });

    it('keeps the rows a kind of term over a position of a triple term selects', async() => {
      // Every triple term in the fixture has an IRI subject, and `:d` says something that is no triple
      // term at all - where the accessor errors and the row drops.
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        FILTER(isIRI(subject(?o)))
      }`, 3);
    });

    it('returns nothing for a kind of term no position can hold', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        FILTER(isLITERAL(subject(?o)))
      }`, 0);
    });

    it('keeps the rows a weak kind of term leaves under an OPTIONAL', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?any
        OPTIONAL { ?s :value ?o }
        FILTER(!bound(?o) || isLITERAL(?o))
      }`, 4);
    });

    it('keeps the rows a MINUS removes through a variable Θ holds only weakly', async() => {
      // `:a :value "1"` is an RHS solution binding `?o` to a literal, and the LHS leaves `?o` unbound -
      // compatible, sharing `?s`, so it removes the row. An RHS pruned by the weak `isIRI(?o)` would not
      // have, and the row would come back.
      await assertEquivalent(`SELECT * WHERE {
        ?s :p ?y
        OPTIONAL { ?s :nosuch ?o }
        MINUS { ?s :value ?o }
        FILTER(!bound(?o) || isIRI(?o))
      }`, 0);
      // The same over a subject that has more to say, so the answer is not empty for want of anything to
      // remove: `:a` goes, the other three stay.
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?y
        OPTIONAL { ?s :nosuch ?o }
        MINUS { ?s :value ?o }
        FILTER(!bound(?o) || isIRI(?o))
      }`, 3);
    });

    it('keeps the rows an `isTRIPLE` selected once the pass has dropped it', async() => {
      // The half that matters: dropping a conjunct is only sound where something else enforces it. `:d`
      // says a term that is not a triple one, and it has to be gone from the answer even though the
      // rewritten plan no longer mentions `isTRIPLE` - the accessor errors on it, and the FILTER drops
      // the row.
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        FILTER(isTRIPLE(?o) && sameTerm(subject(?o), :a))
      }`, 2);
    });

    it('keeps the rows a chain of accessors selects', async() => {
      // `:e` nests a triple term inside one, `:f` holds an IRI there - so reading two levels down errors
      // on `:f` and the row drops, which is the answer the rewritten plan has to reproduce.
      await assertEquivalent(`SELECT * WHERE {
        ?s :nests ?o
        FILTER(sameTerm(subject(object(?o)), :b))
      }`, 1);
    });

    it('keeps the rows a construction holding a construction selects', async() => {
      // `:e` nests a triple term where `:f` holds an IRI, so reading the inner positions errors on `:f`
      // and the row drops - which the plan the two levels materialise into has to reproduce. `?t` is
      // bound by a pattern of its own, so the inner subject is a position the join has to agree on.
      await assertEquivalent(`SELECT * WHERE {
        ?s :nests ?o .
        ?t :says ?any
        FILTER(sameTerm(?o, TRIPLE(:a, :p, <<( ?t :q :c )>>)))
      }`, 1);
    });

    it('returns nothing for a construction over components nothing binds', async() => {
      // The trap the emptiness rule catches: `?a`, `?b` and `?c` occur in the condition alone, so the
      // original errors on every row - and a rewrite that wrote them into the pattern would *bind* them,
      // answering rows where there are none and putting three variables into scope besides. (FBndII)
      // empties the plan instead, off a member that can never bind.
      await assertEquivalent(`SELECT * WHERE {
        ?s :nests ?o
        FILTER(sameTerm(?o, TRIPLE(:a, :p, <<( ?a ?b ?c )>>)))
      }`, 0);
    });

    it('keeps the rows an `=` over a chain selects', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?s :nests ?o
        FILTER(subject(object(?o)) = :b)
      }`, 1);
    });

    it('keeps the rows `sameTerm(a, a)` over an accessor selects', async() => {
      // Both rows hold a triple term, so both survive - the assertion is about `?o`, not about the
      // subject it reads.
      await assertEquivalent(`SELECT * WHERE {
        ?s :nests ?o
        FILTER(sameTerm(subject(?o), subject(?o)))
      }`, 2);
    });

    it('keeps the rows two operands materialising the same shape join on', async() => {
      // Both operands of the join are licensed for the shape, so both write it out - and after that they
      // join on the variables coined for its positions as well as on `?o`. That is only sound because
      // both sites coined the same names for the same positions, which is what the shared namer is for;
      // two independently named sites would join on nothing and multiply the rows out.
      await assertEquivalent(`SELECT * WHERE {
        { { ?t :holds ?o } UNION { ?t :mirrors ?o } }
        ?s :holds ?o
        FILTER(sameTerm(subject(?o), :a))
      }`, 2);
    });

    it('keeps the rows a kind of term selects over a materialised position', async() => {
      // The shape reaches the pattern and the kind of term stays a condition over it, read through the
      // variable the re-binding gave back rather than through the one coined for the position.
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        FILTER(sameTerm(subject(?o), :a) && isIRI(object(?o)))
      }`, 2);
    });

    it('keeps the rows a shape over a VALUES of ground triple terms selects', async() => {
      // A row holds the whole value, so it decides the shape by itself: the first row is the only one
      // whose triple term has the row's own `?s` as its subject, and the third holds no triple term at
      // all - where the accessor would have errored, and the pruning drops the row instead.
      await assertEquivalent(`SELECT * WHERE {
        VALUES (?o ?s) { (<<( :a :p :shared )>> :a) (<<( :a :q :other )>> :b) (:notATripleTerm :a) }
        FILTER(sameTerm(subject(?o), ?s))
      }`, 1);
    });

    it('rebuilds the VALUES column a shape lets it drop', async() => {
      // The three columns holding the positions stay, `?o` goes, and the re-binding writes it again out
      // of them - so the answer still binds it, to the value the row it came from held.
      await assertEquivalent(`SELECT * WHERE {
        VALUES (?o ?s ?q ?v) { (<<( :a :p :shared )>> :a :p :shared) (<<( :a :p :shared )>> :a :p :other) }
        FILTER(sameTerm(?o, TRIPLE(?s, ?q, ?v)))
      }`, 1);
    });

    it('keeps the rows a join operand selects off what reading one reading entails', async() => {
      // One operand binds `?s`, the other `?o`, so neither may take the edge - and the one binding `?o`
      // still takes `isTRIPLE(?o)` out of it (S6), which drops `:d` before the join rather than after.
      // The answer is what the edge selects either way, which is the half that has to hold.
      await assertEquivalent(`SELECT * WHERE {
        { SELECT ?s ?y WHERE { ?s :p ?y } }
        { SELECT ?o WHERE { ?t :says ?o } }
        FILTER(sameTerm(subject(?o), ?s))
      }`, 2);
    });

    it('keeps the rows the weak form selects once the left hand side has settled it', async() => {
      // The right hand side of the OPTIONAL has no `?y` to bind, so the condition is discharged by the
      // left and the rewritten plan states it nowhere: both rows have to survive that - the one binding
      // `?y` to `:shared`, and the one leaving it unbound.
      await assertEquivalent(`SELECT * WHERE {
        { { ?s :p ?y } UNION { ?s :r ?d } }
        OPTIONAL { ?s :q ?w }
        FILTER(!bound(?y) || sameTerm(?y, :shared))
      }`, 2);
    });

    it('keeps the rows a shape transferred onto a construction selects', async() => {
      // The construction is what carries the value, so the assertion about its subject is an assertion
      // about `?s` below the BIND - and the answer has to be the one the condition selected up here.
      await assertEquivalent(`SELECT * WHERE {
        ?s :p ?y
        BIND(<<( ?s :p ?y )>> AS ?t)
        FILTER(sameTerm(subject(?t), :a))
      }`, 1);
    });

    it('returns nothing for a triple term built into a position no triple term has one in', async() => {
      // The engine's half of the rule the transfer reads off the ranges: the construction raises, so
      // `?t` is never bound and the condition never holds. The rewritten plan says so structurally,
      // and both answers are empty.
      await assertEquivalent(`SELECT * WHERE {
        ?s :p ?y
        BIND(TRIPLE(TRIPLE(?s, :p, ?y), :p, ?y) AS ?t)
        FILTER(isTRIPLE(?t))
      }`, 0);
    });

    it('keeps the rows a shape transferred onto an accessor selects', async() => {
      // `:d` says something that is no triple term, so the BIND leaves `?x` unbound there and the row
      // drops - which the rewritten plan reproduces through the pattern the shape reached instead.
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        BIND(subject(?o) AS ?x)
        FILTER(sameTerm(?x, ?s))
      }`, 2);
    });

    it('keeps the rows `bound` over a renaming BIND selects', async() => {
      // The wrong answer a dropped B⟨?x⟩ gives: the rows where the OPTIONAL missed leave `?z` and with it
      // `?x` unbound, and `bound(?x)` is exactly what rules them out. Only `:a` has a `:p` to find.
      await assertEquivalent(`SELECT * WHERE {
        ?s :says ?o
        OPTIONAL { ?s :p ?y }
        BIND(?y AS ?x)
        FILTER(bound(?x))
      }`, 1);
    });

    it('keeps the rows an OPTIONAL collapsed by a shape selects', async() => {
      await assertEquivalent(`SELECT * WHERE {
        ?s :p ?y
        OPTIONAL { ?s :says ?o }
        FILTER(isTRIPLE(?o))
      }`, 1);
    });

    it('drops the UNION rows that leave unbound what a BIND copies into a clique', async() => {
      // `:b :q :shared` comes from the branch binding no ?z, so ?t is unbound beside it and `sameTerm(?t, ?z)`
      // errors: that row is the one a rewrite dropping the condition would add to the answer.
      await assertEquivalent(`SELECT * WHERE {
        { ?a :p ?z } UNION { ?b :q ?c }
        BIND(?z AS ?t)
        FILTER(sameTerm(?t, ?z))
      }`, 1);
    });

    it('keeps only the rows a triple term construction yields a value for', async() => {
      // `:lit` and `:triple` hold no term a subject can be, so the construction raises on them and leaves ?t
      // unbound: they are the rows a rewrite dropping `bound(?t)` - or `isTRIPLE(?t)` - would add. `:iri`
      // and `:blank` stay.
      await assertEquivalent(`SELECT * WHERE {
        ?a :value ?b
        BIND(<<( ?b :q ?a )>> AS ?t)
        FILTER(bound(?t))
      }`, 2, termTypeData);
      await assertEquivalent(`SELECT * WHERE {
        ?a :value ?b
        BIND(<<( ?b :q ?a )>> AS ?t)
        FILTER(isTRIPLE(?t))
      }`, 2, termTypeData);
    });

    it('keeps the rows a clique split over a join with a disjunctive type selects', async() => {
      // Both operands hold `:o`, so the edge alone would keep the row pairing them, and the type drops it;
      // `"other"` is a literal only `:copy` holds, which the types pushed into the operands alone would keep
      // and the edge left above drops. The rows of the blank node and of `"l"` stay.
      await assertEquivalent(`SELECT * WHERE {
        { SELECT ?a ?b WHERE { ?a :value ?b } }
        { SELECT ?c ?d WHERE { ?c :copy ?d } }
        FILTER(sameTerm(?b, ?d) && (isLITERAL(?d) || isBLANK(?d)))
      }`, 2, termTypeData);
    });

    it('keeps the rows the weak form of a disjunction leaves under an OPTIONAL', async() => {
      // `:none` has no `:value`, so it survives with ?o unbound: the row the strong form would lose. `:lit` and
      // `:triple` have one of another type and go entirely: the rows that would come back with ?o unbound if
      // the condition were pushed into the OPTIONAL. `:iri` and `:blank` stay.
      await assertEquivalent(`SELECT * WHERE {
        ?s :kind ?k
        OPTIONAL { ?s :value ?o }
        FILTER(!bound(?o) || isIRI(?o) || isBLANK(?o))
      }`, 3, termTypeData);
    });

    it('keeps the rows of the UNION branch a disjunction does not empty', async() => {
      // The right branch binds ?o as a subject in each of its five rows, and the condition drops every one of
      // them - which the rewrite does by emptying the branch, where one sending the condition into the left
      // branch alone would keep all five. The left branch keeps the literal and the triple term.
      await assertEquivalent(`SELECT * WHERE {
        { ?s :value ?o } UNION { ?o :kind ?k }
        FILTER(isLITERAL(?o) || isTRIPLE(?o))
      }`, 2, termTypeData);
    });

    it('keeps the rows a MINUS removes through a clique with a disjunctive type', async() => {
      // `:b1` blocks `"l"` and binds no ?b, so it removes the row holding `"l"`: a right hand side told the type
      // of ?b strongly - or told the edge - would drop `:b1` and bring that row back. `:b2` binds ?b to an IRI,
      // which no row the condition keeps has, so pruning it removes nothing: the row of the blank node stays.
      await assertEquivalent(`SELECT * WHERE {
        ?s :value ?a . ?c :copy ?b
        MINUS { ?t :blocks ?a OPTIONAL { ?t :with ?b } }
        FILTER(sameTerm(?a, ?b) && (isLITERAL(?b) || isBLANK(?b)))
      }`, 1, termTypeData);
    });
  });
  describe('join keys that an operand binds to a term', () => {
    it('asserts the term on the other operands of the join', () => {
      expectStableTransform(
        'SELECT * WHERE { { ?x :p ?o } { BIND(:c AS ?x) } }',
        `SELECT ?o ?x WHERE {
  {
    <ex://c> <ex://p> ?o .
    BIND( <ex://c> AS ?x )
  }
  {
    BIND( <ex://c> AS ?x )
  }
}`,
      );
    });

    it('asserts the term that every union branch binds the key to', () => {
      expectStableTransform(
        'SELECT * WHERE { { { BIND(:c AS ?x) } UNION { BIND(:c AS ?x) ?s :p ?o } } { ?x :q ?y } }',
        `SELECT ?o ?s ?x ?y WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  UNION {
    {
      BIND( <ex://c> AS ?x )
    }
    ?s <ex://p> ?o .
  }
  {
    <ex://c> <ex://q> ?y .
    BIND( <ex://c> AS ?x )
  }
}`,
      );
    });

    it('asserts the term that a filter of an operand asserts', () => {
      expectStableTransform(
        `SELECT * WHERE {
          { { ?x :p ?o FILTER(sameTerm(?x, :c)) } UNION { BIND(:c AS ?x) } }
          { ?x :q ?y FILTER(sameTerm(?x, :c)) }
          { ?x :r ?z }
        }`,
        `SELECT ?o ?x ?y ?z WHERE {
  {
    <ex://c> <ex://p> ?o .
    BIND( <ex://c> AS ?x )
  }
  UNION {
    BIND( <ex://c> AS ?x )
  }
  {
    <ex://c> <ex://q> ?y .
    BIND( <ex://c> AS ?x )
  }
  {
    <ex://c> <ex://r> ?z .
    BIND( <ex://c> AS ?x )
  }
}`,
      );
    });

    it('asserts the term on an operand that binds the key with a template, as a condition on its reference', () => {
      expectStableTransform(
        `SELECT * WHERE {
          { VALUES ?v { "1" 1 "2" } BIND(<internal://mapping/to-iri>("ex://", "iri", "ex://s/", ?v) AS ?x) }
          { BIND(<ex://s/1> AS ?x) }
        }`,
        `SELECT ?v ?x WHERE {
  {
    {
      VALUES ?v {
        "1"
        "1"^^<http://www.w3.org/2001/XMLSchema#integer>
        "2"
      }
      FILTER ( SAMETERM( STR( ?v ) , "1" ) )
    }
    BIND( <ex://s/1> AS ?x )
  }
  {
    BIND( <ex://s/1> AS ?x )
  }
}`,
      );
      // Or as the only term that the reference may be under that condition
      expectStableTransform(
        `SELECT * WHERE {
          { VALUES ?v { "1" "2" } BIND(<internal://mapping/to-iri>("ex://", "iri", "ex://s/", ?v) AS ?x) }
          { BIND(<ex://s/1> AS ?x) }
        }`,
        `SELECT ?v ?x WHERE {
  {
    BIND( "1" AS ?v )
    BIND( <ex://s/1> AS ?x )
  }
  {
    BIND( <ex://s/1> AS ?x )
  }
}`,
      );
    });

    it('asserts the term that an operand binds below a BIND, or in an operand of a join within it', () => {
      expectStableTransform(
        'SELECT * WHERE { { { ?x :p ?o FILTER(sameTerm(?x, :c)) } BIND(1 AS ?n) } { ?x :q ?y } }',
        `SELECT ?n ?o ?x ?y WHERE {
  {
    <ex://c> <ex://p> ?o .
    BIND( <ex://c> AS ?x )
    BIND( "1"^^<http://www.w3.org/2001/XMLSchema#integer> AS ?n )
  }
  {
    <ex://c> <ex://q> ?y .
    BIND( <ex://c> AS ?x )
  }
}`,
      );
      expectStableTransform(
        'SELECT * WHERE { { { { BIND(:c AS ?x) } { ?x :p ?o } } UNION { BIND(:c AS ?x) } } { ?x :q ?y } }',
        `SELECT ?o ?x ?y WHERE {
  {
    {
      BIND( <ex://c> AS ?x )
    }
    {
      <ex://c> <ex://p> ?o .
      BIND( <ex://c> AS ?x )
    }
  }
  UNION {
    BIND( <ex://c> AS ?x )
  }
  {
    <ex://c> <ex://q> ?y .
    BIND( <ex://c> AS ?x )
  }
}`,
      );
    });

    it('asserts the term that every row of a VALUES binds the key to', () => {
      expectStableTransform(
        'SELECT * WHERE { VALUES ?x { :c } ?x :p ?o }',
        `SELECT ?o ?x WHERE {
  VALUES ?x {
    <ex://c>
  }
  {
    <ex://c> <ex://p> ?o .
    BIND( <ex://c> AS ?x )
  }
}`,
      );
    });

    it('asserts the term of a VALUES within an EXISTS, whose rows hold no variable of its solution', () => {
      expectStableTransform(
        'SELECT * WHERE { ?s :p ?o FILTER EXISTS { VALUES ?y { :a } ?y :q ?s } }',
        `SELECT ?o ?s WHERE {
  ?s <ex://p> ?o .
  FILTER ( EXISTS {
    VALUES ?y {
      <ex://a>
    }
    {
      <ex://a> <ex://q> ?s .
      BIND( <ex://a> AS ?y )
    }
  }
  )
}`,
      );
    });

    it('asserts nothing of a key that union branches bind to different terms', () => {
      expectStableTransform(
        'SELECT * WHERE { { { BIND(:a AS ?x) } UNION { BIND(:b AS ?x) } } { ?x :q ?y } }',
        `SELECT ?x ?y WHERE {
  {
    BIND( <ex://a> AS ?x )
  }
  UNION {
    BIND( <ex://b> AS ?x )
  }
  ?x <ex://q> ?y .
}`,
      );
    });

    it('asserts nothing on an operand that binds the key only in an OPTIONAL, which only the join would use', () => {
      expectStableTransform(
        'SELECT * WHERE { { BIND(:c AS ?x) } { ?s :p ?o OPTIONAL { ?s :q ?x } } }',
        `SELECT ?o ?s ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    ?s <ex://p> ?o .
    OPTIONAL {
      ?s <ex://q> ?x .
    }
  }
}`,
      );
    });

    it('asserts the weak form on a union of which a branch binds the key', () => {
      expectStableTransform(
        'SELECT * WHERE { { BIND(:c AS ?x) } { { ?x :p ?o } UNION { ?s :q ?o } } }',
        `SELECT ?o ?s ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    <ex://c> <ex://p> ?o .
    BIND( <ex://c> AS ?x )
  }
  UNION {
    ?s <ex://q> ?o .
  }
}`,
      );
    });

    it('asserts the term on an operand whose filter equates the key with another variable, or only reads it', () => {
      expectStableTransform(
        'SELECT * WHERE { { ?x :p ?y FILTER(sameTerm(?x, ?y)) } { BIND(<ex://a> AS ?x) } }',
        `SELECT ?x ?y WHERE {
  {
    <ex://a> <ex://p> <ex://a> .
    BIND( <ex://a> AS ?x )
    BIND( <ex://a> AS ?y )
  }
  {
    BIND( <ex://a> AS ?x )
  }
}`,
      );
      expectStableTransform(
        'SELECT * WHERE { { ?x :p ?y FILTER(?y != 1) } { BIND(<ex://a> AS ?x) } }',
        `SELECT ?x ?y WHERE {
  {
    {
      <ex://a> <ex://p> ?y .
      BIND( <ex://a> AS ?x )
    }
    FILTER ( ( ?y != "1"^^<http://www.w3.org/2001/XMLSchema#integer> ) )
  }
  {
    BIND( <ex://a> AS ?x )
  }
}`,
      );
    });

    it('empties the operands of a join whose operands bind a key to different terms', () => {
      expectStableTransform(
        'SELECT * WHERE { { BIND(:a AS ?x) } { BIND(:b AS ?x) } { ?x :p ?o } }',
        `SELECT ?o ?x WHERE {
  {
    {
      BIND( <ex://a> AS ?x )
    }
    FILTER ( FALSE )
  }
  {
    {
      BIND( <ex://b> AS ?x )
    }
    FILTER ( FALSE )
  }
  {
    ?x <ex://p> ?o .
    FILTER ( FALSE )
  }
}`,
      );
    });

    it('asserts the term of the left operand of an OPTIONAL and MINUS on the right one, and not the other way', () => {
      expectStableTransform(
        'SELECT * WHERE { BIND(:c AS ?x) OPTIONAL { ?x :q ?y } MINUS { ?x :r ?z } OPTIONAL { BIND(:d AS ?w) } }',
        `SELECT ?w ?x ?y WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  OPTIONAL {
    {
      <ex://c> <ex://q> ?y .
      BIND( <ex://c> AS ?x )
    }
  }
  MINUS {
    {
      <ex://c> <ex://r> ?z .
      BIND( <ex://c> AS ?x )
    }
  }
  OPTIONAL {
    {
      BIND( <ex://d> AS ?w )
    }
  }
}`,
      );
      expectStableTransform(
        'SELECT * WHERE { ?x :q ?y OPTIONAL { BIND(:c AS ?x) } }',
        `SELECT ?x ?y WHERE {
  ?x <ex://q> ?y .
  OPTIONAL {
    {
      BIND( <ex://c> AS ?x )
    }
  }
}`,
      );
    });

    it('asserts no term on an operand that binds the key only below a SLICE or an aggregate', () => {
      expectStableTransform('SELECT * WHERE { { BIND(:c AS ?x) } { SELECT * WHERE { ?x :p ?o } LIMIT 1 } }', `SELECT ?o ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    SELECT ?o ?x WHERE {
      ?x <ex://p> ?o .
    }
    LIMIT 1
  }
}`);
      expectStableTransform(
        'SELECT * WHERE { { BIND(1 AS ?n) } { SELECT ?x (COUNT(*) AS ?n) WHERE { ?x :p ?o } GROUP BY ?x } }',
        `SELECT ?n ?x WHERE {
  {
    BIND( "1"^^<http://www.w3.org/2001/XMLSchema#integer> AS ?n )
  }
  {
    SELECT ?x ( COUNT( * ) AS ?n ) WHERE {
      ?x <ex://p> ?o .
    }
    GROUP BY ?x
  }
}`,
      );
    });

    it('asserts the term on a path only where it writes the term into its ends', () => {
      expectStableTransform('SELECT * WHERE { { BIND(:c AS ?x) } { ?x :p* ?o } }', `SELECT ?o ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  ?x (<ex://p>*) ?o .
}`);
      expectStableTransform('SELECT * WHERE { { BIND(:c AS ?x) } { ?x :p+ ?o } }', `SELECT ?o ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    <ex://c> (<ex://p>+) ?o .
    BIND( <ex://c> AS ?x )
  }
}`);
    });

    it('asserts the term on a group key, a graph name, a SILENT SERVICE and the variable that a BIND copies', () => {
      expectStableTransform('SELECT * WHERE { { BIND(:c AS ?x) } SERVICE SILENT :s { ?x :p ?o } }', `SELECT ?o ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  SERVICE SILENT <ex://s> {
    {
      <ex://c> <ex://p> ?o .
      BIND( <ex://c> AS ?x )
    }
  }
}`);
      expectStableTransform(
        'SELECT * WHERE { { BIND(:c AS ?x) } { SELECT ?x (COUNT(*) AS ?n) WHERE { ?x :p ?o } GROUP BY ?x } }',
        `SELECT ?n ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    SELECT ?x ( COUNT( * ) AS ?n ) WHERE {
      <ex://c> <ex://p> ?o .
    }
    GROUP BY ( <ex://c> AS ?x )
  }
}`,
      );
      expectStableTransform('SELECT * WHERE { { BIND(:c AS ?x) } GRAPH ?x { ?s :p ?o } }', `SELECT ?o ?s ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    GRAPH <ex://c> {
      ?s <ex://p> ?o .
    }
    BIND( <ex://c> AS ?x )
  }
}`);
      expectStableTransform('SELECT * WHERE { { BIND(:c AS ?x) } { ?s :p ?o BIND(?s AS ?x) } }', `SELECT ?o ?s ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    <ex://c> <ex://p> ?o .
    BIND( <ex://c> AS ?s )
    BIND( <ex://c> AS ?x )
  }
}`);
    });

    it('asserts the term through the solution modifiers of a sub-SELECT', () => {
      expectStableTransform(
        'SELECT * WHERE { { BIND(:c AS ?x) } { SELECT DISTINCT ?x ?o WHERE { ?x :p ?o } ORDER BY ?o } }',
        `SELECT ?o ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    SELECT DISTINCT ( <ex://c> AS ?x ) ?o WHERE {
      <ex://c> <ex://p> ?o .
    }
    ORDER BY ASC ( ?o )
  }
}`,
      );
    });

    it('asserts the term on the patterns that a BGP holds per source', () => {
      const bind = AF.createExtend(AF.createBgp([]), DF.variable('x'), AF.createTermExpression(DF.namedNode('ex://c')));
      const join = AF.createJoin([ bind, AF.createUnion([ patternFromXToY('ex://p'), patternFromXToY('ex://q') ]) ]);
      expect(generateValidQuery(pushDownAssertions(createTransformationContext(AF), join))).toBe(`SELECT ?x ?y WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    <ex://c> <ex://p> ?y .
    BIND( <ex://c> AS ?x )
  }
  UNION {
    <ex://c> <ex://q> ?y .
    BIND( <ex://c> AS ?x )
  }
}`);
    });

    it('asserts the term on the right side of an OPTIONAL or MINUS whose left side certainly binds the key', () => {
      expectStableTransform(
        'SELECT * WHERE { { BIND(:c AS ?x) } { { SELECT ?x ?o WHERE { ?x :p ?o } LIMIT 1 } OPTIONAL { ?x :q ?z } } }',
        `SELECT ?o ?x ?z WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    {
      {
        SELECT ?x ?o WHERE {
          ?x <ex://p> ?o .
        }
        LIMIT 1
      }
      FILTER ( SAMETERM( ?x , <ex://c> ) )
    }
    OPTIONAL {
      {
        <ex://c> <ex://q> ?z .
        BIND( <ex://c> AS ?x )
      }
    }
  }
}`,
      );
      expectStableTransform(
        'SELECT * WHERE { { BIND(:c AS ?x) } { { SELECT ?x ?o WHERE { ?x :p ?o } LIMIT 1 } MINUS { ?x :q ?z } } }',
        `SELECT ?o ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    {
      {
        SELECT ?x ?o WHERE {
          ?x <ex://p> ?o .
        }
        LIMIT 1
      }
      FILTER ( SAMETERM( ?x , <ex://c> ) )
    }
    MINUS {
      {
        <ex://c> <ex://q> ?z .
        BIND( <ex://c> AS ?x )
      }
    }
  }
}`,
      );
    });

    it('asserts nothing on an OPTIONAL whose right side may bind a key that its left side may leave unbound', () => {
      expectStableTransform(
        'SELECT * WHERE { { BIND(:c AS ?x) } { VALUES (?x ?s) { (:a :s1) (UNDEF :s2) } OPTIONAL { ?s :q ?x } } }',
        `SELECT ?s ?x WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    VALUES( ?x ?s ){
      ( <ex://a> <ex://s1> )
      ( UNDEF <ex://s2> )
    }
    OPTIONAL {
      ?s <ex://q> ?x .
    }
  }
}`,
      );
      expectStableTransform(
        `SELECT * WHERE {
          { BIND(:c AS ?x) }
          { VALUES (?x ?s) { (:a :s1) (UNDEF :s2) (UNDEF :s3) } OPTIONAL { ?s :q ?y } }
        }`,
        `SELECT ?s ?x ?y WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    VALUES( ?x ?s ){
      ( UNDEF <ex://s2> )
      ( UNDEF <ex://s3> )
    }
    OPTIONAL {
      ?s <ex://q> ?y .
    }
  }
}`,
      );
    });

    it('shares a term that a rewrite uncovers only in a next pass', () => {
      const once = `SELECT ?s ?x ?y WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    {
      VALUES ?s {
        <ex://s2>
      }
      BIND( <ex://c> AS ?x )
    }
    OPTIONAL {
      ?s <ex://q> ?y .
    }
  }
}`;
      expectTransform(
        'SELECT * WHERE { { BIND(:c AS ?x) } { VALUES (?x ?s) { (:a :s1) (:c :s2) } OPTIONAL { ?s :q ?y } } }',
        once,
      );
      expect(transform(once)).toBe(`SELECT ?s ?x ?y WHERE {
  {
    BIND( <ex://c> AS ?x )
  }
  {
    {
      VALUES ?s {
        <ex://s2>
      }
      BIND( <ex://c> AS ?x )
    }
    OPTIONAL {
      {
        <ex://s2> <ex://q> ?y .
        BIND( <ex://s2> AS ?s )
      }
    }
  }
}`);
    });

    it('asserts no term of a variable that a sub-SELECT does not project', () => {
      expectStableTransform(
        'SELECT * WHERE { { SELECT ?o WHERE { BIND(:c AS ?x) ?s :p ?o } } { ?x :q ?o } }',
        `SELECT ?o ?x WHERE {
  {
    SELECT ?o WHERE {
      {
        BIND( <ex://c> AS ?x )
      }
      ?s <ex://p> ?o .
    }
  }
  ?x <ex://q> ?o .
}`,
      );
    });
  });

  describe('branches that never join', () => {
    it('empties a union branch that the assertions pushed into it make bind another IRI than a join operand', () => {
      expectStableTransform(
        `SELECT * WHERE {
          { { ?x :p ?o FILTER(sameTerm(?x, <ex://shapes/1>)) } UNION { ?x :q ?o } }
          { VALUES ?v { "1" "2" } BIND(<internal://mapping/to-iri>("ex://", "iri", "ex://stops/", ?v) AS ?x) }
        }`,
        `SELECT ?o ?v ?x WHERE {
  {
    {
      <ex://shapes/1> <ex://p> ?o .
      BIND( <ex://shapes/1> AS ?x )
    }
    FILTER ( FALSE )
  }
  UNION {
    ?x <ex://q> ?o .
  }
  {
    VALUES ?v {
      "1"
      "2"
    }
    BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://stops/" , ?v ) AS ?x )
  }
}`,
      );
    });

    it('keeps the operands within the pattern of an EXISTS that bind a variable of its solution', () => {
      // The outer ?x keeps its value within the pattern, so both operands bind it to <ex://stops/1> and join
      expectStableTransform(
        `SELECT * WHERE { BIND(<ex://stops/1> AS ?x) FILTER EXISTS {
          { BIND(<ex://shapes/1> AS ?x) } { BIND(<ex://stops/1> AS ?x) }
        } }`,
        `SELECT ?x WHERE {
  {
    BIND( <ex://stops/1> AS ?x )
  }
  FILTER ( EXISTS {
    {
      BIND( <ex://shapes/1> AS ?x )
    }
    {
      BIND( <ex://stops/1> AS ?x )
    }
  }
  )
}`,
      );
    });

    it('empties the union branches that never join within the pattern of an EXISTS', () => {
      expectStableTransform(
        `SELECT * WHERE { ?s :p ?o FILTER EXISTS {
          { { BIND(<ex://stops/1> AS ?x) } UNION { BIND(<ex://shapes/1> AS ?x) } }
          { BIND(<ex://stops/1> AS ?x) }
        } }`,
        `SELECT ?o ?s WHERE {
  ?s <ex://p> ?o .
  FILTER ( EXISTS {
    {
      BIND( <ex://stops/1> AS ?x )
    }
    UNION {
      {
        BIND( <ex://shapes/1> AS ?x )
      }
      FILTER ( FALSE )
    }
    {
      BIND( <ex://stops/1> AS ?x )
    }
  }
  )
}`,
      );
    });
  });
});
