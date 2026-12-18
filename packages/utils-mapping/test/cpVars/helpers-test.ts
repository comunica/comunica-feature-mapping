import type { Algebra } from '@traqula/algebra-transformations-1-2';
import { AlgebraFactory } from '@traqula/algebra-transformations-1-2';
import { DataFactory } from 'rdf-data-factory';
import {
  admitsTermSubstitution,
  asTransferSource,
  booleanConstantOf,
  boundExpression,
  conjunctionOf,
  createBooleanExpression,
  cpMetaOf,
  createTransformationContext,
  createVariableNaming,
  deepCopy,
  derivedVarNamer,
  disjunctionOf,
  expressionsEqual,
  foldsToConstantTerm,
  freshVarGenerator,
  FUNCTION_MAPPING_TO_IRI,
  getStringValueCondition,
  holdsExistence,
  intersectSets,
  isBooleanValued,
  isIriExpression,
  leaveExistencePatternsPreOrder,
  MappingAlgebraFactory,
  markVariableNamesUsed,
  outerBinding,
  peelExtends,
  renameVariables,
  rewriteInExistenceScopesBeforePass,
  sameTermExpression,
  standardExpressionRange,
  stringValueCondition,
  patternsAdmitTermSubstitution,
  substituteTermInExpression,
  substituteTermInPattern,
  unboundExpression,
  unstableFunctionCalledBy,
  variablesReadByGroup,
  withoutBooleanCast,
} from '../../lib';
import { asAccess, componentOf } from '../../lib/cpVars/accesses';
import {
  canMatchZeroLength,
  createFilterFalse,
  groupProjectedBy,
  isExpressionFalse,
  isFilterFalse,
  projectOntoVariablesOrExistence,
  termTrue,
} from '../../lib/cpVars/operationhelpers';
import {
  asAssertableTermType,
  objectRange,
  positionRangeOf,
  rangeOfPosition,
  subjectRange,
} from '../../lib/cpVars/RangeSet';
import { isRdfQuad, isRdfVar, termIsStaticTerm } from '../../lib/cpVars/typeGuards';
import { parseQuery } from './sparql-util';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const c = createTransformationContext(AF);
const s = DF.variable('s');
const x = DF.variable('x');
const a = DF.namedNode('ex:a');
const term = (value: Parameters<typeof DF.quad>[2]): Algebra.Expression => AF.createTermExpression(value);
const pattern = (): Algebra.Pattern => AF.createPattern(s, DF.namedNode('ex:p'), x);

describe('substituteTermInExpression', () => {
  it('writes the term in place of the variable, also within a triple term', () => {
    expect(substituteTermInExpression(c, term(DF.quad(x, DF.namedNode('ex:p'), s)), 'x', a, false))
      .toEqual(term(DF.quad(a, DF.namedNode('ex:p'), s)));
    expect(substituteTermInExpression(c, term(DF.quad(s, DF.namedNode('ex:p'), s)), 'x', a, false))
      .toEqual(term(DF.quad(s, DF.namedNode('ex:p'), s)));
  });

  it('replaces bound of a certainly bound variable by true, and leaves it otherwise', () => {
    const bound = AF.createOperatorExpression('bound', [ term(x) ]);
    expect(substituteTermInExpression(c, bound, 'x', a, true)).toEqual(term(termTrue));
    expect(substituteTermInExpression(c, bound, 'x', a, false)).toEqual(bound);
  });

  it('reads an accessor off the term of a certainly bound variable', () => {
    const subject = AF.createOperatorExpression('subject', [ term(x) ]);
    expect(substituteTermInExpression(c, subject, 'x', DF.quad(a, a, a), true)).toEqual(term(a));
    expect(substituteTermInExpression(c, subject, 'x', a, true))
      .toEqual(AF.createOperatorExpression('subject', [ term(a) ]));
    expect(substituteTermInExpression(c, subject, 's', a, true)).toEqual(subject);
    const nestedSubject = AF.createOperatorExpression('subject', [ subject ]);
    expect(substituteTermInExpression(c, nestedSubject, 'x', DF.quad(a, a, a), true))
      .toEqual(AF.createOperatorExpression('subject', [ term(a) ]));
    const pastComponent = AF.createOperatorExpression('subject', [ nestedSubject ]);
    expect(substituteTermInExpression(c, pastComponent, 'x', DF.quad(a, a, a), true))
      .toEqual(AF.createOperatorExpression('subject', [ AF.createOperatorExpression('subject', [ term(a) ]) ]));
  });

  it('writes the term into the arguments of a function and an aggregate, and not into an EXISTS', () => {
    const named = AF.createNamedExpression(DF.namedNode('ex:f'), [ term(x) ]);
    expect(substituteTermInExpression(c, named, 'x', a, true))
      .toEqual(AF.createNamedExpression(DF.namedNode('ex:f'), [ term(a) ]));
    const aggregate = AF.createAggregateExpression('sum', term(x), false);
    expect(substituteTermInExpression(c, aggregate, 'x', a, true))
      .toEqual(AF.createAggregateExpression('sum', term(a), false));
    expect(substituteTermInExpression(c, aggregate, 's', a, true)).toBe(aggregate);
    expect(substituteTermInExpression(c, named, 's', a, true)).toBe(named);
    const existence = AF.createExistenceExpression(false, pattern());
    expect(substituteTermInExpression(c, existence, 'x', a, true)).toBe(existence);
  });
});

