import { fork } from 'node:child_process';
import type { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * A mapping to materialize, whose sources are relative to its directory.
 */
export interface BenchmarkInstance {
  name: string;
  mappingFile: string;
}

/**
 * The duration of one materialization, and the number of quads it generated.
 */
export interface Measurement {
  durationMs: number;
  quadCount: number;
}

/**
 * The fastest measurement of an instance, or the error of its first failed materialization.
 */
export type BenchmarkResult = { name: string } & (Measurement | { error: string });

/**
 * Measure one materialization of an instance with a repository.
 */
export type Measure = (repositoryDirectory: string, instance: BenchmarkInstance) => Promise<Measurement>;

/**
 * The part of the materialization engine that is measured, which any commit of the repository has.
 */
interface MaterializeRmlModule {
  RmlEngine: new() => {
    materialize: (mapping: string, options: { mappingDirectory: string }) => Promise<EventEmitter>;
  };
}

/**
 * Materialize a mapping with the engine of a repository, measuring from the start of the materialization
 * until its last quad, which is counted.
 * @param repositoryDirectory The directory of a built checkout of this repository, at any commit.
 * @param mappingFile The mapping, whose sources are relative to its directory.
 * @return The measurement.
 */
export async function measureMaterialization(repositoryDirectory: string, mappingFile: string): Promise<Measurement> {
  // Resolved, as a relative path would be imported as a package
  const { RmlEngine } = <MaterializeRmlModule> await import(resolve(repositoryDirectory, 'engines', 'materialize-rml'));
  const mapping = readFileSync(mappingFile, 'utf8');
  const start = performance.now();
  const quads = await new RmlEngine().materialize(mapping, {
    mappingDirectory: pathToFileURL(`${dirname(mappingFile)}/`).href,
  });
  let quadCount = 0;
  await new Promise((onEnd, onError) => {
    quads.on('data', () => quadCount++);
    // Kept, as a stream may emit more than one error
    quads.on('error', onError);
    quads.on('end', onEnd);
  });
  return { durationMs: performance.now() - start, quadCount };
}

/**
 * Measure a materialization in a process of its own, so that no measurement affects another.
 * @param childScript The script that measures the materialization of its arguments,
 *   and sends the measurement or an error to its parent.
 * @param repositoryDirectory The directory of a built checkout of this repository.
 * @param mappingFile The mapping to materialize.
 * @param timeoutMs The time after which the process is killed.
 * @return The measurement, which rejects if the process sends an error, exits without a measurement, or times out.
 */
export function forkMeasurement(
  childScript: string,
  repositoryDirectory: string,
  mappingFile: string,
  timeoutMs: number,
): Promise<Measurement> {
  return new Promise((resolve, reject) => {
    const child = fork(childScript, [ repositoryDirectory, mappingFile ]);
    const timeout = setTimeout(() => {
      reject(new Error(`Timed out after ${timeoutMs / 1_000} s`));
      child.kill('SIGKILL');
    }, timeoutMs);
    child.once('message', (message: Measurement | { error: string }) => {
      if ('error' in message) {
        reject(new Error(message.error));
      } else {
        resolve(message);
      }
    });
    // Settles nothing if the process sent a message or timed out before
    child.once('exit', (code, signal) => {
      clearTimeout(timeout);
      reject(new Error(`Exited without a measurement, with ${signal ?? `code ${code}`}`));
    });
  });
}

/**
 * Measure every instance with every repository in rounds, keeping the fastest measurement, as noise only slows down.
 * Each instance is measured with all repositories in turn, in reverse order every other round,
 * so a machine that slows down over time favors none. A failed instance is not measured again with that repository.
 * @param instances The instances to measure.
 * @param repositoryDirectories The directory of each repository, keyed by a name of choice.
 * @param rounds The number of measurements of an instance with a repository.
 * @param measure Measure one materialization.
 * @return The result of each instance, in the order of the instances, keyed by repository name.
 */
export async function runBenchmarks(
  instances: BenchmarkInstance[],
  repositoryDirectories: Record<string, string>,
  rounds: number,
  measure: Measure,
): Promise<Record<string, BenchmarkResult[]>> {
  const repositoryNames = Object.keys(repositoryDirectories);
  const resultsByRepository = new Map(repositoryNames.map(name => [ name, new Map<string, BenchmarkResult>() ]));
  for (let round = 0; round < rounds; round++) {
    const order = round % 2 === 0 ? repositoryNames : [ ...repositoryNames ].reverse();
    for (const instance of instances) {
      for (const repositoryName of order) {
        const results = resultsByRepository.get(repositoryName)!;
        const previous = results.get(instance.name);
        if (previous && 'error' in previous) {
          continue;
        }
        try {
          const measurement = await measure(repositoryDirectories[repositoryName], instance);
          if (!previous || measurement.durationMs < previous.durationMs) {
            results.set(instance.name, { name: instance.name, ...measurement });
          }
        } catch (error: unknown) {
          results.set(instance.name, { name: instance.name, error: (<Error> error).message });
        }
      }
    }
  }
  return Object.fromEntries([ ...resultsByRepository ].map(([ name, results ]) => [ name, [ ...results.values() ]]));
}
