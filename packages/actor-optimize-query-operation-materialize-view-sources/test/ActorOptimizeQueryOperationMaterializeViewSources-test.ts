import { ActorOptimizeQueryOperation } from '@comunica/bus-optimize-query-operation';
import type { IActionQueryOperation, MediatorQueryOperation } from '@comunica/bus-query-operation';
import type { IActionQuerySourceIdentify, MediatorQuerySourceIdentify } from '@comunica/bus-query-source-identify';
import { KeysInitQuery, KeysQueryOperation } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext, IQueryOperationResultQuads, IQuerySource } from '@comunica/types';
import { Algebra, AlgebraFactory, algebraUtils } from '@comunica/utils-algebra';
import type { IQuerySourceView } from '@comunica/utils-mapping';
import { assignOperationSource, getOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { ArrayIterator, BufferedIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import type { RdfStore } from 'rdf-stores';
import {
  ActorOptimizeQueryOperationMaterializeViewSources,
} from '../lib/ActorOptimizeQueryOperationMaterializeViewSources';
import { QuerySourceUnordered } from '../lib/QuerySourceUnordered';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const [ varS, varO, varG ] = [ 's', 'o', 'g' ].map(name => DF.variable(name));
const [ a, b, node ] = [ 'ex:a', 'ex:b', 'ex:node' ].map(iri => DF.namedNode(iri));

describe('ActorOptimizeQueryOperationMaterializeViewSources', () => {
  let actor: ActorOptimizeQueryOperationMaterializeViewSources;
  let context: IActionContext;
  let view: IQuerySourceView;
  let unfoldPattern: jest.Mock<Algebra.Operation, [Algebra.Pattern, IActionContext]>;
  let mediateQueryOperation: jest.Mock<Promise<IQueryOperationResultQuads>, [IActionQueryOperation]>;
  let quads: RDF.Quad[];

  beforeEach(() => {
    unfoldPattern = jest.fn<Algebra.Operation, [Algebra.Pattern, IActionContext]>(() => AF.createNop());
    view = <IQuerySourceView> <Pick<IQuerySourceView, 'unfoldPattern'>> { unfoldPattern };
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
          querySource: { source: { referenceValue: querySourceUnidentified.value }},
        }),
      },
    });
    context = new ActionContext()
      .set(KeysInitQuery.dataFactory, DF)
      .set(KeysInitQuery.query, AF.createNop())
      .set(KeysQueryOperation.unionDefaultGraph, true);
  });

  const onView = <T extends Algebra.Operation>(operation: T): T => assignOperationSource(operation, { source: view });
  const link = (iri: RDF.NamedNode): Algebra.Link => onView(AF.createLink(iri));
  const nps = (iri: RDF.NamedNode): Algebra.Nps => onView(AF.createNps([ iri ]));

  /**
   * Get what is loaded into a store for an operation, and which patterns, links and negated sets read it.
   */
  async function materialize(operation: Algebra.Operation): Promise<{ loaded: string[]; readers: string[] }> {
    const { operation: optimized } = await actor.run({ operation, context });
    const readers: string[] = [];
    const addReader = (reader: Algebra.Operation, name: string): void => {
      if (getOperationSource(reader)?.source !== view) {
        readers.push(name);
      }
    };
    algebraUtils.visitOperation(optimized, {
      [Algebra.Types.PATTERN]: { visitor: pattern => addReader(pattern, `pattern ${pattern.predicate.value}`) },
      [Algebra.Types.LINK]: { visitor: step => addReader(step, `link ${step.iri.value}`) },
      [Algebra.Types.NPS]: { visitor: step => addReader(step, 'nps') },
    });
    return {
      loaded: unfoldPattern.mock.calls.filter(([ pattern ]) => pattern.graph.termType === 'DefaultGraph')
        .map(([{ predicate }]) => predicate.termType === 'Variable' ? '*' : predicate.value),
      readers: readers.sort(),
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
      'ex:a',
      'ex:b',
    ], [ 'link ex:a', 'link ex:a', 'link ex:b' ]],
    [ 'the links of a path of zero or more steps from a known node', () =>
      AF.createPath(varS, AF.createZeroOrMorePath(link(a)), node), [ 'ex:a' ], [ 'link ex:a' ]],
    [ 'all quads for a path of zero or more steps between variables', () =>
      AF.createPath(varS, AF.createZeroOrMorePath(link(a)), varO), [ '*' ], [ 'link ex:a' ]],
    [ 'all quads for a path of zero or one steps between variables', () =>
      AF.createPath(varS, AF.createZeroOrOnePath(link(a)), varO), [ '*' ], [ 'link ex:a' ]],
    [ 'all quads for a path of zero steps in any graph', () =>
      AF.createPath(node, AF.createZeroOrMorePath(link(a)), varO, varG), [ '*' ], [ 'link ex:a' ]],
    [ 'all quads for a path of zero steps within a recursive path', () =>
      AF.createPath(
        node,
        AF.createOneOrMorePath(AF.createSeq([ link(a), AF.createZeroOrOnePath(link(b)) ])),
        varO,
      ), [ '*' ], [ 'link ex:a', 'link ex:b' ]],
    [ 'all quads for a negated property set in a recursive path', () =>
      AF.createPath(node, AF.createOneOrMorePath(AF.createAlt([ link(a), nps(b) ])), varO), [ '*' ], [
      'link ex:a',
      'nps',
    ]],
    [ 'the predicates of an EXISTS', () => AF.createFilter(
      onView(AF.createPattern(varS, b, varO)),
      AF.createExistenceExpression(false, onView(AF.createPattern(varS, a, varO))),
    ), [ 'ex:a' ], [ 'pattern ex:a' ]],
    [ 'the links of a recursive path, for the other operations that read them too', () => AF.createJoin([
      AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO),
      onView(AF.createPattern(varS, a, varO)),
      onView(AF.createPattern(varS, b, varO)),
      onView(AF.createPattern(varS, varG, varO)),
      AF.createPath(node, AF.createZeroOrOnePath(link(a)), varO),
      AF.createPath(node, nps(a), varO),
    ]), [ 'ex:a' ], [ 'link ex:a', 'link ex:a', 'pattern ex:a' ]],
  ])('should materialize %s', async(_, createOperation, loaded, readers) => {
    await expect(materialize(createOperation())).resolves.toEqual({ loaded, readers });
    expect(mediateQueryOperation).toHaveBeenCalledTimes(1);
  });

  it('should load each quad into its graph, as a query of its own', async() => {
    quads.push(DF.quad(node, a, node, b), DF.quad(node, a, node));
    const { operation } = await actor.run({ operation: AF.createJoin([
      AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO),
      onView(AF.createPattern(varS, a, varO)),
    ]), context });

    const [{ operation: load, context: loadContext }] = mediateQueryOperation.mock.calls[0];
    const templates = [ DF.defaultGraph(), DF.variable('graph') ]
      .map(graph => AF.createPattern(DF.variable('subject'), a, DF.variable('object'), graph));
    expect(load).toEqual(AF.createUnion(templates.map(template => AF.createConstruct(AF.createNop(), [ template ]))));
    expect(loadContext.get(KeysInitQuery.query)).toBe(load);
    expect(unfoldPattern).toHaveBeenCalledTimes(2);
    for (const [ , unfoldContext ] of unfoldPattern.mock.calls) {
      expect(unfoldContext.has(KeysQueryOperation.unionDefaultGraph)).toBe(false);
    }

    // Only the pattern may use the order of the store
    const [ path, pattern ] = (<Algebra.Join> operation).input;
    const { source } = getOperationSource(pattern)!;
    expect((<RdfStore> source.referenceValue).getQuads()).toHaveLength(2);
    const linkSource = getOperationSource((<any> path).predicate.path)!.source;
    expect(linkSource).toBeInstanceOf(QuerySourceUnordered);
    expect(linkSource.referenceValue).toBe(source.referenceValue);
  });

  it('should fail if the quads can not be generated', async() => {
    const quadStream = new BufferedIterator<RDF.Quad>({ autoStart: false });
    mediateQueryOperation.mockResolvedValue({ type: 'quads', quadStream, metadata: <any> undefined });
    setImmediate(() => quadStream.destroy(new Error('Invalid IRI')));
    await expect(actor.run({ operation: AF.createPath(varS, AF.createOneOrMorePath(link(a)), varO), context }))
      .rejects.toThrow('Invalid IRI');
  });
});
