# Performance

CI measures the engines of this repository against an earlier commit of this repository on the same runner:

* `@comunica/materialize-rml` materializes instances of the [KROWN benchmark](https://github.com/kg-construct/kgc-challenge/tree/main/track_2_performance), the performance track of the KGCW Challenge.
* `@comunica/query-sparql-rml` answers queries of [GTFS-Madrid-Bench](https://github.com/oeg-upm/gtfs-bench), a benchmark for virtual knowledge graph access, over its mapping of CSV files as a virtual source,
  and some of them over its mapping of JSON files, in the suite `GTFS-Madrid-Bench JSON`.

Each commit is compared as follows:

* A pull request is compared with its base commit, in a comment by the `performance-comparison` of [`@comunica/utils-monorepo`](https://github.com/comunica/comunica/tree/master/packages/utils-monorepo).
* The main branch compares each instance with its reference commit, under which [`references.json`](./references.json) lists it,
  and the instances of a reference are measured together, with one build of it.
  The ratios are stored in the [history](https://comunica.github.io/comunica-feature-mapping/benchmarks/) on the `gh-pages` branch,
  as they vary less between runners than durations. Changing the reference of an instance starts a new series of it only.
  Its page, [`history/index.html`](./history/index.html), shows one chart per instance, with a segment per reference;
  CI publishes it there, as github-action-benchmark only writes a default page when there is none.
  An instance that a pull request adds takes the base commit of the pull request as its reference,
  or a later commit if that one cannot answer it, as a ratio to a timeout only bounds the duration.
  A timeout counts as a duration of the timeout, so the ratio is a bound, which its range says.
  An instance without a duration, or that times out on both commits, is counted in the omitted instances of its reference, which say why.
  The SPARQL benchmark runner stops a GTFS-Madrid-Bench query after 60 s, before the endpoint would after 70 s,
  as only its error says that the query timed out.
  It answers each query once before measuring, so that the first query of a run is not measured on a cold endpoint.
  psbr omits the queries that failed every time, so [`add-timed-out-queries`](./bin/add-timed-out-queries.ts) adds those whose executions all timed out.

CI also compares each GTFS-Madrid-Bench query on its virtual source with the same query on an ordered store of [`rdf-stores`](https://github.com/rubensworks/rdf-stores)
that `@comunica/materialize-rml` of the current commit loads in bulk, by two ratios: one without the time of the materialization, and one with it.
A pull request shows them in a table under the comparison, and the main branch stores them in a set of the history of their own, without alerts,
which its page charts per ratio with a line per query.
[`run-benchmarks`](./bin/run-benchmarks.ts) measures the materialization of each format into the store,
which the engine leaves to deduplicate the quads, as a store does,
and the endpoint answers the queries on it for a source `materialized-rml@<mapping>`, unless that materialization failed or timed out.
Only the CSV files are compared, as the self-join of the shapes keeps the materialization of the JSON files over the timeout.

[`generate-krown-instances`](./bin/generate-krown-instances.ts) generates the instances that [`krownInstances.ts`](./lib/krownInstances.ts) selects with the official generator.
Its source paths, which name the directory of the KROWN containers, are made relative to the mapping directory,
and its blank nodes, which the generator orders at random, are canonicalized, so that each generation is the same.
[`run-benchmarks`](./bin/run-benchmarks.ts) measures every commit with the scripts of the current one,
so their engines must have the same `RmlEngine.materialize`.
The scripts load `rdf-stores` only to create a store, as an engine that shares packages with them runs faster than other engines.

[`generate-gtfs-madrid-bench`](./bin/generate-gtfs-madrid-bench.ts) writes the queries that [`gtfsMadridBench.ts`](./lib/gtfsMadridBench.ts) selects
for the [JBR](https://github.com/rubensworks/jbr.js) experiment in [`benchmark-gtfs-madrid-bench`](./benchmark-gtfs-madrid-bench), as base Comunica measures its engines.
Their data at scale 1 is converted from the dump of the benchmark into a directory per format, as its generator needs MySQL and Java,
and the mapping of each format is translated into RML-Core.
The JSON files type their values by column, rather than as the benchmark's `csvjson` guesses them.
The experiment sends them to the SPARQL endpoint that [`sparql-endpoint`](./bin/sparql-endpoint.ts) starts for every commit, with the engine of that commit.

[`explain-gtfs-madrid-bench`](./bin/explain-gtfs-madrid-bench.ts) writes, per format and query, the query, its optimized plan as SPARQL, and its physical plan,
with the engine of the current commit, to [`query-plans/gtfs-madrid-bench`](./query-plans/gtfs-madrid-bench)`/<format>`.
A query that does not finish within 60 s, the timeout of the benchmark, is stopped, so its physical plan only holds the operations that started.
[`explain-krown-instances`](./bin/explain-krown-instances.ts) writes, per KROWN instance, its mapping and the optimized CONSTRUCT queries that materialize it
to [`query-plans/krown`](./query-plans/krown).
CI checks that the plans are up to date, so that a diff shows how a change affects them.
`yarn run update-query-plans` generates the GTFS-Madrid-Bench data, and the KROWN instances in `performance/krown-instances` if missing, as they take long,
and updates the plans; `yarn run explain-query-plans` updates them from the generated data.

Renovate proposes updates of the KROWN generator's Python dependencies, and of the commits of both benchmarks on approval in the Dependency Dashboard.

## Running locally

On Linux or macOS with `git` and `python3`, after `yarn install`, and with a built checkout of another commit in `../baseline`:

```bash
node performance/bin/generate-krown-instances.js performance/krown-instances
node performance/bin/run-benchmarks.js performance/krown-instances/instances.json 2 ../results/krown head=. baseline=../baseline
node performance/bin/generate-gtfs-madrid-bench.js performance/benchmark-gtfs-madrid-bench/generated
cd performance/benchmark-gtfs-madrid-bench
yarn run jbr generate-combinations
yarn run jbr prepare
yarn run jbr run
```

The JBR experiment writes the results of each commit and format to the output directory of its combination in `combinations`.
[`ci.yml`](../.github/workflows/ci.yml) shows how they are combined with the KROWN results for `performance-comparison`.
