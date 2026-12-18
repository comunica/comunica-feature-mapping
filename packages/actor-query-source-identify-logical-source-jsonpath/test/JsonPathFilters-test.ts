import { stringify } from 'jsonpathly';
import type { JsonPathQuery } from '../lib/JsonPathFilters';
import {
  conjoinFilters,
  createEqualityFilter,
  endsWithWildcard,
  isSingularQuery,
  parseJsonPath,
  replaceLastWildcard,
} from '../lib/JsonPathFilters';

const isA = createEqualityFilter(parseJsonPath('$.a')!, [ 'x' ]);

describe('JsonPathFilters', () => {
  it('should parse a valid query only', () => {
    expect(parseJsonPath('$.a')).toEqual({ type: 'root', next: expect.anything() });
    expect(parseJsonPath('$[')).toBeUndefined();
  });

  it.each([
    [ '$', true ],
    [ '$.a[0][\'b c\']', true ],
    [ '$.a.*', false ],
    [ '$..a', false ],
    [ '$[0:2]', false ],
  ])('should determine if %s is singular', (query, singular) => {
    expect(isSingularQuery(parseJsonPath(query)!)).toBe(singular);
  });

  it.each([
    [ '$[*]', `$[?(@.a == 'x')]` ],
    [ '$.a.*', `$.a[?(@.a == 'x')]` ],
    [ '$..*', `$..[?(@.a == 'x')]` ],
    [ '$..[*]', `$..[?(@.a == 'x')]` ],
  ])('should replace the last wildcard of %s by a filter', (query, filtered) => {
    const parsed = parseJsonPath(query)!;
    expect(endsWithWildcard(parsed)).toBe(true);
    expect(stringify(replaceLastWildcard(parsed, isA))).toBe(filtered);
  });

  it.each([ '$', '$.a', '$[*].a', '$..a' ])('should not find a last wildcard in %s', (query) => {
    expect(endsWithWildcard(<JsonPathQuery> parseJsonPath(query))).toBe(false);
  });

  it('should conjoin filters, grouping them if there are several', () => {
    const isB = createEqualityFilter(parseJsonPath('$')!, [ 'b', 2 ]);
    expect(stringify(replaceLastWildcard(parseJsonPath('$[*]')!, conjoinFilters([ isA ]))))
      .toBe(`$[?(@.a == 'x')]`);
    expect(stringify(replaceLastWildcard(parseJsonPath('$[*]')!, conjoinFilters([ isA, isB ]))))
      .toBe(`$[?((@.a == 'x') && (@ == 'b' || @ == 2))]`);
  });
});
