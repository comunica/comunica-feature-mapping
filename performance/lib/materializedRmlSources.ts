import type { ICliArgsHandler } from '@comunica/types';
import type { RdfStore } from 'rdf-stores';
import { measureMaterialization } from './benchmarkRunner';

/**
 * The type of a source on the command line of sparql-endpoint whose value is a mapping to materialize into a store.
 */
export const MATERIALIZED_RML_SOURCE_TYPE = 'materialized-rml';

/**
 * Create the store that a materialization is loaded into in bulk, which keeps its quads sorted, as merge joins need.
 * It loads rdf-stores only then, as an engine that shares packages with the scripts runs faster than other engines.
 * @return An empty ordered store.
 */
export async function createMaterializedRmlStore(): Promise<RdfStore> {
  const { RdfStore } = await import('rdf-stores');
  return RdfStore.createOrdered();
}

/**
 * Create a handler of the command line of Comunica that replaces each materialized-rml source by an ordered store,
 * which the materialization engine of a repository loads in bulk.
 * @param repositoryDirectory The directory of a built checkout of this repository.
 * @param log Logs the measurement of each materialization.
 * @return The handler.
 */
export function createMaterializedRmlSourcesHandler(
  repositoryDirectory: string,
  log: (message: string) => void,
): ICliArgsHandler {
  return {
    populateYargs: argumentsBuilder => argumentsBuilder,
    async handleArgs(_args, context) {
      context.sources = await Promise.all((<{ type?: string; value: string }[]> context.sources).map(async(source) => {
        if (source.type !== MATERIALIZED_RML_SOURCE_TYPE) {
          return source;
        }
        const store = await createMaterializedRmlStore();
        const { durationMs, quadCount } = await measureMaterialization(repositoryDirectory, source.value, store);
        log(`Materialized ${quadCount} quads of ${source.value} in ${Math.round(durationMs)} ms`);
        return store;
      }));
    },
  };
}
