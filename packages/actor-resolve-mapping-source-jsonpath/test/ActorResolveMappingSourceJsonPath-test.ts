import { ActorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorResolveMappingSourceJsonPath } from '../lib/ActorResolveMappingSourceJsonPath';
import { MappingSourceResolverJsonPath } from '../lib/MappingSourceResolverJsonPath';
import '@comunica/utils-jest';

const DF = new DataFactory();
const XSD = 'http://www.w3.org/2001/XMLSchema#';
const referenceFormulation = 'http://w3id.org/rml/JSONPath';

describe('ActorResolveMappingSourceJsonPath', () => {
  let actor: ActorResolveMappingSourceJsonPath;
  let context: IActionContext;

  beforeEach(() => {
    actor = new ActorResolveMappingSourceJsonPath({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorResolveMappingSource', () => {
    expect(actor).toBeInstanceOf(ActorResolveMappingSource);
  });

  describe('test', () => {
    it('should pass on the JSONPath reference formulation', async() => {
      await expect(actor.test({ referenceFormulation, context }))
        .resolves.toPassTestVoid();
    });

    it('should fail on another reference formulation', async() => {
      await expect(actor.test({
        referenceFormulation: 'http://w3id.org/rml/CSV',
        context,
      })).resolves.toFailTest('actor only supports the reference formulation http://w3id.org/rml/JSONPath');
    });
  });

  describe('run', () => {
    it('should give the resolver of JSONPath', async() => {
      const output = await actor.run({ referenceFormulation, context });
      expect(output.mappingSourceResolver).toBeInstanceOf(MappingSourceResolverJsonPath);
    });
  });
});

describe('MappingSourceResolverJsonPath', () => {
  let mappingSourceResolver: MappingSourceResolverJsonPath;
  let context: IActionContext;

  beforeEach(() => {
    mappingSourceResolver = new MappingSourceResolverJsonPath();
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  describe('getReferenceFacts', () => {
    it('should declare the natural datatypes of JSON values, and if a query is single-valued', () => {
      const naturalDatatypes = [ 'string', 'boolean', 'integer', 'double' ]
        .map(name => `http://www.w3.org/2001/XMLSchema#${name}`);
      expect(mappingSourceResolver.getReferenceFacts('$.name')).toEqual({ isSingleValued: true, naturalDatatypes });
      expect(mappingSourceResolver.getReferenceFacts('$.tags[*]')).toEqual({ isSingleValued: false, naturalDatatypes });
    });

    it('should give the values of the natural datatypes that it declares', () => {
      const { naturalDatatypes } = mappingSourceResolver.getReferenceFacts('$.value');
      const datatypeOf = (value: unknown): string => MappingSourceResolverJsonPath.toLiteral(value, DF)!.datatype.value;
      expect([ 'a', true, 1, 1.5, 10n ].map(datatypeOf))
        .toEqual([ ...naturalDatatypes!, naturalDatatypes![2] ]);
    });
  });

  describe('isSingularQuery', () => {
    it('should accept queries that only select by names and indexes', () => {
      for (const query of [ '$', '$.name', '$["first name"]', '$.tags[0]', '$.tags[-1].name', '$[key-dash]' ]) {
        expect(MappingSourceResolverJsonPath.isSingularQuery(query)).toBe(true);
      }
    });

    it('should reject queries that may select several values, and invalid ones', () => {
      for (const query of [
        '$.*',
        '$[*]',
        '$..name',
        '$.tags[0, 1]',
        '$.tags[0:1]',
        '$.tags[?@ == "a"]',
        '$.tags[*].name',
        'name',
      ]) {
        expect(MappingSourceResolverJsonPath.isSingularQuery(query)).toBe(false);
      }
    });
  });

  describe('resolveRecords', () => {
    it('should give the referenced values of each record with their natural datatype', async() => {
      const { referencedValues, recordCount } = await mappingSourceResolver.resolveRecords({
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
      const { referencedValues } = await mappingSourceResolver.resolveRecords({
        data: Readable.from([ '[ {}, { "name": "Bob" } ]' ]),
        iterator: '$[*]',
        references: [ '$.name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{}, { '$.name': [ DF.literal('Bob') ]}]);
    });

    it('should take the whole document as single record without iterator', async() => {
      const { referencedValues } = await mappingSourceResolver.resolveRecords({
        data: Readable.from([ '{ "name": "Alice" }' ]),
        references: [ '$.name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{ '$.name': [ DF.literal('Alice') ]}]);
    });

    it('should emit an error on a reference to an object or array', async() => {
      const { referencedValues } = await mappingSourceResolver.resolveRecords({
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
      const { referencedValues } = await mappingSourceResolver.resolveRecords({
        data: Readable.from([ bytes.subarray(0, splitInsideCharacter), bytes.subarray(splitInsideCharacter) ]),
        iterator: '$[*]',
        references: [ '$.name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{ '$.name': [ DF.literal('Zoë') ]}]);
    });

    it('should skip a byte order mark in string chunks', async() => {
      const { referencedValues } = await mappingSourceResolver.resolveRecords({
        data: Readable.from([ '\uFEFF[{ "name": "Zoë" }]' ]),
        iterator: '$[*]',
        references: [ '$.name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{ '$.name': [ DF.literal('Zoë') ]}]);
    });

    it('should reject an invalid iterator before reading the data', async() => {
      const data = Readable.from([ '{}' ]);
      await expect(mappingSourceResolver.resolveRecords({ data, iterator: '$.students[*]]', references: [], context }))
        .rejects.toThrow('Invalid JSONPath iterator "$.students[*]]"');
      expect(data.readableEnded).toBe(false);
    });

    it('should keep integers that do not fit a number', async() => {
      const { referencedValues } = await mappingSourceResolver.resolveRecords({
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
      await expect(mappingSourceResolver
        .resolveRecords({ data: Readable.from([ '{}' ]), references: [ 'name' ], context }))
        .rejects.toThrow('Invalid JSONPath reference "name"');
    });

    it('should write large integers without exponent', () => {
      expect(MappingSourceResolverJsonPath.toLiteral(1e21, DF))
        .toEqual(DF.literal('1000000000000000000000', DF.namedNode(`${XSD}integer`)));
    });

    it('should write a number that does not fit a double as an infinite one', () => {
      for (const [ document, lexicalForm ] of [[ '1e999', 'INF' ], [ '-1e999', '-INF' ]]) {
        expect(MappingSourceResolverJsonPath.toLiteral(MappingSourceResolverJsonPath.parseJson(document), DF))
          .toEqual(DF.literal(lexicalForm, DF.namedNode(`${XSD}double`)));
      }
    });

    it('should reject on invalid JSON', async() => {
      await expect(mappingSourceResolver.resolveRecords({ data: Readable.from([ '{' ]), references: [], context }))
        .rejects.toThrow(SyntaxError);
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
      expect(MappingSourceResolverJsonPath.parseJson(document)).toEqual(json);
    });
  });
});
