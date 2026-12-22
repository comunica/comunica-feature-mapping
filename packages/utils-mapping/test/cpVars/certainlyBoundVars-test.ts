import type * as RDF from '@rdfjs/types';
import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import type { CPMeta } from '../../lib';
import {
  constructedTermOf,
  cpMetaOf,
  createTransformationContext,
  rewriteInExistenceScopes,
  standardExpressionRange,
} from '../../lib';
import { emptyRange, iriRange } from '../../lib/cpVars/RangeSet';
import { parseQuery } from './sparql-util';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const c = createTransformationContext(AF);
const x = DF.variable('x');
const g = DF.variable('g');

/** A one-row VALUES over `?x`, either UNDEF or holding a literal. */
function column(bound: boolean): Algebra.Values {
  return AF.createValues([ x ], [ bound ? { x: DF.literal('l') } : {} ]);
}

/** The term types `?x` can take in `op`, sorted so the assertion does not depend on insertion order. */
function rangeOfX(op: Algebra.Operation): string[] {
  return [ ...cpMetaOf(c, op).vRanges.rangeOf('x') ].sort();
}

describe('cpMetaOf', () => {
  describe('the range of a merged variable', () => {
    it('intersects the operands that certainly bind it', () => {
      // Both columns are filled, so every solution of the join takes `?x` from both at once.
      expect(rangeOfX(AF.createJoin([ column(true), column(true) ], false))).toEqual([ 'Literal' ]);
    });

    it('does not intersect an operand that may leave it unbound', () => {
      // The UNDEF row is a mapping that does not bind `?x`, so it is compatible with the literal one and
      // their merge binds `?x` to it. Intersecting would report `?x` as unbindable, which is a licence to
      // prune the plan - see `AssertionConjunction.normalisedFor`.
      expect(rangeOfX(AF.createJoin([ column(false), column(true) ], false))).toEqual([ 'Literal' ]);
    });

    it('lets the right of an OPTIONAL decide what the left does not certainly bind', () => {
      expect(rangeOfX(AF.createLeftJoin(column(false), column(true)))).toEqual([ 'Literal' ]);
    });

    it('keeps the left of an OPTIONAL deciding what it certainly binds', () => {
      // `?x ∈ cVars` on the left, so the right can only ever contribute a mapping agreeing with it.
      const left = AF.createValues([ x ], [{ x: DF.namedNode('ex://c') }]);
      expect(rangeOfX(AF.createLeftJoin(left, column(true)))).toEqual([ 'NamedNode' ]);
    });

    it('does not intersect an operand that only *possibly* binds it', () => {
      // The range of `?x` here is non-empty, so `neverBinds` does not catch this one: the row binding it
      // to an IRI is not the only row, and the UNDEF one merges with the literal just as well.
      const possible = AF.createValues([ x ], [{ x: DF.namedNode('ex://c') }, {}]);
      expect(rangeOfX(AF.createJoin([ possible, column(true) ], false))).toEqual([ 'Literal' ]);
    });

    it('is empty where the operands certainly bind it to incompatible types', () => {
      const iri = AF.createValues([ x ], [{ x: DF.namedNode('ex://c') }]);
      expect(rangeOfX(AF.createJoin([ iri, column(true) ], false))).toEqual([]);
    });
  });

  it.each([
    [ 'a projected variable', 'SELECT ?x WHERE { ?s ?p ?o }' ],
    [ 'a group key', 'SELECT ?x WHERE { ?s ?p ?o } GROUP BY ?x' ],
  ])('keeps %s that its input lacks in scope, yet never bound', (_, query) => {
    const { cVars, vRanges } = cpMetaOf(c, parseQuery(query));
    expect([ ...vRanges ]).toEqual([[ 'x', emptyRange ]]);
    expect(vRanges.bindableNames()).toEqual([]);
    expect(cVars.size).toBe(0);
  });

  it.each([
    [ 'GRAPH', [ 'BlankNode', 'NamedNode' ]],
    [ 'SERVICE', [ 'NamedNode' ]],
  ])('binds the name of a %s to any name where its sub-SELECT lists it without binding it', (keyword, range) => {
    const operation = parseQuery(`SELECT * WHERE { ${keyword} ?x { SELECT ?s ?x WHERE { ?s ?p ?o } } }`);
    expect(rangeOfX(operation)).toEqual(range);
  });

  describe('an all-UNDEF column', () => {
    it('is in scope yet never bound, which the scope alone could not say', () => {
      const meta = cpMetaOf(c, column(false));
      expect(meta.vRanges.has('x')).toBe(true);
      expect(meta.vRanges.neverBinds('x')).toBe(true);
    });
  });
});

