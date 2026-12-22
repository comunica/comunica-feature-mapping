import { AlgebraFactory } from '@comunica/utils-algebra';
import {
  createTransformationContext,
  datatypeInteger,
  datatypeString,
  DF,
} from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import {
  mappingSourceOf,
} from '../../actor-optimize-query-operation-apply-reference-facts/test/expressionBuilders';
import { generateValidQuery, parseQuery } from '../../utils-mapping/test/cpVars/sparql-util';
import { pruneUnjoinableBranches } from '../lib/pruneUnjoinableBranches';

const c = {
  ...createTransformationContext(new AlgebraFactory()),
  assertionFilters: new WeakMap(),
  branchBindings: new WeakMap(),
};
const prefixes = 'PREFIX : <ex://>\nPREFIX map: <internal://mapping/>\n';

/**
 * Write the bind of a variable to the IRIs of a template with one reference, to a literal as a mapping reads.
 * @param variable The bound variable.
 * @param path The fixed text of the template after `ex://`.
 * @param reference The variable of the referenced value.
 * @return The VALUES of the referenced value, and the BIND.
 */
function bindIri(variable: string, path: string, reference: string): string {
  return `VALUES ?${reference} { "1" } BIND(map:to-iri("ex://", "iri", "ex://${path}/", ?${reference}) AS ?${variable})`;
}

