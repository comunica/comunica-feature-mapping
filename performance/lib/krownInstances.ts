/**
 * The KROWN harness: the performance track of the KGCW Challenge, at the commit of its branch whose generator is used.
 * It is fetched from a fork, so that CI does not depend on the upstream repository staying available.
 */
export const KROWN_HARNESS = {
  repository: 'https://github.com/jitsedesmet/2026-kgc-challenge.git',
  branch: 'main',
  commit: 'df475f90a41c2cc3de023c0d2b7d10d4a3bbafde',
  directory: 'track_2_performance',
};

/**
 * The KROWN instances that CI measures, named by their identifier without the KROWN prefix: one per scenario,
 * except duplicates and empty values, which the generator takes most of an hour for,
 * and named graphs, which takes a minute per measurement.
 */
export const KROWN_INSTANCE_NAMES = [
  'number-of-members#10K',
  'number-of-properties#1',
  'mappings#1TM5POM',
  'joins/percentage/1-1#50',
  'joins/duplicate/1-1#50',
  'joins/relation/5-3#50',
  'joins/multiple/1-1#5JC',
];

/**
 * The suite that the names of the instances start with, as Comunica's performance-comparison groups them.
 */
export const KROWN_SUITE = 'KROWN';

/**
 * The engine name that the generator needs, which only names a directory of its output.
 */
export const KROWN_ENGINE_NAME = 'ComunicaRML';

/**
 * The prefix of the identifiers of KROWN instances.
 */
const KROWN_INSTANCE_PREFIX = 'http://example.com/new-rml-benchmark/';

/**
 * The directory of the KROWN containers that generated mappings name their sources in.
 */
const CONTAINER_SOURCE_DIRECTORY = '"/data/shared/';

/**
 * A KROWN scenario configuration, of which only the instances are used here.
 */
export interface KrownScenarioConfig {
  instances: { '@id': string; parameters: Record<string, unknown> }[];
}

/**
 * Select instances from the KROWN scenario configurations, each in a configuration of its own for the generator.
 * @param configs The scenario configurations of the harness.
 * @param names The names of the instances to select.
 * @return Each name with the configuration of its instance, in the order of the names.
 * @throws Error if an instance is in no configuration.
 */
export function selectKrownInstances(configs: KrownScenarioConfig[], names: string[]): [string, KrownScenarioConfig][] {
  return names.map((name) => {
    const id = `${KROWN_INSTANCE_PREFIX}${name}`;
    for (const config of configs) {
      const instance = config.instances.find(candidate => candidate['@id'] === id);
      if (instance) {
        const parameters = { ...instance.parameters, engine: KROWN_ENGINE_NAME };
        return [ name, { ...config, instances: [{ ...instance, parameters }]}];
      }
    }
    throw new Error(`The KROWN instance ${name} is in no scenario configuration`);
  });
}

/**
 * Make the source paths of a generated mapping, which name the directory of the KROWN containers,
 * relative to the mapping directory, which holds the sources outside of those containers.
 * @param mapping The generated mapping, in Turtle.
 * @return The mapping with relative source paths.
 */
export function relativizeSourcePaths(mapping: string): string {
  return mapping.replaceAll(CONTAINER_SOURCE_DIRECTORY, '"');
}
