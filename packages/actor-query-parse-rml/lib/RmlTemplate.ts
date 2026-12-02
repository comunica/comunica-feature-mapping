import type { ParserBuildArgs, ParserRule } from '@traqula/core';
import { createToken, LexerBuilder, ParserBuilder } from '@traqula/core';

/**
 * A part of an RML template: either fixed text, or a reference to substitute.
 */
export type RmlTemplatePart = { text: string } | { reference: string };

/**
 * The tokens of an RML template.
 * Chevrotain cannot analyze regular expressions with the unicode flag, so the patterns are strings where possible.
 */
export const rmlTemplateTokens = {
  // eslint-disable-next-line require-unicode-regexp
  escape: createToken({ name: 'RmlTemplateEscape', pattern: /\\[\S\s]/ }),
  // A backslash without a character to escape stays as is, which only happens at the end of a template
  trailingBackslash: createToken({ name: 'RmlTemplateTrailingBackslash', pattern: '\\' }),
  referenceStart: createToken({ name: 'RmlTemplateReferenceStart', pattern: '{' }),
  referenceEnd: createToken({ name: 'RmlTemplateReferenceEnd', pattern: '}' }),
  // eslint-disable-next-line require-unicode-regexp
  text: createToken({ name: 'RmlTemplateText', pattern: /[^\\{}]+/ }),
};

/**
 * The tokens of RML templates, in the order the lexer tries them.
 */
export const rmlTemplateLexerBuilder = LexerBuilder.create().add(
  rmlTemplateTokens.escape,
  rmlTemplateTokens.trailingBackslash,
  rmlTemplateTokens.referenceStart,
  rmlTemplateTokens.referenceEnd,
  rmlTemplateTokens.text,
);

/**
 * A rule of the grammar of RML templates, which needs no context.
 */
export type RmlTemplateRule<Name extends string, ReturnType> = ParserRule<undefined, Name, ReturnType, []>;

/**
 * Parses characters other than curly braces into a string, resolving their escapes.
 */
export const rmlTemplateString: RmlTemplateRule<'rmlTemplateString', string> = {
  name: 'rmlTemplateString',
  impl: ({ AT_LEAST_ONE, OR, CONSUME }) => () => {
    let value = '';
    AT_LEAST_ONE(() => {
      value += OR([
        { ALT: () => CONSUME(rmlTemplateTokens.text).image },
        { ALT: () => CONSUME(rmlTemplateTokens.escape).image.slice(1) },
        { ALT: () => CONSUME(rmlTemplateTokens.trailingBackslash).image },
      ]);
    });
    return value;
  },
};

/**
 * Parses a reference between curly braces, which may be empty.
 */
export const rmlTemplateReference: RmlTemplateRule<'rmlTemplateReference', { reference: string }> = {
  name: 'rmlTemplateReference',
  impl: ({ CONSUME, OPTION, SUBRULE }) => () => {
    CONSUME(rmlTemplateTokens.referenceStart);
    const reference = OPTION(() => SUBRULE(rmlTemplateString)) ?? '';
    CONSUME(rmlTemplateTokens.referenceEnd);
    return { reference };
  },
};

/**
 * Parses a template into its fixed text and its references.
 */
export const rmlTemplate: RmlTemplateRule<'rmlTemplate', RmlTemplatePart[]> = {
  name: 'rmlTemplate',
  impl: ({ MANY, OR, SUBRULE }) => () => {
    const parts: RmlTemplatePart[] = [];
    MANY(() => {
      parts.push(OR<RmlTemplatePart>([
        { ALT: () => ({ text: SUBRULE(rmlTemplateString) }) },
        { ALT: () => SUBRULE(rmlTemplateReference) },
      ]));
    });
    return parts;
  },
};

/**
 * The grammar of RML templates, which can be copied to add or replace rules.
 */
export const rmlTemplateParserBuilder = ParserBuilder
  .create(<const> [ rmlTemplate, rmlTemplateReference, rmlTemplateString ]);

/**
 * The first syntax error in an RML template, which lacks the template, as the error handler of a parser gets none.
 */
class RmlTemplateSyntaxError extends Error {
  /**
   * @param offset The position of the unexpected token, or undefined at the end of the template.
   * @param image The text of the unexpected token.
   */
  public constructor(public readonly offset: number | undefined, public readonly image: string) {
    super(`Unexpected '${image}' in an RML template`);
  }
}

/**
 * Report the first syntax error that the parser found.
 * @param errors The errors of the parser, in the order they were found.
 * @throws RmlTemplateSyntaxError always, with the position and text of the first unexpected token.
 */
const throwRmlTemplateSyntaxError: Required<ParserBuildArgs>['errorHandler'] = (errors) => {
  const { token } = errors[0];
  throw new RmlTemplateSyntaxError(token.tokenType.name === 'EOF' ? undefined : token.startOffset, token.image);
};

const rmlTemplateParser = rmlTemplateParserBuilder.build({
  tokenVocabulary: rmlTemplateLexerBuilder.tokenVocabulary,
  // Fixed text can start with almost any character, which Chevrotain cannot index.
  // Templates are parsed once, when the mapping is read, so the speed of the lexer does not matter.
  lexerConfig: { ensureOptimizations: false },
  errorHandler: throwRmlTemplateSyntaxError,
});

/**
 * Split an RML template into its fixed text and its references, resolving backslash escapes.
 * RML-Core has no formal grammar of templates, only the syntax rules of
 * [string templates](https://w3id.org/rml/core/spec#dfn-string-template).
 * @param template The template, such as `http://example.org/{id}`.
 * @return The parts of the template, in order.
 * @throws Error if a curly brace is not balanced.
 */
export function parseRmlTemplate(template: string): RmlTemplatePart[] {
  try {
    // The grammar needs no context
    // eslint-disable-next-line unicorn/no-useless-undefined
    return rmlTemplateParser.rmlTemplate(template, undefined);
  } catch (error: unknown) {
    // Every character is a token, so only the parser fails, through its error handler
    const { offset, image } = <RmlTemplateSyntaxError> error;
    throw new Error(offset === undefined ?
      `Unclosed '{' in the RML template '${template}'` :
      `Unexpected '${image}' at position ${offset} of the RML template '${template}'`);
  }
}
