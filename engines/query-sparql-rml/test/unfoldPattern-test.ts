import { ActorQueryParseSparql } from '@comunica/actor-query-parse-sparql';
import type { IUnfoldPatternOptions } from '@comunica/actor-query-source-identify-rml';
import { unfoldPattern } from '@comunica/actor-query-source-identify-rml';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import type * as RDF from '@rdfjs/types';
import { Parser, Store } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { termToString } from 'rdf-string';
import { QUAD_TERM_NAMES, TRIPLE_TERM_NAMES } from 'rdf-terms';
import { QueryEngine } from '../lib/QueryEngine';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const PREFIXES = 'PREFIX : <http://ex.org/> PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>';
const DATA = ':a :data 1 . :b :data 2 . :a :other :o1 . :b :other :o2 .';
const TRIPLE_TERM_DATA = ':a :data <<( :x :y :z )>> . :b :data <<( :x :y2 :z2 )>> . :c :data 3 .';

/**
 * A view of one construct operation, a quad pattern over it, and the data that its body is evaluated over.
 */
interface IUnfoldingCase {
  data: string;
  construct: string;
  pattern: string;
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
   * Parse the first construct operation of a query.
   * @param query The query.
   * @return The construct operation.
   */
  async function parseConstruct(query: string): Promise<Algebra.Construct> {
    const constructs: Algebra.Construct[] = [];
    algebraUtils.visitOperation(await parse(query), {
      [Algebra.Types.CONSTRUCT]: { visitor: construct => constructs.push(construct) },
    });
    return constructs[0];
  }

