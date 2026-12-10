import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A mapping to materialize, or to query as a virtual source if the instance has a SPARQL query.
 * The sources of the mapping are relative to its directory.
 */
export interface BenchmarkInstance {
  name: string;
  mappingFile: string;
  queryFile?: string;
}

/**
 * Name an instance after its suite, as Comunica's performance-comparison groups instances by suite.
 * @param suite The benchmark suite.
 * @param name The name of the instance within its suite.
 * @return The name of the instance.
 */
export function toInstanceName(suite: string, name: string): string {
  return `${suite} - ${name}`;
}

/**
 * Write the instances that a generator generated to `instances.json` in its output directory.
 * @param outputDirectory The output directory of the generator.
 * @param instances The generated instances.
 */
export function writeInstances(outputDirectory: string, instances: BenchmarkInstance[]): void {
  writeFileSync(join(outputDirectory, 'instances.json'), JSON.stringify(instances, null, 2));
}

/**
 * Make the source paths of a mapping relative, which name the directory that its sources had in a container.
 * @param mapping The mapping, in Turtle.
 * @param containerDirectory The absolute directory of the sources in the container, without trailing slash.
 * @return The mapping with source paths relative to the directory that holds the sources outside of the container.
 */
export function relativizeSourcePaths(mapping: string, containerDirectory: string): string {
  return mapping.replaceAll(`"${containerDirectory}/`, '"');
}
