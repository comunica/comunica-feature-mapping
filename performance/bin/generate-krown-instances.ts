import type { ExecFileSyncOptions } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { BenchmarkInstance } from '../lib/benchmarkRunner';
import type { KrownScenarioConfig } from '../lib/krownInstances';
import {
  canonicalizeMapping,
  KROWN_HARNESS,
  KROWN_INSTANCE_NAMES,
  KROWN_SUITE,
  relativizeSourcePaths,
  selectKrownInstances,
} from '../lib/krownInstances';

// Usage: generate-krown-instances <output directory, which must not exist>
// Generates the KROWN instances that CI measures with the official generator, which needs git and python3,
// and lists them in <output directory>/instances.json.
const outputDirectory = resolve(process.argv[2]);
const repositoryDirectory = join(outputDirectory, 'harness');
const harnessDirectory = join(repositoryDirectory, KROWN_HARNESS.directory);
const python = join(outputDirectory, 'venv', 'bin', 'python');

function run(command: string, args: string[], options: ExecFileSyncOptions = {}): void {
  execFileSync(command, args, { stdio: 'inherit', ...options });
}

mkdirSync(outputDirectory);
// Fetches the files of the harness directory at the commit only
run('git', [ 'clone', '--filter=blob:none', '--no-checkout', KROWN_HARNESS.repository, repositoryDirectory ]);
run('git', [ '-C', repositoryDirectory, 'sparse-checkout', 'set', KROWN_HARNESS.directory ]);
run('git', [ '-C', repositoryDirectory, 'checkout', '--quiet', KROWN_HARNESS.commit ]);
run('python3', [ '-m', 'venv', join(outputDirectory, 'venv') ]);
run(python, [ '-m', 'pip', 'install', '--quiet', '--requirement', join(__dirname, '..', 'krown-requirements.txt') ]);

async function generate(): Promise<void> {
  const configsDirectory = join(harnessDirectory, 'resources', 'scenarios-config');
  const configs = readdirSync(configsDirectory)
    .map(file => <KrownScenarioConfig> JSON.parse(readFileSync(join(configsDirectory, file), 'utf8')));
  const instances: BenchmarkInstance[] = [];
  for (const [ name, config ] of selectKrownInstances(configs, KROWN_INSTANCE_NAMES)) {
    const instanceDirectory = join(outputDirectory, 'instances', encodeURIComponent(name));
    const configFile = join(instanceDirectory, 'scenario.json');
    mkdirSync(instanceDirectory, { recursive: true });
    writeFileSync(configFile, JSON.stringify(config));
    // The join generators iterate over sets of strings, whose order depends on the hash seed
    run(python, [ 'exgentool', 'generate', `--root=${instanceDirectory}`, `--scenario=${configFile}` ], {
      cwd: harnessDirectory,
      env: { ...process.env, PYTHONHASHSEED: '0' },
    });
    const mappingFile = join(instanceDirectory, (<string[]> readdirSync(instanceDirectory, { recursive: true }))
      .find(file => file.endsWith('mapping.rml.ttl'))!);
    writeFileSync(mappingFile, await canonicalizeMapping(relativizeSourcePaths(readFileSync(mappingFile, 'utf8'))));
    instances.push({ name: `${KROWN_SUITE} - ${name}`, mappingFile });
  }
  writeFileSync(join(outputDirectory, 'instances.json'), JSON.stringify(instances, null, 2));
}

generate().catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
