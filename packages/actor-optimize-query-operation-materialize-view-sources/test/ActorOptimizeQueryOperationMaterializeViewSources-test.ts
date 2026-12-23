import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { IActionQueryOperation, MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { IActionQuerySourceIdentify, MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysHttp, KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type {
  IActionContext,
  IQueryOperationResultQuads,
  IQuerySource,
  IQuerySourceWrapper,
} from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { ArrayIterator, BufferedIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import type { RdfStore } from 'rdf-stores';
import { QUAD_TERM_NAMES } from 'rdf-terms';
import {
  ActorOptimizeQueryOperationMaterializeViewSources,
} from '../lib/ActorOptimizeQueryOperationMaterializeViewSources';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const [ varS, varO, varG ] = [ 's', 'o', 'g' ].map(name => DF.variable(name));
const [ a, b, node ] = [ 'ex:a', 'ex:b', 'ex:node' ].map(iri => DF.namedNode(iri));

describe('ActorOptimizeQueryOperationMaterializeViewSources', () => {
  let actor: ActorOptimizeQueryOperationMaterializeViewSources;
  let context: IActionContext;
  let view: IQuerySourceView;
  let viewWrapper: IQuerySourceWrapper;
  let unfoldPattern: jest.Mock<Algebra.Operation, [Algebra.Pattern, IActionContext]>;
  let mediateQueryOperation: jest.Mock<Promise<IQueryOperationResultQuads>, [IActionQueryOperation]>;
  let quads: RDF.Quad[];

  beforeEach(() => {
    unfoldPattern = jest.fn<Algebra.Operation, [Algebra.Pattern, IActionContext]>(() => AF.createNop());
    view = <IQuerySourceView> <Pick<IQuerySourceView, 'unfoldPattern'>> { unfoldPattern };
    viewWrapper = { source: view };
    quads = [ DF.quad(node, a, node) ];
    mediateQueryOperation = jest.fn<Promise<IQueryOperationResultQuads>, [IActionQueryOperation]>(async() => ({
      type: 'quads',
      quadStream: new ArrayIterator<RDF.Quad>(quads, { autoStart: false }),
      metadata: () => Promise.reject(new Error('The metadata is not needed')),
    }));
    actor = new ActorOptimizeQueryOperationMaterializeViewSources({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQueryOperation: <MediatorQueryOperation> <unknown> { mediate: mediateQueryOperation },
      mediatorQuerySourceIdentify: <MediatorQuerySourceIdentify> <unknown> {
        mediate: async({ querySourceUnidentified }: IActionQuerySourceIdentify) => ({
          querySource: {
            source: { referenceValue: querySourceUnidentified.value },
            context: querySourceUnidentified.context,
          },
        }),
      },
    });
    context = new ActionContext()
      .set(KeysInitQuery.dataFactory, DF)
      .set(KeysInitQuery.query, AF.createNop())
      .set(KeysQueryOperation.querySources, [ viewWrapper ]);
  });

  const onView = <T extends Algebra.Operation>(operation: T): T => assignOperationSource(operation, viewWrapper);
  const link = (iri: RDF.NamedNode): Algebra.Link => onView(AF.createLink(iri));
  const nps = (iri: RDF.NamedNode): Algebra.Nps => onView(AF.createNps([ iri ]));

  /**
   * Materialize the views of an operation.
   * @param operation The operation.
   * @return The patterns that are loaded into a store, the patterns, links and negated sets that read it, and the store
   *   that each of these reads.
   */
  async function materialize(operation: Algebra.Operation):
  Promise<{ loaded: string[]; readers: string[]; stores: IQuerySourceWrapper[] }> {
    const { operation: optimized } = await actor.run({ operation, context });
    const readers: string[] = [];
    const stores: IQuerySourceWrapper[] = [];
    const addReader = (reader: Algebra.Operation, name: string): void => {
      const source = getOperationSource(reader)!;
      if (source.source !== view) {
        readers.push(name);
        stores.push(source);
      }
    };
    algebraUtils.visitOperation(optimized, {
      [Algebra.Types.PATTERN]: { visitor: pattern => addReader(pattern, `pattern ${pattern.predicate.value}`) },
      [Algebra.Types.LINK]: { visitor: step => addReader(step, `link ${step.iri.value}`) },
      [Algebra.Types.NPS]: { visitor: step => addReader(step, 'nps') },
    });
    return {
      loaded: unfoldPattern.mock.calls.map(([ pattern ]) => QUAD_TERM_NAMES
        .map(name => pattern[name].termType === 'Variable' ? '?' : pattern[name].value)
        .join(' ')
        .trim()),
      readers: readers.sort(),
      stores,
    };
  }

  it('should be an ActorOptimizeQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorOptimizeQueryOperation);
  });

  it('should always test', async() => {
    await expect(actor.test({ operation: AF.createNop(), context })).resolves.toPassTestVoid();
  });

  it.each<[string, () => Algebra.Operation]>([
    [ 'patterns', () => AF.createJoin([
      onView(AF.createPattern(varS, a, varO)),
      onView(AF.createPattern(varO, a, varS)),
    ]) ],
    [ 'a path that is not recursive and starts from a known node', () =>
      AF.createPath(node, AF.createZeroOrOnePath(link(a)), varO) ],
    [ 'a negated property set', () => AF.createPath(varS, nps(a), varO) ],
    [ 'a recursive path over another source', () => AF.createPath(varS, AF.createOneOrMorePath(
      assignOperationSource(AF.createLink(a), { source: <IQuerySource> { referenceValue: 'other' }}),
    ), varO) ],
  ])('should not materialize %s', async(_, createOperation) => {
    const operation = createOperation();
    await expect(actor.run({ operation, context })).resolves.toEqual({ operation, context });
    expect(mediateQueryOperation).not.toHaveBeenCalled();
  });

  it.each<[string, () => Algebra.Operation, string[], string[]]>([
    [ 'the links of a recursive path', () =>
      AF.createPath(varS, AF.createOneOrMorePath(AF.createAlt([ link(a), link(b), link(a) ])), varO), [
      '? ex:a ?',
      '? ex:b ?',
    ], [ 'link ex:a', 'link ex:a', 'link ex:b' ]],
    [ 'the links of a path of zero or more steps from a known node', () =>
      AF.createPath(varS, AF.createZeroOrMorePath(link(a)), node), [ '? ex:a ?' ], [ 'link ex:a' ]],
    [ 'all quads for a path of zero or more steps between variables', () =>
      AF.createPath(varS, AF.createZeroOrMorePath(link(a)), varO), [ '? ? ?' ], [ 'link ex:a' ]],
    [ 'all quads for a path of zero or one steps between variables', () =>
      AF.createPath(varS, AF.createZeroOrOnePath(link(a)), varO), [ '? ? ?' ], [ 'link ex:a' ]],
    [ 'all quads for a path of zero steps in any graph', () =>
      AF.createPath(node, AF.createZeroOrMorePath(link(a)), varO, varG), [ '? ? ? ?' ], [ 'link ex:a' ]],
    [ 'all quads for a path of zero steps within a recursive path', () =>
      AF.createPath(
        node,
        AF.createOneOrMorePath(AF.createSeq([ link(a), AF.createZeroOrOnePath(link(b)) ])),
        varO,
      ), [ '? ? ?' ], [ 'link ex:a', 'link ex:b' ]],
    [ 'all quads for a negated property set in a recursive path', () =>
      AF.createPath(node, AF.createOneOrMorePath(AF.createAlt([ link(a), nps(b) ])), varO), [ '? ? ?' ], [
      'link ex:a',
      'nps',
    ]],
    [ 'the patterns of an EXISTS, with their constants', () => AF.createFilter(
      onView(AF.createPattern(varS, a, varO)),
      AF.createExistenceExpression(false, AF.createJoin([
        onView(AF.createPattern(varS, a, node, b)),
        onView(AF.createPattern(varS, a, node, b)),
        onView(AF.createPattern(varS, varG, varS)),
      ])),
    ), [ '? ex:a ex:node ex:b', '? ? ?' ], [ 'pattern ex:a', 'pattern ex:a', 'pattern ex:a', 'pattern g' ]],
    [ 'the links of a path of zero steps in an EXISTS, if each solution binds the node that it starts from', () =>
      AF.createFilter(
        onView(AF.createPattern(varS, a, varO)),
        AF.createExistenceExpression(false, AF.createPath(varS, AF.createZeroOrMorePath(link(b)), varG)),
      ), [ '? ex:b ?' ], [ 'link ex:b' ]],
    [ 'all quads for a path of zero steps in an EXISTS, if only an OPTIONAL binds the node that it starts from', () =>
      AF.createFilter(
        AF.createLeftJoin(
          onView(AF.createPattern(varS, a, varO)),
          onView(AF.createPattern(varO, a, varG)),
        ),
        AF.createExistenceExpression(false, AF.createPath(varG, AF.createZeroOrMorePath(link(b)), DF.variable('end'))),
      ), [ '? ? ?' ], [ 'link ex:b', 'pattern ex:a', 'pattern ex:a' ]],
    [ 'all quads for a path of zero steps in an EXISTS with a filter that Comunica substitutes no solution below', () =>
      AF.createFilter(
        onView(AF.createPattern(varS, a, varO)),
        AF.createExistenceExpression(false, AF.createFilter(
          AF.createPath(varS, AF.createZeroOrMorePath(link(b)), varG),
          AF.createTermExpression(varG),
        )),
      ), [ '? ? ?' ], [ 'link ex:b', 'pattern ex:a' ]],
    [ 'the links of a path of zero steps in an EXISTS, whatever the filters outside it', () => AF.createFilter(
      AF.createFilter(onView(AF.createPattern(varS, a, varO)), AF.createTermExpression(varO)),
      AF.createExistenceExpression(false, AF.createFilter(
        AF.createPath(varS, AF.createZeroOrMorePath(link(b)), varG),
        AF.createOperatorExpression('isiri', [ AF.createTermExpression(varG) ]),
      )),
    ), [ '? ex:b ?' ], [ 'link ex:b' ]],
    [ 'only the most general of the patterns', () => AF.createFilter(
      AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO),
      AF.createExistenceExpression(false, onView(AF.createPattern(varS, a, node))),
    ), [ '? ex:a ?' ], [ 'link ex:a', 'pattern ex:a' ]],
    [ 'named graphs apart from the default graph', () => AF.createJoin([
      AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO, varG),
      onView(AF.createPattern(varS, a, varO)),
      onView(AF.createPattern(varS, a, varO, b)),
    ]), [ '? ex:a ? ?' ], [ 'link ex:a', 'pattern ex:a' ]],
    [ 'the links of a recursive path, for the other operations that read them too', () => AF.createJoin([
      AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO),
      onView(AF.createPattern(varS, a, varO)),
      onView(AF.createPattern(varS, b, varO)),
      onView(AF.createPattern(varS, varG, varO)),
      AF.createPath(node, AF.createZeroOrOnePath(link(a)), varO),
      AF.createPath(node, nps(a), varO),
    ]), [ '? ex:a ?' ], [ 'link ex:a', 'link ex:a', 'pattern ex:a' ]],
  ])('should materialize %s', async(_, createOperation, loaded, readers) => {
    await expect(materialize(createOperation())).resolves.toMatchObject({ loaded, readers });
    expect(mediateQueryOperation).toHaveBeenCalledTimes(1);
  });

  it('should load the quads as a query of its own, into an ordered store', async() => {
    quads.push(DF.quad(node, a, b), DF.quad(node, a, node));
    const { stores: [{ source }] } = await materialize(AF.createFilter(
      AF.createNop(),
      AF.createExistenceExpression(false, onView(AF.createPattern(varS, a, varO))),
    ));
    const [{ operation: load, context: loadContext }] = mediateQueryOperation.mock.calls[0];
    const template = AF.createPattern(DF.variable('subject'), a, DF.variable('object'));
    expect(load).toEqual(AF.createUnion([ AF.createConstruct(AF.createNop(), [ template ]) ]));
    expect(loadContext.get(KeysInitQuery.query)).toBe(load);

    const store = <RdfStore> source.referenceValue;
    const bindingsStream = store.matchBindings(new BindingsFactory(DF), varS, a, varO, DF.defaultGraph());
    expect('resultOrder' in bindingsStream && bindingsStream.resultOrder).toBeDefined();
    expect((await bindingsStream.toArray()).map(bindings => bindings.get(varO))).toEqual([ b, node ]);
  });

  it.each<[string, () => void]>([
    [ 'query', () => {
      context = context.set(KeysQueryOperation.unionDefaultGraph, true);
    } ],
    [ 'view', () => {
      viewWrapper.context = new ActionContext().set(KeysQueryOperation.unionDefaultGraph, true);
    } ],
  ])('should load the quads of all graphs, each into its own, if they are the default graph of the %s', async(
    _,
    setUnionDefaultGraph,
  ) => {
    setUnionDefaultGraph();
    await expect(materialize(AF.createJoin([
      AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO),
      AF.createPath(varS, AF.createOneOrMorePath(link(b)), varO, node),
    ]))).resolves.toMatchObject({
      loaded: [ '? ex:a ?', '? ex:a ? ?', '? ex:b ? ex:node' ],
      readers: [ 'link ex:a', 'link ex:b' ],
    });
    for (const [ , unfoldContext ] of unfoldPattern.mock.calls) {
      expect(unfoldContext.has(KeysQueryOperation.unionDefaultGraph)).toBe(false);
    }
  });

  it('should only load the graphs of a dataset clause, also if the default graph is a union', async() => {
    context = context.set(KeysQueryOperation.unionDefaultGraph, true);
    await expect(materialize(AF.createFrom(AF.createJoin([
      AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO),
      AF.createPath(varS, AF.createOneOrMorePath(link(b)), varO, varG),
      onView(AF.createPattern(varS, a, varO)),
      onView(AF.createPattern(varS, b, varO)),
    ]), [ a, b ], [ node ]))).resolves.toMatchObject({
      loaded: [ '? ex:a ? ex:a', '? ex:a ? ex:b', '? ex:b ? ex:node' ],
      readers: [ 'link ex:a', 'link ex:b', 'pattern ex:a' ],
    });
  });

  it('should apply each dataset clause to its own operations', async() => {
    const createPathIn = (graph?: RDF.Term): Algebra.Path =>
      AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO, graph);
    await expect(materialize(AF.createUnion([
      AF.createFrom(createPathIn(), [ a ], []),
      AF.createFrom(createPathIn(varG), [ node ], [ b ]),
      AF.createFrom(createPathIn(node), [], [ a, b ]),
      createPathIn(),
    ]))).resolves.toMatchObject({
      loaded: [ '? ex:a ? ex:a', '? ex:a ? ex:b', '? ex:a ?' ],
      readers: [ 'link ex:a', 'link ex:a', 'link ex:a', 'link ex:a' ],
    });
  });

  it('should not change an operation if no query source is a view', async() => {
    const operation = AF.createFrom(AF.createPattern(varS, a, varO), [ a ], []);
    for (const querySources of [ undefined, [{ source: <IQuerySource> { referenceValue: 'other' }}]]) {
      const contextWithoutViews = context.set(KeysQueryOperation.querySources, querySources);
      const output = await actor.run({ operation, context: contextWithoutViews });
      expect(output.operation).toBe(operation);
    }
  });

  it('should load the named graphs once if the default graph is the union of all graphs', async() => {
    context = context.set(KeysQueryOperation.unionDefaultGraph, true);
    await expect(materialize(AF.createJoin([
      AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO, node),
      AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO),
      onView(AF.createPattern(varS, a, varO, varG)),
    ]))).resolves.toMatchObject({
      loaded: [ '? ex:a ?', '? ex:a ? ?' ],
      readers: [ 'link ex:a', 'link ex:a', 'pattern ex:a' ],
    });
  });

  it('should read the store in the context of the view, and only let the default graph be a union', async() => {
    viewWrapper.context = new ActionContext()
      .set(KeysHttp.auth, 'user:password')
      .set(KeysQueryOperation.unionDefaultGraph, true);
    const { stores } = await materialize(AF.createFilter(AF.createNop(), AF.createExistenceExpression(
      false,
      AF.createUnion([ onView(AF.createPattern(varS, a, varO)), onView(AF.createPattern(varS, a, varO, varG)) ]),
    )));
    expect(stores.map(store => store.context!.get(KeysHttp.auth))).toEqual([ 'user:password', 'user:password' ]);
    expect(stores.map(store => store.context!.get(KeysQueryOperation.unionDefaultGraph))).toEqual([ true, false ]);
  });

  it.each<[string, string, (quadStream: BufferedIterator<RDF.Quad>, controller: AbortController) => void]>([
    [ 'the quads can not be generated', 'Invalid IRI', quadStream =>
      setImmediate(() => quadStream.emit('error', new Error('Invalid IRI'))) ],
    [ 'the query is aborted before the quads are loaded', 'aborted', (_, controller) => controller.abort() ],
    [ 'the query is aborted while the quads are loaded', 'aborted', (_, controller) =>
      setImmediate(() => controller.abort()) ],
    [ 'the query is aborted with a reason that is no error', 'aborted', (_, controller) => controller.abort(null) ],
  ])('should fail and stop reading if %s', async(_, message, interrupt) => {
    const quadStream = new BufferedIterator<RDF.Quad>({ autoStart: false });
    mediateQueryOperation.mockResolvedValue({ type: 'quads', quadStream, metadata: <any> undefined });
    const controller = new AbortController();
    context = context.set(KeysHttp.httpAbortSignal, controller.signal);
    interrupt(quadStream, controller);
    await expect(actor.run({ operation: AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO), context }))
      .rejects.toThrow(message);
    expect(quadStream.done).toBe(true);
  });
});
