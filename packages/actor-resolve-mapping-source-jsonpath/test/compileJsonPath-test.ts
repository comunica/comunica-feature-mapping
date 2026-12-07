import { query } from 'jsonpathly';
import { compileJsonPath } from '../lib/compileJsonPath';

// The library is spied on, to check which queries bypass it
jest.mock<typeof import('jsonpathly')>('jsonpathly', () => {
  const jsonpathly = jest.requireActual<typeof import('jsonpathly')>('jsonpathly');
  return { ...jsonpathly, query: jest.fn(jsonpathly.query) };
});

const library = jest.requireActual<typeof import('jsonpathly')>('jsonpathly');

describe('compileJsonPath', () => {
  const record = { name: 'Alice', 'first name': 'A', tags: [ 'a', 'b' ], city: null, address: { street: 'Main' }};
  const jsonValues = [ record, [ record ], [ 'a', 'b', 'c' ], 'Alice', 1, null ];

  beforeEach(() => {
    jest.mocked(query).mockClear();
  });

  it.each([
    '$',
    '$.name',
    `$['first name']`,
    '$.city',
    '$.missing',
    '$.address.street',
    '$.address.missing',
    '$.length',
    '$.*',
    '$[*]',
    '$.tags[*]',
    '$[0]',
    '$[-1]',
    '$[5]',
    '$[-5]',
    `$['name', 'city', 'name']`,
    '$[0, -1, *]',
  ])('should evaluate %s without the library, as the library does', (jsonPath) => {
    const evaluator = compileJsonPath(jsonPath);
    for (const json of jsonValues) {
      expect(evaluator(json)).toEqual(library.query(json, jsonPath, { returnArray: true }));
    }
    expect(query).not.toHaveBeenCalled();
  });

  it('should not select members that an object inherits', () => {
    expect(compileJsonPath('$.toString')(record)).toEqual([]);
  });

  it.each([
    [ '$..street', [ 'Main' ]],
    [ '$.tags[1:]', [ 'b' ]],
    [ '$.tags[?@ != "a"]', [ 'b' ]],
    [ '$[?@.street]', [{ street: 'Main' }]],
  ])('should evaluate %s with the library', (jsonPath, values) => {
    expect(compileJsonPath(jsonPath)(record)).toEqual(values);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it.each([
    [ `$[?@.a in ['x']]`, `@.a in ['x']` ],
    [ '$[?@.a =~ /x/]', '@.a =~ /x/' ],
    [ '$[?@.n + 1 > 2]', '@.n + 1' ],
    [ '$[?(@.n) > 2]', '(@.n)' ],
    [ `$[?@.a == ['x']]`, `['x']` ],
    [ '$[key-dash]', '[key-dash]' ],
    [ '$..[key]', '[key]' ],
    [ '$[a,b]', 'a, b' ],
  ])('should reject %s, which uses an extension of the library', (jsonPath, extension) => {
    expect(() => compileJsonPath(jsonPath)).toThrow(`RFC 9535 does not define "${extension}"`);
  });

  it.each([ '$.students[*]]', 'name', '$[?lenght(@.name) > 2]' ])('should reject the invalid query %s', (jsonPath) => {
    expect(() => compileJsonPath(jsonPath)).toThrow('Expected');
  });
});
