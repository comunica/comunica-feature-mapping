import { ActorQueryParseSparql } from '@comunica/actor-query-parse-sparql';
import type { IUnfoldPatternOptions } from '@comunica/actor-query-source-identify-rml';
import { createViewDefinitions, unfoldPattern } from '@comunica/actor-query-source-identify-rml';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { Parser, Store } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { termToString } from 'rdf-string';
import { matchPatternMappings, QUAD_TERM_NAMES, TRIPLE_TERM_NAMES } from 'rdf-terms';
import { QueryEngine } from '../lib/QueryEngine';

const DF = new DataFactory();
// The factory of quads that an instantiation may make invalid, such as with a literal subject
const BQF = new DataFactory<RDF.BaseQuad>();
const AF = new AlgebraFactory(DF);
const PREFIXES = 'PREFIX : <http://ex.org/> PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>';
const DATA = ':a :data 1 . :b :data 2 . :a :other :o1 . :b :other :o2 .';
const TRIPLE_TERM_DATA = ':a :data <<( :x :y :z )>> . :b :data <<( :x :y2 :z2 )>> . :c :data 3 .';
const CONSTRUCT = 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y }';

/**
 * A view of one construct operation, a quad pattern over it, and the data that its body is evaluated over.
 */
interface IUnfoldingCase {
  /**
   * The data, which is DATA by default.
   */
  data?: string;
  /**
   * The construct query, which is CONSTRUCT by default.
   */
  construct?: string;
  /**
   * The group of a select query with one quad pattern, which is `?s ?p ?o` by default.
   */
  pattern?: string;
  /**
   * The graph of each head, which a construct template can not write: an IRI, a variable, or the default graph.
   */
  headGraphs?: (RDF.NamedNode | RDF.Variable | undefined)[];
  options?: IUnfoldPatternOptions;
}

/**
 * Differential tests: the solutions of an unfolded pattern must be those of matching the pattern with the quads that
 * the construct operation generates, by the rules of RDF 1.2.
 */
