import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { generateValidQuery, parseQuery } from '../../utils-mapping/test/cpVars/sparql-util';
import { ActorOptimizeQueryOperationPushDownProjections } from '../lib';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const prefixes = 'PREFIX : <ex://>\n';
const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex:p'), DF.variable('o'));
const bind = AF.createExtend(pattern, DF.variable('x'), AF.createTermExpression(DF.namedNode('ex:a')));

describe('ActorOptimizeQueryOperationPushDownProjections', () => {
  let actor: ActorOptimizeQueryOperationPushDownProjections;
  let context: IActionContext;

  beforeEach(() => {
    actor = new ActorOptimizeQueryOperationPushDownProjections({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  async function pushDown(operation: Algebra.Operation): Promise<Algebra.Operation> {
    return <Algebra.Operation> (await actor.run({ operation, context })).operation;
  }

  /**
   * Check the rewritten query, and that rewriting it again changes nothing.
   * @param query The query, without prefixes.
   * @param expected The rewritten query.
   */
  async function expectPushedDown(query: string, expected: string): Promise<void> {
    const rewritten = await pushDown(parseQuery(prefixes + query));
    expect(generateValidQuery(rewritten)).toBe(expected);
    expect(generateValidQuery(await pushDown(rewritten))).toBe(expected);
  }

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should return an operation without binds and projections as it is', async() => {
    await expect(actor.run({ operation: pattern, context })).resolves.toEqual({ operation: pattern, context });
  });

  it('should keep the source of an operation it rewrites', async() => {
    const source = { source: <any> { referenceValue: 'source' }};
    const operation = assignOperationSource(AF.createProject(bind, [ DF.variable('s') ]), source);

    const result = await pushDown(operation);

    expect((<Algebra.Project> result).input).toEqual(pattern);
    expect(getOperationSource(result)).toBe(source);
  });

  it('should drop the binds of union operands that nothing above reads', async() => {
    await expectPushedDown(
      'SELECT ?s WHERE { { ?s :p ?o BIND(:a AS ?x) } UNION { ?s :q ?o BIND(:b AS ?y) } }',
      `SELECT ?s WHERE {
  {
    ?s <ex://p> ?o .
  }
  UNION {
    ?s <ex://q> ?o .
  }
}`,
    );
  });

  it('should narrow a sub-SELECT to the variables read above it', async() => {
    await expectPushedDown(
      'SELECT ?s WHERE { { SELECT ?s ?o (STR(?o) AS ?label) WHERE { ?s :p ?o } } ?s :q ?w }',
      `SELECT ?s WHERE {
  {
    SELECT ?s WHERE {
      ?s <ex://p> ?o .
    }
  }
  ?s <ex://q> ?w .
}`,
    );
  });

  it('should drop a sub-SELECT that keeps every variable of the projection right above it', async() => {
    await expectPushedDown(
      'SELECT DISTINCT ?s WHERE { SELECT (STR(?o) AS ?s) WHERE { ?x :p ?o } }',
      `SELECT DISTINCT ( STR( ?o ) AS ?s ) WHERE {
  ?x <ex://p> ?o .
}`,
    );
  });

  it('should drop the sub-SELECTs of a union below a projection once the binds between them are dropped', async() => {
    await expectPushedDown(
      'SELECT ?s WHERE { { { SELECT ?s WHERE { ?s :p ?o } } UNION { SELECT ?s ?w WHERE { ?s :q ?w } } } BIND(1 AS ?x)}',
      `SELECT ?s WHERE {
  {
    ?s <ex://p> ?o .
  }
  UNION {
    ?s <ex://q> ?w .
  }
}`,
    );
  });

  it('should keep a sub-SELECT that hides a variable of the projection right above it', async() => {
    await expectPushedDown(
      'SELECT ?s WHERE { SELECT ?o WHERE { ?s :p ?o } }',
      `SELECT ?s WHERE {
  SELECT ?o WHERE {
    ?s <ex://p> ?o .
  }
}`,
    );
  });

  it('should keep a bind that a filter, an ordering or another join operand reads', async() => {
    await expectPushedDown(
      `SELECT ?s WHERE {
        { SELECT ?s ?x ?y ?z WHERE { ?s :p ?o BIND(STR(?o) AS ?x) BIND(:a AS ?y) BIND(:b AS ?z) } }
        ?z :q ?w
        FILTER(?x != "a")
      } ORDER BY ?y LIMIT 1`,
      `SELECT ?s WHERE {
  {
    SELECT ?s ( STR( ?o ) AS ?x ) ( <ex://a> AS ?y ) ( <ex://b> AS ?z ) WHERE {
      ?s <ex://p> ?o .
    }
  }
  ?z <ex://q> ?w .
  FILTER ( ( ?x != "a" ) )
}
ORDER BY ASC ( ?y )
LIMIT 1`,
    );
  });

  it('should keep a join on a key that both operands bind and nothing projects', async() => {
    await expectPushedDown(
      'SELECT ?s WHERE { { ?s :p ?o BIND(STR(?o) AS ?k) } { ?t :q ?w BIND(STR(?w) AS ?k) } }',
      `SELECT ?s WHERE {
  {
    ?s <ex://p> ?o .
    BIND( STR( ?o ) AS ?k )
  }
  {
    ?t <ex://q> ?w .
    BIND( STR( ?w ) AS ?k )
  }
}`,
    );
  });

  it('should drop a bind of a variable that nothing projects and another operand lists without binding it', async() => {
    await expectPushedDown(
      'SELECT ?s WHERE { { ?s :p ?o BIND(:a AS ?x) } { SELECT ?s ?x WHERE { ?s :q ?w } } }',
      `SELECT ?s WHERE {
  ?s <ex://p> ?o .
  {
    SELECT ?s WHERE {
      ?s <ex://q> ?w .
    }
  }
}`,
    );
  });

  it('should keep the projection below a DISTINCT, and a bind right below it', async() => {
    await expectPushedDown(
      'SELECT ?s WHERE { { SELECT DISTINCT ?s ?o WHERE { ?s :p ?o BIND(:a AS ?x) } } }',
      `SELECT ?s WHERE {
  SELECT DISTINCT ?s ?o WHERE {
    ?s <ex://p> ?o .
  }
}`,
    );
    const operation = AF.createProject(AF.createDistinct(bind), [ DF.variable('s') ]);
    await expect(pushDown(operation)).resolves.toEqual(operation);
  });

  it('should keep what a GROUP reads, and every variable for an aggregate over distinct solutions', async() => {
    await expectPushedDown(
      'SELECT (COUNT(?o) AS ?count) WHERE { ?s :p ?o BIND(:a AS ?x) } GROUP BY ?s',
      `SELECT ( COUNT( ?o ) AS ?count ) WHERE {
  ?s <ex://p> ?o .
}
GROUP BY ?s`,
    );
    await expectPushedDown(
      'SELECT (COUNT(DISTINCT *) AS ?count) WHERE { ?s :p ?o BIND(:a AS ?x) }',
      `SELECT ( COUNT( DISTINCT * ) AS ?count ) WHERE {
  ?s <ex://p> ?o .
  BIND( <ex://a> AS ?x )
}`,
    );
  });

  it('should keep what an OPTIONAL condition, a GRAPH and a MINUS read', async() => {
    await expectPushedDown(
      `SELECT ?s WHERE {
        GRAPH ?g { { SELECT ?s ?g WHERE { ?s :p ?g } } }
        OPTIONAL { { SELECT ?s ?x ?y WHERE { ?s :q ?w BIND(:a AS ?x) BIND(:b AS ?y) } } FILTER(?x = :a) }
        MINUS { SELECT ?s ?v WHERE { ?s :r ?v } }
      }`,
      `SELECT ?s WHERE {
  GRAPH ?g {
    {
      SELECT ?s ?g WHERE {
        ?s <ex://p> ?g .
      }
    }
  }
  OPTIONAL {
    {
      SELECT ?s ( <ex://a> AS ?x ) WHERE {
        ?s <ex://q> ?w .
      }
    }
    FILTER ( ( ?x = <ex://a> ) )
  }
  MINUS {
    {
      SELECT ?s WHERE {
        ?s <ex://r> ?v .
      }
    }
  }
}`,
    );
  });

  it('should keep one variable of a projection of which none is read', async() => {
    await expectPushedDown(
      'SELECT ?s WHERE { ?s :p ?o { SELECT ?x ?y WHERE { ?x :q ?y } } }',
      `SELECT ?s WHERE {
  ?s <ex://p> ?o .
  {
    SELECT ?x WHERE {
      ?x <ex://q> ?y .
    }
  }
}`,
    );
  });

  it('should keep every variable in scope of a DESCRIBE', async() => {
    await expectPushedDown(
      'DESCRIBE ?s WHERE { ?s :p ?o BIND(STR(?o) AS ?x) }',
      `DESCRIBE ?s WHERE {
  ?s <ex://p> ?o .
  BIND( STR( ?o ) AS ?x )
}`,
    );
  });

  it('should drop the binds that the template of a CONSTRUCT does not read', async() => {
    await expectPushedDown(
      'CONSTRUCT { ?s :p ?o } WHERE { ?s :p ?o BIND(:a AS ?x) }',
      `CONSTRUCT {
  ?s <ex://p> ?o .
}
WHERE {
  ?s <ex://p> ?o .
}`,
    );
  });

  it('should drop the sub-SELECT of a CONSTRUCT that keeps its template variables, and of an ASK', async() => {
    await expectPushedDown(
      'CONSTRUCT { ?s :p ?o } WHERE { SELECT (STR(?a) AS ?s) (?b AS ?o) WHERE { ?a :p ?b } }',
      `CONSTRUCT {
  ?s <ex://p> ?o .
}
WHERE {
  ?a <ex://p> ?b .
  BIND( STR( ?a ) AS ?s )
  BIND( ?b AS ?o )
}`,
    );
    await expectPushedDown(
      'ASK { SELECT ?s WHERE { SELECT ?o WHERE { ?s :p ?o } } }',
      `ASK WHERE {
  ?s <ex://p> ?o .
}`,
    );
  });

  it('should drop a sub-SELECT that keeps what a filter, ordering, GROUP or GRAPH above it reads', async() => {
    await expectPushedDown(
      'CONSTRUCT { ?s :p ?o } WHERE { { SELECT ?s ?o ?g WHERE { ?s :p ?o ; :q ?g } } FILTER(?g != :d) }',
      `CONSTRUCT {
  ?s <ex://p> ?o .
}
WHERE {
  ?s <ex://p> ?o .
  ?s <ex://q> ?g .
  FILTER ( ( ?g != <ex://d> ) )
}`,
    );
    await expectPushedDown(
      'SELECT ?s WHERE { { SELECT ?s ?o WHERE { ?s :p ?o } } } ORDER BY ?o LIMIT 1',
      `SELECT ?s WHERE {
  ?s <ex://p> ?o .
}
ORDER BY ASC ( ?o )
LIMIT 1`,
    );
    await expectPushedDown(
      'SELECT ?s WHERE { SELECT ?s ?o WHERE { ?s :p ?o } } GROUP BY ?s',
      `SELECT ?s WHERE {
  ?s <ex://p> ?o .
}
GROUP BY ?s`,
    );
    await expectPushedDown(
      'SELECT ?s WHERE { GRAPH ?g { SELECT ?s ?g WHERE { ?s :p ?g } } }',
      `SELECT ?s WHERE {
  GRAPH ?g {
    ?s <ex://p> ?g .
  }
}`,
    );
  });

  it('should keep a sub-SELECT that hides a variable a filter above it reads or a join joins on', async() => {
    await expectPushedDown(
      'CONSTRUCT { ?s :p ?o } WHERE { { SELECT ?s ?o WHERE { ?s :p ?o ; :q ?g } } FILTER(BOUND(?g)) }',
      `CONSTRUCT {
  ?s <ex://p> ?o .
}
WHERE {
  {
    SELECT ?s ?o WHERE {
      ?s <ex://p> ?o .
      ?s <ex://q> ?g .
    }
  }
  FILTER ( BOUND( ?g ) )
}`,
    );
    await expectPushedDown(
      'SELECT ?s WHERE { { SELECT ?s WHERE { ?s :p ?h } } ?s :q ?h }',
      `SELECT ?s WHERE {
  {
    SELECT ?s WHERE {
      ?s <ex://p> ?h .
    }
  }
  ?s <ex://q> ?h .
}`,
    );
  });

  it('should leave the patterns of an EXISTS and a SERVICE as they are', async() => {
    await expectPushedDown(
      `SELECT ?s WHERE {
        ?s :p ?o
        FILTER EXISTS { SELECT ?s WHERE { ?s :q ?w BIND(:a AS ?x) } }
        SERVICE <ex://endpoint> { SELECT ?s WHERE { ?s :r ?v BIND(:b AS ?y) } }
      }`,
      `SELECT ?s WHERE {
  ?s <ex://p> ?o .
  SERVICE <ex://endpoint> {
    {
      SELECT ?s WHERE {
        ?s <ex://r> ?v .
        BIND( <ex://b> AS ?y )
      }
    }
  }
  FILTER ( EXISTS {
    {
      SELECT ?s WHERE {
        ?s <ex://q> ?w .
        BIND( <ex://a> AS ?x )
      }
    }
  }
  )
}`,
    );
  });
});
