import cluster from 'node:cluster';
import { join, resolve } from 'node:path';
import type * as ActorInitQuery from '@comunica/actor-init-query';
import { createMaterializedRmlSourcesHandler } from '../lib/materializedRmlSources';

// Usage: sparql-endpoint <repository directory> <arguments of comunica-sparql-http>...
// Starts the SPARQL endpoint of @comunica/query-sparql-rml in a built checkout of this repository at any commit,
// with the Comunica packages of that checkout, so that every commit is measured alike,
// also the reference commit, whose engine has no binary for it.
// A source materialized-rml@<mapping> is an ordered store that the checkout materializes the mapping into.
const [ repositoryDirectory, ...args ] = process.argv.slice(2);
const engineDirectory = resolve(repositoryDirectory, 'engines', 'query-sparql-rml');

async function start(): Promise<void> {
  const { HttpServiceSparqlEndpoint } = <typeof ActorInitQuery> await import(
    require.resolve('@comunica/actor-init-query', { paths: [ engineDirectory ]})
  );
  await HttpServiceSparqlEndpoint.runArgsInProcess(
    args,
    process.stdout,
    process.stderr,
    `${engineDirectory}/`,
    process.env,
    join(engineDirectory, 'config', 'config-default.json'),
    code => process.exit(code),
    // Only the workers answer queries, so only they materialize
    cluster.isPrimary ?
        [] :
        [ createMaterializedRmlSourcesHandler(repositoryDirectory, message => process.stderr.write(`${message}\n`)) ],
  );
}

start().catch((error: Error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
