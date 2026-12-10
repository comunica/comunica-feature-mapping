# Performance

CI measures the engines of this repository against an earlier commit of this repository on the same runner:

* `@comunica/materialize-rml` materializes instances of the [KROWN benchmark](https://github.com/kg-construct/kgc-challenge/tree/main/track_2_performance), the performance track of the KGCW Challenge.
* `@comunica/query-sparql-rml` answers queries of [GTFS-Madrid-Bench](https://github.com/oeg-upm/gtfs-bench), a benchmark for virtual knowledge graph access, over its mapping as a virtual source.

Each commit is compared as follows:

* A pull request is compared with its base commit, in a comment by the `performance-comparison` of [`@comunica/utils-monorepo`](https://github.com/comunica/comunica/tree/master/packages/utils-monorepo).
* The main branch is compared with a fixed reference commit, `PERFORMANCE_REFERENCE_SHA` in [`ci.yml`](../.github/workflows/ci.yml).
  The ratios of the instances that succeed on the reference are stored in the [history](https://jitsedesmet.github.io/comunica-feature-rml/benchmarks/) on the `gh-pages` branch,
  as they vary less between runners than durations. Changing the reference starts new series.

[`generate-krown-instances`](./bin/generate-krown-instances.ts) generates the instances that [`krownInstances.ts`](./lib/krownInstances.ts) selects with the official generator.
Its source paths, which name the directory of the KROWN containers, are made relative to the mapping directory.

[`generate-gtfs-madrid-bench-instances`](./bin/generate-gtfs-madrid-bench-instances.ts) writes the queries that [`gtfsMadridBench.ts`](./lib/gtfsMadridBench.ts) selects,
over the data at scale 1 as CSV files, converted from the dump of the benchmark, as its generator needs MySQL and Java.
Its mapping of CSV files is translated into RML-Core.

Renovate proposes updates of the KROWN generator's Python dependencies, and of the commits of both benchmarks on approval in the Dependency Dashboard.

[`run-benchmarks`](./bin/run-benchmarks.ts) measures every commit with the scripts of the current one,
so their engines must have the same `RmlEngine.materialize` and `QueryEngine.queryBindings`.

## Running locally

On Linux or macOS with `git` and `python3`, after `yarn install`, and with a built checkout of another commit in `../baseline`:

```bash
node performance/bin/generate-krown-instances.js ../krown
node performance/bin/generate-gtfs-madrid-bench-instances.js ../gtfs-madrid-bench
node performance/bin/run-benchmarks.js --instances ../krown/instances.json --instances ../gtfs-madrid-bench/instances.json \
  --rounds 2 --results ../results head=. baseline=../baseline
node_modules/.bin/performance-comparison ../results/head.json ../results/baseline.json head baseline .
```
