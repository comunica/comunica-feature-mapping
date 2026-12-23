import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import type { MappingSource } from '@comunica/utils-mapping';
import {
  datatypeString,
  FUNCTION_MAPPING_TO_IRI,
  FUNCTION_MAPPING_TO_LITERAL,
  getMappingSources,
  MappingAlgebraFactory,
} from '@comunica/utils-mapping';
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

  it('should return an operation without DISTINCT or REDUCED as it is', async() => {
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
        `SELECT DISTINCT ( ?c AS ?a ) ( ?c AS ?b ) ?c ?key ?s WHERE {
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
      // A bind that the dropped operand hides is written out where another one reads it
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?key ?b WHERE {
            ?t :city ?city BIND(?city AS ?key) BIND(STR(?city) AS ?hidden) BIND(UCASE(?hidden) AS ?b)
          } }
          { ?s :city ?c BIND(?c AS ?key) }
        }`,
        `SELECT DISTINCT ( UCASE( STR( ?c ) ) AS ?b ) ?c ?key ?s WHERE {
  ?s <ex://city> ?c .
  BIND( ?c AS ?key )
}`,
      );
      // ?hidden maps onto the group of ?key, so its copy is bound to a variable of that group
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?key ?b WHERE { ?t :city ?city BIND(?city AS ?key) BIND(?city AS ?hidden) BIND(?hidden AS ?b) } }
          { ?s :city ?c BIND(?c AS ?key) }
        }`,
        `SELECT DISTINCT ( ?c AS ?b ) ?c ?key ?s WHERE {
  ?s <ex://city> ?c .
  BIND( ?c AS ?key )
}`,
      );
    });

    it('should compute a bind over the images of the variables that it copies', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :city ?c BIND(?c AS ?key) }
          { SELECT ?key ?city ?upper ?lower WHERE {
            ?t :city ?city BIND(?city AS ?key) BIND(UCASE(?city) AS ?upper) BIND(LCASE(?upper) AS ?lower)
          } }
        }`,
        `SELECT DISTINCT ?c ( ?c AS ?city ) ?key ( UCASE( ?c ) AS ?upper ) ?s ( LCASE( ?upper ) AS ?lower ) WHERE {
  ?s <ex://city> ?c .
  BIND( ?c AS ?key )
}`,
      );
    });

    it('should compute a bind over a hidden copy of another variable that it computes', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :city ?key }
          { SELECT ?key ?upper ?lower ?copy WHERE {
            ?t :city ?key BIND(UCASE(?key) AS ?upper) BIND(?upper AS ?hidden) BIND(LCASE(?hidden) AS ?lower)
            BIND(?hidden AS ?copy)
          } }
        }`,
        `SELECT DISTINCT ( UCASE( ?key ) AS ?upper ) ?key ( ?upper AS ?copy ) ?s ( LCASE( ?upper ) AS ?lower ) WHERE {
  ?s <ex://city> ?key .
}`,
      );
    });

    it('should not take a variable that it computes for a bound one, as its bind may raise an error', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :city ?key }
          { SELECT ?key ?upper ?both WHERE {
            ?t :city ?key BIND(UCASE(?key) AS ?upper) BIND(BOUND(?upper) && BOUND(?key) AS ?both)
          } }
        }`,
        `SELECT DISTINCT ( UCASE( ?key ) AS ?upper ) ?key ?s ( BOUND( ?upper ) AS ?both ) WHERE {
  ?s <ex://city> ?key .
}`,
      );
    });

    it('should keep an operand with a condition on a NaN, which is not equal to itself', async() => {
      await expectKept(`SELECT DISTINCT * WHERE {
        { ?s :p ?x FILTER(sameTerm(?x, "NaN"^^<http://www.w3.org/2001/XMLSchema#double>)) }
        { SELECT ?s WHERE { ?s :p ?y FILTER(?y = "NaN"^^<http://www.w3.org/2001/XMLSchema#double>) } }
      }`);
    });

    it('should write a term into a computed bind as an expression takes it, or keep the operand', async() => {
      // The to-iri function inserts the text of a term in place of a part that it encodes, which then folds
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          ?s :name "a b" BIND("a b" AS ?key)
          { SELECT ?key ?iri WHERE {
            ?t :name ?n BIND(?n AS ?key) BIND(<internal://mapping/to-iri>("ex://", "iri", "ex://p/", ?n) AS ?iri)
          } }
        }`,
        `SELECT DISTINCT ( <ex://p/a%20b> AS ?iri ) ?key ?s WHERE {
  ?s <ex://name> "a b" .
  BIND( "a b" AS ?key )
}`,
      );
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          ?s :name "a b" BIND("a b" AS ?key)
          { SELECT ?s ?key ?iri WHERE {
            ?s :name ?n BIND(?n AS ?key) BIND(<internal://mapping/to-iri>("ex://", "iri", "ex://p/", ?n, "/", ?s) AS ?iri)
          } }
        }`,
        `SELECT DISTINCT ( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://p/" , "a%20b" , "/" , ?s ) AS ?iri ) ?key ?s WHERE {
  ?s <ex://name> "a b" .
  BIND( "a b" AS ?key )
}`,
      );
      // The to-iri function of an unknown encoding has no text for a term in place of a part it encodes, so it reads a
      // variable that is that term, if there is one
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          ?s :name "a b" BIND("a b" AS ?key)
          { SELECT ?key ?iri WHERE {
            ?t :name ?n BIND(?n AS ?key) BIND(<internal://mapping/to-iri>("ex://", "unknown", "ex://p/", ?n) AS ?iri)
          } }
        }`,
        `SELECT DISTINCT ( <internal://mapping/to-iri> ( "ex://" , "unknown" , "ex://p/" , ?key ) AS ?iri ) ?key ?s WHERE {
  ?s <ex://name> "a b" .
  BIND( "a b" AS ?key )
}`,
      );
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          ?s :name "a b" BIND(TRIPLE(:a, :b, "a b") AS ?key)
          { SELECT ?key ?n ?iri WHERE {
            ?t :name ?n BIND(TRIPLE(:a, :b, ?n) AS ?key)
            BIND(<internal://mapping/to-iri>("ex://", "unknown", "ex://p/", ?n) AS ?iri)
          } }
        }`,
        `SELECT DISTINCT ( "a b" AS ?n ) ?key ( <internal://mapping/to-iri> ( "ex://" , "unknown" , "ex://p/" , ?n ) AS ?iri ) ?s WHERE {
  ?s <ex://name> "a b" .
  BIND( TRIPLE( <ex://a> , <ex://b> , "a b" ) AS ?key )
}`,
      );
      await expectKept(`SELECT DISTINCT * WHERE {
        ?s :name "a b" BIND(TRIPLE(:a, :b, "a b") AS ?key)
        { SELECT ?key ?iri WHERE {
          ?t :name ?n BIND(TRIPLE(:a, :b, ?n) AS ?key)
          BIND(<internal://mapping/to-iri>("ex://", "unknown", "ex://p/", ?n) AS ?iri)
        } }
      }`);
    });

    it('should not take a variable that the other operand hides for one that the dropped operand computes', async() => {
      // ?x maps onto the hidden ?q of the other operand, which its conjunctive query names like ?hidden0 here, so it is
      // read from ?t instead
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?s ?t ?x ?hidden0 WHERE { ?s :p ?x BIND(TRIPLE(:a, :b, ?x) AS ?t) BIND(STR(?s) AS ?hidden0) } }
          { SELECT ?s ?t WHERE { ?s :p ?q BIND(TRIPLE(:a, :b, ?q) AS ?t) } }
        }`,
        `SELECT DISTINCT ( OBJECT( ?t ) AS ?x ) ?s ?t ( STR( ?s ) AS ?hidden0 ) WHERE {
  SELECT ?s ( TRIPLE( <ex://a> , <ex://b> , ?q ) AS ?t ) WHERE {
    ?s <ex://p> ?q .
  }
}`,
      );
    });

    it('should map binds and conditions onto those of the other operand up to its copies', async() => {
      // The other operand reaches ?key through a copy, which the dropped operand computes directly
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :city ?c BIND(STR(?c) AS ?k0) BIND(?k0 AS ?key) FILTER(BOUND(?key)) }
          { SELECT ?key WHERE { ?t :city ?city BIND(STR(?city) AS ?key) FILTER(BOUND(?key)) } }
        }`,
        `SELECT DISTINCT ?c ?k0 ?key ?s WHERE {
  {
    ?s <ex://city> ?c .
    BIND( STR( ?c ) AS ?k0 )
    BIND( ?k0 AS ?key )
  }
  FILTER ( BOUND( ?key ) )
}`,
      );
      // A shared variable that one operand binds by a copy and the other by an atom, or that both bind by copies the
      // other way around
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :city ?c BIND(?c AS ?key) }
          { SELECT ?key WHERE { ?t :city ?key } }
        }`,
        `SELECT DISTINCT ?c ?key ?s WHERE {
  ?s <ex://city> ?c .
  BIND( ?c AS ?key )
}`,
      );
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :city ?a BIND(?a AS ?b) }
          { SELECT ?a ?b WHERE { ?t :city ?b BIND(?b AS ?a) } }
        }`,
        `SELECT DISTINCT ?a ?b ?s WHERE {
  ?s <ex://city> ?a .
  BIND( ?a AS ?b )
}`,
      );
      // And a condition maps onto one that reads another variable of the same group
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :city ?c BIND(?c AS ?k0) BIND(?k0 AS ?key) FILTER(?k0 != "x") }
          { SELECT ?key WHERE { ?t :city ?city BIND(?city AS ?key) FILTER(?key != "x") } }
        }`,
        `SELECT DISTINCT ?c ?k0 ?key ?s WHERE {
  {
    ?s <ex://city> ?c .
    BIND( ?c AS ?k0 )
    BIND( ?k0 AS ?key )
  }
  FILTER ( ( ?k0 != "x" ) )
}`,
      );
    });

    it('should write the image of a variable into an access of a triple term as the variable itself', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :p ?o BIND(?o AS ?key) }
          { SELECT ?key ?subject WHERE { ?t :p ?q BIND(?q AS ?key) BIND(SUBJECT(?q) AS ?subject) } }
        }`,
        `SELECT DISTINCT ?key ?o ?s ( SUBJECT( ?o ) AS ?subject ) WHERE {
  ?s <ex://p> ?o .
  BIND( ?o AS ?key )
}`,
      );
    });

    it('should keep an operand that binds a shared variable to another constant', async() => {
      await expectKept(`SELECT DISTINCT * WHERE {
        { ?s :p ?o BIND(:a AS ?key) }
        { SELECT ?key WHERE { ?t :p ?u BIND(:b AS ?key) } }
      }`);
    });

    it('should map a copy onto the group of the variable that it copies', async() => {
      // ?name maps onto the ?key of the other operand, so the copy of ?name into ?key holds there as it is
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :city ?c BIND(STR(?c) AS ?key) FILTER(BOUND(?key)) }
          { SELECT ?key ?name WHERE {
            ?t :city ?city BIND(STR(?city) AS ?name) BIND(?name AS ?key) FILTER(BOUND(?key))
          } }
        }`,
        `SELECT DISTINCT ?c ?key ( ?key AS ?name ) ?s WHERE {
  {
    ?s <ex://city> ?c .
    BIND( STR( ?c ) AS ?key )
  }
  FILTER ( BOUND( ?key ) )
}`,
      );
      // Also where the copied variable is one of an atom
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :city ?c FILTER(?c != "x") }
          { SELECT ?s WHERE { ?s :city ?city BIND(?city AS ?copy) FILTER(?copy != "x") } }
        }`,
        `SELECT DISTINCT ?c ?s WHERE {
  ?s <ex://city> ?c .
  FILTER ( ( ?c != "x" ) )
}`,
      );
    });

    it('should search on past an atom that gives a bind another value', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?key ?v WHERE { ?t :p ?v BIND(TRIPLE(:a, :b, ?v) AS ?key) } }
          { ?s :p ?h . ?u :p ?w BIND(TRIPLE(:a, :b, ?w) AS ?key) }
        }`,
        `SELECT DISTINCT ?h ?key ?s ?u ( ?w AS ?v ) ?w WHERE {
  ?s <ex://p> ?h .
  ?u <ex://p> ?w .
  BIND( TRIPLE( <ex://a> , <ex://b> , ?w ) AS ?key )
}`,
      );
    });

    it('should take the calls of a hidden variable for the calls of its value', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :name ?m BIND(UCASE(STR(?m)) AS ?key) FILTER(BOUND(?key) && ?key != "X") }
          { SELECT ?key WHERE {
            ?t :name ?n BIND(STR(?n) AS ?h) BIND(UCASE(?h) AS ?key) FILTER(BOUND(?key) && UCASE(?h) != "X")
          } }
        }`,
        `SELECT DISTINCT ?key ?m ?s WHERE {
  {
    ?s <ex://name> ?m .
    BIND( UCASE( STR( ?m ) ) AS ?key )
  }
  FILTER ( ( BOUND( ?key ) && ( ?key != "X" ) ) )
}`,
      );
    });

    it('should map a constant and a condition onto what the conditions of the other operand make equal', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :p ?m FILTER(sameTerm(?m, :c)) }
          { SELECT ?s WHERE { ?s :p :c } }
        }`,
        `SELECT DISTINCT ( <ex://c> AS ?m ) ?s WHERE {
  SELECT ?s WHERE {
    ?s <ex://p> <ex://c> .
  }
}`,
      );
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :p ?m ; :q ?o FILTER(sameTerm(?m, ?o) && ?o != "x") }
          { SELECT ?s ?m WHERE { ?s :p ?m FILTER(?m != "x") } }
        }`,
        `SELECT DISTINCT ?m ?o ?s WHERE {
  ?s <ex://p> ?m .
  ?s <ex://q> ?o .
  FILTER ( ( SAMETERM( ?m , ?o ) && ( ?o != "x" ) ) )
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

    it('should keep an operand that binds a variable that the other one lists without binding it', async() => {
      await expectKept(`SELECT DISTINCT * WHERE {
        { SELECT ?s ?x WHERE { ?s :p ?o ; :q ?w } }
        { SELECT ?s ?x WHERE { ?s :p ?o BIND(?s AS ?x) } }
      }`);
    });

    it('should keep an operand if the other one reads a variable where a sub-SELECT leaves it unbound', async() => {
      await expectKept(`SELECT DISTINCT * WHERE {
        { SELECT ?s ?x WHERE { ?s :p ?o ; :q ?x FILTER(COALESCE(?x = 1, true)) } }
        { SELECT ?s ?x WHERE { { { SELECT ?s ?x WHERE { ?s :p ?o } } FILTER(COALESCE(?x = 1, true)) } ?s :q ?x } }
      }`);
    });

    it('should keep an operand with variables that its shared variables do not determine', async() => {
      await expectKept(`SELECT DISTINCT * WHERE {
        ?s :city ?c BIND(?c AS ?key)
        { SELECT ?t ?city ?key WHERE { ?t :city ?city BIND(?city AS ?key) } }
      }`);
    });

    it('should take a variable that maps onto a hidden constant for a bound one', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?s ?o WHERE { ?s :p ?m ; :q ?o FILTER(sameTerm(?m, :c)) } }
          { SELECT ?s ?bound WHERE { ?s :p ?n FILTER(sameTerm(?n, :c)) BIND(BOUND(?n) AS ?bound) } }
        }`,
        `SELECT DISTINCT ( TRUE AS ?bound ) ?o ?s WHERE {
  SELECT ?s ?o WHERE {
    ?s <ex://p> ?m .
    ?s <ex://q> ?o .
    FILTER ( SAMETERM( ?m , <ex://c> ) )
  }
}`,
      );
    });

    it('should read a variable that the other operand hides from a triple term that it always binds', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?s ?key WHERE { ?s :city ?c BIND(TRIPLE(:a, :b, ?c) AS ?key) } }
          { SELECT ?city ?key WHERE { ?t :city ?city BIND(TRIPLE(:a, :b, ?city) AS ?key) } }
        }`,
        `SELECT DISTINCT ( OBJECT( ?key ) AS ?city ) ?key ?s WHERE {
  SELECT ?s ( TRIPLE( <ex://a> , <ex://b> , ?c ) AS ?key ) WHERE {
    ?s <ex://city> ?c .
  }
}`,
      );
      // Also from one within it
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?s ?key WHERE { ?s :city ?c BIND(TRIPLE(:a, :b, TRIPLE(:c, :d, ?c)) AS ?key) } }
          { SELECT ?name ?key WHERE {
            ?t :city ?city BIND(TRIPLE(:a, :b, TRIPLE(:c, :d, ?city)) AS ?key) BIND(STR(?city) AS ?name)
          } }
        }`,
        `SELECT DISTINCT ?key ( STR( OBJECT( OBJECT( ?key ) ) ) AS ?name ) ?s WHERE {
  SELECT ?s ( TRIPLE( <ex://a> , <ex://b> , TRIPLE( <ex://c> , <ex://d> , ?c ) ) AS ?key ) WHERE {
    ?s <ex://city> ?c .
  }
}`,
      );
    });

    it('should only read a variable from a triple term that is always bound', async() => {
      // Where ?c is no subject, ?pair is unbound, but ?name is not
      const createQuery = (condition: string): string => `SELECT DISTINCT * WHERE {
        { SELECT ?key ?pair WHERE {
          ?s :city ?c BIND(TRIPLE(?c, :b, ?c) AS ?pair) BIND(<internal://mapping/to-literal>(:type, "city ", ?c) AS ?key)
          FILTER(${condition})
        } }
        { SELECT ?key ?name WHERE {
          ?t :city ?city BIND(<internal://mapping/to-literal>(:type, "city ", ?city) AS ?key) FILTER(BOUND(?key))
          BIND(STR(?city) AS ?name)
        } }
      }`;
      await expectKept(createQuery('BOUND(?key)'));
      await expectEliminated(createQuery('BOUND(?key) && BOUND(?pair)'), `SELECT DISTINCT ?key ( STR( SUBJECT( ?pair ) ) AS ?name ) ?pair WHERE {
  SELECT ?key ?pair WHERE {
    {
      ?s <ex://city> ?c .
      BIND( TRIPLE( ?c , <ex://b> , ?c ) AS ?pair )
      BIND( <internal://mapping/to-literal> ( <ex://type> , "city " , ?c ) AS ?key )
    }
    FILTER ( ( BOUND( ?key ) && BOUND( ?pair ) ) )
  }
}`);
    });

    it('should not encode a variable in place of a part that to-iri inserts as it is', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :city ?key BIND(UCASE(?key) AS ?upper) FILTER(BOUND(?upper)) }
          { SELECT ?key ?iri WHERE {
            ?t :city ?key BIND(<internal://mapping/to-iri>("ex://", "iri", "ex://t/", UCASE(?key), "/", ?key) AS ?iri)
          } }
        }`,
        `SELECT DISTINCT ( <internal://mapping/to-iri> ( "ex://" , "iri" , "ex://t/" , STR( ?upper ) , "/" , ?key ) AS ?iri ) ?key ?s ?upper WHERE {
  {
    ?s <ex://city> ?key .
    BIND( UCASE( ?key ) AS ?upper )
  }
  FILTER ( BOUND( ?upper ) )
}`,
      );
    });

    it('should keep an operand with a variable that takes too many calls to compute', async() => {
      // Each hidden bind reads the previous one twice, so writing them out doubles the calls
      const createQuery = (length: number): string => `SELECT DISTINCT * WHERE {
        { ?s :city ?h0 }
        { SELECT ?h0 ?last WHERE {
          ?t :city ?h0 ${Array.from({ length }, (_, i) => `BIND(CONCAT(?h${i}, ?h${i}) AS ?h${i + 1})`).join(' ')}
          BIND(STR(?h${length}) AS ?last)
        } }
      }`;
      await expectEliminated(createQuery(2), `SELECT DISTINCT ?h0 ( STR( CONCAT( CONCAT( ?h0 , ?h0 ) , CONCAT( ?h0 , ?h0 ) ) ) AS ?last ) ?s WHERE {
  ?s <ex://city> ?h0 .
}`);
      await expectKept(createQuery(30));

      // A bind that has that many calls by itself is written as long as it was
      const alternatives = Array.from({ length: 600 }, (_, i) => `?key = ${i}`).join(' || ');
      const query = parseQuery(`${prefixes}SELECT DISTINCT * WHERE {
        { ?s :city ?key } { SELECT ?key ?b WHERE { ?t :city ?key BIND(${alternatives} AS ?b) } }
      }`);
      await expect(eliminate(query)).resolves.not.toEqual(query);
    });

    it('should map a variable onto one that the other operand binds to the same term as a hidden one', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?s ?key WHERE { ?s :city ?c BIND(?c AS ?key) } }
          { SELECT ?city ?key WHERE { ?t :city ?city BIND(?city AS ?key) } }
        }`,
        `SELECT DISTINCT ( ?key AS ?city ) ?key ?s WHERE {
  SELECT ?s ( ?c AS ?key ) WHERE {
    ?s <ex://city> ?c .
  }
}`,
      );
    });

    it('should take calls of a function on equal arguments for one value', async() => {
      // ?a and ?b are the same call, so that ?b is a copy of ?a, which the other operand has too
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :name ?m BIND(UCASE(?m) AS ?key) FILTER(BOUND(?key)) }
          { SELECT ?key ?b WHERE {
            ?t :name ?n BIND(UCASE(?n) AS ?key) FILTER(BOUND(?key)) BIND(?n AS ?copy) BIND(UCASE(?copy) AS ?b)
          } }
        }`,
        `SELECT DISTINCT ( ?key AS ?b ) ?key ?m ?s WHERE {
  {
    ?s <ex://name> ?m .
    BIND( UCASE( ?m ) AS ?key )
  }
  FILTER ( BOUND( ?key ) )
}`,
      );
    });

    it('should bind the parts that a triple term determines', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :name ?m BIND(TRIPLE(:a, :b, ?m) AS ?key) }
          { SELECT ?key ?n WHERE { ?t :name ?n BIND(TRIPLE(:a, :b, ?n) AS ?key) } }
        }`,
        `SELECT DISTINCT ?key ?m ( ?m AS ?n ) ?s WHERE {
  ?s <ex://name> ?m .
  BIND( TRIPLE( <ex://a> , <ex://b> , ?m ) AS ?key )
}`,
      );
    });

    it('should bind the variables that a sameTerm equates with shared ones', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :p ?m ; :q ?o FILTER(sameTerm(?m, ?o)) }
          { SELECT ?m ?n WHERE { ?t :p ?m ; :q ?n FILTER(sameTerm(?m, ?n)) } }
        }`,
        `SELECT DISTINCT ?m ( ?m AS ?n ) ?o ?s WHERE {
  ?s <ex://p> ?m .
  ?s <ex://q> ?o .
  FILTER ( SAMETERM( ?m , ?o ) )
}`,
      );
    });

    it('should drop an operand without the sameTerm conditions of the other one on shared variables', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :p ?m FILTER(sameTerm(?m, :c)) }
          { SELECT ?s ?m WHERE { ?s :p ?m } }
        }`,
        `SELECT DISTINCT ?m ?s WHERE {
  ?s <ex://p> ?m .
  FILTER ( SAMETERM( ?m , <ex://c> ) )
}`,
      );
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :p ?m ; :q ?o FILTER(sameTerm(?m, ?o)) }
          { SELECT ?s ?o WHERE { ?s :q ?o } }
        }`,
        `SELECT DISTINCT ?m ?o ?s WHERE {
  ?s <ex://p> ?m .
  ?s <ex://q> ?o .
  FILTER ( SAMETERM( ?m , ?o ) )
}`,
      );
    });

    it('should map a variable onto the constant that a hidden one is', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { SELECT ?s ?key WHERE { ?s :p ?m ; :q ?key FILTER(sameTerm(?m, :c)) } }
          { SELECT ?key ?n WHERE { ?t :p ?n ; :q ?key FILTER(sameTerm(?n, :c)) } }
        }`,
        `SELECT DISTINCT ?key ( <ex://c> AS ?n ) ?s WHERE {
  SELECT ?s ?key WHERE {
    ?s <ex://p> ?m .
    ?s <ex://q> ?key .
    FILTER ( SAMETERM( ?m , <ex://c> ) )
  }
}`,
      );
    });

    it('should construct a variable that maps onto a triple term of variables', async() => {
      await expectEliminated(
        `SELECT DISTINCT * WHERE {
          { ?s :p <<( ?a :b ?c )>> BIND(TRIPLE(:a, :b, <<( ?a :b ?c )>>) AS ?key) }
          { SELECT ?key ?x WHERE { ?t :p ?x BIND(TRIPLE(:a, :b, ?x) AS ?key) } }
        }`,
        `SELECT DISTINCT ?a ?c ?key ?s ( TRIPLE( ?a , <ex://b> , ?c ) AS ?x ) WHERE {
  ?s <ex://p> <<( ?a <ex://b> ?c )>> .
  BIND( TRIPLE( <ex://a> , <ex://b> , <<( ?a <ex://b> ?c )>> ) AS ?key )
}`,
      );
    });

    it('should keep an operand whose conditions contradict its binds', async() => {
      await expectKept(`SELECT DISTINCT * WHERE {
        { ?s :p ?o BIND(:a AS ?key) FILTER(sameTerm(?key, :b)) }
        { SELECT ?key WHERE { ?t :p ?u BIND(:a AS ?key) FILTER(sameTerm(?key, :b)) } }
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
    // Also where the other operand holds no variables
    await expectEliminated(
      'SELECT * WHERE { { SELECT DISTINCT ?s WHERE { ?s :says <<( ?x :p :c )>> } } ?s :says <<( :a :p :c )>> }',
      `SELECT ?s WHERE {
  ?s <ex://says> <<( <ex://a> <ex://p> <ex://c> )>> .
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

    describe('joined on keys of a template', () => {
      const [ city, key, o ] = [ 'city', 'key', 'o' ].map(name => DF.variable(name));
      const stringFacts = { naturalDatatypes: [ datatypeString.value ]};

      /**
       * Create a key of the template `city {city}`, as a join condition of two such templates gives it.
       * @param variable The variable of the city.
       * @return The call of to-literal.
       */
      function cityKey(variable: RDF.Variable): Algebra.Expression {
        const args = [ datatypeString, DF.literal('city '), variable ].map(term => AF.createTermExpression(term));
        return AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_LITERAL), args);
      }

      /**
       * Bind the key of an operand, in every solution.
       * @param input The operand.
       * @param keyOf Gives the key of a variable.
       * @param variable The variable of the city.
       * @return The operand with its key.
       */
      function withKey(input: MappingSource, keyOf: typeof cityKey, variable: RDF.Variable): Algebra.Operation {
        return AF.createFilter(
          AF.createExtend(input, key, keyOf(variable)),
          AF.createOperatorExpression('bound', [ AF.createTermExpression(key) ]),
        );
      }

      /**
       * Join a child that reads the cities of people with a parent that gives an object per city.
       * @param facts What the reference formulation declares about every reference.
       * @param keyOf Gives the key of a variable.
       * @return The join, within a DISTINCT.
       */
      function joinOnKeys(facts: object, keyOf: typeof cityKey = cityKey): Algebra.Operation {
        const referenceFacts = { id: facts, city: facts };
        const sourceOf = (references: { variable: RDF.Variable; reference: string }[]): MappingSource =>
          ({ ...MAF.createMappingSource(logicalSource, references), metadata: { referenceFacts }});
        const childReferences = [{ variable: s, reference: 'id' }, { variable: city, reference: 'city' }];
        const child = withKey(sourceOf(childReferences), keyOf, city);
        const parent = AF.createExtend(withKey(sourceOf([{ variable: a, reference: 'city' }]), keyOf, a), o, AF
          .createTermExpression(a));
        return AF.createDistinct(AF.createJoin([ child, AF.createProject(parent, [ key, o ]) ]));
      }

      it('should drop an operand whose key determines its parts, which are their string values', async() => {
        expect(getMappingSources(await eliminate(joinOnKeys(stringFacts)))).toHaveLength(1);
      });

      it('should keep an operand whose parts are not known to be their string values, or are encoded', async() => {
        expect(getMappingSources(await eliminate(joinOnKeys({})))).toHaveLength(2);
        const cityIri = (variable: RDF.Variable): Algebra.Expression => AF.createNamedExpression(
          DF.namedNode(FUNCTION_MAPPING_TO_IRI),
          [ DF.literal('ex:'), DF.literal('iri'), DF.literal('ex:city/'), variable ]
            .map(term => AF.createTermExpression(term)),
        );
        expect(getMappingSources(await eliminate(joinOnKeys(stringFacts, cityIri)))).toHaveLength(2);
      });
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
