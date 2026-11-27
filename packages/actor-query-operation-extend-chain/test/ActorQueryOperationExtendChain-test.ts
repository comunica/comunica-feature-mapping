import { ActorQueryOperation } from '@comunica/bus-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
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

  it('should evaluate independent nested extend operations at once', async() => {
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
        { variable: DF.variable('b'), canBeUndef: false },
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

  describe('getIndependentExtendChain', () => {
    it('should stop at an extend operation of which an outer expression uses the variable', () => {
      const inner = AF.createExtend(INPUT, DF.variable('b'), literal('x'));
      const middle = AF.createExtend(
        inner,
        DF.variable('c'),
        AF.createOperatorExpression('str', [ literal('y'), variable('b') ]),
      );
      const outer = AF.createExtend(middle, DF.variable('d'), literal('z'));
      expect(ActorQueryOperationExtendChain.getIndependentExtendChain(outer))
        .toEqual({ extends: [ middle, outer ], input: inner });
    });
  });

  describe('mayUseVariable', () => {
    it('should assume that expressions other than terms and function calls use the variable', () => {
      expect(ActorQueryOperationExtendChain
        .mayUseVariable(AF.createExistenceExpression(false, INPUT), DF.variable('b'))).toBe(true);
      expect(ActorQueryOperationExtendChain.mayUseVariable(
        AF.createNamedExpression(DF.namedNode('ex:function'), [ variable('a') ]),
        DF.variable('b'),
      )).toBe(false);
    });
  });
});