  /**
   * Parse the first quad pattern of a query.
   * @param query The query.
   * @return The quad pattern.
   */
  async function parsePattern(query: string): Promise<Algebra.Pattern> {
    const patterns: Algebra.Pattern[] = [];
    algebraUtils.visitOperation(await parse(query), {
      [Algebra.Types.PATTERN]: { visitor: pattern => patterns.push(pattern) },
    });
    return patterns[0];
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
        DF.quad(<RDF.Quad_Subject> subject, <RDF.Quad_Predicate> predicate, <RDF.Quad_Object> object) :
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
   * Match a term of a pattern with a term of a quad.
   * @param patternTerm A term of the pattern.
   * @param term A term of a quad.
   * @param solution The terms of the pattern variables so far, which this extends.
   * @return If they match.
   */
  function match(patternTerm: RDF.Term, term: RDF.Term, solution: Map<string, RDF.Term>): boolean {
    if (patternTerm.termType === 'Variable') {
      const previous = solution.get(patternTerm.value);
      solution.set(patternTerm.value, term);
      return !previous || previous.equals(term);
    }
    if (patternTerm.termType === 'Quad') {
      return term.termType === 'Quad' &&
        TRIPLE_TERM_NAMES.every(position => match(patternTerm[position], term[position], solution));
    }
    return patternTerm.equals(term);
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
    const { data, construct: constructQuery, pattern: patternQuery, headGraphs = [], options = {}} = unfoldingCase;
    const store = new Store(new Parser({ format: 'application/trig*' })
      .parse(`@prefix : <http://ex.org/> . @prefix xsd: <http://www.w3.org/2001/XMLSchema#> . ${data}`));
    const construct = await parseConstruct(constructQuery);
    construct.template = construct.template.map(({ subject, predicate, object }, index) =>
      AF.createPattern(subject, predicate, object, headGraphs[index] ?? DF.defaultGraph()));
    const pattern = await parsePattern(patternQuery);

    // The quads that the construct operation generates
    const solutions = await (await engine.queryBindings(construct.input, { sources: [ store ]})).toArray();
    const quads = new Map<string, RDF.Quad>();
    let quadCount = 0;
    for (const solution of solutions) {
      for (const head of construct.template) {
        const terms = QUAD_TERM_NAMES.map(position => instantiate(head[position], solution));
        if (terms.every((term, index) => term && isValid(term, QUAD_TERM_NAMES[index]))) {
          const quad = DF.quad(
            <RDF.Quad_Subject> terms[0],
            <RDF.Quad_Predicate> terms[1],
            <RDF.Quad_Object> terms[2],
            <RDF.Quad_Graph> terms[3],
          );
          quads.set(options.asVirtualBag ? String(quadCount++) : termToString(quad), quad);
        }
      }
    }

    // The solutions of matching the pattern with those quads
    const matchedPositions = options.unionDefaultGraph && pattern.graph.termType === 'DefaultGraph' ?
      TRIPLE_TERM_NAMES :
      QUAD_TERM_NAMES;
    const expected = [ ...quads.values() ].flatMap((quad) => {
      const solution = new Map<string, RDF.Term>();
      const isMatch = (pattern.graph.termType === 'Variable' ? quad.graph.termType !== 'DefaultGraph' : true) &&
        matchedPositions.every(position => match(pattern[position], quad[position], solution));
      return isMatch ? [ serialize(solution) ] : [];
    }).sort();

    const unfolded = unfoldPattern(pattern, [ construct ], DF, options);
    const actual = (await (await engine.queryBindings(unfolded, { sources: [ store ]})).toArray())
      .map(bindings => serialize([ ...bindings ].map(([ variable, term ]) => [ variable.value, term ])))
      .sort();
    return { expected, actual };
  }

  it.each<[string, IUnfoldingCase]>([
    // Triple terms in the pattern, the head, or the data
    [ 'a pattern with a ground triple term, over a head variable', {
      data: TRIPLE_TERM_DATA,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s :p <<( :x :y :z )>> }',
    }],
    [ 'a pattern with a triple term with variables, over a head variable', {
      data: TRIPLE_TERM_DATA,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s :p <<( ?a ?b ?c )>> }',
    }],
    [ 'a pattern with a triple term with a repeated variable', {
      data: `${TRIPLE_TERM_DATA} :d :data <<( :x :y :x )>> .`,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s :p <<( ?a ?b ?a )>> }',
    }],
    [ 'a pattern with a triple term, over a triple term that the body builds', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p ?t } WHERE { ?x :data ?y BIND(TRIPLE(?x, :q, ?y) AS ?t) }',
      pattern: 'SELECT * { ?s :p <<( ?a :q ?b )>> }',
    }],
    [ 'a head with a triple term with variables', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p <<( ?x :q ?y )>> } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    [ 'a head with a triple term, under a pattern with a triple term', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p <<( ?x :q ?y )>> } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s :p <<( ?s :q ?b )>> }',
    }],
    [ 'a head with a triple term, under a pattern with a ground triple term', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p <<( ?x :q ?y )>> } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s :p <<( :a :q 1 )>> }',
    }],
    [ 'a head with a triple term with a variable named like a pattern variable', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p <<( ?s :q :c )>> } WHERE { ?x :data ?y BIND(:zz AS ?s) }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    [ 'a head with a ground triple term', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p <<( :a :q :b )>> } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    // Instantiations that are no valid quads
    [ 'a literal subject', {
      data: DATA,
      construct: 'CONSTRUCT { ?y :p ?x } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    [ 'a triple term subject', {
      data: TRIPLE_TERM_DATA,
      construct: 'CONSTRUCT { ?y :p ?x } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    [ 'a literal predicate', {
      data: DATA,
      construct: 'CONSTRUCT { ?x ?y :o } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    [ 'a blank node predicate', {
      data: DATA,
      construct: 'CONSTRUCT { ?x ?b :o } WHERE { ?x :data ?y BIND(BNODE() AS ?b) }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    [ 'a literal graph', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p :o } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { GRAPH ?g { ?s ?p ?o } }',
      headGraphs: [ DF.variable('y') ],
    }],
    [ 'a literal graph under the union of all graphs', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p :o } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?p ?o }',
      headGraphs: [ DF.variable('y') ],
      options: { unionDefaultGraph: true },
    }],
    [ 'a triple term with a literal subject', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p <<( ?y :q :o )>> } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    // Repeated variables and constants
    [ 'a repeated pattern variable', {
      data: `${DATA} :c :data :c .`,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s :p ?s }',
    }],
    [ 'repeated variables in both', {
      data: `${DATA} :c :data :c .`,
      construct: 'CONSTRUCT { ?x ?x ?y } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?s ?s }',
    }],
    [ 'a repeated pattern variable over two head variables', {
      data: `${DATA} :c :data :c .`,
      construct: 'CONSTRUCT { ?x ?y ?x } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?s ?o }',
    }],
    [ 'a pattern variable that meets a constant and a variable', {
      data: `${DATA} :c :data :c .`,
      construct: 'CONSTRUCT { :c :p ?y } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?p ?s }',
    }],
    [ 'a literal that only has the same value', {
      data: ':a :data "01"^^xsd:integer . :b :data 1 .',
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s :p 1 }',
    }],
    // Graphs
    [ 'a graph variable over the default graph', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { GRAPH ?g { ?s ?p ?o } }',
    }],
    [ 'a graph variable that is also the subject', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { GRAPH ?g { ?g ?p ?o } }',
      headGraphs: [ DF.variable('x') ],
    }],
    [ 'a triple in two graphs under the union of all graphs', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p ?y . ?x :p ?y } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?p ?o }',
      headGraphs: [ undefined, DF.namedNode('http://ex.org/g') ],
      options: { unionDefaultGraph: true },
    }],
    // Unbound head variables, and body variables
    [ 'a head variable that the body may leave unbound', {
      data: `${DATA} :c :data 3 .`,
      construct: 'CONSTRUCT { ?x :p ?z } WHERE { ?x :data ?y OPTIONAL { ?x :other ?z } }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    [ 'a body variable named like a pattern variable', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y . ?x :other ?o }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    [ 'a body with VALUES', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { VALUES (?x ?y) { (:a 1) (:b 2) (:c UNDEF) } }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    [ 'a body with VALUES of a variable named like a pattern variable', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data ?y VALUES ?o { 1 } }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    [ 'a body with an aggregate', {
      data: DATA,
      construct: 'CONSTRUCT { ?x :p ?c } WHERE { { SELECT ?x (COUNT(?o) AS ?c) { ?x :other ?o } GROUP BY ?x } }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
    // Bags
    [ 'a bag', {
      data: `${DATA} :a :data2 1 .`,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data|:data2 ?y }',
      pattern: 'SELECT * { ?s ?p ?o }',
      options: { asVirtualBag: true },
    }],
    [ 'a set', {
      data: `${DATA} :a :data2 1 .`,
      construct: 'CONSTRUCT { ?x :p ?y } WHERE { ?x :data|:data2 ?y }',
      pattern: 'SELECT * { ?s ?p ?o }',
    }],
  ])('should match %s', async(_, unfoldingCase) => {
    const { expected, actual } = await evaluate(unfoldingCase);
    expect(actual).toEqual(expected);
  });

  it('should reject a head with a blank node, which a construct operation generates anew per solution', async() => {
    await expect(evaluate({
      data: DATA,
      construct: 'CONSTRUCT { _:b :p ?y } WHERE { ?x :data ?y }',
      pattern: 'SELECT * { ?s ?p ?o }',
    })).rejects.toThrow('A view definition can not generate blank nodes in its head, only terms of its body.');
  });
});
