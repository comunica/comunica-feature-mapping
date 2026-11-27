import { ActorQueryOperation } from '@comunica/bus-query-operation';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { getSafeBindings, getSafeQuads } from '@comunica/utils-query-operation';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { ActorQueryOperationDistinctDictionary } from '../lib/ActorQueryOperationDistinctDictionary';
import { TermDictionary } from '../lib/TermDictionary';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const BF = new BindingsFactory(DF);
const OPERATION = AF.createDistinct(AF.createNop());

describe('ActorQueryOperationDistinctDictionary', () => {
  let actor: ActorQueryOperationDistinctDictionary;
  let context: IActionContext;
  let mediatorQueryOperation: any;

  beforeEach(() => {
    mediatorQueryOperation = { mediate: jest.fn() };
    actor = new ActorQueryOperationDistinctDictionary({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQueryOperation,
    });
    context = new ActionContext();
  });

  it('should be an ActorQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorQueryOperation);
  });

  it('should test on distinct operations', async() => {
    await expect(actor.test({ operation: OPERATION, context })).resolves.toPassTestVoid();
  });

  it('should remove duplicate quads', async() => {
    const quads = [
      DF.quad(DF.namedNode('ex:s'), DF.namedNode('ex:p'), DF.literal('a')),
      DF.quad(DF.namedNode('ex:s'), DF.namedNode('ex:p'), DF.literal('a')),
      DF.quad(DF.namedNode('ex:s'), DF.namedNode('ex:p'), DF.literal('b')),
      DF.quad(DF.namedNode('ex:s'), DF.namedNode('ex:p'), DF.literal('b')),
      DF.quad(DF.namedNode('ex:s'), DF.namedNode('ex:p'), DF.literal('c')),
      DF.quad(DF.namedNode('ex:s'), DF.namedNode('ex:p'), DF.literal('c')),
      DF.quad(DF.namedNode('ex:s'), DF.namedNode('ex:p'), DF.literal('a'), DF.namedNode('ex:g')),
      DF.quad(DF.namedNode('ex:s2'), DF.namedNode('ex:p'), DF.literal('a')),
    ];
    mediatorQueryOperation.mediate
      .mockResolvedValue({ type: 'quads', quadStream: new ArrayIterator(quads, { autoStart: false }) });
    const output = getSafeQuads(await actor.run({ operation: OPERATION, context }, undefined));

    await expect(output.quadStream.toArray()).resolves
      .toEqual([ quads[0], quads[2], quads[4], quads[6], quads[7] ]);
  });

  it('should remove duplicate bindings', async() => {
    const bindings = [
      BF.bindings([[ DF.variable('a'), DF.literal('1') ]]),
      BF.bindings([[ DF.variable('a'), DF.literal('1') ]]),
      BF.bindings([[ DF.variable('b'), DF.literal('1') ]]),
      BF.bindings([]),
      BF.bindings([]),
    ];
    mediatorQueryOperation.mediate.mockResolvedValue({
      type: 'bindings',
      bindingsStream: new ArrayIterator(bindings, { autoStart: false }),
      metadata: async() => ({ variables: [
        { variable: DF.variable('a'), canBeUndef: true },
        { variable: DF.variable('b'), canBeUndef: true },
      ]}),
    });
    const output = getSafeBindings(await actor.run({ operation: OPERATION, context }, undefined));
    await expect(output.bindingsStream.toArray()).resolves.toEqual([ bindings[0], bindings[2], bindings[3] ]);
  });

  describe('pack', () => {
    it('should pack small identifiers into a number, and others into a string', () => {
      expect(ActorQueryOperationDistinctDictionary.pack(1, 2)).toBe((2 ** 26) + 2);
      expect(ActorQueryOperationDistinctDictionary.pack(2 ** 26, 2)).toBe('67108864 2');
      expect(ActorQueryOperationDistinctDictionary.pack(1, 2 ** 26)).toBe('1 67108864');
    });
  });
});

describe('TermDictionary', () => {
  it('should give equal terms the same identifier, and different terms different identifiers', () => {
    const dictionary = new TermDictionary();
    const terms = [
      DF.namedNode('a'),
      DF.blankNode('a'),
      DF.variable('a'),
      DF.literal('a'),
      DF.literal('a', 'en'),
      DF.literal('a', { language: 'en', direction: 'ltr' }),
      DF.literal('a', DF.namedNode('ex:datatype')),
      // A literal of a data factory without base directions
      <any> { termType: 'Literal', value: 'a', language: 'nl', datatype: DF.namedNode('ex:langString') },
      DF.quad(DF.namedNode('a'), DF.namedNode('a'), DF.namedNode('a')),
      DF.quad(DF.namedNode('a'), DF.namedNode('a'), DF.namedNode('b')),
    ];
    const identifiers = terms.map(term => dictionary.getIdentifier(term));
    expect(new Set(identifiers).size).toBe(terms.length);
    expect(identifiers).not.toContain(0);
    // Equal terms that are other objects, and the same objects
    expect(dictionary.getIdentifier(DF.literal('a', 'en'))).toBe(identifiers[4]);
    expect(terms.map(term => dictionary.getIdentifier(term))).toEqual(identifiers);
  });

  it('should give the default graph and absent terms the identifier 0', () => {
    const dictionary = new TermDictionary();
    expect(dictionary.getIdentifier(DF.defaultGraph())).toBe(0);
    expect(dictionary.getIdentifier(undefined)).toBe(0);
  });

  it('should keep identifiers after forgetting recent term objects', () => {
    const dictionary = new TermDictionary();
    const first = DF.namedNode('ex:0');
    const identifier = dictionary.getIdentifier(first);
    for (let index = 1; index <= 1024; index++) {
      dictionary.getIdentifier(DF.namedNode(`ex:${index}`));
    }
    expect(dictionary.getIdentifier(first)).toBe(identifier);
  });
});
