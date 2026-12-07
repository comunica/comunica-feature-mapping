import { ActorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { query } from 'jsonpath-rfc9535';
import parse from 'jsonpath-rfc9535/parser';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorResolveMappingSourceJsonPath } from '../lib/ActorResolveMappingSourceJsonPath';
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
      await expect(actor.test({ referenceFormulation, data: Readable.from([ '' ]), references: [], context }))
        .resolves.toPassTestVoid();
    });

    it('should fail on another reference formulation', async() => {
      await expect(actor.test({
        referenceFormulation: 'http://w3id.org/rml/CSV',
        data: Readable.from([ '' ]),
        references: [],
        context,
      })).resolves.toFailTest('actor only supports the reference formulation http://w3id.org/rml/JSONPath');
    });
  });

  describe('run', () => {
    it('should give the referenced values of each record with their natural datatype', async() => {
      const { referencedValues, estimatedRecordCount } = await actor.run({
        referenceFormulation,
        data: Readable.from([ '{ "people": [', `
          { "name": "Alice", "age": 30, "height": 1.75, "member": true, "tags": [ "a", "b" ], "city": null },
          { "name": "Bob" }
        ]}` ]),
        iterator: '$.people[*]',
        references: [ '$.name', '$.age', '$.height', '$.member', '$.tags[*]', '$.city' ],
        context,
      });
      expect(estimatedRecordCount).toBe(2);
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

    it('should take the whole document as single record without iterator', async() => {
      const { referencedValues } = await actor.run({
        referenceFormulation,
        data: Readable.from([ '{ "name": "Alice" }' ]),
        references: [ '$.name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{ '$.name': [ DF.literal('Alice') ]}]);
    });

    it('should emit an error on a reference to an object or array', async() => {
      const { referencedValues } = await actor.run({
        referenceFormulation,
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
      const { referencedValues } = await actor.run({
        referenceFormulation,
        data: Readable.from([ bytes.subarray(0, splitInsideCharacter), bytes.subarray(splitInsideCharacter) ]),
        iterator: '$[*]',
        references: [ '$.name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{ '$.name': [ DF.literal('Zoë') ]}]);
    });

    it('should skip a byte order mark in string chunks', async() => {
      const { referencedValues } = await actor.run({
        referenceFormulation,
        data: Readable.from([ '\uFEFF[{ "name": "Zoë" }]' ]),
        iterator: '$[*]',
        references: [ '$.name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{ '$.name': [ DF.literal('Zoë') ]}]);
    });

    it('should support filter selectors', async() => {
      const { referencedValues } = await actor.run({
        referenceFormulation,
        data: Readable.from([ '[{ "name": "Alice", "tags": [ "a", "b" ] }, { "tags": [ "c" ] }]' ]),
        iterator: '$[?@.name]',
        references: [ '$.tags[?@ != "a"]' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toEqual([{ '$.tags[?@ != "a"]': [ DF.literal('b') ]}]);
    });

    it('should reject an invalid iterator before reading the data', async() => {
      await expect(actor.run({
        referenceFormulation,
        data: Readable.from([ '{' ]),
        iterator: '$.students[*]]',
        references: [],
        context,
      })).rejects.toThrow('Invalid JSONPath iterator "$.students[*]]": Expected');
    });

    it('should reject a reference that does not start with $', async() => {
      await expect(actor.run({ referenceFormulation, data: Readable.from([ '{}' ]), references: [ 'name' ], context }))
        .rejects.toThrow('Invalid JSONPath reference "name": Expected "$" but "n" found.');
    });

    it('should write large integers without exponent', () => {
      expect(ActorResolveMappingSourceJsonPath.toLiteral(1e21, DF))
        .toEqual(DF.literal('1000000000000000000000', DF.namedNode(`${XSD}integer`)));
    });

    it('should reject on invalid JSON', async() => {
      await expect(actor.run({ referenceFormulation, data: Readable.from([ '{' ]), references: [], context }))
        .rejects.toThrow(SyntaxError);
    });
  });

  describe('createEvaluator', () => {
    const record = { name: 'Alice', 'first name': 'A', tags: [ 'a', 'b' ], city: null, address: { street: 'Main' }};
    const jsonPaths = [
      '$',
      '$.name',
      `$['first name']`,
      '$.tags',
      '$.city',
      '$.missing',
      '$.address.street',
      '$.address.missing',
      '$.length',
      '$.tags[*]',
      '$..street',
    ];

    it.each(jsonPaths)('should select the same values as the library for %s', (jsonPath) => {
      const evaluator = ActorResolveMappingSourceJsonPath.createEvaluator(jsonPath, 'reference');
      for (const json of [ record, [ record ], 'Alice', 1, null ]) {
        expect(evaluator(json)).toEqual(query(json, jsonPath));
      }
    });

    it('should not select members that an object inherits', () => {
      expect(ActorResolveMappingSourceJsonPath.createEvaluator('$.toString', 'reference')(record)).toEqual([]);
    });
  });

  describe('getMemberNames', () => {
    it.each<[string, string[] | undefined]>([
      [ '$', []],
      [ '$.a', [ 'a' ]],
      [ `$.a['b c']`, [ 'a', 'b c' ]],
      [ '$.a[*]', undefined ],
      [ '$..a', undefined ],
      [ `$['a','b']`, undefined ],
      [ '$[0]', undefined ],
    ])('should give the member names of %s', (jsonPath, memberNames) => {
      expect(ActorResolveMappingSourceJsonPath.getMemberNames(parse(jsonPath))).toEqual(memberNames);
    });
  });
});