describe('the range of what an expression gives', () => {
  const top = [ 'BlankNode', 'Literal', 'NamedNode', 'Quad' ];
  const subject = [ 'BlankNode', 'NamedNode' ];

  it.each<[string, string[]]>([
    [ 'STR(?o)', [ 'Literal' ]],
    [ '?o + 1', [ 'Literal' ]],
    [ 'EXISTS { ?o ?p ?s }', [ 'Literal' ]],
    [ '<http://www.w3.org/2001/XMLSchema#integer>(?o)', [ 'Literal' ]],
    [ 'IRI(?o)', [ 'NamedNode' ]],
    [ 'DATATYPE(?o)', [ 'NamedNode' ]],
    [ 'BNODE()', [ 'BlankNode' ]],
    [ '<internal://blank>(?o)', [ 'BlankNode' ]],
    [ 'SUBJECT(?o)', subject ],
    [ 'COALESCE(?s, "x")', [ 'BlankNode', 'Literal', 'NamedNode' ]],
    [ 'IF(BOUND(?o), ?s, IRI(?o))', subject ],
    [ 'COALESCE(?unbound)', []],
    [ '<ex://f>(?o)', top ],
  ])('is read through the operators of a BIND of %s', (expression, range) => {
    expect(rangeOfX(parseQuery(`SELECT * WHERE { ?s ?p ?o BIND(${expression} AS ?x) }`))).toEqual(range);
  });

  it.each<[string, string[]]>([
    [ 'COUNT(*)', [ 'Literal' ]],
    [ 'GROUP_CONCAT(?o)', [ 'Literal' ]],
    [ 'SAMPLE(?s)', subject ],
    [ 'MAX(?o)', top ],
  ])('is read through the aggregate of %s', (aggregate, range) => {
    expect(rangeOfX(parseQuery(`SELECT (${aggregate} AS ?x) WHERE { ?s ?p ?o }`))).toEqual(range);
  });

  it.each([ 'SUBJECT', 'PREDICATE' ])(
    'is any term for %s of a triple term where triple terms are generalized',
    (accessor) => {
      const op = parseQuery(`SELECT * WHERE { ?s ?p ?o BIND(${accessor}(?o) AS ?x) }`);
      // The cache is shared, so this also checks that it does not hand back the ranges of RDF.
      cpMetaOf(c, op);
      const generalized = { ...c, generalizedRdf: true };
      expect([ ...cpMetaOf(generalized, op).vRanges.rangeOf('x') ].sort()).toEqual(top);
    },
  );

  it('is read through the expressionRange of the context, down to a subexpression', () => {
    const extended = { ...c, expressionRange: (
      context: Parameters<typeof standardExpressionRange>[0],
      expression: Algebra.Expression,
      input?: CPMeta,
    ) =>
      expression.subType === 'named' && expression.name.value === 'ex://f' ?
        iriRange :
        standardExpressionRange(context, expression, input) };
    const op = parseQuery('SELECT * WHERE { ?s ?p ?o BIND(COALESCE(<ex://f>(?o)) AS ?x) }');
    expect([ ...cpMetaOf(extended, op).vRanges.rangeOf('x') ]).toEqual([ 'NamedNode' ]);
  });
});

/**
 * A triple-term construction is the one term expression that can fail, leaving its target unbound where a
 * component is not a term the position it lands in admits. What decides it is the *range* of the
 * components, so this is the rule the ranges were needed for: a ground construction is infallible by
 * itself, and so is one over a variable that can only take terms the position admits.
 */