describe('pruneUnjoinableBranches', () => {
  /**
   * Check the pruned query, and that pruning it again changes nothing.
   * @param query The query, without prefixes.
   * @param expected The pruned query.
   */
  function expectPruned(query: string, expected: string): void {
    const pruned = pruneUnjoinableBranches(c, parseQuery(prefixes + query));
    expect(generateValidQuery(pruned)).toBe(expected);
    expect(pruneUnjoinableBranches(c, pruned)).toBe(pruned);
  }

  /**
   * Check that pruning a query changes nothing.
   * @param query The query, without prefixes.
   */
  function expectUnchanged(query: string): void {
    const operation = parseQuery(prefixes + query);
    expect(pruneUnjoinableBranches(c, operation)).toBe(operation);
  }

  it('should prune the union branches of a join operand whose template never gives the key of another', () => {
    expectPruned(
      `SELECT * WHERE {
        { { ${bindIri('x', 'stops', 'v')} } UNION { ${bindIri('x', 'shapes', 'w')} } }
        { ${bindIri('x', 'stops', 'u')} }
      }`,
      `SELECT ?u ?v ?w ?x WHERE {
  {
    VALUES ?v {
      "1"
    }
    BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://stops/" , ?v ) AS ?x )
  }
  UNION {
    {
      VALUES ?w {
        "1"
      }
      BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://shapes/" , ?w ) AS ?x )
    }
    FILTER ( FALSE )
  }
  {
    VALUES ?u {
      "1"
    }
    BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://stops/" , ?u ) AS ?x )
  }
}`,
    );
  });

  it('should prune the union branches whose template never gives an IRI of the rows of a VALUES', () => {
    expectPruned(
      `SELECT * WHERE {
        VALUES ?x { <ex://stops/1> <ex://stops/2> }
        { { ${bindIri('x', 'stops', 'v')} } UNION { ${bindIri('x', 'shapes', 'w')} } }
      }`,
      `SELECT ?v ?w ?x WHERE {
  VALUES ?x {
    <ex://stops/1>
    <ex://stops/2>
  }
  {
    VALUES ?v {
      "1"
    }
    BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://stops/" , ?v ) AS ?x )
  }
  UNION {
    {
      VALUES ?w {
        "1"
      }
      BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://shapes/" , ?w ) AS ?x )
    }
    FILTER ( FALSE )
  }
}`,
    );
  });

  it('should empty the join operands that bind a key to different IRIs', () => {
    expectPruned(
      'SELECT * WHERE { { BIND(<ex://stops/1> AS ?x) } { BIND(<ex://shapes/1> AS ?x) } }',
      `SELECT ?x WHERE {
  {
    {
      BIND( <ex://stops/1> AS ?x )
    }
    FILTER ( FALSE )
  }
  {
    {
      BIND( <ex://shapes/1> AS ?x )
    }
    FILTER ( FALSE )
  }
}`,
    );
  });

  it('should empty the join operands whose literal templates never give the same key', () => {
    const bindName = (prefix: string, reference: string): string =>
      `VALUES ?${reference} { "1" } BIND(map:to-literal(<http://www.w3.org/2001/XMLSchema#string>, "${prefix} ", ?${reference}) AS ?x)`;
    expectPruned(
      `SELECT * WHERE { { ${bindName('stop', 'v')} } { ${bindName('route', 'w')} } }`,
      `SELECT ?v ?w ?x WHERE {
  {
    {
      VALUES ?v {
        "1"
      }
      BIND( <internal://mapping/to-literal> ( <http://www.w3.org/2001/XMLSchema#string> , "stop " , ?v ) AS ?x )
    }
    FILTER ( FALSE )
  }
  {
    {
      VALUES ?w {
        "1"
      }
      BIND( <internal://mapping/to-literal> ( <http://www.w3.org/2001/XMLSchema#string> , "route " , ?w ) AS ?x )
    }
    FILTER ( FALSE )
  }
}`,
    );
    expectUnchanged(`SELECT * WHERE { { ${bindName('stop', 'v')} } { ${bindName('stop', 'w')} } }`);
  });

  it('should prune a union branch that binds a key to another term type than a join operand', () => {
    expectPruned(
      `SELECT * WHERE {
        { { ?x :p ?o } UNION { VALUES ?v { "1" } BIND(map:to-literal(<http://www.w3.org/2001/XMLSchema#string>, ?v) AS ?x) } }
        ?x :q ?y
      }`,
      `SELECT ?o ?v ?x ?y WHERE {
  {
    ?x <ex://p> ?o .
  }
  UNION {
    {
      VALUES ?v {
        "1"
      }
      BIND( <internal://mapping/to-literal> ( <http://www.w3.org/2001/XMLSchema#string> , ?v ) AS ?x )
    }
    FILTER ( FALSE )
  }
  ?x <ex://q> ?y .
}`,
    );
  });

  it('should keep a union branch that may leave the key unbound, and what joins with it', () => {
    expectPruned(
      `SELECT * WHERE {
        { { BIND(<ex://shapes/1> AS ?x) } UNION { ?s :p ?o OPTIONAL { BIND(<ex://shapes/1> AS ?x) } } }
        { BIND(<ex://stops/1> AS ?x) }
      }`,
      `SELECT ?o ?s ?x WHERE {
  {
    {
      BIND( <ex://shapes/1> AS ?x )
    }
    FILTER ( FALSE )
  }
  UNION {
    ?s <ex://p> ?o .
    OPTIONAL {
      {
        BIND( <ex://shapes/1> AS ?x )
      }
    }
  }
  {
    BIND( <ex://stops/1> AS ?x )
  }
}`,
    );
  });

  it('should prune the branches that only join with branches pruned before', () => {
    expectPruned(
      `SELECT * WHERE {
        { BIND(<ex://stops/1> AS ?x) }
        { { BIND(<ex://stops/1> AS ?x) BIND(<ex://routes/1> AS ?y) } UNION
          { BIND(<ex://shapes/1> AS ?x) BIND(<ex://trips/1> AS ?y) } }
        { { BIND(<ex://routes/1> AS ?y) } UNION { BIND(<ex://trips/1> AS ?y) } }
      }`,
      `SELECT ?x ?y WHERE {
  {
    BIND( <ex://stops/1> AS ?x )
  }
  {
    BIND( <ex://stops/1> AS ?x )
    BIND( <ex://routes/1> AS ?y )
  }
  UNION {
    {
      BIND( <ex://shapes/1> AS ?x )
      BIND( <ex://trips/1> AS ?y )
    }
    FILTER ( FALSE )
  }
  {
    BIND( <ex://routes/1> AS ?y )
  }
  UNION {
    {
      BIND( <ex://trips/1> AS ?y )
    }
    FILTER ( FALSE )
  }
}`,
    );
  });

  it('should prune the branches of the right operand of an OPTIONAL or MINUS that the left never joins', () => {
    expectPruned(
      `SELECT * WHERE {
        { BIND(<ex://stops/1> AS ?x) }
        OPTIONAL { { BIND(<ex://stops/1> AS ?x) } UNION { BIND(<ex://shapes/1> AS ?x) } }
        MINUS { { BIND(<ex://stops/1> AS ?x) } UNION { BIND(<ex://shapes/1> AS ?x) } }
      }`,
      `SELECT ?x WHERE {
  {
    BIND( <ex://stops/1> AS ?x )
  }
  OPTIONAL {
    {
      BIND( <ex://stops/1> AS ?x )
    }
    UNION {
      {
        BIND( <ex://shapes/1> AS ?x )
      }
      FILTER ( FALSE )
    }
  }
  MINUS {
    {
      BIND( <ex://stops/1> AS ?x )
    }
    UNION {
      {
        BIND( <ex://shapes/1> AS ?x )
      }
      FILTER ( FALSE )
    }
  }
}`,
    );
  });

  it('should keep the left operand of an OPTIONAL that the right never joins', () => {
    expectUnchanged(`SELECT * WHERE {
      { { BIND(<ex://stops/1> AS ?x) } UNION { BIND(<ex://shapes/1> AS ?x) } }
      OPTIONAL { BIND(<ex://stops/1> AS ?x) }
    }`);
  });

  it('should keep the right operand of an OPTIONAL that never joins with an operand of the join above it', () => {
    // Without the right solution, the left solution leaves ?x unbound, and joins
    expectUnchanged(`SELECT * WHERE {
      { ?s :p ?o OPTIONAL { BIND(<ex://shapes/1> AS ?x) } }
      { BIND(<ex://stops/1> AS ?x) }
    }`);
  });

  it('should empty the join operands that never join with the left operand of an OPTIONAL or MINUS', () => {
    expectPruned(
      `SELECT * WHERE {
        { BIND(<ex://stops/1> AS ?x) OPTIONAL { ?s :p ?o } }
        { BIND(<ex://shapes/1> AS ?x) MINUS { ?s :p ?o } }
      }`,
      `SELECT ?o ?s ?x WHERE {
  {
    {
      BIND( <ex://stops/1> AS ?x )
    }
    OPTIONAL {
      ?s <ex://p> ?o .
    }
    FILTER ( FALSE )
  }
  {
    {
      BIND( <ex://shapes/1> AS ?x )
    }
    MINUS {
      ?s <ex://p> ?o .
    }
    FILTER ( FALSE )
  }
}`,
    );
  });

  it('should prune the branches of a sub-SELECT on the variables it projects', () => {
    expectPruned(
      `SELECT * WHERE {
        { SELECT DISTINCT ?x WHERE { { BIND(<ex://stops/1> AS ?x) } UNION { BIND(<ex://shapes/1> AS ?x) } } }
        { SELECT ?x WHERE { BIND(<ex://stops/1> AS ?x) } }
      }`,
      `SELECT ?x WHERE {
  {
    SELECT DISTINCT ?x WHERE {
      {
        BIND( <ex://stops/1> AS ?x )
      }
      UNION {
        {
          BIND( <ex://shapes/1> AS ?x )
        }
        FILTER ( FALSE )
      }
    }
  }
  {
    SELECT ( <ex://stops/1> AS ?x ) WHERE {
    }
  }
}`,
    );
  });

  it('should keep the branches that bind a variable named like a key that a sub-SELECT does not project', () => {
    expectUnchanged(`SELECT * WHERE {
      { SELECT ?s WHERE { { ?s :p ?o BIND(<ex://shapes/1> AS ?x) } UNION { ?s :q ?o } } }
      { SELECT ?s WHERE { ?s :r ?o BIND(<ex://stops/1> AS ?x) } }
      { ?s :r ?o BIND(<ex://stops/1> AS ?x) }
    }`);
  });

  it('should tell a variable that a sub-SELECT hides from one of its name above it', () => {
    expectUnchanged(`SELECT * WHERE {
      { SELECT ?x WHERE { ${bindIri('x', 'stops', 'u')} } } OPTIONAL { ?x :p ?u } FILTER(sameTerm(?u, "2"))
      { BIND(<ex://stops/1> AS ?x) }
    }`);
    expectUnchanged(`SELECT * WHERE {
      { { SELECT ?x WHERE { ${bindIri('x', 'stops', 'u')} } } OPTIONAL { ?x :p ?u } FILTER(sameTerm(?u, "2")) }
      { BIND(<ex://stops/1> AS ?x) }
    }`);
  });

  it('should keep the branches below a LIMIT, but prune the joins within it', () => {
    expectPruned(
      `SELECT * WHERE {
        { SELECT * WHERE {
          { { BIND(<ex://stops/1> AS ?x) } UNION { BIND(<ex://shapes/1> AS ?x) } }
          { BIND(<ex://stops/1> AS ?y) } { { BIND(<ex://stops/1> AS ?y) } UNION { BIND(<ex://shapes/1> AS ?y) } }
        } LIMIT 1 }
        { BIND(<ex://stops/1> AS ?x) }
      }`,
      `SELECT ?x ?y WHERE {
  {
    SELECT ?x ?y WHERE {
      {
        BIND( <ex://stops/1> AS ?x )
      }
      UNION {
        BIND( <ex://shapes/1> AS ?x )
      }
      {
        BIND( <ex://stops/1> AS ?y )
      }
      {
        BIND( <ex://stops/1> AS ?y )
      }
      UNION {
        {
          BIND( <ex://shapes/1> AS ?y )
        }
        FILTER ( FALSE )
      }
    }
    LIMIT 1
  }
  {
    BIND( <ex://stops/1> AS ?x )
  }
}`,
    );
  });

  it('should prune the branches that bind a copy to another IRI', () => {
    expectPruned(
      `SELECT * WHERE {
        { { ${bindIri('y', 'stops', 'v')} BIND(?y AS ?x) } UNION { ${bindIri('y', 'shapes', 'w')} BIND(?y AS ?x) } }
        { ${bindIri('x', 'stops', 'u')} }
      }`,
      `SELECT ?u ?v ?w ?x ?y WHERE {
  {
    VALUES ?v {
      "1"
    }
    BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://stops/" , ?v ) AS ?y )
    BIND( ?y AS ?x )
  }
  UNION {
    {
      VALUES ?w {
        "1"
      }
      BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://shapes/" , ?w ) AS ?y )
      BIND( ?y AS ?x )
    }
    FILTER ( FALSE )
  }
  {
    VALUES ?u {
      "1"
    }
    BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://stops/" , ?u ) AS ?x )
  }
}`,
    );
  });

  it('should empty a filter that equates templates that never give the same IRI, and what joins with it', () => {
    expectPruned(
      `SELECT * WHERE {
        { ${bindIri('x', 'stops', 'v')} ${bindIri('y', 'shapes', 'w')} FILTER(sameTerm(?x, ?y)) } { ?x :p ?o }
      }`,
      `SELECT ?o ?v ?w ?x ?y WHERE {
  {
    {
      {
        {
          VALUES ?v {
            "1"
          }
          BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://stops/" , ?v ) AS ?x )
        }
        VALUES ?w {
          "1"
        }
        BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://shapes/" , ?w ) AS ?y )
      }
      FILTER ( SAMETERM( ?x , ?y ) )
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

  it('should empty the join operands of a SOURCE and of a literal that its natural datatype does not admit', () => {
    const id = DF.variable('id');
    const source = mappingSourceOf(
      'ex:csv',
      [{ variable: id, reference: 'id' }],
      { naturalDatatypes: [ datatypeString.value ]},
    );
    const joinWith = (literal: RDF.Literal): Algebra.Operation =>
      c.AF.createJoin([ source, c.AF.createValues([ id ], [{ id: literal }]) ]);
    const joinWithString = joinWith(DF.literal('1'));
    expect(pruneUnjoinableBranches(c, joinWithString)).toBe(joinWithString);
    expect(pruneUnjoinableBranches(c, joinWith(DF.literal('1', datatypeInteger)))).toMatchObject({
      input: [{ type: 'filter', input: source }, { type: 'filter', input: { type: 'values' }}],
    });
  });

  it('should empty a union branch without solutions, also without join partners', () => {
    expectPruned(
      'SELECT * WHERE { { ?x :p ?y } UNION { BIND("a" AS ?x) BIND(?x AS ?y) FILTER(sameTerm(?y, "b")) } }',
      `SELECT ?x ?y WHERE {
  {
    ?x <ex://p> ?y .
  }
  UNION {
    {
      {
        BIND( "a" AS ?x )
        BIND( ?x AS ?y )
      }
      FILTER ( SAMETERM( ?y , "b" ) )
    }
    FILTER ( FALSE )
  }
}`,
    );
  });

  it('should read no term of a variable that a filter does not fix to one', () => {
    expectUnchanged('SELECT * WHERE { { ?x :p ?y FILTER(sameTerm(?x, ?y)) } { BIND(<ex://a> AS ?x) } }');
    expectUnchanged('SELECT * WHERE { { ?x :p ?y FILTER(?y != 1) } { BIND(<ex://a> AS ?x) } }');
  });

  it('should prune the pattern of a SERVICE', () => {
    expectPruned(
      `SELECT * WHERE {
        SERVICE <ex://endpoint> { { { BIND(<ex://stops/1> AS ?x) } UNION { BIND(<ex://shapes/1> AS ?x) } } }
        { BIND(<ex://stops/1> AS ?x) }
      }`,
      `SELECT ?x WHERE {
  SERVICE <ex://endpoint> {
    {
      BIND( <ex://stops/1> AS ?x )
    }
    UNION {
      {
        BIND( <ex://shapes/1> AS ?x )
      }
      FILTER ( FALSE )
    }
  }
  {
    BIND( <ex://stops/1> AS ?x )
  }
}`,
    );
  });
});
