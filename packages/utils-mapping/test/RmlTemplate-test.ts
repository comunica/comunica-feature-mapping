import { rmlTemplateLexerBuilder, rmlTemplateParserBuilder } from '../lib/rml/readRdf';

describe('rmlTemplateParserBuilder', () => {
  it('should have a grammar that passes the validations of Chevrotain', () => {
    // The parser skips these validations by default, as they slow down building it
    expect(() => rmlTemplateParserBuilder.build({
      tokenVocabulary: rmlTemplateLexerBuilder.tokenVocabulary,
      lexerConfig: { skipValidations: false, ensureOptimizations: false },
      parserConfig: { skipValidations: false },
    })).not.toThrow();
  });
});
