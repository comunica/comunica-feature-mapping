# Performance

CI measures the engines of this repository against an earlier commit of this repository on the same runner:

* `@comunica/materialize-rml` materializes instances of the [KROWN benchmark](https://github.com/kg-construct/kgc-challenge/tree/main/track_2_performance), the performance track of the KGCW Challenge.
* `@comunica/query-sparql-rml` answers queries of [GTFS-Madrid-Bench](https://github.com/oeg-upm/gtfs-bench), a benchmark for virtual knowledge graph access, over its mapping as a virtual source.

Each commit is compared as follows:

* A pull request is compared with its base commit, in a comment by the `performance-comparison` of [`@comunica/utils-monorepo`](https://github.com/comunica/comunica/tree/master/packages/utils-monorepo).
* The main branch is compared with a fixed reference commit, `PERFORMANCE_REFERENCE_SHA` in [`ci.yml`](../.github/workflows/ci.yml).
  The ratios are stored in the [history](https://comunica.github.io/comunica-feature-mapping/benchmarks/) on the `gh-pages` branch,
  as they vary less between runners than durations. Changing the reference starts new series.
  A timeout counts as a duration of the timeout, so the ratio is a bound, which its range says.
  An instance without a duration, or that times out on both commits, is counted in the omitted instances, which say why.
  JBR reports a timeout as a failure, so a GTFS-Madrid-Bench query that times out has no duration.

[`generate-krown-instances`](./bin/generate-krown-instances.ts) generates the instances that [`krownInstances.ts`](./lib/krownInstances.ts) selects with the official generator.
Its source paths, which name the directory of the KROWN containers, are made relative to the mapping directory.
[`run-benchmarks`](./bin/run-benchmarks.ts) measures every commit with the scripts of the current one,
so their engines must have the same `RmlEngine.materialize`.

[`generate-gtfs-madrid-bench`](./bin/generate-gtfs-madrid-bench.ts) writes the queries that [`gtfsMadridBench.ts`](./lib/gtfsMadridBench.ts) selects
for the [JBR](https://github.com/rubensworks/jbr.js) experiment in [`benchmark-gtfs-madrid-bench`](./benchmark-gtfs-madrid-bench), as base Comunica measures its engines.
Their data at scale 1 is converted from the dump of the benchmark into CSV files, as its generator needs MySQL and Java,
and its mapping of CSV files is translated into RML-Core.
The experiment sends them to the SPARQL endpoint that [`sparql-endpoint`](./bin/sparql-endpoint.ts) starts for every commit, with the engine of that commit.

[`explain-gtfs-madrid-bench`](./bin/explain-gtfs-madrid-bench.ts) writes, per query, the query, its optimized plan as SPARQL, and its physical plan,
with the engine of the current commit, to [`query-plans/gtfs-madrid-bench`](./query-plans/gtfs-madrid-bench).
CI checks that they are up to date, so that a diff shows how a change affects them.
`yarn run update-query-plans` generates the data and updates them, and `yarn run explain-query-plans` updates them from the generated data.
A query that does not finish within 10 s is stopped, so its physical plan only holds the operations that started.

Renovate proposes updates of the KROWN generator's Python dependencies, and of the commits of both benchmarks on approval in the Dependency Dashboard.

## Running locally

On Linux or macOS with `git` and `python3`, after `yarn install`, and with a built checkout of another commit in `../baseline`:

```bash
node performance/bin/generate-krown-instances.js ../krown
node performance/bin/run-benchmarks.js ../krown/instances.json 2 ../results/krown head=. baseline=../baseline
node performance/bin/generate-gtfs-madrid-bench.js performance/benchmark-gtfs-madrid-bench/generated
cd performance/benchmark-gtfs-madrid-bench
yarn run jbr prepare
yarn run jbr run
```

The JBR experiment writes the results of the current commit to `combinations/combination_0/output`, and those of the baseline to `combinations/combination_1/output`.
[`ci.yml`](../.github/workflows/ci.yml) shows how they are combined with the KROWN results for `performance-comparison`.