describe('the target of a triple-term BIND', () => {
  const t = DF.variable('t');
  const ground = DF.quad(DF.namedNode('ex://a'), DF.namedNode('ex://b'), DF.namedNode('ex://c'));

  /** Whether `BIND(<<( … )>> AS ?t)` over `input` binds `?t` in every solution. */
  function bindsCertainly(input: Algebra.Operation, term: RDF.Term): boolean {
    const extend = AF.createExtend(input, t, AF.createTermExpression(term));
    return cpMetaOf(c, extend).cVars.has('t');
  }

  it('is certain for a ground construction, which no range can spoil', () => {
    expect(bindsCertainly(AF.createBgp([]), ground)).toBe(true);
  });

  it('is certain for a variable subject a pattern already restricts to a subject', () => {
    // `?x` occurs in a subject position, so it is an IRI or a blank node - every type the subject of the
    // construction admits. Non-ground, and still infallible: this is what reading the ranges buys.
    const pattern = AF.createPattern(x, DF.namedNode('ex://p'), DF.variable('o'));
    expect(bindsCertainly(pattern, DF.quad(x, DF.namedNode('ex://b'), DF.namedNode('ex://c')))).toBe(true);
  });

  it('is uncertain for a subject that may be a literal', () => {
    // The construction is ill-typed for a literal subject, so those solutions leave `?t` unbound.
    expect(bindsCertainly(column(true), DF.quad(x, DF.namedNode('ex://b'), DF.namedNode('ex://c')))).toBe(false);
  });

  it('is uncertain for a component that is not bound at all', () => {
    // The all-UNDEF column has `?x` in scope but never bound, so there is no construction to call
    // infallible - and `cVars` refuses it on top.
    expect(bindsCertainly(column(false), DF.quad(x, DF.namedNode('ex://b'), DF.namedNode('ex://c')))).toBe(false);
  });

  it('is certain for a nested construction, the object position admitting a triple term', () => {
    expect(bindsCertainly(
      AF.createBgp([]),
      DF.quad(DF.namedNode('ex://a'), DF.namedNode('ex://b'), ground),
    )).toBe(true);
  });

  it('is uncertain for a quad carrying a graph, which is no triple term', () => {
    // Defensive, and deliberately so. The *type* admits this: `constructionCannotFail` takes an
    // `RDF.BaseQuad`, and an `Algebra.Pattern` is one with its graph slot filled. No parse puts one here
    // - `toAlgebra` with `quads: true` fills the graph of the top-level pattern only, leaving a triple
    // term in its object, and every quad inside a BIND or a FILTER, on the default graph - so the rule
    // states its own precondition instead of resting on that. A triple term has no graph, and
    // `<<( … )>>` cannot construct this, so there is nothing to call infallible however ground it is.
    // The graph is a *name* here rather than a variable on purpose: an unbindable variable would be
    // refused for the ordinary reason, and would say nothing about the graph slot itself.
    const quadPattern = AF.createPattern(
      DF.namedNode('ex://a'),
      DF.namedNode('ex://b'),
      DF.namedNode('ex://c'),
      DF.namedNode('ex://g1'),
    );
    expect(bindsCertainly(AF.createBgp([]), quadPattern)).toBe(false);
  });
});

/**
 * `TRIPLE(s, p, o)` is the `<<( s p o )>>` it means, nested or not: the parser keeps every `TRIPLE()` an
 * operator expression, so `TRIPLE(?s, :p, TRIPLE(?a, :q, ?b))` is the third spelling of the construction
 * `<<( ?s :p <<( ?a :q ?b )>> )>>` and has to get the same answer as the other two.
 */