describe('substituteTermInPattern', () => {
  const p = DF.namedNode('ex:p');

  it('writes the term into every position, also within triple terms', () => {
    expect(substituteTermInPattern(c, AF.createPattern(x, p, DF.quad(s, p, x), x), 'x', a))
      .toEqual(AF.createPattern(a, p, DF.quad(s, p, a), a));
  });

  it('keeps a pattern that does not hold the variable', () => {
    const unrelated = AF.createPattern(s, p, s);
    expect(substituteTermInPattern(c, unrelated, 'x', a)).toBe(unrelated);
  });
});

describe('patternsAdmitTermSubstitution', () => {
  const p = DF.namedNode('ex:p');
  const literal = DF.literal('l');

  it('admits a ground term every position holding the variable admits', () => {
    expect(patternsAdmitTermSubstitution([ AF.createPattern(x, p, DF.quad(x, p, s), x) ], 'x', a)).toBe(true);
    expect(patternsAdmitTermSubstitution([ AF.createPattern(s, p, x) ], 'x', literal)).toBe(true);
  });

  it('rejects a term a position holding the variable does not admit', () => {
    expect(patternsAdmitTermSubstitution([ AF.createPattern(s, x, s) ], 'x', literal)).toBe(false);
    expect(patternsAdmitTermSubstitution([ AF.createPattern(s, p, DF.quad(x, p, s)) ], 'x', literal)).toBe(false);
    expect(patternsAdmitTermSubstitution([ AF.createPattern(s, p, s, x) ], 'x', literal)).toBe(false);
  });

  it('admits a variable in any position', () => {
    expect(patternsAdmitTermSubstitution([ AF.createPattern(s, x, DF.quad(x, p, s), x) ], 'x', s)).toBe(true);
  });

  it('rejects a term with a variable or a blank node', () => {
    expect(patternsAdmitTermSubstitution([ AF.createPattern(s, p, x) ], 'x', DF.quad(a, p, s))).toBe(false);
    expect(patternsAdmitTermSubstitution([ AF.createPattern(s, p, x) ], 'x', DF.quad(a, p, DF.blankNode())))
      .toBe(false);
  });
});

describe('admitsTermSubstitution', () => {
  const tripleOf = (subject: Algebra.Expression): Algebra.Expression =>
    AF.createOperatorExpression('istriple', [ subject ]);

  it('admits a term in a position of a triple term that holds it', () => {
    expect(admitsTermSubstitution(c, tripleOf(term(DF.quad(x, a, DF.quad(s, a, x)))), 'x', a, false)).toBe(true);
  });

  it('refuses a literal in the subject of a triple term, also a nested one, unless generalized', () => {
    const literal = DF.literal('l');
    expect(admitsTermSubstitution(c, tripleOf(term(DF.quad(x, a, a))), 'x', literal, true)).toBe(false);
    expect(admitsTermSubstitution(c, tripleOf(term(DF.quad(s, a, DF.quad(x, a, a)))), 'x', literal, true)).toBe(false);
    expect(admitsTermSubstitution({ generalizedRdf: true }, tripleOf(term(DF.quad(x, a, a))), 'x', literal, true))
      .toBe(true);
  });

  it('refuses a variable part of to-iri, which it encodes, for a term it has no text for', () => {
    const toIri = (base: Algebra.Expression, part: Algebra.Expression, encoding = 'iri'): Algebra.Expression =>
      AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_IRI), [ base, term(DF.literal(encoding)), part ]);
    const value = DF.literal('a b');
    expect(admitsTermSubstitution(c, toIri(term(DF.literal('ex:')), term(x)), 'x', value, true)).toBe(true);
    expect(admitsTermSubstitution(c, toIri(term(DF.literal('ex:')), term(x)), 'x', DF.quad(a, a, a), true)).toBe(false);
    expect(admitsTermSubstitution(c, toIri(term(DF.literal('ex:')), term(x), 'unknown'), 'x', value, true)).toBe(false);
    expect(admitsTermSubstitution(c, toIri(term(x), term(s)), 'x', DF.literal('ex:'), true)).toBe(true);
    expect(substituteTermInExpression(c, toIri(term(DF.literal('ex:')), term(x)), 'x', value, true))
      .toEqual(toIri(term(DF.literal('ex:')), term(DF.literal('a%20b'))));
    expect(substituteTermInExpression(c, toIri(term(DF.literal('ex:')), term(x), 'unknown'), 'x', value, true))
      .toEqual(toIri(term(DF.literal('ex:')), term(x), 'unknown'));
  });

  it('refuses bound of a variable that is not certainly bound', () => {
    const bound = AF.createOperatorExpression('bound', [ term(x) ]);
    expect(admitsTermSubstitution(c, bound, 'x', a, false)).toBe(false);
    expect(admitsTermSubstitution(c, bound, 'x', a, true)).toBe(true);
  });
});

