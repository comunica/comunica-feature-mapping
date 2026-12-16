import { ExpressionFunctionMappingToIri } from '@comunica/actor-function-factory-expression-mapping-to-iri';
import type { MediatorFunctionFactoryUnsafe } from '@comunica/bus-function-factory';
import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus, failTest, passTest } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { generateValidQuery, parseQuery } from '../../utils-mapping/test/cpVars/sparql-util';
import { ActorOptimizeQueryOperationPruneEmptyOperations } from '../lib';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const prefixes = 'PREFIX : <ex://>\n';

describe('ActorOptimizeQueryOperationPruneEmptyOperations', () => {
  let actor: ActorOptimizeQueryOperationPruneEmptyOperations;
  let context: IActionContext;

  beforeEach(() => {
    // The function factory only knows the to-iri function, which declares the shape of its IRIs
    const mediatorFunctionFactory = <MediatorFunctionFactoryUnsafe> <unknown> {
      mediateTestable: async({ functionName }: { functionName: string }) =>
        functionName === ExpressionFunctionMappingToIri.FUNCTION_NAME ?
          passTest(new ExpressionFunctionMappingToIri()) :
          failTest(`no function ${functionName}`),
    };
    actor = new ActorOptimizeQueryOperationPruneEmptyOperations({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorFunctionFactory,
    });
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
    expect(generateValidQuery(await prune(pruned))).toBe(expected);
  }

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should keep operations that have solutions', async() => {
    const query = 'SELECT * WHERE { { ?s :p ?o } { ?s :q ?w } MINUS { ?s :r ?v } FILTER EXISTS { ?s :t ?u } }';
    const join = AF.createJoin([
      AF.createValues([ DF.variable('s') ], [{ s: DF.namedNode('ex://a') }]),
      AF.createPattern(DF.variable('s'), DF.namedNode('ex://p'), DF.variable('o')),
    ]);
    await expect(prune(join)).resolves.toEqual(join);
    await expectPruned(query, `SELECT ?o ?s ?w WHERE {
  ?s <ex://p> ?o .
  ?s <ex://q> ?w .
  MINUS {
    ?s <ex://r> ?v .
  }
  FILTER ( EXISTS {
    ?s <ex://t> ?u .
  }
  )
}`);
  });

  it('should drop the empty branches of a UNION', async() => {
    await expectPruned('SELECT * WHERE { { ?s :p ?o } UNION { ?s :q ?o FILTER(false) } UNION { ?s :r ?o } }', `SELECT ?o ?s WHERE {
  {
    ?s <ex://p> ?o .
  }
  UNION {
    ?s <ex://r> ?o .
  }
}`);
    await expectPruned('SELECT * WHERE { { ?s :p ?o } UNION { ?s :r ?o } }', `SELECT ?o ?s WHERE {
  {
    ?s <ex://p> ?o .
  }
  UNION {
    ?s <ex://r> ?o .
  }
}`);
    await expectPruned('SELECT * WHERE { { ?s :p ?o } UNION { ?s :q ?o FILTER(false) } }', `SELECT ?o ?s WHERE {
  ?s <ex://p> ?o .
}`);
  });

  it('should drop the constructs of an empty pattern from a UNION, but keep one if all are', async() => {
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex://p'), DF.variable('o'));
    const construct = AF.createConstruct(AF.createBgp([ pattern ]), [ pattern ]);
    const [ first, second ] = [ 'ex://q', 'ex://r' ].map(predicate => AF.createConstruct(
      AF.createUnion([]),
      [ AF.createPattern(DF.variable('s'), DF.namedNode(predicate), DF.variable('o')) ],
    ));
    await expect(prune(AF.createDistinct(AF.createUnion([ first, construct, second ])))).resolves
      .toEqual(AF.createDistinct(construct));
    // A construct of an empty pattern gives quads, unlike the union without operands
    await expect(prune(AF.createDistinct(AF.createUnion([ first, second ])))).resolves
      .toEqual(AF.createDistinct(first));
  });

  it('should empty a JOIN with an empty operand, and what stands on it, up to the query', async() => {
    await expectPruned('SELECT ?s WHERE { { SELECT DISTINCT ?s ?x WHERE { ?s :p ?o FILTER(false) BIND(:a AS ?x) } } ?s :q ?w }', `SELECT ?s WHERE {
  FILTER ( FALSE )
}`);
  });

  it('should empty a UNION whose branches are all empty, and keep a GROUP over it', async() => {
    await expectPruned('SELECT (COUNT(*) AS ?c) WHERE { { ?s :p ?o FILTER(false) } UNION { ?s :q ?o FILTER(false) } }', `SELECT ( COUNT( * ) AS ?c ) WHERE {
  FILTER ( FALSE )
}`);
  });

  it('should treat the union without operands that Comunica writes for nothing as empty', async() => {
    const pattern = AF.createPattern(DF.variable('s'), DF.namedNode('ex://p'), DF.variable('o'));
    const pruned = await prune(AF.createProject(AF.createJoin([ pattern, AF.createUnion([]) ]), [ DF.variable('s') ]));
    expect(generateValidQuery(pruned)).toBe(`SELECT ?s WHERE {
  FILTER ( FALSE )
}`);
  });

  it('should reduce a MINUS or OPTIONAL with an empty operand to its left operand', async() => {
    await expectPruned('SELECT * WHERE { ?s :p ?o MINUS { ?s :q ?o FILTER(false) } }', `SELECT ?o ?s WHERE {
  ?s <ex://p> ?o .
}`);
    await expectPruned('SELECT ?s WHERE { { ?s :p ?o FILTER(false) } MINUS { ?s :q ?o } }', `SELECT ?s WHERE {
  FILTER ( FALSE )
}`);
    await expectPruned('SELECT * WHERE { ?s :p ?o OPTIONAL { ?s :q ?w FILTER(false) } }', `SELECT ?o ?s ?w WHERE {
  ?s <ex://p> ?o .
}`);
    await expectPruned('SELECT ?s WHERE { ?s :p ?o OPTIONAL { ?s :q ?w } FILTER(false) }', `SELECT ?s WHERE {
  FILTER ( FALSE )
}`);
  });

  it('should reduce an OPTIONAL whose condition is false to its left operand', async() => {
    const left = AF.createPattern(DF.variable('s'), DF.namedNode('ex://p'), DF.variable('o'));
    const right = AF.createPattern(DF.variable('s'), DF.namedNode('ex://q'), DF.variable('w'));
    const condition = AF.createTermExpression(DF.literal('false', DF.namedNode('http://www.w3.org/2001/XMLSchema#boolean')));
    await expect(prune(AF.createLeftJoin(left, right, condition))).resolves.toEqual(left);
  });

  it('should keep a SILENT SERVICE, which gives one solution if its endpoint fails, and empty another', async() => {
    await expectPruned('SELECT * WHERE { SERVICE SILENT :e { ?s :p ?o FILTER(false) } }', `SELECT ?o ?s WHERE {
  SERVICE SILENT <ex://e> {
    {
      ?s <ex://p> ?o .
      FILTER ( FALSE )
    }
  }
}`);
    await expectPruned('SELECT ?s WHERE { ?s :q ?w SERVICE :e { ?s :p ?o FILTER(false) } }', `SELECT ?s WHERE {
  FILTER ( FALSE )
}`);
  });

  it('should leave the pattern of a SERVICE as it is, as its endpoint gets it as SPARQL', async() => {
    const query = 'SELECT * WHERE { SERVICE :e { SELECT (COUNT(*) AS ?c) WHERE { ?s :p ?o FILTER(false) } } }';
    const pruned = await prune(parseQuery(prefixes + query));
    expect(JSON.stringify(pruned)).not.toContain('"input":[]');
    expect(generateValidQuery(pruned)).toContain('?s <ex://p> ?o .');
  });

  it('should turn EXISTS of an empty pattern into false, and NOT EXISTS into true', async() => {
    await expectPruned('SELECT ?s WHERE { ?s :p ?o FILTER(EXISTS { ?s :q ?w FILTER(false) }) }', `SELECT ?s WHERE {
  FILTER ( FALSE )
}`);
    await expectPruned('SELECT ?s WHERE { ?s :p ?o FILTER(NOT EXISTS { ?s :q ?w FILTER(false) }) }', `SELECT ?s WHERE {
  ?s <ex://p> ?o .
  FILTER ( TRUE )
}`);
  });

  it('should empty an operation that certainly binds a variable to no term, as IRI joined with literal', async() => {
    await expectPruned('SELECT * WHERE { VALUES ?x { :a } VALUES ?x { "l" } }', `SELECT ?x WHERE {
  FILTER ( FALSE )
}`);
  });

  it('should read an EXISTS pattern in the solution it is evaluated for', async() => {
    // Alone, the pattern certainly binds ?x to no term; the solution of the EXISTS binds it to a literal.
    const query = 'SELECT * WHERE { VALUES ?x { "l" } FILTER EXISTS { VALUES ?y { 1 } FILTER(isLiteral(?x)) } }';
    await expectPruned(query, `SELECT ?x WHERE {
  VALUES ?x {
    "l"
  }
  FILTER ( EXISTS {
    {
      VALUES ?y {
        "1"^^<http://www.w3.org/2001/XMLSchema#integer>
      }
      FILTER ( ISLITERAL( ?x ) )
    }
  }
  )
}`);
  });

  it('should empty a VALUES without columns and rows', async() => {
    await expect(prune(AF.createJoin([ AF.createValues([], []), AF.createBgp([]) ]))).resolves
      .toEqual(AF.createUnion([]));
  });

  it('should keep the solution modifiers of the query', async() => {
    await expectPruned('SELECT DISTINCT ?s WHERE { ?s :p ?o FILTER(false) } LIMIT 5', `SELECT DISTINCT ?s WHERE {
  FILTER ( FALSE )
}
LIMIT 5`);
  });

  describe('for terms of the shapes that functions declare', () => {
    /**
     * Bind ?s to the IRI of the template `http://ex.org/<kind>/{?<kind>}` for every `?<kind>` of a pattern.
     * @param kind The fixed text of the template, and the name of the variable.
     * @return The pattern, as an operation that binds ?s to an IRI in every solution.
     */
    const view = (kind: string): string => `{
      ?x :${kind} ?${kind}
      BIND(<internal://mapping/to-iri>("http://base.org/", "iri", "http://ex.org/${kind}/", ?${kind}) AS ?s)
      FILTER(ISIRI(?s))
    }`;

    it('should prune a join of IRIs of templates that never give the same IRI', async() => {
      await expectPruned(`SELECT * WHERE { ${view('stop')} ${view('route')} }`, `SELECT ?route ?s ?stop ?x WHERE {
  FILTER ( FALSE )
}`);
    });

    it('should keep a join of IRIs of templates that can give the same IRI', async() => {
      const pruned = await prune(parseQuery(`${prefixes}SELECT * WHERE { ${view('stop')} ${view('stop')} }`));
      expect(generateValidQuery(pruned)).toContain('http://ex.org/stop/');
    });

    it('should prune a branch of a union on which a constant never matches', async() => {
      const query = `SELECT ?s WHERE {
        { ${view('stop')} FILTER(SAMETERM(?s, <http://ex.org/route/1>)) }
        UNION
        { ${view('route')} FILTER(SAMETERM(?s, <http://ex.org/route/1>)) }
      }`;
      const pruned = generateValidQuery(await prune(parseQuery(prefixes + query)));
      expect(pruned).not.toContain('http://ex.org/stop/');
      expect(pruned).toContain('http://ex.org/route/');
    });

    it('should keep the branches of a union below a condition, which it does not push into them', async() => {
      const query = `SELECT ?s WHERE {
        { ${view('stop')} UNION ${view('route')} }
        FILTER(SAMETERM(?s, <http://ex.org/route/1>))
      }`;
      const pruned = generateValidQuery(await prune(parseQuery(prefixes + query)));
      expect(pruned).toContain('http://ex.org/stop/');
      expect(pruned).toContain('http://ex.org/route/');
    });

    it('should prune a union below a condition that none of its branches matches', async() => {
      await expectPruned(`SELECT ?s WHERE {
        { ${view('stop')} UNION ${view('route')} }
        FILTER(SAMETERM(?s, <http://ex.org/trip/1>))
      }`, `SELECT ?s WHERE {
  FILTER ( FALSE )
}`);
    });

    it('should prune a condition that a call is the same term as a constant that does not fit its shape', async() => {
      // The form that a pushed-down assertion leaves, once nothing reads the bind of the call
      const condition = (iri: string): string => `{
        ?x :stop ?stop
        FILTER(SAMETERM(<internal://mapping/to-iri>("http://base.org/", "iri", "http://ex.org/stop/", ?stop), <${iri}>))
      }`;
      await expectPruned(`SELECT * WHERE ${condition('http://ex.org/route/1')}`, `SELECT ?stop ?x WHERE {
  FILTER ( FALSE )
}`);
      const pruned = await prune(parseQuery(`${prefixes}SELECT * WHERE ${condition('http://ex.org/stop/1')}`));
      expect(generateValidQuery(pruned)).toContain('http://ex.org/stop/');
    });

    it('should keep a join on a call of a function that declares no shape, or that no actor creates', async() => {
      const opaque = (kind: string): string => `{
        ?x :${kind} ?${kind}
        BIND(<http://ex.org/unknown>("http://ex.org/${kind}/", ?${kind}) AS ?s)
        FILTER(ISIRI(?s))
      }`;
      const pruned = await prune(parseQuery(`${prefixes}SELECT * WHERE { ${opaque('stop')} ${opaque('route')} }`));
      expect(generateValidQuery(pruned)).toContain('http://ex.org/stop/');
    });
  });
});
