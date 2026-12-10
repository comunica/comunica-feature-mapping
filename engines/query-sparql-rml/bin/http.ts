#!/usr/bin/env node
import { HttpServiceSparqlEndpoint } from '@comunica/actor-init-query';

HttpServiceSparqlEndpoint.runArgsInProcess(
  process.argv.slice(2),
  process.stdout,
  process.stderr,
  // eslint-disable-next-line node/no-path-concat
  `${__dirname}/../`,
  process.env,
  // eslint-disable-next-line node/no-path-concat
  `${__dirname}/../config/config-default.json`,
  code => process.exit(code),
).catch((error: Error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