describe('the target of a nested TRIPLE() BIND', () => {
  type Expression = Algebra.Expression;
  const t = DF.variable('t');
  const s = DF.variable('s');
  const a = DF.variable('a');
  const b = DF.variable('b');
  const p = DF.namedNode('ex://p');
  const q = DF.namedNode('ex://q');
  const r = DF.namedNode('ex://r');

  function term(value: Parameters<typeof AF.createTermExpression>[0]): Expression {
    return <Expression> AF.createTermExpression(value);
  }
  function triple(...args: Expression[]): Expression {
    return <Expression> AF.createOperatorExpression('triple', args);
  }

  /** The three spellings of `<<( ?s :p <<( ?a :q ?b )>> )>>`, all built fresh. */
  function spellings(): [ string, Expression ][] {
    return [
      [ 'TRIPLE(?s, :p, TRIPLE(?a, :q, ?b))', triple(term(s), term(p), triple(term(a), term(q), term(b))) ],
      [ 'TRIPLE(?s, :p, <<( ?a :q ?b )>>)', triple(term(s), term(p), term(DF.quad(a, q, b))) ],
      [ '<<( ?s :p <<( ?a :q ?b )>> )>>', term(DF.quad(s, p, DF.quad(a, q, b))) ],
    ];
  }

  /** The certainty and the range of `?t` after `BIND(expression AS ?t)` over `input`. */
  type Target = { certain: boolean; range: string[] };
  function target(input: Algebra.Operation, expression: Expression): Target {
    const meta = cpMetaOf(c, AF.createExtend(input, t, expression));
    return { certain: meta.cVars.has('t'), range: [ ...meta.vRanges.rangeOf('t') ].sort() };
  }

  it('reads to the same construction for every spelling', () => {
    const expected = DF.quad(s, p, DF.quad(a, q, b));
    for (const [ , expression ] of spellings()) {
      expect(constructedTermOf(expression)?.equals(expected)).toBe(true);
    }
  });

  describe.each(spellings())('the spelling %s', (_name, expression) => {
    it('is certain with a triple-term range where the components fit their positions', () => {
      // `?s` and `?a` are subjects, so IRIs or blank nodes; `?b` is an object, which the object of the inner
      // construction admits whatever it is. Every component is certain, so neither construction can fail.
      const input = AF.createBgp([
        AF.createPattern(s, r, DF.variable('o')),
        AF.createPattern(a, r, b),
      ]);
      expect(target(input, expression)).toEqual({ certain: true, range: [ 'Quad' ]});
    });

    it('is uncertain where the inner subject may be a literal', () => {
      // `?a` is an object here, so a literal it can be makes the inner construction raise, and the outer
      // one with it.
      const input = AF.createBgp([
        AF.createPattern(s, r, a),
        AF.createPattern(s, r, b),
      ]);
      expect(target(input, expression).certain).toBe(false);
    });

    it('is uncertain where the inner subject is not certain', () => {
      // The OPTIONAL may leave `?a` unbound, and the inner construction over an unbound `?a` raises.
      const input = AF.createLeftJoin(
        AF.createPattern(s, r, b),
        AF.createPattern(a, r, DF.variable('o')),
      );
      expect(target(input, expression).certain).toBe(false);
    });
  });

  it('reads no construction from a nested TRIPLE() in the subject or predicate position', () => {
    // Neither position admits a triple term, so the construction always raises - and no `<<( … )>>`
    // spells that.
    const inner = (): Expression => triple(term(a), term(q), term(b));
    expect(constructedTermOf(triple(inner(), term(p), term(b)))).toBeUndefined();
    expect(constructedTermOf(triple(term(s), inner(), term(b)))).toBeUndefined();
    const input = AF.createBgp([
      AF.createPattern(s, r, DF.variable('o')),
      AF.createPattern(a, r, b),
    ]);
    expect(target(input, triple(inner(), term(p), term(b))).certain).toBe(false);
    expect(target(input, triple(term(s), inner(), term(b))).certain).toBe(false);
  });

  it('reads no construction from a nested TRIPLE() that is itself none', () => {
    // A literal subject makes the inner `TRIPLE()` raise, so the outer one is not a construction either.
    expect(constructedTermOf(triple(term(s), term(p), triple(term(DF.literal('l')), term(q), term(b)))))
      .toBeUndefined();
  });
});

