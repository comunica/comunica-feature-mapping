import { Bus } from '@comunica/core';
import type { Expression, IInternalEvaluator, TermExpression } from '@comunica/types';
import { AlgebraFactory } from '@comunica/utils-algebra';
import { BindingsFactory } from '@comunica/utils-bindings-factory';
import type { Literal } from '@comunica/utils-expression-evaluator';
import { isExpressionError, NamedNode, StringLiteral, Variable } from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import { isSimplifiableExpressionFunction } from '@comunica/utils-mapping';
import type * as RDF from '@rdfjs/types';
import { DataFactory } from 'rdf-data-factory';
import { ActorFunctionFactoryExpressionMappingToLiteral, ExpressionFunctionMappingToLiteral } from '../lib';

const DF = new DataFactory();
const BF = new BindingsFactory(DF);
const XSD = 'http://www.w3.org/2001/XMLSchema#';

describe('ActorFunctionFactoryExpressionMappingToLiteral', () => {
  let toLiteral: ExpressionFunctionMappingToLiteral;
  const exprEval = getMockInternalEvaluator();
  const mapping = BF.bindings([[ DF.variable('age'), DF.literal('42', DF.namedNode(`${XSD}integer`)) ]]);

  async function apply(args: Expression[]): Promise<Expression> {
    return toLiteral.apply({ args, mapping, exprEval });
  }

  async function applyToRdf(args: Expression[]): Promise<RDF.Term> {
    return (<TermExpression> await apply(args)).toRDF(DF);
  }

  function literal(value: string, datatype: string): RDF.Literal {
    return DF.literal(value, DF.namedNode(datatype));
  }

  beforeEach(async() => {
    const actor = new ActorFunctionFactoryExpressionMappingToLiteral({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    toLiteral = <ExpressionFunctionMappingToLiteral> await actor.run(<any> { functionName: 'internal://mapping/to-literal' });
  });

  it('should be created for its function name', () => {
    expect(toLiteral).toBeInstanceOf(ExpressionFunctionMappingToLiteral);
  });

  it('should join the string values of the parts into a string', async() => {
    await expect(applyToRdf([ new NamedNode(`${XSD}string`), new StringLiteral('age '), new Variable('?age') ]))
      .resolves.toEqual(DF.literal('age 42'));
  });

  it('should give the literal its datatype', async() => {
    await expect(applyToRdf([ new NamedNode(`${XSD}integer`), new Variable('?age'), new StringLiteral('0') ]))
      .resolves.toEqual(literal('420', `${XSD}integer`));
  });

  it('should parse the typed value, so that operators compare it by value, and keep the lexical form', async() => {
    const integer = <Literal<number>> await apply([ new NamedNode(`${XSD}integer`), new StringLiteral('042') ]);
    expect(integer.typedValue).toBe(42);
    expect(integer.toRDF(DF)).toEqual(literal('042', `${XSD}integer`));
    const dateTime = await applyToRdf([ new NamedNode(`${XSD}dateTime`), new StringLiteral('2020-01-01T00:00:00.000Z') ]);
    expect(dateTime).toEqual(literal('2020-01-01T00:00:00.000Z', `${XSD}dateTime`));
  });

  it('should evaluate the datatype with an evaluator that can not read terms directly', async() => {
    const evaluator = <IInternalEvaluator> <unknown> {
      evaluatorExpressionEvaluation: async(expression: Expression) => expression,
      context: exprEval.context,
    };
    const args = [ new NamedNode(`${XSD}integer`), new StringLiteral('1') ];
    const result = await toLiteral.apply({ args, mapping, exprEval: evaluator });
    expect(result.toRDF(DF)).toEqual(literal('1', `${XSD}integer`));
  });

  it('should fail the query on the datatype rdf:langString', async() => {
    const langString = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#langString';
    const error = await apply([ new NamedNode(langString), new StringLiteral('a') ]).catch((thrown: Error) => thrown);
    expect(error).toEqual(new Error(`The mapping generates the datatype <${langString}>, which requires a language tag`));
    expect(isExpressionError(<Error> error)).toBe(false);
  });

  it.each([
    [ 'hexBinary', [ '', '5232524d4C' ], [ '5', '5g' ]],
    [ 'decimal', [ '.224', '+001', '42.', '-5.9000' ], [ '', '.', '1e3', 'INF', ' 1' ]],
    [ 'integer', [ '-05', '+333', '00' ], [ '', '1.0', '0x10', '1 ' ]],
    [ 'double', [ '-5.90', '+01E+3', '.1e-2', '0', 'INF', '+INF', '-INF', 'NaN' ], [ '', 'e3', '1e', 'inf', '+NaN' ]],
    [ 'boolean', [ 'true', 'false', '1', '0' ], [ 'TRUE', 'X', '' ]],
    [ 'date', [ '2011-08-23', '2012-02-29Z', '2000-02-29', '-0044-03-15+14:00', '12011-08-31-05:30' ], [
      '2011-8-23',
      '2011-02-29',
      '1900-02-29',
      '2011-04-31',
      '2011-13-01',
      '2011-08-23T00:00:00',
      '2011-08-23+14:01',
      '02011-08-23',
    ]],
    [ 'time', [ '22:17:34.885+00:00', '22:17:34', '24:00:00.0', '00:00:00Z' ], [
      '22:17',
      '24:00:01',
      '22:60:00',
      '22:17:34.',
    ]],
    [ 'dateTime', [ '2011-08-23T22:17:34.885Z', '2012-02-29T24:00:00' ], [
      '2011-08-23',
      '2011-08-23 22:17:34',
      '2011-02-30T22:17:34',
      '2011-08-23ZT22:17:34',
      '2011-08-23T22:17:34T',
    ]],
  ])('should fail the query on an ill-typed xsd:%s only', async(datatype, wellTyped, illTyped) => {
    for (const value of wellTyped) {
      await expect(applyToRdf([ new NamedNode(`${XSD}${datatype}`), new StringLiteral(value) ]))
        .resolves.toEqual(literal(value, `${XSD}${datatype}`));
    }
    for (const value of illTyped) {
      const error = await apply([ new NamedNode(`${XSD}${datatype}`), new StringLiteral(value) ])
        .catch((thrown: Error) => thrown);
      expect(error)
        .toEqual(new Error(`The mapping generates the ill-typed literal "${value}"^^<${XSD}${datatype}>`));
      expect(isExpressionError(<Error> error)).toBe(false);
    }
  });

  it('should not check a datatype that RML does not validate', async() => {
    await expect(applyToRdf([ new NamedNode(`${XSD}int`), new StringLiteral('X') ]))
      .resolves.toEqual(literal('X', `${XSD}int`));
    // Nor one that is named as a member of every object
    await expect(applyToRdf([ new NamedNode('constructor'), new StringLiteral('X') ]))
      .resolves.toEqual(literal('X', 'constructor'));
  });

  it('should give an expression error on a reference without value', async() => {
    const error = await apply([ new NamedNode(`${XSD}string`), new Variable('?missing') ])
      .catch((thrown: Error) => thrown);
    expect(isExpressionError(<Error> error)).toBe(true);
  });

  describe('simplifyCall', () => {
    const AF = new AlgebraFactory(DF);
    const [ xsdString, xsdInteger ] = [ 'string', 'integer' ]
      .map(datatype => AF.createTermExpression(DF.namedNode(`${XSD}${datatype}`)));
    const [ age, name ] = [ 'age', 'name' ].map(variable => AF.createTermExpression(DF.variable(variable)));

    it('should declare simpler expressions for its calls', () => {
      expect(isSimplifiableExpressionFunction(toLiteral)).toBe(true);
    });

    it('should simplify an xsd:string of one part into the STR of that part', async() => {
      expect(toLiteral.simplifyCall([ xsdString, age ], AF)).toEqual(AF.createOperatorExpression('str', [ age ]));
      // Which is what the call gives: the string value of the xsd:integer 42, as an xsd:string
      await expect(apply([ new NamedNode(`${XSD}string`), new Variable('?age') ]))
        .resolves.toEqual(new StringLiteral('42'));
    });

    it('should keep an xsd:string of several parts, of which equal results do not have equal parts', () => {
      expect(toLiteral.simplifyCall([ xsdString, age, name ], AF)).toBeUndefined();
      expect(toLiteral.simplifyCall([ xsdString ], AF)).toBeUndefined();
    });

    it('should keep a literal of another datatype, which is validated', () => {
      expect(toLiteral.simplifyCall([ xsdInteger, age ], AF)).toBeUndefined();
    });

    it('should keep a literal of a datatype that is not a constant IRI', () => {
      expect(toLiteral.simplifyCall([ name, age ], AF)).toBeUndefined();
      expect(toLiteral.simplifyCall([ AF.createTermExpression(DF.literal(`${XSD}string`)), age ], AF)).toBeUndefined();
      expect(toLiteral.simplifyCall([ AF.createOperatorExpression('str', [ xsdString ]), age ], AF)).toBeUndefined();
    });
  });
});
