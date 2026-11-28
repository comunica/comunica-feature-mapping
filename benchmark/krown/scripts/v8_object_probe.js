// Same pattern as ActorQueryOperationDistinctIdentity: a plain object used as a string set.
const identities = {};
const t0 = Date.now();
for (let i = 0; i < 12e6; i++) {
  const k = `http://ex.com/table/V_${i} http://example.com/p1 "V_1-${i}" `;
  if (!(k in identities)) identities[k] = true;
  if ((i + 1) % 1048576 === 0) console.log(i + 1, ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
console.log('done');
