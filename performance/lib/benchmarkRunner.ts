import { fork } from 'node:child_process';
import type { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { IGhbenchEntry } from '@comunica/utils-monorepo/lib/performanceComparison';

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
 * The duration of one materialization or query, and the number of quads or solutions it produced.
 */
export interface Measurement {
  durationMs: number;
  resultCount: number;
}

/**
 * Measure one materialization or query of an instance with a repository.
 */
export type Measure = (repositoryDirectory: string, instance: BenchmarkInstance) => Promise<Measurement>;

/**
 * The parts of the engines that are measured, which any commit of the repository has.
 */
interface MaterializeRmlModule {
  RmlEngine: new() => {
    materialize: (mapping: string, options: { mappingDirectory: string }) => Promise<EventEmitter>;
  };
}
interface QuerySparqlRmlModule {
  QueryEngine: new() => {
    queryBindings: (query: string, context: { sources: { type: 'rml'; value: string }[] }) => Promise<EventEmitter>;
  };
}

/**
 * Build the engine that evaluates an instance with a repository: a materialization, or a query over the mapping.
 * @param repositoryDirectory The directory of a built checkout of this repository, at any commit.
 * @param instance The instance, whose files are absolute or relative to the working directory.
 * @return A function that starts the evaluation, and gives its quads or solutions.
 */
async function buildEvaluation(
  repositoryDirectory: string,
  instance: BenchmarkInstance,
): Promise<() => Promise<EventEmitter>> {
  // Resolved, as a relative path would be imported as a package
  const importEngine = <T>(engine: string): Promise<T> => import(resolve(repositoryDirectory, 'engines', engine));
  const mappingFile = resolve(instance.mappingFile);
  if (instance.queryFile) {
    const { QueryEngine } = await importEngine<QuerySparqlRmlModule>('query-sparql-rml');
    const query = readFileSync(instance.queryFile, 'utf8');
    const engine = new QueryEngine();
    return () => engine.queryBindings(query, { sources: [{ type: 'rml', value: mappingFile }]});
  }
  const { RmlEngine } = await importEngine<MaterializeRmlModule>('materialize-rml');
  const mapping = readFileSync(mappingFile, 'utf8');
  const engine = new RmlEngine();
  return () => engine.materialize(mapping, { mappingDirectory: pathToFileURL(`${dirname(mappingFile)}/`).href });
}

/**
 * Materialize or query an instance with the engines of a repository, measuring from the start of the evaluation,
 * after the engine is built, until its last result, which is counted.
 * @param repositoryDirectory The directory of a built checkout of this repository, at any commit.
 * @param instance The instance, whose files are absolute or relative to the working directory.
 * @return The measurement.
 */
export async function measureInstance(repositoryDirectory: string, instance: BenchmarkInstance): Promise<Measurement> {
  const evaluate = await buildEvaluation(repositoryDirectory, instance);
  const start = performance.now();
  const results = await evaluate();
  let resultCount = 0;
  await new Promise((onEnd, onError) => {
    results.on('data', () => resultCount++);
    // Kept, as a stream may emit more than one error
    results.on('error', onError);
    results.on('end', onEnd);
  });
  return { durationMs: performance.now() - start, resultCount };
}

/**
 * Measure an instance in a process of its own, in the directory of its mapping, so that no measurement affects another,
 * and sources relative to the working directory resolve against the mapping directory too.
 * @param childScript The script that measures the instance of its arguments,
 *   and sends the measurement or an error to its parent.
 * @param repositoryDirectory The directory of a built checkout of this repository.
 * @param instance The instance to measure.
 * @param timeoutMs The time after which the process is killed.
 * @return The measurement, which rejects if the process sends an error, exits without a measurement, or times out.
 */
export function forkMeasurement(
  childScript: string,
  repositoryDirectory: string,
  instance: BenchmarkInstance,
  timeoutMs: number,
): Promise<Measurement> {
  // Resolved, as the process runs in another directory
  const mappingFile = resolve(instance.mappingFile);
  const queryFile = instance.queryFile && resolve(instance.queryFile);
  return new Promise((onMeasurement, onFailure) => {
    const child = fork(
      childScript,
      [ resolve(repositoryDirectory), JSON.stringify({ ...instance, mappingFile, queryFile }) ],
      { cwd: dirname(mappingFile) },
    );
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