describe('the range of a graph variable', () => {
  it('is the graph name where the pattern does not certainly bind it', () => {
    // `GRAPH ?g { ?x ?p ?o OPTIONAL { VALUES (?x ?g) { (:a "l") } } }`: every solution where the OPTIONAL
    // misses binds `?g` to the name of the graph, so what the pattern says about it never applies on its own.
    const inner = AF.createLeftJoin(
      AF.createBgp([ AF.createPattern(x, DF.variable('p'), DF.variable('o')) ]),
      AF.createValues([ x, g ], [{ x: DF.namedNode('ex://a'), g: DF.literal('l') }]),
    );
    const meta = cpMetaOf(c, AF.createGraph(inner, g));
    expect([ ...meta.vRanges.rangeOf('g') ].sort()).toEqual([ 'BlankNode', 'NamedNode' ]);
    // `?g ∈ cVars` and an empty range would be a contradiction the pruning would act on.
    expect(meta.cVars.has('g')).toBe(true);
  });

  it('narrows by what the pattern certainly binds it to', () => {
    const inner = AF.createValues([ g ], [{ g: DF.namedNode('ex://c') }]);
    const meta = cpMetaOf(c, AF.createGraph(inner, g));
    expect([ ...meta.vRanges.rangeOf('g') ]).toEqual([ 'NamedNode' ]);
  });
});

/**
 * Merging `pVars` into the ranges means a bug in what a rule computes for a *value* comes out as an empty
 * range, which {@link VRanges.neverBinds} then reports as a fact about *binding* - and pruning, (FBndII)
 * and the join licences all act on it. So the pairing to watch is a variable in `cVars` with nowhere to
 * bind: the operation would bind it in every solution and have no term for it to take.
 *
 * That pairing is not an inconsistency - it is the **emptiness oracle**. It says exactly that the
 * operation has no solutions at all, over which both halves hold vacuously. Which makes it the one thing
 * worth pinning in both directions: a rule that produces it for an operation that *does* have solutions
 * deletes them, which is the GRAPH bug above.
 */
describe('the metadata of an operation', () => {
  const iri = AF.createValues([ x ], [{ x: DF.namedNode('ex://c') }]);
  const literal = column(true);
  const undefCol = column(false);
  const partial = AF.createValues([ x ], [{ x: DF.namedNode('ex://c') }, {}]);
  const pattern = AF.createPattern(x, DF.namedNode('ex://p'), DF.variable('o'), g);

  /** The variables the metadata says are bound in every solution and bindable to nothing. */
  function unbindableCertainVars(op: Algebra.Operation): string[] {
    const { cVars, vRanges } = cpMetaOf(c, op);
    return [ ...cVars ].filter(variable => vRanges.neverBinds(variable)).sort();
  }

  describe('where it has solutions', () => {
    const shapes: [ string, Algebra.Operation ][] = [
      [ 'a join over an all-UNDEF column', AF.createJoin([ undefCol, literal ], false) ],
      [ 'a join over a partly bound column', AF.createJoin([ partial, literal ], false) ],
      [ 'an optional over an all-UNDEF left', AF.createLeftJoin(undefCol, literal) ],
      [ 'an optional whose sides disagree', AF.createLeftJoin(iri, literal) ],
      [ 'a union of disagreeing branches', AF.createUnion([ iri, literal ], false) ],
      [ 'a minus of disagreeing sides', AF.createMinus(iri, literal) ],
      [ 'a graph over a pattern', AF.createGraph(pattern, g) ],
      [ 'a graph over an optional binding its name', AF.createGraph(
        AF.createLeftJoin(
          AF.createBgp([ AF.createPattern(x, DF.variable('p'), DF.variable('o')) ]),
          AF.createValues([ x, g ], [{ x: DF.namedNode('ex://a'), g: DF.literal('l') }]),
        ),
        g,
      ) ],
      [ 'a projection over a join', AF.createProject(AF.createJoin([ undefCol, literal ], false), [ x ]) ],
    ];

    it.each(shapes)('never certainly binds a variable with nowhere to bind: %s', (_name, op) => {
      expect(unbindableCertainVars(op)).toEqual([]);
    });
  });

  describe('where it has none', () => {
    it('proves a join of operands that certainly disagree empty', () => {
      // No term is both an IRI and a literal, so the join yields nothing - and `?x ∈ cVars` with an empty
      // range is how the metadata says so.
      expect(unbindableCertainVars(AF.createJoin([ iri, literal ], false))).toEqual([ 'x' ]);
    });

    it('proves a GRAPH named by something no graph can be named by empty', () => {
      const named = AF.createGraph(AF.createValues([ g ], [{ g: DF.literal('l') }]), g);
      expect(unbindableCertainVars(named)).toEqual([ 'g' ]);
    });
  });
});