describe('expression helpers', () => {
  it('combines and reads boolean constants', () => {
    expect(conjunctionOf(c, [ term(x), term(s) ])).toEqual(AF.createOperatorExpression('&&', [ term(x), term(s) ]));
    expect(disjunctionOf(c, [ term(x), term(s) ])).toEqual(AF.createOperatorExpression('||', [ term(x), term(s) ]));
    expect(unboundExpression(c, 'x')).toEqual(AF.createOperatorExpression('!', [ boundExpression(c, 'x') ]));
    expect(booleanConstantOf(createBooleanExpression(c, true))).toBe(true);
    expect(booleanConstantOf(createBooleanExpression(c, false))).toBe(false);
    expect(booleanConstantOf(term(DF.literal('false', DF.namedNode('http://www.w3.org/2001/XMLSchema#boolean')))))
      .toBe(false);
    expect(booleanConstantOf(term(a))).toBeUndefined();
    expect(booleanConstantOf(AF.createOperatorExpression('!', [ term(x) ]))).toBeUndefined();
    expect(booleanConstantOf(undefined)).toBeUndefined();
  });

  it('drops a cast of an operand to a boolean', () => {
    const cast = AF.createOperatorExpression('str', [ term(x) ]);
    const [ trueExpression, falseExpression ] = [ createBooleanExpression(c, true), createBooleanExpression(c, false) ];
    expect(withoutBooleanCast(AF.createOperatorExpression('&&', [ trueExpression, cast ]))).toBe(cast);
    expect(withoutBooleanCast(AF.createOperatorExpression('||', [ cast, falseExpression ]))).toBe(cast);
    const conjunction = AF.createOperatorExpression('&&', [ cast, term(s) ]);
    expect(withoutBooleanCast(conjunction)).toBe(conjunction);
    const absorbed = AF.createOperatorExpression('&&', [ falseExpression, cast ]);
    expect(withoutBooleanCast(absorbed)).toBe(absorbed);
    expect(withoutBooleanCast(cast)).toBe(cast);
  });

  it('decides which expressions are boolean-valued', () => {
    expect(isBooleanValued(AF.createExistenceExpression(false, pattern()))).toBe(true);
    expect(isBooleanValued(AF.createOperatorExpression('isiri', [ term(x) ]))).toBe(true);
    expect(isBooleanValued(AF.createOperatorExpression('strlen', [ term(x) ]))).toBe(false);
    expect(isBooleanValued(AF.createOperatorExpression('coalesce', [ term(x) ]))).toBe(false);
    expect(isBooleanValued(createBooleanExpression(c, true))).toBe(false);
  });

  it('finds an unstable function', () => {
    const rand = AF.createExtend(pattern(), DF.variable('r'), AF.createOperatorExpression('rand', []));
    expect(unstableFunctionCalledBy(rand)).toBe('rand');
    expect(unstableFunctionCalledBy(pattern())).toBeUndefined();
  });

  it('decides which expressions fold to a constant term', () => {
    expect(foldsToConstantTerm(AF.createOperatorExpression('str', [ term(a) ]))).toBe(true);
    expect(foldsToConstantTerm(AF.createOperatorExpression('str', [ term(x) ]))).toBe(false);
    expect(foldsToConstantTerm(AF.createOperatorExpression('now', []))).toBe(false);
    expect(foldsToConstantTerm(AF.createNamedExpression(DF.namedNode(FUNCTION_MAPPING_TO_IRI), [ term(a) ])))
      .toBe(true);
    expect(foldsToConstantTerm(term(a))).toBe(false);
  });

  it('builds and recognizes terms and conditions', () => {
    expect(isIriExpression(term(a))).toBe(true);
    expect(isIriExpression(term(x))).toBe(false);
    expect(sameTermExpression(c, term(x), a)).toEqual(AF.createOperatorExpression('sameterm', [ term(x), term(a) ]));
  });

  it('builds and reads conditions on string values, with their operands in either order', () => {
    const condition = stringValueCondition(c, 'x', '2');
    const strOfX = AF.createOperatorExpression('str', [ term(x) ]);
    expect(condition).toEqual(AF.createOperatorExpression('sameterm', [ strOfX, term(DF.literal('2')) ]));
    expect(getStringValueCondition(condition)).toEqual({ name: 'x', stringValue: '2' });
    expect(getStringValueCondition(AF.createOperatorExpression('sameterm', [ term(DF.literal('2')), strOfX ])))
      .toEqual({ name: 'x', stringValue: '2' });
    expect(getStringValueCondition(AF.createOperatorExpression('sameterm', [ strOfX, term(DF.literal('2', 'en')) ])))
      .toBeUndefined();
    expect(getStringValueCondition(AF.createOperatorExpression('sameterm', [ term(x), term(DF.literal('2')) ])))
      .toBeUndefined();
    expect(getStringValueCondition(AF.createOperatorExpression('sameterm', [
      AF.createOperatorExpression('str', [ term(a) ]),
      term(DF.literal('2')),
    ]))).toBeUndefined();
    expect(getStringValueCondition(AF.createOperatorExpression('sameterm', [ strOfX, term(x) ]))).toBeUndefined();
    expect(getStringValueCondition(boundExpression(c, 'x'))).toBeUndefined();
    expect(getStringValueCondition(term(x))).toBeUndefined();
  });

  it('compares aggregates and wildcards', () => {
    const sum = (distinct: boolean): Algebra.Expression => AF.createAggregateExpression('sum', term(x), distinct);
    expect(expressionsEqual(sum(false), sum(false))).toBe(true);
    expect(expressionsEqual(sum(false), sum(true))).toBe(false);
    expect(expressionsEqual(AF.createWildcardExpression(), AF.createWildcardExpression())).toBe(true);
  });
});

