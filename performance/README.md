# Performance

CI measures how long `@comunica/materialize-rml` takes to materialize instances of the
[KROWN benchmark](https://github.com/kg-construct/kgc-challenge/tree/main/track_2_performance), the performance track of the KGCW Challenge,
against an earlier commit of this repository on the same runner:

* A pull request is compared with its base commit, in a comment by the `performance-comparison` of [`@comunica/utils-monorepo`](https://github.com/comunica/comunica/tree/master/packages/utils-monorepo).
* The main branch is compared with a fixed reference commit, `PERFORMANCE_REFERENCE_SHA` in [`ci.yml`](../.github/workflows/ci.yml).
  The ratios are stored in the [history](https://comunica.github.io/comunica-feature-mapping/benchmarks/) on the `gh-pages` branch,
  as they vary less between runners than durations. Changing the reference starts new series.
  A timeout counts as a duration of the timeout, so the ratio is a bound, which its range says.
  An instance without a duration, or that times out on both commits, is counted in the omitted instances, which say why.

[`generate-krown-instances`](./bin/generate-krown-instances.ts) generates the instances that [`krownInstances.ts`](./lib/krownInstances.ts) selects with the official generator.
Its source paths, which name the directory of the KROWN containers, are made relative to the mapping directory.
Renovate proposes updates of the generator's Python dependencies, and of its commit on approval in the Dependency Dashboard.

[`run-benchmarks`](./bin/run-benchmarks.ts) measures every commit with the scripts of the current one,
so their engines must have the same `RmlEngine.materialize`.

## Running locally

On Linux or macOS with `git` and `python3`, after `yarn install`, and with a built checkout of another commit in `../baseline`:

```bash
node performance/bin/generate-krown-instances.js ../krown
node performance/bin/run-benchmarks.js ../krown/instances.json 2 ../results head=. baseline=../baseline
node_modules/.bin/performance-comparison ../results/head.json ../results/baseline.json head baseline .
```
