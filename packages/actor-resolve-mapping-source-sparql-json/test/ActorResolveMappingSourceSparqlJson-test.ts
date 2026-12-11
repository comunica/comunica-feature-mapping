import { ActorResolveMappingSource } from '@comunica/bus-resolve-mapping-source';
import { KeysInitQuery } from '@comunica/context-entries';
import { ActionContext, Bus } from '@comunica/core';
import type { IActionContext } from '@comunica/types';
import { DataFactory } from 'rdf-data-factory';
import { Readable } from 'readable-stream';
import { ActorResolveMappingSourceSparqlJson } from '../lib/ActorResolveMappingSourceSparqlJson';
import '@comunica/utils-jest';

const DF = new DataFactory();
const referenceFormulation = 'http://www.w3.org/ns/formats/SPARQL_Results_JSON';

/**
 * Serialize SPARQL JSON results.
 * @param bindings The solutions.
 * @param vars The variables, which are those of the solutions by default.
 * @return The results document.
 */
function toResults(
  bindings: Record<string, unknown>[],
  vars = [ ...new Set(bindings.flatMap(Object.keys)) ],
): string {
  return JSON.stringify({ head: { vars }, results: { bindings }});
}

describe('ActorResolveMappingSourceSparqlJson', () => {
  let actor: ActorResolveMappingSourceSparqlJson;
  let context: IActionContext;

  beforeEach(() => {
    actor = new ActorResolveMappingSourceSparqlJson({ name: 'actor', bus: new Bus({ name: 'bus' }) });
    context = new ActionContext({ [KeysInitQuery.dataFactory.name]: DF });
  });

  it('should be an ActorResolveMappingSource that requests SPARQL JSON results', () => {
    expect(actor).toBeInstanceOf(ActorResolveMappingSource);
    expect(actor.mediaType).toBe('application/sparql-results+json');
  });

  describe('test', () => {
    it('should pass on the SPARQL JSON results reference formulation', async() => {
      await expect(actor.test({ referenceFormulation, data: Readable.from([]), references: [], context }))
        .resolves.toPassTestVoid();
    });
  });

  describe('run', () => {
    it('should give the referenced variables of each solution, with an IRI as string', async() => {
      const { referencedValues, estimatedRecordCount } = await actor.run({
        referenceFormulation,
        data: Readable.from([ toResults([
          {
            person: { type: 'uri', value: 'http://example.org/alice' },
            name: { type: 'literal', value: 'Alice', 'xml:lang': 'en' },
            age: { type: 'literal', value: '30', datatype: 'http://www.w3.org/2001/XMLSchema#integer' },
          },
          { person: { type: 'uri', value: 'http://example.org/bob' }},
        ], [ 'person', 'name', 'age', 'constructor' ]) ]),
        // A variable with the name of an inherited member of an object is unbound like any other
        references: [ 'person', 'name', 'age', 'constructor' ],
        context,
      });
      expect(estimatedRecordCount).toBeUndefined();
      await expect(referencedValues.toArray()).resolves.toEqual([
        {
          person: [ DF.literal('http://example.org/alice') ],
          name: [ DF.literal('Alice', 'en') ],
          age: [ DF.literal('30', DF.namedNode('http://www.w3.org/2001/XMLSchema#integer')) ],
        },
        { person: [ DF.literal('http://example.org/bob') ]},
      ]);
    });

    const iri = { type: 'uri', value: 'http://example.org/a' };
    it.each([
      [ 'blank node', { type: 'bnode', value: 'b0' }],
      [ 'triple term', { type: 'triple', value: { subject: iri, predicate: iri, object: iri }}],
    ])('should reject a referenced %s', async(_, term) => {
      const { referencedValues } = await actor.run({
        referenceFormulation,
        data: Readable.from([ toResults([{ person: term }]) ]),
        references: [ 'person' ],
        context,
      });
      await expect(referencedValues.toArray()).rejects
        .toThrow('A reference selected a blank node or triple term, which has no value outside the results');
    });

    it.each([
      [ 'without a referenced variable', toResults([], [ 'name' ]), '[name]' ],
      [ 'of an ASK query', '{ "head": {}, "boolean": true }', '[]' ],
    ])('should reject results %s', async(_, results, variables) => {
      const data = Readable.from([ results ]);
      const { referencedValues } = await actor.run({ referenceFormulation, data, references: [ 'person' ], context });
      await expect(referencedValues.toArray()).rejects
        .toThrow(`The SPARQL results have no variable 'person', only ${variables}`);
    });

    it('should close the data that it can not parse', async() => {
      const data = new Readable({ read() {
        this.push('<html>');
      } });
      const { referencedValues } = await actor.run({ referenceFormulation, data, references: [], context });
      await expect(referencedValues.toArray()).rejects.toThrow('Unexpected');
      expect(data.destroyed).toBe(true);
    });

    it('should read results in many chunks', async() => {
      const results = toResults(Array.from({ length: 100 }, (_, index) =>
        ({ name: { type: 'literal', value: String(index) }})));
      const { referencedValues } = await actor.run({
        referenceFormulation,
        data: Readable.from(results.match(/.{1,10}/gu)!),
        references: [ 'name' ],
        context,
      });
      await expect(referencedValues.toArray()).resolves.toHaveLength(100);
    });

    it('should close the data when the solutions are closed', async() => {
      const data = new Readable({ read() {
        this.push(toResults([{ name: { type: 'literal', value: 'Alice' }}]).slice(0, 10));
      } });
      const { referencedValues } = await actor.run({ referenceFormulation, data, references: [], context });
      referencedValues.destroy();
      await new Promise(resolve => data.on('close', resolve));
      expect(data.destroyed).toBe(true);
    });
  });
});