describe('operation helpers', () => {
  it('builds and recognizes FILTER(false)', () => {
    const filterFalse = createFilterFalse(c);
    expect(isFilterFalse(c, filterFalse)).toBe(true);
    expect(isFilterFalse(c, createFilterFalse(c, pattern()))).toBe(true);
    expect(isFilterFalse(c, pattern())).toBe(false);
    expect(isExpressionFalse(c, term(termTrue))).toBe(false);
  });

  it('projects onto its variables, or onto a new one', () => {
    const naming = { ...c, ...createVariableNaming(pattern()) };
    expect(projectOntoVariablesOrExistence(naming, pattern(), [ s ]).variables).toEqual([ s ]);
    const [ existence ] = projectOntoVariablesOrExistence(naming, pattern()).variables;
    expect(existence.value).toMatch(/^mExists/u);
  });

  it('finds the group of a projection', () => {
    const group = <Algebra.Project> parseQuery(
      'SELECT ?s (COUNT(?x) AS ?c) WHERE { ?s ?p ?x } GROUP BY ?s HAVING (COUNT(?x) > 1) VALUES ?s { <ex:a> }',
    );
    expect(groupProjectedBy(group)?.type).toBe('group');
    expect(groupProjectedBy(<Algebra.Project> parseQuery('SELECT ?s WHERE { ?s ?p ?x }'))).toBeUndefined();
  });

  it('collects the keys of a group and the variables of its aggregates', () => {
    const project = <Algebra.Project> parseQuery('SELECT (SUM(?x) AS ?sum) WHERE { ?s ?p ?x ; ?q ?y } GROUP BY ?s');
    expect([ ...variablesReadByGroup(c, groupProjectedBy(project)!) ].sort()).toEqual([ 's', 'var0', 'x' ]);
  });

  it('peels an EXTEND chain down to the first EXTEND that is not peelable', () => {
    const inner = AF.createExtend(pattern(), DF.variable('y'), term(a));
    const outer = AF.createExtend(inner, DF.variable('z'), term(x));
    expect(peelExtends(c, outer).core).toEqual(pattern());
    expect(peelExtends(c, outer, extend => extend !== inner)).toEqual({
      core: inner,
      binds: [{ variable: DF.variable('z'), expression: term(x), reads: new Set([ 'x' ]), extendNode: outer }],
    });
  });

  it('decides which paths can match zero length', () => {
    const link = AF.createLink(a);
    expect(canMatchZeroLength(link)).toBe(false);
    expect(canMatchZeroLength(AF.createInv(AF.createZeroOrMorePath(link)))).toBe(true);
    expect(canMatchZeroLength(AF.createSeq([ AF.createZeroOrOnePath(link), link ]))).toBe(false);
    expect(canMatchZeroLength(AF.createAlt([ link, AF.createZeroOrOnePath(link) ]))).toBe(true);
  });
});

