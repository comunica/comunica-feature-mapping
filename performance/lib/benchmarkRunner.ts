import { fork } from 'node:child_process';
import type { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { IGhbenchEntry } from '@comunica/utils-monorepo/lib/performanceComparison';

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
 * Materialize a mapping with the engine of a repository, measuring from the start of the materialization,
 * after the engine is built, until its last quad, which is counted.
 * @param repositoryDirectory The directory of a built checkout of this repository, at any commit.
 * @param mappingFile The mapping, whose sources are relative to its directory.
 * @return The measurement.
 */
export async function measureMaterialization(repositoryDirectory: string, mappingFile: string): Promise<Measurement> {
  // Resolved, as a relative path would be imported as a package
  const { RmlEngine } = <MaterializeRmlModule> await import(resolve(repositoryDirectory, 'engines', 'materialize-rml'));
  const mapping = readFileSync(mappingFile, 'utf8');
  const engine = new RmlEngine();
  const start = performance.now();
  const quads = await engine.materialize(mapping, {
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
  // Resolved, as the process runs in the directory of the mapping, so that sources relative to the working directory
  // resolve against it too
  const mappingPath = resolve(mappingFile);
  return new Promise((onMeasurement, onFailure) => {
    const child = fork(childScript, [ resolve(repositoryDirectory), mappingPath ], { cwd: dirname(mappingPath) });
    const timeout = setTimeout(() => {
      onFailure(new Error(`Timed out after ${timeoutMs / 1_000} s`));
      child.kill('SIGKILL');
    }, timeoutMs);
    // Settles nothing if the process sent a message or timed out before
    const fail = (error: Error): void => {
      clearTimeout(timeout);
      onFailure(error);
    };
    child.once('message', (message: Measurement | { error: string }) => {
      if ('error' in message) {
        onFailure(new Error(message.error));
      } else {
        onMeasurement(message);
      }
    });
    child.once('error', fail);
    // Emitted after the messages of the process, unlike exit
    child.once('close', (code, signal) => fail(new Error(`Exited without a measurement, with ${signal ?? `code ${code}`}`)));
  });
}

/**
 * The fastest measurement of an instance with a repository, and whether each of its rounds failed.
 */
interface InstanceRuns {
  fastest: number | null;
  failures: boolean[];
}

/**
 * Measure every instance with every repository in rounds, alternating which repository goes first,
 * and keep the fastest measurement, as noise only slows down.
 * @param instances The instances to measure.
 * @param repositoryDirectories The directory of each repository, keyed by a name of choice.
 * @param rounds The number of measurements of an instance with a repository, which stop at its first failure.
 * @param measure Measure one materialization.
 * @return The entries of each repository, keyed by its name, with the failure of each round,
 *   as Comunica's performance-comparison reads them.
 */
export async function runBenchmarks(
  instances: BenchmarkInstance[],
  repositoryDirectories: Record<string, string>,
  rounds: number,
  measure: Measure,
): Promise<Record<string, IGhbenchEntry[]>> {
  const repositoryNames = Object.keys(repositoryDirectories);
  const runsByRepository = new Map(repositoryNames.map(name => [
    name,
    new Map(instances.map(instance => [ instance.name, <InstanceRuns> { fastest: null, failures: []} ])),
  ]));
  for (let round = 0; round < rounds; round++) {
    for (const instance of instances) {
      for (const repositoryName of round % 2 === 0 ? repositoryNames : repositoryNames.toReversed()) {
        const runs = runsByRepository.get(repositoryName)!.get(instance.name)!;
        if (runs.failures.includes(true)) {
          continue;
        }
        try {
          const { durationMs } = await measure(repositoryDirectories[repositoryName], instance);
          runs.fastest = Math.min(durationMs, runs.fastest ?? Number.POSITIVE_INFINITY);
          runs.failures.push(false);
        } catch {
          runs.failures.push(true);
        }
      }
    }
  }
  return Object.fromEntries([ ...runsByRepository ].map(([ name, runsByInstance ]) => [
    name,
    [ ...runsByInstance ].map(([ instanceName, { fastest, failures }]) =>
      ({ name: instanceName, unit: 'ms', value: fastest, extra: `Error: [${failures.join(',')}]` })),
  ]));
}
