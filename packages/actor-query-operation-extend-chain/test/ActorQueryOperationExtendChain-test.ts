import type { MediatorExpressionEvaluatorFactory } from '@comunica/bus-expression-evaluator-factory';
import type { MediatorQueryOperation } from '@comunica/bus-query-operation';
import { ActorQueryOperation } from '@comunica/bus-query-operation';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Actor, Bus } from '@comunica/core';
import type {
  Bindings,
  IActionContext,
  IQueryOperationResultBindings,
  IQuerySourceWrapper,
  MetadataVariable,
} from '@comunica/types';
import type { Algebra } from '@comunica/utils-algebra';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import { UnboundVariableError } from '@comunica/utils-expression-evaluator';
import { getMockMediatorMergeBindingsContext } from '@comunica/utils-jest';
import { FUNCTION_MAPPING_TO_IRI } from '@comunica/utils-mapping';
import { assignOperationSource } from '@comunica/utils-query-operation';
import type * as RDF from '@rdfjs/types';
import { ArrayIterator } from 'asynciterator';
import { DataFactory } from 'rdf-data-factory';
import { mappingCall } from '../../utils-mapping/test/mappingCall';
import { ActorQueryOperationExtendChain } from '../lib';

const DF = new DataFactory();
const AF = new AlgebraFactory(DF);
const BF = new BindingsFactory(DF);
const core = AF.createBgp([ AF.createPattern(DF.variable('s'), DF.variable('p'), DF.variable('o')) ]);

/**
 * An evaluator of variables, constants, `concat` and the hard error of `fail`.
 * @param expression The expression.
 * @param bindings The solution to evaluate it on.
 * @return The term it evaluates to.
 */
function evaluate(expression: Algebra.Expression, bindings: Bindings): RDF.Term {
  if (expression.subType === 'term') {
    const { term } = <Algebra.TermExpression> expression;
    if (term.termType !== 'Variable') {
      return term;
    }
    const value = bindings.get(term);
    if (!value) {
      throw new UnboundVariableError(term.value, bindings);
    }
    return value;
  }
  const { operator, args } = <Algebra.OperatorExpression> expression;
  if (operator === 'concat') {
    return DF.literal(args.map(arg => evaluate(arg, bindings).value).join(''));
  }
  throw new Error(`Cannot evaluate ${operator}`);
}

const variable = (name: string): Algebra.TermExpression => AF.createTermExpression(DF.variable(name));
const concat = (...names: string[]): Algebra.Expression => AF.createOperatorExpression('concat', names.map(variable));

/**
 * An EXTEND chain over the core.
 * @param binds The variable and expression of every bind, in evaluation order.
 * @return The outermost EXTEND.
 */
function chain(...binds: [string, Algebra.Expression][]): Algebra.Extend {
  return <Algebra.Extend> binds.reduce<Algebra.Operation>(
    (input, [ name, expression ]) => AF.createExtend(input, DF.variable(name), expression),
    core,
  );
}