describe('variable names', () => {
  it('renames variables, also in the bindings of a VALUES', () => {
    const values = AF.createValues([ x, s ], [{ x: a, s: a }]);
    const renamed = renameVariables(c, values, new Map([[ 'x', 'y' ]]));
    expect(renamed.variables).toEqual([ DF.variable('y'), s ]);
    expect(renamed.bindings).toEqual([{ y: a, s: a }]);
  });

  it('copies deeply', () => {
    const original = pattern();
    const copy = deepCopy(c, original);
    expect(copy).toEqual(original);
    expect(copy).not.toBe(original);
  });

  it('claims the names of an operation and derives names apart from them', () => {
    const usedNames = new Set<string>();
    markVariableNamesUsed({ ...c, usedVariableNames: usedNames }, AF.createValues([ x ], [{ x_s: a }]));
    expect([ ...usedNames ]).toEqual([ 'x', 'x_s' ]);
    expect(freshVarGenerator(new Set([ 'v_0' ]))()).toEqual(DF.variable('v_1'));
    const namer = derivedVarNamer(usedNames);
    expect(namer('x', 'subject')).toEqual(DF.variable('x_s0'));
    expect(namer('x', 'subject')).toEqual(DF.variable('x_s0'));
    expect(namer('x', 'object')).toEqual(DF.variable('x_o'));
  });
});

describe('terms, ranges and sets', () => {
  it('guards terms', () => {
    expect(isRdfQuad(DF.quad(s, s, s))).toBe(true);
    expect(isRdfQuad(x)).toBe(false);
    expect(isRdfVar(x)).toBe(true);
    expect(termIsStaticTerm(DF.quad(a, a, a))).toBe(true);
    expect(termIsStaticTerm(DF.quad(a, a, x))).toBe(false);
  });

  it('reads a component of a triple term only', () => {
    expect(componentOf(DF.quad(s, a, x), 'object')).toEqual(x);
    expect(componentOf(DF.quad(s, a, x, a), 'object')).toBeUndefined();
    expect(componentOf(a, 'object')).toBeUndefined();
  });

  it('gives the range of a position', () => {
    expect(positionRangeOf(false)('subject')).toBe(subjectRange);
    expect(positionRangeOf(true)('subject')).toBe(objectRange);
    expect(rangeOfPosition('subject', true)).toBe(objectRange);
  });

  it('reads the term type a test states, and the access an expression reads', () => {
    expect(asAssertableTermType('isuri')).toBe('NamedNode');
    expect(asAccess(term(a))).toBeUndefined();
    expect(asAccess(AF.createOperatorExpression('str', [ term(x) ]))).toBeUndefined();
  });

  it('intersects no sets into the empty set', () => {
    expect(intersectSets([])).toEqual(new Set());
  });

  it('gives any term for an expression it does not know', () => {
    expect(standardExpressionRange(c, AF.createWildcardExpression())).toBe(objectRange);
    expect(standardExpressionRange(c, term(x))).toBe(objectRange);
    expect(standardExpressionRange(c, AF.createOperatorExpression('ex:unknown', []))).toBe(objectRange);
  });
});

