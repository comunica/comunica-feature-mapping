import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Experiment, ICleanTargets, IRunTaskContext, ITaskContext } from 'jbr';
import type { IMaterializationReport } from './materialize';

/**
 * A mapping that an experiment materializes.
 */
export interface IRmlInstance {
  // The name of the instance, unique within its experiment.
  name: string;
  // The path of the mapping file.
  mappingPath: string;
  // The number of distinct quads that the mapping generates.
  expectedQuads: number;
}

/**
 * One materialization of a mapping, in a fresh process.
 */
export interface IRmlRun {
  status: 'ok' | 'timeout' | 'error' | 'wrong-count';
  // The time from starting the process until it exits.
  wallMs?: number;
  // The time from loading the engine until all quads are written.
  mappingMs?: number;
  // The peak resident set size of the process.
  maxRssMb?: number;
  quads?: number;
  error?: string;
}

/**
 * The runs of one mapping.
 */
export interface IRmlInstanceResult {
  name: string;
  expectedQuads: number;
  runs: IRmlRun[];
}

/**
 * The results of an experiment, as written to `results.json` in its output directory.
 */
export interface IRmlResults {
  experiment: string;
  instances: IRmlInstanceResult[];
}

/**
 * An experiment that materializes RML mappings with Comunica, each run in a fresh Node.js process.
 * Runs that fail or generate the wrong number of quads make the experiment fail, after all results are written.
 */
export abstract class ExperimentRml implements Experiment {
  /**
   * @param experimentName The name of the experiment in its results, such as `synthetic`.
   * @param enginePath The path of the materialize-rml engine package, relative to the directory of the experiment.
   * @param runs The number of measured runs per mapping.
   * @param warmupRuns The number of runs per mapping before the measured ones, to fill the file system cache.
   * @param timeoutSeconds The time after which a run is stopped. The remaining runs of its mapping are skipped.
   * @param maxMemoryMb The maximum heap size of a run.
   */
  public constructor(
    public readonly experimentName: string,
    public readonly enginePath: string,
    public readonly runs: number,
    public readonly warmupRuns: number,
    public readonly timeoutSeconds: number,
    public readonly maxMemoryMb: number,
  ) {}

  public abstract prepare(context: ITaskContext, forceOverwriteGenerated: boolean): Promise<void>;

  /**
   * Determine the mappings to materialize, which `prepare` has generated.
   * @param context The task context.
   */
  public abstract getInstances(context: ITaskContext): Promise<IRmlInstance[]>;

  public async run(context: IRunTaskContext): Promise<void> {
    let instances = await this.getInstances(context);
    if (context.filter) {
      const filter = new RegExp(context.filter, 'u');
      instances = instances.filter(instance => filter.test(instance.name));
    }
    await mkdir(context.experimentPaths.output, { recursive: true });
    const results: IRmlResults = { experiment: this.experimentName, instances: []};
    const resultsPath = join(context.experimentPaths.output, 'results.json');
    for (const instance of instances) {
      const result: IRmlInstanceResult = { name: instance.name, expectedQuads: instance.expectedQuads, runs: []};
      results.instances.push(result);
      for (let index = 0; index < this.warmupRuns + this.runs; index++) {
        const warmup = index < this.warmupRuns;
        const run = await this.materialize(context, instance);
        context.logger.info(`${instance.name}, ${warmup ? 'warmup run' : 'run'} ${
          warmup ? index + 1 : index - this.warmupRuns + 1}: ${run.status}${
          run.wallMs === undefined ? '' : ` in ${Math.round(run.wallMs)} ms`}${run.error ? ` (${run.error})` : ''}`);
        if (!warmup || run.status !== 'ok') {
          result.runs.push(run);
        }
        if (run.status !== 'ok') {
          break;
        }
      }
      // Written after each mapping, so an interrupted experiment keeps the results so far.
      await writeFile(resultsPath, `${JSON.stringify(results, null, 2)}\n`);
    }
    const failures = results.instances.flatMap(instance => instance.runs
      .filter(run => run.status === 'error' || run.status === 'wrong-count')
      .map(run => `${instance.name}: ${run.status === 'error' ?
        run.error :
        `${run.quads} quads instead of ${instance.expectedQuads}`}`));
    if (failures.length > 0) {
      throw new Error(`Some mappings did not materialize correctly:\n${failures.join('\n')}`);
    }
  }

  /**
   * Materialize a mapping in a fresh process and measure it.
   * @param context The task context.
   * @param instance The mapping.
   */
  public async materialize(context: ITaskContext, instance: IRmlInstance): Promise<IRmlRun> {
    const child = spawn(process.execPath, [
      `--max-old-space-size=${this.maxMemoryMb}`,
      join(__dirname, 'materialize.js'),
      resolve(context.cwd, this.enginePath),
      instance.mappingPath,
    ], { stdio: [ 'ignore', 'pipe', 'pipe' ]});
    const start = performance.now();
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      stderr += chunk;
    });
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, this.timeoutSeconds * 1_000);
    const exitCode = await new Promise<number | null>((resolve, reject) => {
      child.on('error', reject);
      child.on('close', resolve);
    }).finally(() => clearTimeout(timeout));
    const wallMs = performance.now() - start;
    if (timedOut) {
      return { status: 'timeout' };
    }
    if (exitCode !== 0) {
      return { status: 'error', error: stderr.trim().split('\n').slice(-3).join(' ') || `exit code ${exitCode}` };
    }
    const report: IMaterializationReport = JSON.parse(stdout);
    return {
      status: report.quads === instance.expectedQuads ? 'ok' : 'wrong-count',
      wallMs,
      mappingMs: report.mappingMs,
      maxRssMb: report.maxRssMb,
      quads: report.quads,
    };
  }

  public async clean(_context: ITaskContext, _cleanTargets: ICleanTargets): Promise<void> {
    // Nothing to clean
  }
}
