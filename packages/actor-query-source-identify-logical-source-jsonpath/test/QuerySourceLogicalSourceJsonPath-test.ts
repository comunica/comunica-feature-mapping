import type { ILogicalSourceMediators } from '@comunica/actor-abstract-logical-source';
import { QuerySourceLogicalSource } from '@comunica/actor-abstract-logical-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import type { MappingSource } from '@comunica/utils-mapping';
import {
  MappingAlgebraFactory,
  RML_REFERENCE_FORMULATION_JSONPATH,
  stringValueCondition,
} from '@comunica/utils-mapping';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import type { JsonValue } from '../lib/JsonPathFilters';
import { QuerySourceLogicalSourceJsonPath } from '../lib/QuerySourceLogicalSourceJsonPath';
import '@comunica/utils-jest';

const DF = new DataFactory();
const AF = new MappingAlgebraFactory();
const XSD = 'http://www.w3.org/2001/XMLSchema#';

describe('QuerySourceLogicalSourceJsonPath', () => {
  let source: QuerySourceLogicalSourceJsonPath;
  let context: IActionContext;

  beforeEach(() => {
    source = new QuerySourceLogicalSourceJsonPath('data.json', <ILogicalSourceMediators> {});
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be a QuerySourceLogicalSource', () => {
    expect(source).toBeInstanceOf(QuerySourceLogicalSource);
  });

  describe('readRecords', () => {
    it('should give the referenced values of each record with their natural datatype', async() => {
      const { referencedValues, recordCount } = await source.readRecords({
        data: Readable.from([ '{ "people": [', `
          { "name": "Alice", "age": 30, "height": 1.75, "member": true, "tags": [ "a", "b" ], "city": null },
          { "name": "Bob" }
        ]}` ]),
        iterator: '$.people[*]',
        references: [ '$.name', '$.age', '$.height', '$.member', '$.tags[*]', '$.city' ],
        context,
      });
      expect(recordCount).toEqual({ type: 'exact', value: 2 });
      await expect(referencedValues.toArray()).resolves.toEqual([
        {
          '$.name': [ DF.literal('Alice') ],
          '$.age': [ DF.literal('30', DF.namedNode(`${XSD}integer`)) ],
          '$.height': [ DF.literal('1.75E0', DF.namedNode(`${XSD}double`)) ],
          '$.member': [ DF.literal('true', DF.namedNode(`${XSD}boolean`)) ],
          '$.tags[*]': [ DF.literal('a'), DF.literal('b') ],
        },
        { '$.name': [ DF.literal('Bob') ]},
      ]);
    });

    it('should give an entry for a record without values, so that the position of each record stays', async() => {
      const { referencedValues } = await source.readRecords({
        data: Readable.from([ '[ {}, { "name": "Bob" } ]' ]),
        iterator: '$[*]',
        references: [ '$.name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{}, { '$.name': [ DF.literal('Bob') ]}]);
    });

    it('should take the whole document as single record without iterator', async() => {
      const { referencedValues } = await source.readRecords({
        data: Readable.from([ '{ "name": "Alice" }' ]),
        references: [ '$.name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{ '$.name': [ DF.literal('Alice') ]}]);
    });

    it('should emit an error on a reference to an object or array', async() => {
      const { referencedValues } = await source.readRecords({
        data: Readable.from([ '[{ "tags": [ "a", "b" ] }]' ]),
        iterator: '$[*]',
        references: [ '$.tags' ],
        context,
      });
      await expect(referencedValues.toArray()).rejects
        .toThrow('A reference selected a JSON object or array instead of a value: ["a","b"]');
    });

    it('should decode characters that are split over chunks, and skip a byte order mark', async() => {
      const bytes = Buffer.from('\uFEFF[{ "name": "Zoë" }]');
      const splitInsideCharacter = bytes.indexOf(Buffer.from('ë')) + 1;
      const { referencedValues } = await source.readRecords({
        data: Readable.from([ bytes.subarray(0, splitInsideCharacter), bytes.subarray(splitInsideCharacter) ]),
        iterator: '$[*]',
        references: [ '$.name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{ '$.name': [ DF.literal('Zoë') ]}]);
    });

    it('should skip a byte order mark in string chunks', async() => {
      const { referencedValues } = await source.readRecords({
        data: Readable.from([ '\uFEFF[{ "name": "Zoë" }]' ]),
        iterator: '$[*]',
        references: [ '$.name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{ '$.name': [ DF.literal('Zoë') ]}]);
    });

    it('should reject an invalid iterator before reading the data', async() => {
      const data = Readable.from([ '{}' ]);
      await expect(source.readRecords({ data, iterator: '$.students[*]]', references: [], context }))
        .rejects.toThrow('Invalid JSONPath iterator "$.students[*]]"');
      expect(data.readableEnded).toBe(false);
    });

    it('should keep integers that do not fit a number', async() => {
      const { referencedValues } = await source.readRecords({
        data: Readable.from([ '[{ "id": 12345678901234567890, "negative": -12345678901234567890, "small": 1 }]' ]),
        iterator: '$[*]',
        references: [ '$.id', '$.negative', '$.small' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{
        '$.id': [ DF.literal('12345678901234567890', DF.namedNode(`${XSD}integer`)) ],
        '$.negative': [ DF.literal('-12345678901234567890', DF.namedNode(`${XSD}integer`)) ],
        '$.small': [ DF.literal('1', DF.namedNode(`${XSD}integer`)) ],
      }]);
    });

    it('should reject an invalid reference', async() => {
      await expect(source.readRecords({ data: Readable.from([ '{}' ]), references: [ 'name' ], context }))
        .rejects.toThrow('Invalid JSONPath reference "name"');
    });

    it('should write large integers without exponent', () => {
      expect(QuerySourceLogicalSourceJsonPath.toLiteral(1e21, DF))
        .toEqual(DF.literal('1000000000000000000000', DF.namedNode(`${XSD}integer`)));
    });

    it('should reject on invalid JSON', async() => {
      await expect(source.readRecords({ data: Readable.from([ '{' ]), references: [], context }))
        .rejects.toThrow(SyntaxError);
    });
  });

  describe('pushDownConditions', () => {
    const c = { AF };
    const isAlice = stringValueCondition(c, 'name', 'Alice');
    function createMappingSource(references: Record<string, string>, iterator?: string): MappingSource {
      return <MappingSource> AF.createMappingSource(
        { sourceUrl: 'data.json', referenceFormulation: RML_REFERENCE_FORMULATION_JSONPATH, iterator },
        Object.entries(references).map(([ variable, reference ]) => ({ variable: DF.variable(variable), reference })),
      );
    }

    it('should push a condition on a singular reference into an iterator that ends with a wildcard', () => {
      const mappingSource = createMappingSource({ name: '$.name', age: '$.age' }, '$[*]');
      const conditions = [
        isAlice,
        stringValueCondition(c, 'age', '30'),
      ];
      expect(source.pushDownConditions({ mappingSource, conditions })).toEqual({
        mappingSource: { ...mappingSource, iterator: `$[?((@.name == 'Alice') && (@.age == '30' || @.age == 30))]` },
        conditions: [],
      });
    });

    it('should push a condition on a reference that ends with a wildcard into that reference', () => {
      const mappingSource = createMappingSource({ tag: '$.tags[*]', sameTag: '$.tags[*]' }, '$');
      const conditions = [ stringValueCondition(c, 'tag', 'true'), stringValueCondition(c, 'tag', 'a') ];
      expect(source.pushDownConditions({ mappingSource, conditions }).mappingSource.references).toEqual([
        { variable: DF.variable('tag'), reference: `$.tags[?((@ == 'true' || @ == true) && (@ == 'a'))]` },
        { variable: DF.variable('sameTag'), reference: '$.tags[*]' },
      ]);
    });

    it('should not filter records that are numbered', () => {
      const mappingSource = <MappingSource> {
        ...createMappingSource({ name: '$.name' }, '$[*]'),
        recordVariable: DF.variable('r'),
      };
      const conditions = [ isAlice ];
      expect(source.pushDownConditions({ mappingSource, conditions })).toEqual({ mappingSource, conditions });
    });

    it.each([
      [ 'another condition', { name: '$.name' }, '$[*]', AF.createOperatorExpression('!', [ isAlice ]) ],
      [ 'a condition on another variable', { name: '$.name' }, '$[*]', stringValueCondition(c, 'other', 'Alice') ],
      [ 'a reference that is not singular, nor ends with a wildcard', { name: '$..name' }, '$[*]', isAlice ],
      [ 'an iterator without wildcard', { name: '$.name' }, '$.person', isAlice ],
      [ 'a document without iterator', { name: '$.name' }, undefined, isAlice ],
      [ 'an invalid reference', { name: '$[' }, '$[*]', isAlice ],
      [ 'a long integer', { name: '$.name' }, '$[*]', stringValueCondition(c, 'name', '12345678901234567890') ],
    ])('should not push down %s', (_, references, iterator, condition) => {
      const mappingSource = createMappingSource(references, iterator);
      expect(source.pushDownConditions({ mappingSource, conditions: [ condition ]}))
        .toEqual({ mappingSource, conditions: [ condition ]});
    });

    it('should read the records that meet the pushed conditions', async() => {
      const { mappingSource } = source.pushDownConditions({
        mappingSource: createMappingSource({ name: '$.name', tag: '$.tags[*]' }, '$[*]'),
        conditions: [ isAlice, stringValueCondition(c, 'tag', 'b') ],
      });
      const { referencedValues } = await source.readRecords({
        data: Readable.from([ '[ { "name": "Alice", "tags": [ "a", "b" ] }, { "name": "Bob", "tags": [ "b" ] } ]' ]),
        iterator: mappingSource.iterator,
        references: mappingSource.references.map(({ reference }) => reference),
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([
        { '$.name': [ DF.literal('Alice') ], [mappingSource.references[1].reference]: [ DF.literal('b') ]},
      ]);
    });
  });

  describe('getJsonValuesWithStringValue', () => {
    it.each<[string, JsonValue[] | undefined]>([
      [ 'a', [ 'a' ]],
      [ '', [ '' ]],
      [ '2', [ '2', 2 ]],
      [ '-2', [ '-2', -2 ]],
      [ '02', [ '02' ]],
      [ '2.5E0', [ '2.5E0', 2.5 ]],
      [ '2.5', [ '2.5' ]],
      [ 'true', [ 'true', true ]],
      [ 'false', [ 'false', false ]],
      [ 'NaN', [ 'NaN' ]],
      [ 'INF', [ 'INF' ]],
      [ '-0', [ '-0' ]],
      [ '1E3', [ '1E3' ]],
      [ '12345678901234567890', undefined ],
      [ '1000000000000000000000', undefined ],
    ])('should give the JSON values of %j', (stringValue, values) => {
      expect(QuerySourceLogicalSourceJsonPath.getJsonValuesWithStringValue(stringValue)).toEqual(values);
    });
  });

  describe('parseJson', () => {
    it.each([
      [ '0.3333333333333333', 0.333_333_333_333_333_3 ],
      [ '1e-1234567890123456', 0 ],
      [ '1234567890123456.5', 1_234_567_890_123_456.5 ],
      [ '9007199254740991', 9_007_199_254_740_991 ],
      [ '9007199254740993', 9_007_199_254_740_993n ],
      [ '["1234567890123456789"]', [ '1234567890123456789' ]],
    ])('should parse %s', (document, json) => {
      expect(QuerySourceLogicalSourceJsonPath.parseJson(document)).toEqual(json);
    });
  });
});
