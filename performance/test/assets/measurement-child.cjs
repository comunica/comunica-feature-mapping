// A stand-in for materialize-instance, which behaves as the name of its repository directory says
const { basename, dirname, isAbsolute } = require('node:path');

const [ repositoryDirectory, mappingFile ] = process.argv.slice(2);
const behavior = basename(repositoryDirectory);
if (behavior === 'measure-in-mapping-directory') {
  const message = isAbsolute(repositoryDirectory) && process.cwd() === dirname(mappingFile) ?
      { durationMs: 1, quadCount: 2 } :
      { error: `Working directory ${process.cwd()}` };
  process.send(message, () => process.disconnect());
} else if (behavior === 'measure') {
  process.send({ durationMs: 1, quadCount: 2 }, () => process.disconnect());
} else if (behavior === 'fail') {
  process.send({ error: 'Failed to materialize' }, () => process.disconnect());
} else if (behavior === 'crash') {
  process.exitCode = 3;
} else {
  setInterval(() => {}, 1_000);
}
