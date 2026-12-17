# Performance

CI measures the engines of this repository against an earlier commit of this repository on the same runner:

* `@comunica/materialize-rml` materializes instances of the [KROWN benchmark](https://github.com/kg-construct/kgc-challenge/tree/main/track_2_performance), the performance track of the KGCW Challenge.
* `@comunica/query-sparql-rml` answers queries of [GTFS-Madrid-Bench](https://github.com/oeg-upm/gtfs-bench), a benchmark for virtual knowledge graph access, over its mapping as a virtual source,
  of CSV files, and some of them over its mapping of JSON files, in the suite `GTFS-Madrid-Bench JSON`.

Each commit is compared as follows:

* A pull request is compared with its base commit, in a comment by the `performance-comparison` of [`@comunica/utils-monorepo`](https://github.com/comunica/comunica/tree/master/packages/utils-monorepo).
* The main branch compares each instance with its reference commit, under which [`references.json`](./references.json) lists it,
  and the instances of a reference are measured together, with one build of it.
  The ratios are stored in the [history](https://comunica.github.io/comunica-feature-mapping/benchmarks/) on the `gh-pages` branch,
  as they vary less between runners than durations. Changing the reference of an instance starts a new series of it only.
  Its page shows one chart per instance, with a segment per reference;
  github-action-benchmark only writes a default page when there is none.
  An instance that a pull request adds takes the base commit of the pull request as its reference,
  or a later commit if that one cannot answer it, as a ratio to a timeout only bounds the duration.
  A timeout counts as a duration of the timeout, so the ratio is a bound, which its range says.
  An instance without a duration, or that times out on both commits, is counted in the omitted instances of its reference, which say why.
  The SPARQL benchmark runner stops a GTFS-Madrid-Bench query after 60 s, before the endpoint would after 70 s,
  as only its error says that the query timed out.
  psbr omits the queries that failed every time, so [`add-timed-out-queries`](./bin/add-timed-out-queries.ts) adds those whose executions all timed out.

[`generate-krown-instances`](./bin/generate-krown-instances.ts) generates the instances that [`krownInstances.ts`](./lib/krownInstances.ts) selects with the official generator.
Its source paths, which name the directory of the KROWN containers, are made relative to the mapping directory,
and its blank nodes, which the generator orders at random, are canonicalized, so that each generation is the same.
[`run-benchmarks`](./bin/run-benchmarks.ts) measures every commit with the scripts of the current one,
so their engines must have the same `RmlEngine.materialize`.

[`generate-gtfs-madrid-bench`](./bin/generate-gtfs-madrid-bench.ts) writes the queries that [`gtfsMadridBench.ts`](./lib/gtfsMadridBench.ts) selects
for the [JBR](https://github.com/rubensworks/jbr.js) experiment in [`benchmark-gtfs-madrid-bench`](./benchmark-gtfs-madrid-bench), as base Comunica measures its engines.
Their data at scale 1 is converted from the dump of the benchmark into a directory per format, as its generator needs MySQL and Java,
and the mapping of each format is translated into RML-Core, with the fields that the mapping of JSON files references as RFC 9535 JSONPath.
The JSON files type each value by its column, as `gtfsMadridBench.ts` lists them, rather than as the benchmark's `csvjson` guesses them,
so that numbers and booleans give literals of their natural datatypes, and identifiers that look like numbers stay strings.
The experiment sends them to the SPARQL endpoint that [`sparql-endpoint`](./bin/sparql-endpoint.ts) starts for every commit, with the engine of that commit.

[`explain-gtfs-madrid-bench`](./bin/explain-gtfs-madrid-bench.ts) writes, per format and query, the query, its optimized plan as SPARQL, and its physical plan,
with the engine of the current commit, to [`query-plans/gtfs-madrid-bench`](./query-plans/gtfs-madrid-bench)`/<format>`.
A query that does not finish within 10 s is stopped, so its physical plan only holds the operations that started.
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
yarn run jbr prepare
yarn run jbr run
```

The JBR experiment writes the results of the current commit on CSV and JSON files to `combinations/combination_0/output` and `combinations/combination_1/output`,
and those of the baseline to `combinations/combination_2/output` and `combinations/combination_3/output`, as JBR orders the combinations by the names of their factors.
[`ci.yml`](../.github/workflows/ci.yml) shows how they are combined with the KROWN results for `performance-comparison`.