describe('the range of a service variable', () => {
  const endpoint = DF.namedNode('ex://endpoint');
  const pattern = AF.createPattern(x, DF.variable('p'), DF.variable('o'), DF.defaultGraph());

  it('keeps what the pattern says, the endpoint evaluating the same algebra', () => {
    const meta = cpMetaOf(c, AF.createService(pattern, endpoint, false));
    expect([ ...meta.vRanges.rangeOf('p') ]).toEqual([ 'NamedNode' ]);
    expect([ ...meta.vRanges.rangeOf('x') ].sort()).toEqual([ 'BlankNode', 'NamedNode' ]);
  });

  it('takes a variable endpoint for an IRI, which is an assumption and not the spec', () => {
    // See the TODO on `serviceNameRange`: Federated Query §4 is informative and requires nothing.
    const variable = DF.variable('e');
    const meta = cpMetaOf(c, AF.createService(pattern, variable, false));
    expect([ ...meta.vRanges.rangeOf('e') ]).toEqual([ 'NamedNode' ]);
  });

  it('narrows rather than overrides where the name occurs in the pattern too', () => {
    // `SERVICE ?e { ?e ?p ?o }`: a subject *and* an endpoint, so it has to satisfy both.
    const variable = DF.variable('e');
    const inner = AF.createPattern(variable, DF.variable('p'), DF.variable('o'), DF.defaultGraph());
    const meta = cpMetaOf(c, AF.createService(inner, variable, false));
    expect([ ...meta.vRanges.rangeOf('e') ]).toEqual([ 'NamedNode' ]);
  });

  it('leaves the endpoint variable out of cVars, the SERVICE reading it rather than binding it', () => {
    const variable = DF.variable('e');
    expect(cpMetaOf(c, AF.createService(pattern, variable, false)).cVars.has('e')).toBe(false);
  });

  it('cannot prove a SILENT service empty, a failing one yielding an empty solution', () => {
    // The inner pattern is unsatisfiable, but a SILENT service that fails still produces one solution.
    const impossible = AF.createJoin(
      [ AF.createValues([ x ], [{ x: DF.namedNode('ex://c') }]), column(true) ],
      false,
    );
    const meta = cpMetaOf(c, AF.createService(impossible, endpoint, true));
    expect(meta.vRanges.neverBinds('x')).toBe(true);
    expect(meta.cVars.has('x')).toBe(false);
  });
});

