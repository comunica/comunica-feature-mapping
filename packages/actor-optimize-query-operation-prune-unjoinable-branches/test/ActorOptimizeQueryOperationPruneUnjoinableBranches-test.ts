import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { generateValidQuery, parseQuery } from '../../utils-mapping/test/cpVars/sparql-util';
import { ActorOptimizeQueryOperationPruneUnjoinableBranches } from '../lib';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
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

describe('ActorOptimizeQueryOperationPruneUnjoinableBranches', () => {
  let actor: ActorOptimizeQueryOperationPruneUnjoinableBranches;
  let context: IActionContext;

  beforeEach(() => {
    actor = new ActorOptimizeQueryOperationPruneUnjoinableBranches({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  async function prune(operation: Algebra.Operation): Promise<Algebra.Operation> {
    return <Algebra.Operation> (await actor.run({ operation, context })).operation;
  }

  /**
   * Check the pruned query, and that pruning it again changes nothing.
   * @param query The query, without prefixes.
   * @param expected The pruned query.
   */
  async function expectPruned(query: string, expected: string): Promise<void> {
    const pruned = await prune(parseQuery(prefixes + query));
    expect(generateValidQuery(pruned)).toBe(expected);
    const prunedAgain = await prune(pruned);
    expect(prunedAgain).toBe(pruned);
  }

  /**
   * Check that pruning a query changes nothing.
   * @param query The query, without prefixes.
   */
  async function expectUnchanged(query: string): Promise<void> {
    const operation = parseQuery(prefixes + query);
    await expect(prune(operation)).resolves.toBe(operation);
  }

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should return an operation without joins as it is', async() => {
    const operation = parseQuery(`${prefixes}SELECT * WHERE { { ?s :p ?o } UNION { ?s :q ?o } }`);
    await expect(actor.run({ operation, context })).resolves.toEqual({ operation, context });
  });

  it('should prune the union branches of a join operand whose template never gives the key of another', async() => {
    await expectPruned(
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

  it('should empty the join operands that bind a key to different IRIs', async() => {
    await expectPruned(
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

  it('should prune a union branch that binds a key to another term type than a join operand', async() => {
    await expectPruned(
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

  it('should keep a union branch that may leave the key unbound, and what joins with it', async() => {
    await expectPruned(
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

  it('should prune the branches that only join with branches pruned before', async() => {
    await expectPruned(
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

  it('should prune the branches of the right operand of an OPTIONAL or MINUS that the left never joins', async() => {
    await expectPruned(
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

  it('should keep the left operand of an OPTIONAL that the right never joins', async() => {
    await expectUnchanged(`SELECT * WHERE {
      { { BIND(<ex://stops/1> AS ?x) } UNION { BIND(<ex://shapes/1> AS ?x) } }
      OPTIONAL { BIND(<ex://stops/1> AS ?x) }
    }`);
  });

  it('should keep the right operand of an OPTIONAL that never joins with an operand of the join above it', async() => {
    // Without the right solution, the left solution leaves ?x unbound, and joins
    await expectUnchanged(`SELECT * WHERE {
      { ?s :p ?o OPTIONAL { BIND(<ex://shapes/1> AS ?x) } }
      { BIND(<ex://stops/1> AS ?x) }
    }`);
  });

  it('should empty the join operands that never join with the left operand of an OPTIONAL or MINUS', async() => {
    await expectPruned(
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

  it('should prune the branches of a sub-SELECT on the variables it projects', async() => {
    await expectPruned(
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

  it('should keep the branches that bind a variable named like a key that a sub-SELECT does not project', async() => {
    await expectUnchanged(`SELECT * WHERE {
      { SELECT ?s WHERE { { ?s :p ?o BIND(<ex://shapes/1> AS ?x) } UNION { ?s :q ?o } } }
      { SELECT ?s WHERE { ?s :r ?o BIND(<ex://stops/1> AS ?x) } }
      { ?s :r ?o BIND(<ex://stops/1> AS ?x) }
    }`);
  });

  it('should keep the branches below a LIMIT, but prune the joins within it', async() => {
    await expectPruned(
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

  it('should keep the pattern of a SERVICE', async() => {
    await expectUnchanged(`SELECT * WHERE {
      SERVICE <ex://endpoint> { { { BIND(<ex://stops/1> AS ?x) } UNION { BIND(<ex://shapes/1> AS ?x) } } }
      { BIND(<ex://stops/1> AS ?x) }
    }`);
  });
});
