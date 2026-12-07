import { Bus } from '@comunica/core';
import { NamedNode, StringLiteral } from '@comunica/utils-expression-evaluator';
import { getMockInternalEvaluator } from '@comunica/utils-jest';
import type { TermFunctionMappingIriSafe } from '../lib';
import { ActorFunctionFactoryTermMappingIriSafe, encodeForIri } from '../lib';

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

  describe('encodeForIri', () => {
    it('should percent-encode reserved characters, and keep unreserved and non-ASCII characters', () => {
      expect(encodeForIri('Zoë Krüger/a-b_c.d~e?(1)')).toBe('Zoë%20Krüger%2Fa-b_c.d~e%3F%281%29');
      expect(encodeForIri('a b c')).toBe('a%20b%20c');
    });

    it('should percent-encode the characters outside ucschar, such as noncharacters and tags', () => {
      expect(encodeForIri('a\u{1F600}\u{2A6D6}\u{E1000}')).toBe('a\u{1F600}\u{2A6D6}\u{E1000}');
      expect(encodeForIri('\u{1FFFE}')).toBe('%F0%9F%BF%BE');
      expect(encodeForIri('\u{E0001}')).toBe('%F3%A0%80%81');
    });

    it('should encode a lone surrogate as the replacement character', () => {
      expect(encodeForIri('a\uD800')).toBe('a%EF%BF%BD');
    });
  });
});
