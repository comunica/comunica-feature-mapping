// A stand-in for measure-instance, which behaves as the name of its repository directory says
const { basename, dirname, isAbsolute } = require('node:path');

const [ repositoryDirectory, instance ] = process.argv.slice(2);
const { mappingFile, queryFile } = JSON.parse(instance);
const behavior = basename(repositoryDirectory);
if (behavior === 'measure-in-mapping-directory') {
  const absolute = [ repositoryDirectory, mappingFile, queryFile ].every(isAbsolute);
  const message = absolute && process.cwd() === dirname(mappingFile) ?
      { durationMs: 1, resultCount: 2 } :
      { error: `Working directory ${process.cwd()}, instance ${instance}` };
  process.send(message, () => process.disconnect());
} else if (behavior === 'measure') {
  process.send({ durationMs: 1, resultCount: 2 }, () => process.disconnect());
} else if (behavior === 'fail') {
  process.send({ error: 'Failed to materialize' }, () => process.disconnect());
} else if (behavior === 'crash') {
  process.exitCode = 3;
} else {
  setInterval(() => {}, 1_000);
}
