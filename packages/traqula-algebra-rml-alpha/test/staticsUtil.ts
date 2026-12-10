import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import type * as RDF from '@rdfjs/types';
import { Algebra } from '@traqula/algebra-transformations-1-2';
import { Parser } from 'n3';
import { DataFactory } from 'rdf-data-factory';
import { stringToTerm, termToString } from 'rdf-string';
import { toSparqlWithMappingSources } from '../../utils-mapping/test/toSparqlWithMappingSources';
import { RmlAlgebra, RmlAlgebraFactory } from '../lib';

// The helpers of the static tests, which the packages that go on from the lowered algebra use too.

const DF = new DataFactory();

/**
 * The directory of the static tests: mappings with the algebra or error that they translate into.
 */
export const STATICS_DIRECTORY = join(__dirname, 'statics');
export const STATICS_BASE_IRI = 'http://base.org/';
export const STATICS_MAPPING_DIRECTORY = 'file:///mappings';
/**
 * The media type per extension of the mappings of the static tests: Turtle, or TriG for mappings with named graphs.
 */
const STATICS_MAPPING_MEDIA_TYPES: Record<string, string> = { '.ttl': 'text/turtle', '.trig': 'application/trig' };
export const STATICS_MAPPING_EXTENSIONS = Object.keys(STATICS_MAPPING_MEDIA_TYPES);

/**
 * List the files of a directory of static tests.
 * @param directory The directory, relative to the statics directory.
 * @param extensions The extensions of the files to list.
 * @param expectedDirectory The statics directory of the expected results, which is that of the files by default.
 * @return The name, path, and path of the expected result without extension of each file.
 */
export function listStatics(
  directory: string,
  extensions: string[],
  expectedDirectory = STATICS_DIRECTORY,
): [name: string, path: string, expectedPath: string][] {
  return readdirSync(join(STATICS_DIRECTORY, directory)).flatMap((file) => {
    const extension = extensions.find(candidate => file.endsWith(candidate));
    if (!extension) {
      return [];
    }
    const name = file.slice(0, -extension.length);
    return [[ name, join(STATICS_DIRECTORY, directory, file), join(expectedDirectory, directory, name) ]];
  });
}

/**
 * Keep the static tests that have an expected result with the given extension, as a static test only checks the steps
 * of which it has an expected result.
 * @param statics The static tests, as listed by {@link listStatics}.
 * @param extension The extension of the expected result, such as `.lowered.sparql`.
 * @return The static tests with that expected result.
 */
export function withExpectedResult(
  statics: [name: string, path: string, expectedPath: string][],
  extension: string,
): [name: string, path: string, expectedPath: string][] {
  return statics.filter(([ ,, expectedPath ]) => existsSync(`${expectedPath}${extension}`));
}

/**
 * Read the RML algebra of a static test, written as {@link toStaticJson} writes it.
 * @param path The path of the RML algebra.
 * @return The RML algebra: an operation, or any other JSON with RML algebra in it.
 */
export function readStaticOperation<T = RmlAlgebra.Operation>(path: string): T {
  const factory = new RmlAlgebraFactory();
  const toExpression = (value: any): RmlAlgebra.Expression => typeof value === 'string' ?
    factory.createTermExpression(<RmlAlgebra.Term> stringToTerm(value, DF)) :
    value;
  return JSON.parse(readFileSync(path, 'utf8'), (key, value) => {
    if (value?.function) {
      return factory.createFunctionExpression(value.function, value.args.map(toExpression));
    }
    if (value?.attribute && !value.type) {
      return factory.createAttributeExpression(value.attribute);
    }
    if (key === 'tuples') {
      return value.map((tuple: Record<string, string>) => Object.fromEntries(Object.entries(tuple)
        .map(([ attribute, term ]) => [ attribute, stringToTerm(term, DF) ])));
    }
    return key === 'expression' ? toExpression(value) : value;
  });
}

