import type { IExperimentPaths } from 'jbr';
import { ExperimentHandler } from 'jbr';
import { ExperimentRmlSynthetic } from './ExperimentRmlSynthetic';

/**
 * An experiment handler for the synthetic RML workloads.
 */
export class ExperimentHandlerRmlSynthetic extends ExperimentHandler<ExperimentRmlSynthetic> {
  public constructor() {
    super('rml-synthetic', ExperimentRmlSynthetic.name);
  }

  public getDefaultParams(_experimentPaths: IExperimentPaths): Record<string, any> {
    return {
      rows: 10_000,
      seed: 1,
      enginePath: '../../engines/materialize-rml',
      runs: 3,
      warmupRuns: 1,
      timeoutSeconds: 300,
      maxMemoryMb: 8_192,
    };
  }

  public getHookNames(): string[] {
    return [];
  }

  public async init(_experimentPaths: IExperimentPaths, _experiment: ExperimentRmlSynthetic): Promise<void> {
    // Nothing to initialize
  }
}
