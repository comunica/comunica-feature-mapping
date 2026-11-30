import { ActorQueryOperation } from '@comunica/bus-query-operation';
import { KeysCore, KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { Bindings, IActionContext } from '@comunica/types';
import { Algebra, AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { ExpressionError } from '@comunica/utils-expression-evaluator';
import { getSafeBindings } from '@comunica/utils-query-operation';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { ActorQueryOperationExtendChain } from '../lib/ActorQueryOperationExtendChain';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const BF = new BindingsFactory(DF);

const variable = (name: string): Algebra.Expression => AF.createTermExpression(DF.variable(name));
const literal = (value: string): Algebra.Expression => AF.createTermExpression(DF.literal(value));
const INPUT = AF.createNop();

describe('ActorQueryOperationExtendChain', () => {
  let actor: ActorQueryOperationExtendChain;
  let context: IActionContext;
  let mediatorQueryOperation: any;
  let inputBindings: Bindings[];

  beforeEach(() => {
    inputBindings = [
      BF.bindings([[ DF.variable('a'), DF.literal('1') ]]),
      BF.bindings([]),
    ];
    mediatorQueryOperation = {
      mediate: jest.fn(async() => ({
        type: 'bindings',
        bindingsStream: new ArrayIterator(inputBindings, { autoStart: false }),
        metadata: async() => ({ cardinality: 2, variables: [{ variable: DF.variable('a'), canBeUndef: true }]}),
      })),
    };
    actor = new ActorQueryOperationExtendChain({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQueryOperation,
      // Terms evaluate to themselves or their binding, operators fail the query
      mediatorExpressionEvaluatorFactory: <any> {
        mediate: async({ algExpr }: { algExpr: Algebra.Expression }) => ({
          async evaluate(bindings: Bindings) {
            if (algExpr.subType !== Algebra.ExpressionTypes.TERM) {
              throw new Error('Failing expression');
            }
            const { term } = <Algebra.TermExpression> algExpr;
            const value = term.termType === 'Variable' ? bindings.get(term) : term;
            if (!value) {
              throw new ExpressionError('Unbound variable');
            }
            return value;
          },
        }),
      },
      mediatorMergeBindingsContext: <any> { mediate: () => ({}) },
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorQueryOperation);
  });

  it('should test on extend operations', async() => {
    await expect(actor.test({ operation: AF.createExtend(INPUT, DF.variable('b'), literal('x')), context }))
      .resolves.toPassTestVoid();
  });

  it('should evaluate nested extend operations in one pass', async() => {
    const operation = AF.createExtend(
      AF.createExtend(INPUT, DF.variable('b'), variable('a')),
      DF.variable('c'),
      literal('x'),
    );
    const output = getSafeBindings(await actor.run({ operation, context }, undefined));

    expect(mediatorQueryOperation.mediate).toHaveBeenCalledTimes(1);
    expect(mediatorQueryOperation.mediate.mock.calls[0][0].operation).toBe(INPUT);
    await expect(output.metadata()).resolves.toEqual({
      cardinality: 2,
      variables: [
        { variable: DF.variable('a'), canBeUndef: true },
        // A copy of a variable that can be unbound can be unbound too
        { variable: DF.variable('b'), canBeUndef: true },
        { variable: DF.variable('c'), canBeUndef: false },
      ],
    });
    // An expression error leaves the variable unbound
    await expect(output.bindingsStream).toEqualBindingsStream([
      BF.bindings([
        [ DF.variable('a'), DF.literal('1') ],
        [ DF.variable('b'), DF.literal('1') ],
        [ DF.variable('c'), DF.literal('x') ],
      ]),
      BF.bindings([[ DF.variable('c'), DF.literal('x') ]]),
    ]);
  });

  it('should log the bindings of an expression error if a logger is set', async() => {
    const logger = { warn: jest.fn() };
    context = context.set(KeysCore.log, <any> logger);
    const operation = AF.createExtend(INPUT, DF.variable('b'), variable('unbound'));
    const output = getSafeBindings(await actor.run({ operation, context }, undefined));
    await output.bindingsStream.toArray();

    expect(logger.warn).toHaveBeenCalledTimes(2);
    const [ message, data ] = logger.warn.mock.calls[0];
    expect(message).toBe('Expression error for extend operation (Unbound variable)');
    expect(data.bindings).toContain('"a"');
  });

  it('should keep bindings for which all expressions error', async() => {
    const operation = AF.createExtend(INPUT, DF.variable('b'), variable('unbound'));
    const output = getSafeBindings(await actor.run({ operation, context }, undefined));
    await expect(output.bindingsStream.toArray()).resolves.toEqual(inputBindings);
  });

  it('should fail the stream on errors that are no expression errors', async() => {
    const operation = AF.createExtend(INPUT, DF.variable('b'), AF.createOperatorExpression('fail', []));
    const output = getSafeBindings(await actor.run({ operation, context }, undefined));
    await expect(output.bindingsStream.toArray()).rejects.toThrow('Failing expression');
  });

  it('should throw on variables that are already bound', async() => {
    await expect(actor.run({ operation: AF.createExtend(INPUT, DF.variable('a'), literal('x')), context }, undefined))
      .rejects.toThrow(`Illegal binding to variable 'a' that has already been bound`);
    const inner = AF.createExtend(INPUT, DF.variable('b'), literal('x'));
    const duplicate = AF.createExtend(inner, DF.variable('b'), literal('y'));
    await expect(actor.run({ operation: duplicate, context }, undefined))
      .rejects.toThrow(`Illegal binding to variable 'b' that has already been bound`);
  });

  it('should evaluate dependent extend operations on the results of the ones they depend on', async() => {
    const operation = AF.createExtend(
      AF.createExtend(INPUT, DF.variable('b'), literal('x')),
      DF.variable('c'),
      variable('b'),
    );
    const output = getSafeBindings(await actor.run({ operation, context }, undefined));

    expect(mediatorQueryOperation.mediate).toHaveBeenCalledTimes(1);
    await expect(output.bindingsStream).toEqualBindingsStream([
      BF.bindings([
        [ DF.variable('a'), DF.literal('1') ],
        [ DF.variable('b'), DF.literal('x') ],
        [ DF.variable('c'), DF.literal('x') ],
      ]),
      BF.bindings([
        [ DF.variable('b'), DF.literal('x') ],
        [ DF.variable('c'), DF.literal('x') ],
      ]),
    ]);
  });

  describe('getExtendLayers', () => {
    const extend = (input: Algebra.Operation, name: string, ...usedVariables: string[]): Algebra.Extend =>
      AF.createExtend(input, DF.variable(name), AF.createOperatorExpression('concat', usedVariables.map(variable)));

    it('should create as many layers as the longest chain of dependent extend operations', () => {
      const extendA = extend(INPUT, 'a');
      const extendB = extend(extendA, 'b', 'a');
      const extendC = extend(extendB, 'c', 'b');
      const extendD = extend(extendC, 'd');
      const extendF = extend(extendD, 'f', 'd');
      expect(ActorQueryOperationExtendChain.getExtendLayers(extendF)).toEqual({
        layers: [[ extendA, extendD ], [ extendB, extendF ], [ extendC ]],
        input: INPUT,
      });
    });

    it('should not bind a variable before an inner expression that uses it', () => {
      const extendA = extend(INPUT, 'a');
      const extendB = extend(extendA, 'b', 'a', 'c');
      const extendC = extend(extendB, 'c');
      expect(ActorQueryOperationExtendChain.getExtendLayers(extendC)).toEqual({
        layers: [[ extendA ], [ extendB, extendC ]],
        input: INPUT,
      });
    });
  });

  describe('canExpressionBeUndef', () => {
    const inputVariables = [{ variable: DF.variable('bound'), canBeUndef: false }];

    it('should only consider constants and always bound input variables as never unbound', () => {
      expect(ActorQueryOperationExtendChain.canExpressionBeUndef(literal('x'), inputVariables)).toBe(false);
      expect(ActorQueryOperationExtendChain.canExpressionBeUndef(variable('bound'), inputVariables)).toBe(false);
      expect(ActorQueryOperationExtendChain.canExpressionBeUndef(variable('other'), inputVariables)).toBe(true);
      expect(ActorQueryOperationExtendChain.canExpressionBeUndef(
        AF.createTermExpression(DF.quad(DF.variable('s'), DF.namedNode('ex:p'), DF.literal('o'))),
        inputVariables,
      )).toBe(true);
      expect(ActorQueryOperationExtendChain.canExpressionBeUndef(
        AF.createOperatorExpression('str', [ variable('bound') ]),
        inputVariables,
      )).toBe(true);
    });
  });

  describe('mayUseVariable', () => {
    it('should assume that aggregates and wildcards use the variable', () => {
      expect(ActorQueryOperationExtendChain.mayUseVariable(AF.createWildcardExpression(), DF.variable('b'))).toBe(true);
    });

    it('should find the variables of function calls', () => {
      expect(ActorQueryOperationExtendChain.mayUseVariable(
        AF.createNamedExpression(DF.namedNode('ex:function'), [ variable('a') ]),
        DF.variable('b'),
      )).toBe(false);
    });
  });
});
