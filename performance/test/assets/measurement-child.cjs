// A stand-in for materialize-instance, which behaves as its first argument says
const [ behavior ] = process.argv.slice(2);
if (behavior === 'measure') {
  process.send({ durationMs: 1, quadCount: 2 }, () => process.disconnect());
} else if (behavior === 'fail') {
  process.send({ error: 'Failed to materialize' }, () => process.disconnect());
} else if (behavior === 'crash') {
  process.exitCode = 3;
} else {
  setInterval(() => {}, 1_000);
}