describe('ActorQueryOperationExtendChain', () => {
  let actor: ActorQueryOperationExtendChain;
  let context: IActionContext;
  let mediateQueryOperation: jest.Mock;
  let inputVariables: MetadataVariable[];

  beforeEach(() => {
    inputVariables = [{ variable: DF.variable('s'), canBeUndef: false }];
    mediateQueryOperation = jest.fn(async() => ({
      type: 'bindings',
      bindingsStream: new ArrayIterator([
        BF.bindings([[ DF.variable('s'), DF.literal('1') ]]),
        BF.bindings([[ DF.variable('s'), DF.literal('2') ]]),
      ], { autoStart: false }),
      metadata: async() => ({ cardinality: { type: 'exact', value: 2 }, variables: inputVariables }),
    }));
    actor = new ActorQueryOperationExtendChain({
      name: 'actor',
      bus: new Bus({ name: 'bus' }),
      mediatorQueryOperation: <MediatorQueryOperation> <unknown> { mediate: mediateQueryOperation },
      mediatorExpressionEvaluatorFactory: <MediatorExpressionEvaluatorFactory> <unknown> {
        mediate: async({ algExpr }: { algExpr: Algebra.Expression }) =>
          ({ evaluate: async(bindings: Bindings) => evaluate(algExpr, bindings) }),
      },
      mediatorMergeBindingsContext: getMockMediatorMergeBindingsContext(),
    });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  async function run(operation: Algebra.Extend): Promise<IQueryOperationResultBindings> {
    return <IQueryOperationResultBindings> await actor.run({ operation, context }, undefined);
  }

  it('should be an ActorQueryOperation', () => {
    expect(actor).toBeInstanceOf(ActorQueryOperation);
  });

  describe('test', () => {
    it('should pass on an EXTEND without query source', async() => {
      await expect(actor.test({ operation: chain([ 'a', variable('s') ]), context })).resolves.toPassTestVoid();
    });

    it('should fail on an EXTEND with a query source, which evaluates it', async() => {
      const operation = assignOperationSource(chain([ 'a', variable('s') ]), <IQuerySourceWrapper> {});
      await expect(actor.test({ operation, context })).resolves
        .toFailTest('actor requires an EXTEND operation without query source.');
    });

    it('should fail on other operations', async() => {
      await expect(actor.test({ operation: core, context })).resolves
        .toFailTest('Actor actor only supports extend operations, but got bgp');
    });
  });

  describe('run', () => {
    it('should evaluate the whole chain on the core, in groups of independent binds', async() => {
      const extendBindingsStream = jest.spyOn(actor, <any> 'extendBindingsStream');
      const output = await run(chain(
        [ 'a', concat('s', 's') ],
        [ 'b', AF.createTermExpression(DF.literal('b')) ],
        [ 'c', concat('a') ],
        [ 'd', concat('b', 's') ],
        [ 'e', concat('c', 'd') ],
      ));

      await expect(output.bindingsStream).toEqualBindingsStream([ '1', '2' ].map(s => BF.bindings([
        [ DF.variable('s'), DF.literal(s) ],
        [ DF.variable('a'), DF.literal(`${s}${s}`) ],
        [ DF.variable('b'), DF.literal('b') ],
        [ DF.variable('c'), DF.literal(`${s}${s}`) ],
        [ DF.variable('d'), DF.literal(`b${s}`) ],
        [ DF.variable('e'), DF.literal(`${s}${s}b${s}`) ],
      ])));
      expect(mediateQueryOperation).toHaveBeenCalledTimes(1);
      expect(mediateQueryOperation).toHaveBeenCalledWith({ operation: core, context: expect.anything() });
      expect(extendBindingsStream.mock.calls.map(([ , group ]) =>
        (<{ variable: RDF.Variable }[]> group).map(bind => bind.variable.value)))
        .toEqual([[ 'a', 'b' ], [ 'c', 'd' ], [ 'e' ]]);
    });

    it('should leave unbound a variable that a bind reads before a later bind writes it', async() => {
      const output = await run(chain([ 'a', variable('s') ], [ 'b', concat('a', 'd') ], [ 'd', variable('s') ]));

      await expect(output.bindingsStream).toEqualBindingsStream([ '1', '2' ].map(s => BF.bindings([
        [ DF.variable('s'), DF.literal(s) ],
        [ DF.variable('a'), DF.literal(s) ],
        [ DF.variable('d'), DF.literal(s) ],
      ])));
    });

    it('should stop the chain at an EXTEND with a query source', async() => {
      const sourced = assignOperationSource(chain([ 'a', variable('s') ]), <IQuerySourceWrapper> {});
      await run(<Algebra.Extend> AF.createExtend(sourced, DF.variable('b'), variable('a')));

      expect(mediateQueryOperation).toHaveBeenCalledWith({ operation: sourced, context: expect.anything() });
    });

    it('should leave a variable unbound and warn on an expression error', async() => {
      const warn = jest.fn();
      jest.spyOn(Actor, 'getContextLogger').mockReturnValue(<any> { warn, isLevelEnabled: () => true });
      const output = await run(chain([ 'a', variable('unbound') ], [ 'b', variable('s') ]));

      await expect(output.bindingsStream).toEqualBindingsStream([ '1', '2' ].map(s => BF.bindings([
        [ DF.variable('s'), DF.literal(s) ],
        [ DF.variable('b'), DF.literal(s) ],
      ])));
      expect(warn).toHaveBeenCalledTimes(2);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('Expression error for extend operation (Unbound variable'),
        { actor: 'actor', bindings: expect.any(String) },
      );
    });

    it('should leave a variable unbound without a warning if a mapping function lacks a value', async() => {
      const warn = jest.fn();
      jest.spyOn(Actor, 'getContextLogger').mockReturnValue(<any> { warn, isLevelEnabled: () => true });
      const output = await run(chain([ 'a', mappingCall(FUNCTION_MAPPING_TO_IRI, DF.variable('unbound')) ]));

      await expect(output.bindingsStream)
        .toEqualBindingsStream([ '1', '2' ].map(s => BF.bindings([[ DF.variable('s'), DF.literal(s) ]])));
      expect(warn).not.toHaveBeenCalled();
    });

    it('should emit any other error', async() => {
      const output = await run(chain([ 'a', AF.createOperatorExpression('fail', []) ]));

      await expect(new Promise((resolve, reject) => {
        output.bindingsStream.on('error', resolve);
        output.bindingsStream.on('data', reject);
      })).resolves.toEqual(new Error('Cannot evaluate fail'));
    });

    it('should throw when a bind writes a variable of the input', async() => {
      await expect(run(chain([ 's', variable('s') ]))).rejects
        .toThrow(`Illegal binding to variable 's' that has already been bound`);
    });

    it('should throw when a bind writes a variable of an earlier bind', async() => {
      await expect(run(chain([ 'a', variable('s') ], [ 'a', variable('s') ]))).rejects
        .toThrow(`Illegal binding to variable 'a' that has already been bound`);
    });

    it('should append the variables of the binds, which may be undefined unless they copy a defined one', async() => {
      inputVariables = [ ...inputVariables, { variable: DF.variable('u'), canBeUndef: true }];
      const output = await run(chain(
        [ 'a', variable('s') ],
        [ 'b', variable('u') ],
        [ 'c', variable('a') ],
        [ 'd', variable('e') ],
        [ 'e', concat('s') ],
      ));

      await expect(output.metadata()).resolves.toEqual({
        cardinality: { type: 'exact', value: 2 },
        variables: [
          { variable: DF.variable('s'), canBeUndef: false },
          { variable: DF.variable('u'), canBeUndef: true },
          { variable: DF.variable('a'), canBeUndef: false },
          { variable: DF.variable('b'), canBeUndef: true },
          { variable: DF.variable('c'), canBeUndef: false },
          { variable: DF.variable('d'), canBeUndef: true },
          { variable: DF.variable('e'), canBeUndef: true },
        ],
      });
    });
  });
});