describe('the pattern of an EXISTS', () => {
  /**
   * What the pattern of the one EXISTS in a query binds, read in the context {@link rewriteInExistenceScopes} gives it.
   * @param query - The WHERE clause
   * @returns the metadata of the pattern
   */
  function existsMeta(query: string): CPMeta {
    let meta: CPMeta | undefined;
    rewriteInExistenceScopes(c, parseQuery(`SELECT * WHERE { ${query} }`), (context, operation) => {
      if (context.existenceScope !== undefined) {
        meta = cpMetaOf(context, operation);
      }
      return operation;
    });
    return meta!;
  }

  it('binds what the solution it is evaluated for binds', () => {
    const { cVars, vRanges } = existsMeta('?s ?p ?o FILTER EXISTS { ?w ?q ?v BIND(?s AS ?t) }');
    expect(cVars.has('s')).toBe(true);
    expect([ ...vRanges.rangeOf('s') ].sort()).toEqual([ 'BlankNode', 'NamedNode' ]);
    expect([ ...vRanges.rangeOf('o') ].sort()).toEqual([ 'BlankNode', 'Literal', 'NamedNode', 'Quad' ]);
  });

  it('binds a variable that solution may leave unbound possibly', () => {
    const { cVars, vRanges } = existsMeta('?s ?p ?o OPTIONAL { ?s ?q ?v } FILTER EXISTS { ?w ?r ?u BIND(?v AS ?t) }');
    expect(cVars.has('v')).toBe(false);
    expect(vRanges.canBind('v')).toBe(true);
  });

  it('meets that range with the one it binds itself', () => {
    const { vRanges } = existsMeta('?s <ex://p> ?o FILTER EXISTS { ?o ?q ?v }');
    expect([ ...vRanges.rangeOf('o') ].sort()).toEqual([ 'BlankNode', 'NamedNode' ]);
  });

  it('reads a BIND over a variable of that solution with its range', () => {
    const { vRanges } = existsMeta('?s ?p ?o FILTER EXISTS { ?w ?q ?v BIND(COALESCE(?s, "x") AS ?t) }');
    expect([ ...vRanges.rangeOf('t') ].sort()).toEqual([ 'BlankNode', 'Literal', 'NamedNode' ]);
  });

  it('rewrites an EXISTS a pass shares between operations once per operation, in its scope', () => {
    const query = parseQuery('SELECT * WHERE { VALUES ?o { "l" } FILTER EXISTS { ?s ?p ?o } }');
    const rewritten = rewriteInExistenceScopes(c, query, (context, operation) => {
      if (context.existenceScope !== undefined) {
        // Marks the pattern with the range of ?o it was rewritten for.
        const range = [ ...context.existenceScope.vRanges.rangeOf('o') ].join(',');
        return context.AF.createFilter(operation, context.AF.createTermExpression(DF.literal(range)));
      }
      const filter = <Algebra.Filter> (<Algebra.Project> operation).input;
      const iris = (<Algebra.Project> parseQuery('SELECT * WHERE { VALUES ?o { <ex://a> } }')).input;
      return context.AF.createUnion([ filter, context.AF.createFilter(iris, filter.expression) ]);
    });
    const marks = (<Algebra.Union> rewritten).input.map((branch) => {
      const pattern = <Algebra.Filter> (<Algebra.ExistenceExpression> (<Algebra.Filter> branch).expression).input;
      return [ pattern.input.type, (<Algebra.TermExpression> pattern.expression).term.value ];
    });
    expect(marks).toEqual([[ 'bgp', 'Literal' ], [ 'bgp', 'NamedNode' ]]);
  });

  it('sees both sides of the OPTIONAL whose condition it is in', () => {
    const { cVars } = existsMeta('?s ?p ?o OPTIONAL { ?s ?q ?v FILTER EXISTS { ?w ?r ?v } }');
    expect(cVars.has('v')).toBe(true);
  });
});

describe('what a filter confines', () => {
  /** The certainty and the range of `?x` after `FILTER(condition)` over `?s ?p ?x`. */
  function filtered(condition: string): { certain: boolean; range: string[] } {
    const meta = cpMetaOf(c, parseQuery(`SELECT * { OPTIONAL { ?s ?p ?x } FILTER(${condition}) }`));
    return { certain: meta.cVars.has('x'), range: [ ...meta.vRanges.rangeOf('x') ].sort() };
  }

  it.each<[string, boolean, string[]]>([
    [ 'ISTRIPLE(?x)', true, [ 'Quad' ]],
    [ 'ISIRI(?x) || ISBLANK(?x)', true, [ 'BlankNode', 'NamedNode' ]],
    [ 'BOUND(?x) && ISLITERAL(?x)', true, [ 'Literal' ]],
    [ 'SAMETERM(?x, "l")', true, [ 'Literal' ]],
    [ 'SAMETERM(?x, ?s) || ISLITERAL(?x)', true, [ 'BlankNode', 'Literal', 'NamedNode' ]],
    [ 'SAMETERM(?x, STR(?s))', true, [ 'Literal' ]],
    [ 'SAMETERM(?x, <ex://a>) || ISBLANK(?x)', true, [ 'BlankNode', 'NamedNode' ]],
    [ 'ISIRI(?x) || BOUND(?s)', false, [ 'BlankNode', 'Literal', 'NamedNode', 'Quad' ]],
    [ '!ISIRI(?x)', false, [ 'BlankNode', 'Literal', 'NamedNode', 'Quad' ]],
  ])('reads %s', (condition, certain, range) => {
    expect(filtered(condition)).toEqual({ certain, range });
  });

  it('leaves a variable out of scope out of scope', () => {
    const meta = cpMetaOf(c, parseQuery('SELECT * { ?s ?p ?o FILTER(ISIRI(?x)) }'));
    expect(meta.vRanges.has('x')).toBe(false);
  });
});

