// Cost of one failed evaluation (unbound variable), with the errors and evaluator depth of Comunica
const R = require('node:path').join(require('../engines').main.dir, 'node_modules/@comunica/');
const EV = require(R + 'utils-expression-evaluator');
const bindings = { get: () => undefined, ok: true }, N = 300000, term = { value: 'x' };
const T = f => { const s = process.hrtime.bigint(); return Promise.resolve(f()).then(() => Number(process.hrtime.bigint() - s) / N); };
const fail = { throw: () => { throw new EV.UnboundVariableError('?a0', bindings); }, error: () => new EV.UnboundVariableError('?a0', bindings), shared: (e => () => e)({ isError: true, name: 'unbound' }) };
// evaluate -> evaluatorExpressionEvaluation -> evalFunction -> apply -> concatenate, as in main
const asyncChain = leaf => { const c = async() => leaf(), a = async() => await c(), f = async() => a(), e = async() => f(), v = async() => { const r = await e(); return r; }; return async() => { try { return await v(); } catch (x) { if (!EV.isExpressionError(x)) throw x; } }; };
const syncChain = leaf => { const c = () => leaf(), a = () => c(), f = () => a(), e = () => f(), v = () => e(); return () => { try { return v(); } catch (x) { if (!EV.isExpressionError(x)) throw x; } }; };
(async () => { for (let round = 0; round < 3; round++) { const out = {}; for (const [ n, leaf ] of Object.entries({ success: () => term, throw: fail.throw, 'return new Error': fail.error, 'return plain value': fail.shared })) {
  const a = asyncChain(leaf), s = syncChain(leaf);
  out[n] = { 'async (ns)': Math.round(await T(async() => { for (let i = 0; i < N; i++) await a(); })), 'sync (ns)': Math.round(await T(() => { for (let i = 0; i < N; i++) s(); })) };
} if (round) console.table(out); } })();
