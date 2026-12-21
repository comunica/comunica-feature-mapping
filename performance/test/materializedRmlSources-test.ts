import { join, relative } from 'node:path';
import { RdfStore } from 'rdf-stores';
import {
  createMaterializedRmlSourcesHandler,
  createMaterializedRmlStore,
  MATERIALIZED_RML_SOURCE_TYPE,
} from '../lib/materializedRmlSources';

const repositoryDirectory = join(__dirname, '..', '..');
// Relative, as Comunica's command line gives the sources
const mappingFile = relative(process.cwd(), join(__dirname, 'assets', 'people', 'mapping.rml.ttl'));

describe('materializedRmlSources', () => {
  describe('createMaterializedRmlStore', () => {
    it('loads rdf-stores only once it creates a store', async() => {
      const loadRdfStores = jest.fn(() => jest.requireActual('rdf-stores'));
      jest.doMock<typeof import('rdf-stores')>('rdf-stores', loadRdfStores);
      await jest.isolateModulesAsync(async() => {
        const { createMaterializedRmlStore: createStore } = await import('../lib/materializedRmlSources');
        expect(loadRdfStores).not.toHaveBeenCalled();

        await expect(createStore()).resolves.toMatchObject({ size: 0 });
        expect(loadRdfStores).toHaveBeenCalledTimes(1);
      });
      jest.dontMock('rdf-stores');
    });

    it('creates an empty ordered store', async() => {
      const store = await createMaterializedRmlStore();

      expect(store).toBeInstanceOf(RdfStore);
      expect(store.size).toBe(0);
      // Only ordered stores have index orders
      expect(store.indexOrders).not.toHaveLength(0);
    });
  });

  describe('createMaterializedRmlSourcesHandler', () => {
    it('adds no arguments', () => {
      const argumentsBuilder: any = {};

      expect(createMaterializedRmlSourcesHandler(repositoryDirectory, jest.fn()).populateYargs(argumentsBuilder))
        .toBe(argumentsBuilder);
    });

    it('replaces each materialized-rml source by an ordered store of its materialization, and logs it', async() => {
      const log = jest.fn();
      const otherSource = { type: 'rml', value: mappingFile };
      const context: Record<string, unknown[]> = {
        sources: [{ type: MATERIALIZED_RML_SOURCE_TYPE, value: mappingFile }, otherSource ],
      };

      await createMaterializedRmlSourcesHandler(repositoryDirectory, log).handleArgs({}, context);

      const [ store, source ] = context.sources;
      expect(store).toBeInstanceOf(RdfStore);
      expect((<RdfStore> store).size).toBe(2);
      // Only ordered stores have index orders
      expect((<RdfStore> store).indexOrders).not.toHaveLength(0);
      expect(source).toBe(otherSource);
      expect(log).toHaveBeenCalledWith(expect.stringMatching(/^Materialized 2 quads of \S+ in \d+ ms$/u));
    });
  });
});
