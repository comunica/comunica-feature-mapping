import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import { MappingAlgebraFactory } from '@comunica/utils-mapping';
import { assignOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import { generateValidQuery, parseQuery } from '../../utils-mapping/test/cpVars/sparql-util';
import { ActorOptimizeQueryOperationEliminateRedundantSelfJoins } from '../lib';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const MAF = new MappingAlgebraFactory(DF);
const prefixes = 'PREFIX : <ex://>\n';

describe('ActorOptimizeQueryOperationEliminateRedundantSelfJoins', () => {
  let actor: ActorOptimizeQueryOperationEliminateRedundantSelfJoins;
  let context: IActionContext;

  beforeEach(() => {
    actor = new ActorOptimizeQueryOperationEliminateRedundantSelfJoins({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  async function eliminate(operation: Algebra.Operation): Promise<Algebra.Operation> {
    return <Algebra.Operation> (await actor.run({ operation, context })).operation;
  }

  /**
   * Check the query without its redundant self-joins.
   * @param query The query, without prefixes.
   * @param expected The query without them.
   */
  async function expectEliminated(query: string, expected: string): Promise<void> {
    await expect(eliminate(parseQuery(prefixes + query)).then(generateValidQuery)).resolves.toBe(expected);
  }

  /**
   * Check that an operation has no redundant self-joins.
   * @param operation The operation.
   */
  async function expectUnchanged(operation: Algebra.Operation): Promise<void> {
    await expect(eliminate(operation)).resolves.toEqual(operation);
  }

  /**
   * Check that a query has no redundant self-joins.
   * @param query The query, without prefixes.
   */
  async function expectKept(query: string): Promise<void> {
    await expectUnchanged(parseQuery(prefixes + query));
  }

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it('should return an operation without DISTINCT as it is', async() => {
    const operation = parseQuery(`${prefixes}SELECT * WHERE { ?s a :C ; :name ?n }`);
    await expect(eliminate(operation)).resolves.toBe(operation);
  });

  it('should drop a DISTINCT operand that another operand implies', async() => {
    await expectEliminated(
      'SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C } } ?s a :C ; :name ?n }',
      `SELECT ?n ?s WHERE {
  ?s <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <ex://C> .
  ?s <ex://name> ?n .
}`,
    );
  });

  it('should keep one of two DISTINCT operands that imply each other', async() => {
    await expectEliminated(
      'SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C } } { SELECT DISTINCT ?s WHERE { ?s a :C } } }',
      `SELECT ?s WHERE {
  SELECT DISTINCT ?s WHERE {
    ?s <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <ex://C> .
  }
}`,
    );
  });

  it('should keep an operand that is no DISTINCT, or that the other operands do not imply', async() => {
    await expectKept('SELECT * WHERE { ?s a :C . { SELECT DISTINCT ?s ?n WHERE { ?s a :C ; :name ?n } } }');
    await expectKept('SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C } } ?s a :D }');
    await expectKept('SELECT * WHERE { { SELECT DISTINCT ?s ?o WHERE { ?s :p ?o } } ?s :p <ex://c> ; :q ?o }');
  });

  it('should keep an operand whose variables either operand may leave unbound', async() => {
    await expectKept(`SELECT * WHERE {
      { SELECT DISTINCT ?s ?n WHERE { ?s a :C OPTIONAL { ?s :name ?n } } } ?s a :C ; :name ?n
    }`);
    await expectKept('SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C } } ?o :p ?x OPTIONAL { ?s a :C } }');
  });

  it('should keep an operand if either operand is no conjunctive query', async() => {
    await expectKept('SELECT * WHERE { { SELECT DISTINCT ?s WHERE { { ?s a :C } UNION { ?s a :D } } } ?s a :C }');
    await expectKept(`SELECT * WHERE {
      { SELECT DISTINCT ?s WHERE { ?s a :C { ?s :p ?o } UNION { ?s :q ?o } } } ?s a :C
    }`);
    await expectKept('SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C } } { ?s a :C } UNION { ?s a :C } }');
  });

  it('should map the binds that the variables and conditions of an operand read onto equal binds', async() => {
    await expectEliminated(
      `SELECT * WHERE {
        { SELECT DISTINCT ?s ?l WHERE { ?s :name ?n BIND(STR(?n) AS ?u) BIND(UCASE(?u) AS ?l) BIND(LCASE(?n) AS ?x) FILTER(bound(?l)) } }
        { SELECT ?s ?l WHERE { ?s :name ?m ; :age ?a BIND(STR(?m) AS ?v) BIND(UCASE(?v) AS ?l) FILTER(bound(?l)) } }
      }`,
      `SELECT ?l ?s WHERE {
  SELECT ?s ?l WHERE {
    {
      ?s <ex://name> ?m .
      ?s <ex://age> ?a .
      BIND( STR( ?m ) AS ?v )
      BIND( UCASE( ?v ) AS ?l )
    }
    FILTER ( BOUND( ?l ) )
  }
}`,
    );
    await expectKept(`SELECT * WHERE {
      { SELECT DISTINCT ?s ?l WHERE { ?s :name ?n BIND(STR(?n) AS ?l) FILTER(bound(?l)) } }
      { SELECT ?s ?l WHERE { ?s :name ?m BIND(UCASE(?m) AS ?l) FILTER(bound(?l)) } }
    }`);
  });

  it('should only keep an operand with conditions that the other operand does not have', async() => {
    await expectEliminated(
      'SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C FILTER(true) } } ?s a :C }',
      `SELECT ?s WHERE {
  ?s <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <ex://C> .
}`,
    );
    await expectKept('SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C FILTER(isIRI(?s)) } } ?s a :C }');
  });

  it('should drop a condition that a variable is bound that the operand binds in every solution', async() => {
    await expectEliminated(
      'SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C FILTER(bound(?s)) } } ?s a :C }',
      `SELECT ?s WHERE {
  ?s <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <ex://C> .
}`,
    );
    await expectKept('SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C FILTER(!bound(?s)) } } ?s a :C }');
  });

  describe('within a DISTINCT or REDUCED', () => {
    it('should drop an operand that is no DISTINCT', async() => {
      await expectEliminated(
        'SELECT DISTINCT * WHERE { { SELECT ?s WHERE { ?s a :C } } ?s a :C ; :name ?n }',
        `SELECT DISTINCT ?n ?s WHERE {
  ?s <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <ex://C> .
  ?s <ex://name> ?n .
}`,
      );
      await expectEliminated(
        'SELECT REDUCED * WHERE { { { SELECT ?s WHERE { ?s a :C } } ?s a :C ; :name ?n } UNION { ?s a :D } }',
        `SELECT REDUCED ?n ?s WHERE {
  {
    ?s <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <ex://C> .
    ?s <ex://name> ?n .
  }
  UNION {
    ?s <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <ex://D> .
  }
}`,
      );
    });

    it('should keep an operand that is no DISTINCT within an operation that counts solutions', async() => {
      await expectKept('SELECT DISTINCT * WHERE { { SELECT * WHERE { ?s a :C . ?s a :C ; :name ?n } LIMIT 1 } }');
      await expectKept(`SELECT DISTINCT ?s ?count WHERE {
        { SELECT ?s (COUNT(*) AS ?count) WHERE { ?s a :C . ?s a :C ; :name ?n } GROUP BY ?s }
      }`);
    });

    it('should bind the variables of a dropped operand that its shared variables determine', async() => {
      await expectEliminated(
        `SELECT DISTINCT ?s ?city WHERE {
          ?s :city ?c BIND(?c AS ?key)
          { SELECT ?city ?key WHERE { ?t :city ?city BIND(?city AS ?key) } }
        }`,
        `SELECT DISTINCT ?s ( ?c AS ?city ) WHERE {
  ?s <ex://city> ?c .
  BIND( ?c AS ?key )
}`,
      );
      await expectEliminated(
        `SELECT DISTINCT ?s ?city WHERE {
          ?s :city :Ghent BIND(:Ghent AS ?key)
          { SELECT ?city ?key WHERE { ?t :city ?city BIND(?city AS ?key) } }
        }`,
        `SELECT DISTINCT ?s ( <ex://Ghent> AS ?city ) WHERE {
  ?s <ex://city> <ex://Ghent> .
  BIND( <ex://Ghent> AS ?key )
}`,
      );
      await expectEliminated(
        `SELECT DISTINCT ?s ?name ?type WHERE {
          ?s :name ?name BIND(:Person AS ?t)
          { SELECT ?s ?type WHERE { ?s :name ?n BIND(:Person AS ?type) } }
        }`,
        `SELECT DISTINCT ?s ?name ( <ex://Person> AS ?type ) WHERE {
  ?s <ex://name> ?name .
  BIND( <ex://Person> AS ?t )
}`,
      );
    });

    it('should compute the binds of a dropped operand that the other operand has no equal of', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?key ?a ?b WHERE { ?t :city ?city BIND(?city AS ?key) BIND(?city AS ?a) BIND(?a AS ?b) } }
          { ?s :city ?c BIND(?c AS ?key) }
        }`,
        `SELECT DISTINCT ( ?c AS ?a ) ( ?a AS ?b ) ?c ?key ?s WHERE {
  ?s <ex://city> ?c .
  BIND( ?c AS ?key )
}`,
      );
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          ?s :name ?name { SELECT ?s ?string WHERE { ?s :name ?n BIND(STR(?s) AS ?string) } }
        }`,
        `SELECT DISTINCT ?name ?s ( STR( ?s ) AS ?string ) WHERE {
  ?s <ex://name> ?name .
}`,
      );
      await expectKept(`SELECT DISTINCT * WHERE {
        { SELECT ?key ?b WHERE { ?t :city ?city BIND(?city AS ?key) BIND(?city AS ?hidden) BIND(?hidden AS ?b) } }
        { ?s :city ?c BIND(?c AS ?key) }
      }`);
    });

    it('should search on past a homomorphism onto a variable that the other operand hides', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?key ?v WHERE { ?t :p ?key BIND(:c AS ?v) FILTER(?v = :c) } }
          { SELECT ?key ?w WHERE { ?s :p ?key BIND(:c AS ?h) BIND(:c AS ?w) FILTER(?h = :c) FILTER(?w = :c) } }
        }`,
        `SELECT DISTINCT ?key ( ?w AS ?v ) ?w WHERE {
  SELECT ?key ?w WHERE {
    {
      ?s <ex://p> ?key .
      BIND( <ex://c> AS ?h )
      BIND( <ex://c> AS ?w )
    }
    FILTER ( ( ( ?h = <ex://c> ) && ( ?w = <ex://c> ) ) )
  }
}`,
      );
    });

    it('should drop several operands, binding the variables of a later one first', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?key ?a WHERE { ?t :city ?a BIND(?a AS ?key) } }
          { SELECT ?key ?b WHERE { ?u :city ?b BIND(?b AS ?key) } }
          { ?s :city ?c BIND(?c AS ?key) }
        }`,
        `SELECT DISTINCT ( ?c AS ?b ) ( ?b AS ?a ) ?c ?key ?s WHERE {
  ?s <ex://city> ?c .
  BIND( ?c AS ?key )
}`,
      );
    });

    it('should keep an operand within an operation with a fresh term per solution', async() => {
      await expectKept(`SELECT DISTINCT ?s ?b WHERE {
        ?s a :C ; :name ?m . { SELECT ?s WHERE { ?s a :C ; :name ?n } } BIND(BNODE() AS ?b)
      }`);
      await expectKept(`SELECT DISTINCT ?s WHERE {
        ?s a :C ; :name ?m . { SELECT ?s WHERE { ?s a :C ; :name ?n } } FILTER(RAND() < 0.5)
      }`);
      const [ s, n ] = [ 's', 'n' ].map(name => DF.variable(name));
      const join = AF.createJoin([
        AF.createPattern(s, DF.namedNode('ex:name'), n),
        AF.createProject(AF.createPattern(s, DF.namedNode('ex:name'), DF.variable('m')), [ s ]),
      ]);
      const constructOf = (object: RDF.Term): Algebra.Operation =>
        AF.createDistinct(AF.createConstruct(join, [ AF.createPattern(s, DF.namedNode('ex:p'), object) ]));
      await expectUnchanged(constructOf(DF.blankNode('b')));
      await expect(eliminate(constructOf(n))).resolves.toEqual(AF.createDistinct(AF.createConstruct(
        AF.createJoin([ join.input[0] ]),
        [ AF.createPattern(s, DF.namedNode('ex:p'), n) ],
      )));
    });

    it('should keep an operand that may leave a shared variable unbound', async() => {
      await expectKept(`SELECT DISTINCT * WHERE {
        { SELECT ?s ?label WHERE { ?s a :C BIND(STR(?s) AS ?label) } } ?s a :C ; :label ?label
      }`);
    });

    it('should keep an operand with variables that its shared variables do not determine', async() => {
      await expectKept(`SELECT DISTINCT * WHERE {
        ?s :city ?c BIND(?c AS ?key)
        { SELECT ?t ?city ?key WHERE { ?t :city ?city BIND(?city AS ?key) } }
      }`);
    });

    it('should keep an operand with variables that map onto variables the other operand may leave unbound', async() => {
      await expectKept(`SELECT DISTINCT * WHERE {
        { SELECT ?s ?key WHERE { ?s :city ?c BIND(?c AS ?key) } }
        { SELECT ?city ?key WHERE { ?t :city ?city BIND(?city AS ?key) } }
      }`);
    });

    it('should keep an operand that shares variables with a third one that the other may leave unbound', async() => {
      await expectKept(`SELECT DISTINCT * WHERE {
        ?s :city ?c BIND(?c AS ?key)
        { SELECT ?city ?key WHERE { ?t :city ?city BIND(?city AS ?key) } }
        ?city :name ?name
      }`);
    });
  });

  describe('with variables of which the join key determines the string value', () => {
    const toLiteral = (variable: string): string =>
      `<internal://mapping/to-literal>(<http://www.w3.org/2001/XMLSchema#string>, ?${variable})`;
    const toIri = (variable: string): string => `<internal://mapping/to-iri>("ex://", "iri", ?${variable})`;
    // A person with the key of their city, and a city with its key, which joins only on a bound key, as a lowering does
    const person = `{ ?s :city ?c BIND(${toLiteral('c')} AS ?key) FILTER(bound(?key)) }`;
    const city = `{ SELECT ?key ?city WHERE { ?t :city ?city BIND(${toLiteral('city')} AS ?key) FILTER(bound(?key)) } }`;
    const cityIri = `BIND(${toIri('city')} AS ?iri)`;

    it('should bind a variable that is only read through its string value to one with that string value', async() => {
      await expectEliminated(
        `SELECT DISTINCT ?s ?iri WHERE { ${person} ${city} ${cityIri} BIND(STR(?city) AS ?unused) }`,
        `SELECT DISTINCT ?s ?iri WHERE {
  {
    {
      ?s <ex://city> ?c .
      BIND( <internal://mapping/to-literal> ( <http://www.w3.org/2001/XMLSchema#string> , ?c ) AS ?key )
    }
    FILTER ( BOUND( ?key ) )
  }
  BIND( ?c AS ?city )
  BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , ?city ) AS ?iri )
  BIND( STR( ?city ) AS ?unused )
}`,
      );
      await expectEliminated(
        `SELECT DISTINCT ?s ?iri WHERE {
          {
            ?s :city ?c BIND(${toLiteral('c')} AS ?other) BIND(${toLiteral('c')} AS ?copied) BIND(?copied AS ?key)
            FILTER(bound(?key))
          }
          { SELECT ?key ?iri WHERE { ?t :city ?city BIND(${toLiteral('city')} AS ?key) FILTER(bound(?key)) ${cityIri} } }
        }`,
        `SELECT DISTINCT ?s ( <internal://mapping/to-iri> ( "ex://" , "iri" , ?c ) AS ?iri ) WHERE {
  {
    ?s <ex://city> ?c .
    BIND( <internal://mapping/to-literal> ( <http://www.w3.org/2001/XMLSchema#string> , ?c ) AS ?other )
    BIND( <internal://mapping/to-literal> ( <http://www.w3.org/2001/XMLSchema#string> , ?c ) AS ?copied )
    BIND( ?copied AS ?key )
  }
  FILTER ( BOUND( ?key ) )
}`,
      );
    });

    it('should keep an operand with a variable whose term is read', async() => {
      await expectKept(`SELECT DISTINCT ?s ?city WHERE { ${person} ${city} }`);
      await expectKept(`SELECT DISTINCT ?s ?iri WHERE { ${person} ${city} ${cityIri} FILTER(isLiteral(?city)) }`);
      await expectKept(`SELECT DISTINCT ?s ?iri WHERE {
        ${person}
        { SELECT ?key ?city WHERE { ?t :city ?city BIND(${toLiteral('city')} AS ?key) FILTER(bound(?key) && isLiteral(?city)) } }
        ${cityIri}
      }`);
      await expectKept(`SELECT DISTINCT ?s ?iri WHERE { ${person} ${city} ${cityIri} } ORDER BY ?city`);
      await expectKept(`SELECT DISTINCT ?iri ?count WHERE {
        { SELECT ?iri (COUNT(*) AS ?count) WHERE { ${person} ${city} ${cityIri} } GROUP BY ?iri }
      }`);
    });

    it('should keep an operand whose solutions are counted', async() => {
      await expectKept(`SELECT ?s ?iri WHERE {
        ${person} { SELECT DISTINCT ?key ?city WHERE { ?t :city ?city BIND(${toLiteral('city')} AS ?key) FILTER(bound(?key)) } }
        ${cityIri}
      }`);
    });

    it('should read the terms that operations above the join read', async() => {
      await expectEliminated(
        `SELECT DISTINCT ?s ?iri WHERE { ${person} ${city} ${cityIri} } ORDER BY ?iri LIMIT 1`,
        `SELECT DISTINCT ?s ( <internal://mapping/to-iri> ( "ex://" , "iri" , ?city ) AS ?iri ) WHERE {
  {
    {
      ?s <ex://city> ?c .
      BIND( <internal://mapping/to-literal> ( <http://www.w3.org/2001/XMLSchema#string> , ?c ) AS ?key )
    }
    FILTER ( BOUND( ?key ) )
  }
  BIND( ?c AS ?city )
}
ORDER BY ASC ( ?iri )
LIMIT 1`,
      );
      await expectEliminated(
        `SELECT DISTINCT ?s ?iri WHERE { { ${person} ${city} ${cityIri} } UNION { ?s :p ?iri } }`,
        `SELECT DISTINCT ?s ?iri WHERE {
  {
    {
      {
        ?s <ex://city> ?c .
        BIND( <internal://mapping/to-literal> ( <http://www.w3.org/2001/XMLSchema#string> , ?c ) AS ?key )
      }
      FILTER ( BOUND( ?key ) )
    }
    BIND( ?c AS ?city )
    BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , ?city ) AS ?iri )
  }
  UNION {
    ?s <ex://p> ?iri .
  }
}`,
      );
      await expectEliminated(
        `SELECT DISTINCT ?s ?iri WHERE { ${person} ${city} ${cityIri} OPTIONAL { ?s :name ?n FILTER(?n != "") } }`,
        `SELECT DISTINCT ?s ?iri WHERE {
  {
    {
      {
        ?s <ex://city> ?c .
        BIND( <internal://mapping/to-literal> ( <http://www.w3.org/2001/XMLSchema#string> , ?c ) AS ?key )
      }
      FILTER ( BOUND( ?key ) )
    }
    BIND( ?c AS ?city )
    BIND( <internal://mapping/to-iri> ( "ex://" , "iri" , ?city ) AS ?iri )
  }
  OPTIONAL {
    ?s <ex://name> ?n .
    FILTER ( ( ?n != "" ) )
  }
}`,
      );
    });
  });

  it('should keep an operand with an expression that reads a variable out of scope, or is unstable', async() => {
    await expectKept('SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C FILTER(bound(?x)) } } ?s a :C }');
    await expectKept('SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C BIND(?x AS ?y) } } ?s a :C }');
    await expectKept('SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s a :C BIND(RAND() AS ?y) } } ?s a :C }');
  });

  it('should keep an operand that binds a variable that another of its operations binds too', async() => {
    await expectKept(`SELECT * WHERE {
      { SELECT DISTINCT ?s ?n WHERE { { ?s :p ?x BIND(STR(?x) AS ?n) } { ?s :name ?n } } }
      ?s :p ?x . ?s :name ?n BIND(STR(?x) AS ?m) FILTER(sameTerm(?m, ?n))
    }`);
  });

  it('should tell apart the variables that projections hide', async() => {
    await expectEliminated(
      `SELECT * WHERE {
        { SELECT DISTINCT ?s WHERE { { SELECT ?s WHERE { ?s :p ?h } } { SELECT REDUCED ?s WHERE { ?s :q ?h } } } }
        ?s :p ?a ; :q ?b
      }`,
      `SELECT ?a ?b ?s WHERE {
  ?s <ex://p> ?a .
  ?s <ex://q> ?b .
}`,
    );
  });

  it('should map the variables within triple terms', async() => {
    await expectEliminated(
      'SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s :says <<( ?x :p ?y )>> } } ?s :says <<( ?a :p :c )>> }',
      `SELECT ?a ?s WHERE {
  ?s <ex://says> <<( ?a <ex://p> <ex://c> )>> .
}`,
    );
    await expectKept(`SELECT * WHERE {
      { SELECT DISTINCT ?s WHERE { ?s :says <<( ?x :p ?y )>> } } ?s :says <<( ?a :q :c )>>
    }`);
    await expectKept('SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s :says <<( ?x :p ?y )>> } } ?s :says ?o }');
  });

  it('should only map a graph variable onto a named graph', async() => {
    const [ s, g, h ] = [ 's', 'g', 'h' ].map(name => DF.variable(name));
    const typePattern = (graph: RDF.Term): Algebra.Pattern =>
      AF.createPattern(s, DF.namedNode('ex:a'), DF.namedNode('ex:C'), graph);
    const implied = AF.createDistinct(AF.createProject(typePattern(g), [ s ]));
    await expect(eliminate(AF.createJoin([ implied, typePattern(h) ])))
      .resolves.toEqual(AF.createJoin([ typePattern(h) ]));
    await expectUnchanged(AF.createJoin([ implied, typePattern(DF.defaultGraph()) ]));
  });

  it('should map variables named like properties of objects', async() => {
    await expectEliminated(
      'SELECT * WHERE { { SELECT DISTINCT ?constructor WHERE { ?constructor :p ?toString } } ?constructor :p ?x }',
      `SELECT ?constructor ?x WHERE {
  ?constructor <ex://p> ?x .
}`,
    );
  });

  it('should give up on a search that tries too many homomorphisms', async() => {
    const star = (predicate: string, count: number): string => Array.from({ length: count }, (_, index) =>
      `?s ?${predicate}${index} ?${predicate}o${index} .`).join(' ');
    await expectKept(`SELECT * WHERE {
      { SELECT DISTINCT ?s WHERE { ${star('p', 8)} FILTER(?po0 = 1) } }
      ${star('q', 12)}
    }`);
  });

  it('should leave the patterns of an EXISTS as they are', async() => {
    await expectKept('SELECT * WHERE { ?o :p ?x FILTER EXISTS { { SELECT DISTINCT ?s WHERE { ?s a :C } } ?s a :C } }');
  });

  describe('with sources', () => {
    const [ s, n, a, b, c, r ] = [ 's', 'n', 'a', 'b', 'c', 'r' ].map(name => DF.variable(name));
    const logicalSource = { sourceUrl: 'people.csv', referenceFormulation: 'ex:csv' };
    const idReference = [{ variable: a, reference: 'id' }];
    const idAndNameReferences = [{ variable: b, reference: 'id' }, { variable: c, reference: 'name' }];

    /**
     * Create the DISTINCT operation of the subjects that a SOURCE gives.
     * @param mappingSource The SOURCE, which binds ?a.
     * @return The operation.
     */
    function distinctSubjects(mappingSource: MappingSource): Algebra.Operation {
      return AF.createDistinct(AF.createProject(AF.createExtend(mappingSource, s, AF.createTermExpression(a)), [ s ]));
    }

    /**
     * Create the subjects and names that a SOURCE gives.
     * @param mappingSource The SOURCE, which binds ?b and ?c.
     * @return The operation.
     */
    function subjectsAndNames(mappingSource: MappingSource): Algebra.Operation {
      const withName = AF.createExtend(mappingSource, n, AF.createTermExpression(c));
      return AF.createExtend(withName, s, AF.createTermExpression(b));
    }

    const implied = distinctSubjects(MAF.createMappingSource(logicalSource, idReference));

    it('should drop an operand whose SOURCE another one reads the same references of', async() => {
      const kept = subjectsAndNames(MAF.createMappingSource(logicalSource, [
        { variable: c, reference: 'name' },
        { variable: r, reference: 'id' },
        { variable: b, reference: 'id' },
      ]));
      await expect(eliminate(AF.createJoin([ implied, kept ]))).resolves.toEqual(AF.createJoin([ kept ]));
    });

    it('should map the record variable of a SOURCE onto that of the other one only', async() => {
      const withRecord = distinctSubjects(MAF.createMappingSource(logicalSource, idReference, r));
      const otherWithRecord = subjectsAndNames(
        MAF.createMappingSource(logicalSource, idAndNameReferences, DF.variable('q')),
      );
      await expect(eliminate(AF.createJoin([ withRecord, otherWithRecord ])))
        .resolves.toEqual(AF.createJoin([ otherWithRecord ]));
      await expectUnchanged(AF.createJoin([
        withRecord,
        subjectsAndNames(MAF.createMappingSource(logicalSource, idAndNameReferences)),
      ]));
    });

    it('should keep an operand whose SOURCE reads other records than that of the other one', async() => {
      for (const other of [
        { ...logicalSource, sourceUrl: 'other.csv' },
        { ...logicalSource, referenceFormulation: 'ex:json' },
        { ...logicalSource, iterator: '$[*]' },
      ]) {
        await expectUnchanged(AF.createJoin([
          implied,
          subjectsAndNames(MAF.createMappingSource(other, idAndNameReferences)),
        ]));
      }
      const inContext = (mappingSource: MappingSource, user: string): MappingSource =>
        ({ ...mappingSource, metadata: { sourceContext: new ActionContext({ user }) }});
      await expectUnchanged(AF.createJoin([
        distinctSubjects(inContext(MAF.createMappingSource(logicalSource, idReference), 'a')),
        subjectsAndNames(inContext(MAF.createMappingSource(logicalSource, idAndNameReferences), 'b')),
      ]));
    });

    it('should keep an operand whose atoms only other kinds of atoms read the data of', async() => {
      const pattern = AF.createPattern(c, DF.namedNode('ex:p'), b);
      await expectUnchanged(AF.createJoin([ implied, AF.createExtend(pattern, s, AF.createTermExpression(b)) ]));
    });

    it('should only drop an operand over the same source of quad patterns', async() => {
      const source = { source: <any> { referenceValue: 'source' }};
      const otherSource = { source: <any> { referenceValue: 'other' }};
      const pattern = AF.createPattern(s, DF.namedNode('ex:p'), n);
      const impliedOver = (assigned: typeof source): Algebra.Operation =>
        AF.createDistinct(AF.createProject(assignOperationSource(pattern, assigned), [ s ]));
      const kept = assignOperationSource(pattern, source);
      await expect(eliminate(AF.createJoin([ impliedOver(source), kept ]))).resolves.toEqual(AF.createJoin([ kept ]));
      await expectUnchanged(AF.createJoin([ impliedOver(otherSource), kept ]));
    });
  });
});