describe('unfoldPattern over the quads of a construct operation', () => {
  const engine = new QueryEngine();
  const parser = new ActorQueryParseSparql({ name: 'parser', bus: new Bus({ name: 'bus' }) });
  const context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });

  /**
   * Parse a SPARQL query into algebra, in quad mode as Comunica does.
   * @param query The query, with the prefixes of the tests.
   * @return The operation of the query.
   */
  async function parse(query: string): Promise<Algebra.Operation> {
    return (await parser.run({ query: `${PREFIXES} ${query}`, context })).operation;
  }

  /**
   * Parse a query, and collect its operations of a type.
   * @param query The query.
   * @param type The type of the operations to collect.
   * @return The first operation of that type.
   */
  async function parseFirst<T extends Algebra.Operation>(query: string, type: string): Promise<T> {
    const operations: T[] = [];
    algebraUtils.transformer.visitObject(await parse(query), (value: Partial<T>) => {
      if (value.type === type) {
        operations.push(<T> value);
      }
    });
    return operations[0];
  }

  /**
   * Instantiate a template term with a solution.
   * @param term A term of a head.
   * @param solution A solution of the body.
   * @return The term, or undefined if a variable is unbound or a triple term would not be valid.
   */
  function instantiate(term: RDF.Term, solution: RDF.Bindings): RDF.Term | undefined {
    if (term.termType === 'Variable') {
      return solution.get(term);
    }
    if (term.termType === 'Quad') {
      const [ subject, predicate, object ] = TRIPLE_TERM_NAMES.map(position => instantiate(term[position], solution));
      return subject && predicate && object && isValid(subject, 'subject') && isValid(predicate, 'predicate') ?
        BQF.quad(subject, predicate, object) :
        undefined;
    }
    return term;
  }

  /**
   * Check if a position of a quad admits a term, in RDF 1.2.
   * @param term A term.
   * @param position A position of a quad.
   * @return If the term is valid there.
   */
  function isValid(term: RDF.Term, position: string): boolean {
    switch (position) {
      case 'subject':
        return term.termType === 'NamedNode' || term.termType === 'BlankNode';
      case 'predicate':
        return term.termType === 'NamedNode';
      case 'graph':
        return term.termType === 'NamedNode' || term.termType === 'BlankNode' || term.termType === 'DefaultGraph';
      default:
        return true;
    }
  }

  /**
   * Serialize a solution, so that solutions can be compared.
   * @param solution The terms of the variables.
   * @return The variables and their terms, sorted.
   */
  function serialize(solution: Iterable<[string, RDF.Term]>): string {
    return [ ...solution ].map(([ name, term ]) => `?${name}=${termToString(term)}`).sort().join(' ');
  }

  /**
   * Compute the expected and actual solutions of a case.
   * @param unfoldingCase The case.
   * @return The serialized solutions of matching the generated quads, and of evaluating the unfolded pattern.
   */
  async function evaluate(unfoldingCase: IUnfoldingCase): Promise<{ expected: string[]; actual: string[] }> {
    const {
      data = DATA,
      construct: constructQuery = CONSTRUCT,
      pattern: patternGroup = '?s ?p ?o',
      headGraphs = [],
      options = {},
    } = unfoldingCase;
    const store = new Store(new Parser({ format: 'application/trig*' })
      .parse(`@prefix : <http://ex.org/> . @prefix xsd: <http://www.w3.org/2001/XMLSchema#> . ${data}`));
    const construct = await parseFirst<Algebra.Construct>(constructQuery, Algebra.Types.CONSTRUCT);
    construct.template = construct.template.map(({ subject, predicate, object }, index) =>
      AF.createPattern(subject, predicate, object, headGraphs[index] ?? DF.defaultGraph()));
    const pattern = await parseFirst<Algebra.Pattern>(`SELECT * { ${patternGroup} }`, Algebra.Types.PATTERN);

    // The quads that the construct operation generates
    const solutions = await (await engine.queryBindings(construct.input, { sources: [ store ]})).toArray();
    const quads = new Map<string, RDF.BaseQuad>();
    for (const solution of solutions) {
      for (const head of construct.template) {
        const terms = QUAD_TERM_NAMES.flatMap((position) => {
          const term = instantiate(head[position], solution);
          return term && isValid(term, position) ? [ term ] : [];
        });
        if (terms.length === QUAD_TERM_NAMES.length) {
          const [ subject, predicate, object, graph ] = terms;
          const quad = BQF.quad(subject, predicate, object, graph);
          quads.set(termToString(quad), quad);
        }
      }
    }

    // The solutions of matching the pattern with those quads
    const isUnionOfGraphs = options.unionDefaultGraph && pattern.graph.termType === 'DefaultGraph';
    const expected = [ ...quads.values() ].flatMap((quad) => {
      // A graph variable does not match the default graph, and the union of all graphs matches any graph
      const solution = (pattern.graph.termType !== 'Variable' || quad.graph.termType !== 'DefaultGraph') &&
        matchPatternMappings(quad, isUnionOfGraphs ?
          AF.createPattern(pattern.subject, pattern.predicate, pattern.object, quad.graph) :
          pattern, { returnMappings: true });
      return solution ? [ serialize(Object.entries(solution)) ] : [];
    }).sort();

    const unfolded = unfoldPattern(pattern, createViewDefinitions([ construct ], DF), DF, options);
    const actual = (await (await engine.queryBindings(unfolded, { sources: [ store ]})).toArray())
      .map(bindings => serialize([ ...bindings ].map(([ variable, term ]) => [ variable.value, term ])))
      .sort();
    return { expected, actual };
  }

  it.each<[string, IUnfoldingCase]>([
    // Triple terms in the pattern, the head, or the data
    [ 'a pattern with a ground triple term, over a head variable', {
      data: TRIPLE_TERM_DATA,
      pattern: '?s :p <<( :x :y :z )>>',
    }],
    [ 'a pattern with a triple term with variables, over a head variable', {
      data: TRIPLE_TERM_DATA,
      pattern: '?s :p <<( ?a ?b ?c )>>',
    }],
    [ 'a pattern with a triple term with a repeated variable', {
      data: `${TRIPLE_TERM_DATA} :d :data <<( :x :y :x )>> .`,
      pattern: '?s :p <<( ?a ?b ?a )>>',
    }],
    [ 'a pattern with a triple term, over a triple term that the body builds', {
      construct: 'CONSTRUCT { ?x :p ?t } WHERE { ?x :data ?y BIND(TRIPLE(?x, :q, ?y) AS ?t) }',
      pattern: '?s :p <<( ?a :q ?b )>>',
    }],
    [ 'a head with a triple term with variables', {
      construct: 'CONSTRUCT { ?x :p <<( ?x :q ?y )>> } WHERE { ?x :data ?y }',
    }],
    [ 'a head with a triple term, under a pattern with a triple term', {
      construct: 'CONSTRUCT { ?x :p <<( ?x :q ?y )>> } WHERE { ?x :data ?y }',
      pattern: '?s :p <<( ?s :q ?b )>>',
    }],
    [ 'a head with a triple term, under a pattern with a ground triple term', {
      construct: 'CONSTRUCT { ?x :p <<( ?x :q ?y )>> } WHERE { ?x :data ?y }',
      pattern: '?s :p <<( :a :q 1 )>>',
    }],
    [ 'a head with a triple term with a variable named like a pattern variable', {
      construct: 'CONSTRUCT { ?x :p <<( ?s :q :c )>> } WHERE { ?x :data ?y BIND(:zz AS ?s) }',
    }],
    [ 'a head with a ground triple term', {
      construct: 'CONSTRUCT { ?x :p <<( :a :q :b )>> } WHERE { ?x :data ?y }',
    }],
    // Instantiations that are no valid quads
    [ 'a literal subject', {
      construct: 'CONSTRUCT { ?y :p ?x } WHERE { ?x :data ?y }',
    }],
    [ 'a triple term subject', {
      data: TRIPLE_TERM_DATA,
      construct: 'CONSTRUCT { ?y :p ?x } WHERE { ?x :data ?y }',
    }],
    [ 'a literal predicate', {
      construct: 'CONSTRUCT { ?x ?y :o } WHERE { ?x :data ?y }',
    }],
    [ 'a blank node predicate', {
      data: `${DATA} :c :data _:b .`,
      construct: 'CONSTRUCT { ?x ?y :o } WHERE { ?x :data ?y }',
    }],
    [ 'a literal graph', {
      construct: 'CONSTRUCT { ?x :p :o } WHERE { ?x :data ?y }',
      pattern: 'GRAPH ?g { ?s ?p ?o }',
      headGraphs: [ DF.variable('y') ],
    }],
    [ 'a literal graph under the union of all graphs', {
      construct: 'CONSTRUCT { ?x :p :o } WHERE { ?x :data ?y }',
      headGraphs: [ DF.variable('y') ],
      options: { unionDefaultGraph: true },
    }],
    [ 'a triple term with a literal subject', {
      construct: 'CONSTRUCT { ?x :p <<( ?y :q :o )>> } WHERE { ?x :data ?y }',
    }],
    // Repeated variables and constants
    [ 'a repeated pattern variable', {
      data: `${DATA} :c :data :c .`,
      pattern: '?s :p ?s',
    }],
    [ 'repeated variables in both', {
      data: `${DATA} :c :data :c .`,
      construct: 'CONSTRUCT { ?x ?x ?y } WHERE { ?x :data ?y }',
      pattern: '?s ?s ?s',
    }],
    [ 'a repeated pattern variable over two head variables', {
      data: `${DATA} :c :data :c .`,
      construct: 'CONSTRUCT { ?x ?y ?x } WHERE { ?x :data ?y }',
      pattern: '?s ?s ?o',
    }],
    [ 'a pattern variable that meets a constant and a variable', {
      data: `${DATA} :c :data :c .`,
      construct: 'CONSTRUCT { :c :p ?y } WHERE { ?x :data ?y }',
      pattern: '?s ?p ?s',
    }],
    [ 'a literal that only has the same value', {
      data: ':a :data "01"^^xsd:integer . :b :data 1 .',
      pattern: '?s :p 1',
    }],
    // Graphs
    [ 'a graph variable over the default graph', {
      pattern: 'GRAPH ?g { ?s ?p ?o }',
    }],
    [ 'a graph variable that is also the subject', {
      pattern: 'GRAPH ?g { ?g ?p ?o }',
      headGraphs: [ DF.variable('x') ],
    }],
    [ 'a triple in two graphs under the union of all graphs', {
      construct: 'CONSTRUCT { ?x :p ?y . ?x :p ?y } WHERE { ?x :data ?y }',
      headGraphs: [ undefined, DF.namedNode('http://ex.org/g') ],
      options: { unionDefaultGraph: true },
    }],
    // Unbound head variables, and body variables
    [ 'a head variable that the body may leave unbound', {
      data: `${DATA} :c :data 3 .`,
      construct: 'CONSTRUCT { ?x :p ?z } WHERE { ?x :data ?y OPTIONAL { ?x :other ?z } }',
    }],
    [ 'a body variable named like a pattern variable', {
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y . ?x :other ?o }',
    }],
    [ 'a body with VALUES', {
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { VALUES (?x ?y) { (:a 1) (:b 2) (:c UNDEF) } }',
    }],
    [ 'a body with VALUES of a variable named like a pattern variable', {
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y VALUES ?o { 1 } }',
    }],
    [ 'a body with an aggregate', {
      construct: 'CONSTRUCT { ?x :p ?c } WHERE { { SELECT ?x (COUNT(?o) AS ?c) { ?x :other ?o } GROUP BY ?x } }',
    }],
    // SCRATCH
    [ 'X subselect local', {
      data: `${DATA} :a :other :a . :c :data :c .`,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { { SELECT ?x { ?x :data ?y } } ?x :other ?y }',
      pattern: '?s :p ?s',
    }],
    [ 'X minus', {
      data: ':a :data :o1 . :b :other :o1 . :a :r :z .',
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { { ?x :data ?o MINUS { ?y :other ?o } } ?y :r ?w }',
      pattern: '?s :p ?s',
    }],
    [ 'X not exists', {
      data: ':a :data :o1 . :b :other :o1 . :a :r :z .',
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { { ?x :data ?o FILTER NOT EXISTS { ?y :other ?o } } ?y :r ?w }',
      pattern: '?s :p ?s',
    }],
    [ 'X values', {
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { VALUES (?x ?y) { (:a :b) (:c :c) (:a UNDEF) } }',
      pattern: '?s :p ?s',
    }],
    [ 'X bind', {
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?z BIND(?x AS ?y) }',
      pattern: '?s :p ?s',
    }],
    [ 'X optional', {
      data: `${DATA} :a :other :a .`,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?z OPTIONAL { ?x :other ?y } }',
      pattern: '?s :p ?s',
    }],
    [ 'X group sample', {
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { { SELECT ?x (SAMPLE(?x) AS ?y) { ?x :data ?z } GROUP BY ?x } }',
      pattern: '?s :p ?s',
    }],
    [ 'X head vars named like fresh', {
      data: `${DATA} :c :data :c . :c :other :o3 .`,
      construct: 'CONSTRUCT { ?view0 :p ?view1 } WHERE { ?view0 :data ?view1 . ?view0 :other ?view2 }',
      pattern: '?s ?p ?s',
    }],
    [ 'X pattern var named view0', {
      data: `${DATA} :c :data :c .`,
      pattern: '?view0 ?p ?view0',
    }],
    [ 'X nested pattern var named view0', {
      data: TRIPLE_TERM_DATA,
      pattern: '?s ?p <<( ?view0 ?b ?c )>>',
    }],
    [ 'X nested pattern var named view0 bis', {
      data: TRIPLE_TERM_DATA,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y . ?x :data ?z }',
      pattern: '?view1 ?p <<( ?view0 ?b ?view2 )>>',
    }],
    [ 'X ordered subselect', {
      data: `${DATA} :c :data :c .`,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { { SELECT ?x ?y { ?x :data ?y } ORDER BY DESC(STR(?y)) LIMIT 1 } }',
      pattern: '?s :p ?s',
    }],
    [ 'X path', {
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data/^:data ?y }',
      pattern: '?s :p ?s',
    }],
    [ 'X union one-sided', {
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { { ?x :data ?o } UNION { ?y :data ?o } }',
      pattern: '?s :p ?s',
    }],
    [ 'X graph var named like pattern in union', {
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y BIND(:g AS ?s) }',
      headGraphs: [ DF.variable('s') ],
      options: { unionDefaultGraph: true },
    }],
    [ 'X exists using renamed vars', {
      data: `${DATA} :c :data :c . :c :other :c .`,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y FILTER EXISTS { ?x :other ?y } }',
      pattern: '?s :p ?s',
    }],
    [ 'X repeated head var unbound sometimes', {
      data: `${DATA} :c :data 3 . :a :other :a .`,
      construct: 'CONSTRUCT { ?z :p ?z } WHERE { ?x :data ?y OPTIONAL { ?x :other ?z } }',
      pattern: '?s ?p ?o',
    }],
    // Sets
    [ 'a quad that several solutions generate', {
      data: `${DATA} :a :data2 1 .`,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data|:data2 ?y }',
    }],
  ])('should match %s', async(_, unfoldingCase) => {
    const { expected, actual } = await evaluate(unfoldingCase);
    console.log(_, JSON.stringify(expected), JSON.stringify(actual));
    expect(actual).toEqual(expected);
  });

  it.each([
    [ 'M optional', `${DATA} :a :other :a .`, 'SELECT DISTINCT ?s { ?s :data ?z OPTIONAL { ?s :other ?s } }' ],
    [ 'M subselect', `${DATA} :a :other :a . :c :data :c .`, 'SELECT DISTINCT ?s { { SELECT ?s { ?s :data ?s } } ?s :other ?s }' ],
    [ 'M minus', ':a :data :o1 . :b :other :o1 . :a :r :z .', 'SELECT DISTINCT ?s { { ?s :data ?o MINUS { ?s :other ?o } } ?s :r ?w }' ],
    [ 'M union', DATA, 'SELECT DISTINCT ?s { { ?s :data ?o } UNION { ?s :data ?o } }' ],
    [ 'M bind', DATA, 'SELECT DISTINCT ?s { ?s :data ?z BIND(?s AS ?s) }' ],
  ])('merged %s', async(_, data, query) => {
    const store = new Store(new Parser({ format: 'application/trig*' })
      .parse(`@prefix : <http://ex.org/> . @prefix xsd: <http://www.w3.org/2001/XMLSchema#> . ${data}`));
    try {
      const r = (await (await engine.queryBindings(`${PREFIXES} ${query}`, { sources: [ store ]})).toArray()).map(b => b.toString());
      console.log(_, JSON.stringify(r));
    } catch (e: any) { console.log(_, 'ERROR', e.message); }
  });

  it('should reject a head with a blank node, which a construct operation generates anew per solution', async() => {
    await expect(evaluate({ construct: 'CONSTRUCT { _:b :p ?y } WHERE { ?x :data ?y }' }))
      .rejects.toThrow('A view definition can not generate blank nodes in its head, only terms of its body.');
  });

  it('should reject a body that generates fresh blank nodes, which differ for every unfolded pattern', async() => {
    await expect(evaluate({ construct: 'CONSTRUCT { ?x :p ?b } WHERE { ?x :data ?y BIND(BNODE() AS ?b) }' }))
      .rejects.toThrow('A view definition can not call BNODE, RAND, UUID or STRUUID in its body');
  });
});
