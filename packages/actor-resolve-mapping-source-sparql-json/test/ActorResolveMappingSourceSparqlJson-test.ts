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
 * @return The results document.
 */
function toResults(bindings: Record<string, unknown>[]): string {
  return JSON.stringify({ head: { vars: [ 'person', 'name' ]}, results: { bindings }});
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
    it('should give the referenced variables of each solution, with an IRI or blank node as string', async() => {
      const { referencedValues, estimatedRecordCount } = await actor.run({
        referenceFormulation,
        data: Readable.from([ toResults([
          {
            person: { type: 'uri', value: 'http://example.org/alice' },
            name: { type: 'literal', value: 'Alice', 'xml:lang': 'en' },
            age: { type: 'literal', value: '30', datatype: 'http://www.w3.org/2001/XMLSchema#integer' },
          },
          { person: { type: 'bnode', value: 'b0' }},
        ]) ]),
        references: [ 'person', 'name', 'age' ],
        context,
      });
      expect(estimatedRecordCount).toBeUndefined();
      await expect(referencedValues.toArray()).resolves.toEqual([
        {
          person: [ DF.literal('http://example.org/alice') ],
          name: [ DF.literal('Alice', 'en') ],
          age: [ DF.literal('30', DF.namedNode('http://www.w3.org/2001/XMLSchema#integer')) ],
        },
        { person: [ DF.literal('b0') ]},
      ]);
    });

    it('should reject a referenced triple term', async() => {
      const iri = { type: 'uri', value: 'http://example.org/a' };
      const { referencedValues } = await actor.run({
        referenceFormulation,
        data: Readable.from([ toResults([
          { person: { type: 'triple', value: { subject: iri, predicate: iri, object: iri }}},
        ]) ]),
        references: [ 'person' ],
        context,
      });
      await expect(referencedValues.toArray()).rejects.toThrow('A reference selected a triple term instead of a value');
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