describe('the target of an accessor BIND', () => {
  /** Whether `?a` is certain in `query`. */
  function certain(query: string): boolean {
    return cpMetaOf(c, parseQuery(query)).cVars.has('a');
  }

  it.each<[string, boolean]>([
    [ 'SELECT * { { ?t ?p ?o FILTER(ISTRIPLE(?o)) } BIND(SUBJECT(?o) AS ?a) }', true ],
    [ 'SELECT * { { ?t ?p ?o FILTER(ISTRIPLE(?o)) } BIND(SUBJECT(OBJECT(?o)) AS ?a) }', false ],
    [ 'SELECT * { ?t ?p ?o BIND(SUBJECT(?o) AS ?a) }', false ],
    [ 'SELECT * { OPTIONAL { ?t ?p ?o } BIND(SUBJECT(?o) AS ?a) }', false ],
    [ 'SELECT * { { ?x ?p ?s FILTER(ISIRI(?s)) } BIND(SUBJECT(<<( ?s <ex://q> ?x )>>) AS ?a) }', true ],
    [ 'SELECT * { ?x ?p ?s BIND(SUBJECT(<<( ?s <ex://q> ?x )>>) AS ?a) }', false ],
  ])('reads %s', (query, expected) => {
    expect(certain(query)).toBe(expected);
  });
});

describe('the target of a mapping function BIND', () => {
  /** Whether `?a` is certain in `query`. */
  function certain(query: string): boolean {
    return cpMetaOf(c, parseQuery(query)).cVars.has('a');
  }

  const toIri = '<internal://mapping/to-iri>';
  it.each<[string, boolean]>([
    [ `SELECT * { VALUES ?v { "v" } BIND(${toIri}("ex://", "iri", "ex://s/", ?v) AS ?a) }`, true ],
    [ `SELECT * { VALUES ?v { "v" } BIND(${toIri}("ex://", "iri", <internal://mapping/iri-safe>(?v)) AS ?a) }`, true ],
    // An argument that may be a blank node has no string value, so the call may give no term.
    [ `SELECT * { ?s ?p ?v BIND(${toIri}("ex://", "iri", ?v) AS ?a) }`, false ],
    [ 'SELECT * { ?s ?p ?v BIND(<internal://blank>(?v) AS ?a) }', true ],
    [ `SELECT * { OPTIONAL { VALUES ?v { "v" } } BIND(${toIri}("ex://", "iri", ?v) AS ?a) }`, false ],
    [ 'SELECT * { VALUES ?v { "v" } BIND(<ex://f>(?v) AS ?a) }', false ],
    // STR gives a term for the same arguments, which it reads the string value of
    [ 'SELECT * { VALUES ?v { "v" <ex://v> } BIND(STR(?v) AS ?a) }', true ],
    [ 'SELECT * { ?s ?p ?v BIND(STR(?v) AS ?a) }', false ],
    [ 'SELECT * { OPTIONAL { VALUES ?v { "v" } } BIND(STR(?v) AS ?a) }', false ],
    [ 'SELECT * { VALUES ?v { "v" } BIND(UCASE(?v) AS ?a) }', false ],
  ])('reads %s', (query, expected) => {
    expect(certain(query)).toBe(expected);
  });
});