/**
 * Check that a value is the JSON of the expected result of a static test.
 * @param value The value, such as an algebra operation.
 * @param expectedPath The path of the expected result.
 */
export function expectStaticJson(value: unknown, expectedPath: string): void {
  const actual = toStaticJson(value);
  expect(JSON.parse(actual)).toEqual(JSON.parse(readExpectedResult(expectedPath, actual)));
}

/**
 * Check that operations generate the SPARQL queries of the expected result of a static test.
 * @param operations The operations of the SPARQL algebra, which may have SOURCE operations.
 * @param expectedPath The path of the expected result.
 */
export function expectStaticSparql(operations: Algebra.BaseOperation[], expectedPath: string): void {
  const actual = `${operations.map(toSparqlWithMappingSources).join('\n\n')}\n`;
  expect(actual).toBe(readExpectedResult(expectedPath, actual));
}

/**
 * Check that a static test failed with the error of its expected result.
 * @param error The error, if any.
 * @param expectedPath The path of the expected result without extension.
 */
export function expectStaticError(error: unknown, expectedPath: string): void {
  expect(error).toBeInstanceOf(Error);
  const { message } = <Error> error;
  expect(message).toBe(readExpectedResult(`${expectedPath}.txt`, `${message}\n`).trimEnd());
}

/**
 * Read the expected result of a static test, first overwriting it with the actual result if UPDATE_STATICS is set.
 * @param path The path of the expected result.
 * @param actual The actual result.
 * @return The expected result.
 */
export function readExpectedResult(path: string, actual: string): string {
  if (process.env.UPDATE_STATICS) {
    writeFileSync(path, actual);
  }
  return readFileSync(path, 'utf8');
}

/**
 * Serialize a value into JSON, in a compact form: RDF terms and term expressions in the string form of rdf-string,
 * and the other expressions of the RML algebra without their type.
 * @param value The value, such as an algebra operation.
 * @return The JSON, indented and ending in a newline.
 */
export function toStaticJson(value: unknown): string {
  const replacer = (_: string, entry: any): any => {
    if (typeof entry?.termType === 'string') {
      return termToString(entry);
    }
    if (entry?.type === RmlAlgebra.Types.EXPRESSION) {
      switch (entry.subType) {
        case RmlAlgebra.ExpressionTypes.TERM:
          return termToString(entry.term);
        case RmlAlgebra.ExpressionTypes.ATTRIBUTE:
          return { attribute: entry.attribute };
        case RmlAlgebra.ExpressionTypes.FUNCTION:
          return { function: entry.function, args: entry.args };
      }
    }
    // The other expressions of the SPARQL algebra keep their type and subtype, which tell them apart
    return entry?.type === Algebra.Types.EXPRESSION && entry.subType === Algebra.ExpressionTypes.TERM ?
      termToString(entry.term) :
      entry;
  };
  return `${JSON.stringify(value, replacer, 2)}\n`;
}

/**
 * Parse a mapping into quads.
 * @param mapping The mapping.
 * @param mediaType The media type of the mapping.
 * @param baseIRI The base IRI of the mapping.
 * @return The quads, of which a fresh factory with a fixed prefix labels the blank nodes the same way in each parse.
 */
export function parseMapping(mapping: string, mediaType = 'text/turtle', baseIRI?: string): RDF.Quad[] {
  return new Parser({
    factory: new DataFactory({ blankNodePrefix: 'df_' }),
    format: mediaType,
    baseIRI,
    blankNodePrefix: '',
  }).parse(mapping);
}

/**
 * Parse the mapping of a static test, in the media type of its extension.
 * @param mappingPath The path of the mapping.
 * @return The quads of the mapping.
 */
export function parseStaticMapping(mappingPath: string): RDF.Quad[] {
  const mediaType = STATICS_MAPPING_MEDIA_TYPES[extname(mappingPath)];
  return parseMapping(readFileSync(mappingPath, 'utf8'), mediaType, STATICS_BASE_IRI);
}