describe('binding analysis', () => {
  const MAF = new MappingAlgebraFactory(DF);

  it('binds every variable of a SOURCE operation certainly', () => {
    const source = MAF.createMappingSource(
      { sourceUrl: 'people.csv', referenceFormulation: 'ex:csv' },
      [{ variable: x, reference: 'x' }],
      DF.variable('record'),
    );
    expect(cpMetaOf(c, <Algebra.Operation> <unknown> source).cVars).toEqual(new Set([ 'x', 'record' ]));
  });

  it('binds the in-scope variables of another operation of an extension possibly', () => {
    const nodes = { type: 'nodes', graph: DF.variable('g'), variable: x };
    const meta = cpMetaOf(c, <Algebra.Operation> <unknown> nodes);
    expect(meta.cVars).toEqual(new Set());
    expect([ ...meta.vRanges.keys() ].sort()).toEqual([ 'g', 'x' ]);
  });

  it('binds nothing in an operation without solutions of its own', () => {
    const meta = cpMetaOf(c, AF.createNop());
    expect(meta.cVars).toEqual(new Set());
    expect([ ...meta.vRanges.keys() ]).toEqual([]);
  });

  it('joins in the solution of an EXISTS, except above a grouping', () => {
    const existenceScope = cpMetaOf(c, AF.createValues([ x ], [{ x: a }]));
    const scoped = { ...c, cpMetaCache: new WeakMap(), existenceScope };
    const group = AF.createGroup(pattern(), [ s ], []);
    expect(cpMetaOf(scoped, pattern()).cVars).toEqual(new Set([ 's', 'x' ]));
    expect(cpMetaOf(scoped, AF.createFilter(group, term(termTrue))).vRanges.has('x')).toBe(false);
  });

  it('narrows the variables in a triple term of a pattern and the graph of a path', () => {
    const quadPattern = AF.createPattern(DF.quad(s, a, x), a, x);
    expect([ ...cpMetaOf(c, quadPattern).vRanges.rangeOf('s') ].sort()).toEqual([ 'BlankNode', 'NamedNode' ]);
    const path = AF.createPath(s, AF.createLink(a), x, DF.variable('g'));
    expect([ ...cpMetaOf(c, path).vRanges.rangeOf('g') ].sort()).toEqual([ 'BlankNode', 'NamedNode' ]);
  });
});

describe('existence scopes', () => {
  it('reads how the solution of an EXISTS binds a variable', () => {
    const meta = cpMetaOf(c, AF.createValues([ x, s ], [{ x: a }, {}]));
    expect(outerBinding(meta, 'x')).toBe('maybe');
    expect(outerBinding(cpMetaOf(c, pattern()), 'x')).toBe('certain');
    expect(outerBinding(undefined, 'x')).toBe('none');
  });

  it('leaves an EXISTS in a pre-order mapping', () => {
    const existence = AF.createExistenceExpression(false, pattern());
    expect(leaveExistencePatternsPreOrder(existence)).toEqual({ newValue: existence, continue: false });
  });

  it('rewrites the patterns of EXISTS before the pass, in every operation that evaluates one', () => {
    const query = parseQuery(`SELECT * WHERE {
      ?s ?p ?o OPTIONAL { ?s ?q ?r FILTER EXISTS { ?r ?p ?s } }
      BIND(EXISTS { ?o ?p ?s } AS ?e)
    } ORDER BY (EXISTS { ?s ?p ?s })`);
    const grouped = parseQuery('SELECT (SUM(IF(EXISTS { ?s ?p ?s }, 1, 0)) AS ?n) WHERE { ?s ?p ?o }');
    const service = parseQuery('SELECT * WHERE { SERVICE <ex:s> { ?s ?p ?o FILTER EXISTS { ?o ?p ?s } } }');
    const scopes: (string | undefined)[] = [];
    const pass = (context: typeof c, operation: Algebra.Operation): Algebra.Operation => {
      const scope = context.existenceScope;
      scopes.push(scope === undefined ? undefined : [ ...scope.cVars ].sort().join(','));
      return operation;
    };
    expect(holdsExistence(query)).toBe(true);
    rewriteInExistenceScopesBeforePass(c, query, pass);
    rewriteInExistenceScopesBeforePass(c, grouped, pass);
    rewriteInExistenceScopesBeforePass(c, pattern(), pass);
    rewriteInExistenceScopesBeforePass(c, service, pass);
    expect(scopes).toContain('o,p,q,r,s');
    // Each top-level pass sees no scope, and the EXISTS in the SERVICE is left alone.
    expect(scopes.filter(scope => scope === undefined)).toHaveLength(4);
  });
});

describe('asTransferSource', () => {
  it('names nothing for a quad with a graph, which is no triple term', () => {
    expect(asTransferSource(term(DF.quad(s, DF.namedNode('ex:p'), x, DF.namedNode('ex:g'))))).toBeUndefined();
  });
});
