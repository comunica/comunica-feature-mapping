import { Bus } from '@comunica/core';
import { NamedNode, StringLiteral } from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import type { TermFunctionMappingIriSafe } from '../lib';
import { ActorFunctionFactoryTermMappingIriSafe } from '../lib';

describe('ActorFunctionFactoryTermMappingIriSafe', () => {
  let termFunction: TermFunctionMappingIriSafe;

  beforeEach(async() => {
    const actor = new ActorFunctionFactoryTermMappingIriSafe({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    termFunction = <TermFunctionMappingIriSafe> await actor.run(<any> {});
  });

  it('should be registered under the iriSafe function name', () => {
    expect(termFunction.operator).toBe('internal://mapping/iri-safe');
  });

  it('should percent-encode the string value of its argument, keeping non-ASCII characters', () => {
    const evaluator = getMockInternalEvaluator();
    expect(termFunction.applyOnTerms([ new StringLiteral('Zoë a/b') ], evaluator))
      .toEqual(new StringLiteral('Zoë%20a%2Fb'));
    expect(termFunction.applyOnTerms([ new NamedNode('ex:a') ], evaluator))
      .toEqual(new StringLiteral('ex%3Aa'));
  });
});
