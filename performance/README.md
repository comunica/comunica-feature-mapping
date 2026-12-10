# Performance

CI measures how long `@comunica/materialize-rml` takes to materialize instances of the
[KROWN benchmark](https://github.com/kg-construct/kgc-challenge/tree/main/track_2_performance), the performance track of the KGCW Challenge,
against an earlier commit of this repository on the same machine:

* A pull request is compared with its base commit, in a comment that marks instances at least 10% slower or faster.
* The main branch is compared with a fixed reference commit, `PERFORMANCE_REFERENCE_SHA` in [`ci.yml`](../.github/workflows/ci.yml).
  The ratios are stored in the [history](https://jitsedesmet.github.io/comunica-feature-rml/benchmarks/) on the `gh-pages` branch,
  as ratios vary less between runners than durations.
  Changing the reference starts a new series in the history.

## Instances

[`generate-krown-instances`](./bin/generate-krown-instances.ts) generates the instances of `KROWN_INSTANCE_NAMES` in
[`krownInstances.ts`](./lib/krownInstances.ts) with the official generator, with two changes:

* Its Python dependencies are pinned in [`krown-requirements.txt`](./krown-requirements.txt), as it fails on pandas 3.
* The source paths of the mappings, which name the directory of the KROWN containers, are made relative to the mapping directory.

The selection has one instance of each scenario that the generator creates within minutes.
It leaves out duplicates, empty values, joins with multiple conditions and named graphs,
as the generator assigns their values one cell at a time, which takes up to hours.

## Measurements

[`run-benchmarks`](./bin/run-benchmarks.ts) materializes each instance in a process of its own,
from the start of the materialization until its last quad, which excludes loading the engine and serializing the quads.
It keeps the fastest of two rounds, which alternate which commit goes first, and fails an instance after 600 s, as KROWN does.
The commits are measured with the scripts of the current one, so their engines must have the same `RmlEngine.materialize`.

## Running locally

On Linux or macOS with `git` and `python3`, after `yarn install`, and with a built checkout of another commit in `../baseline`:

```bash
node performance/bin/generate-krown-instances.js ../krown
node performance/bin/run-benchmarks.js ../krown/instances.json 2 ../results head=. baseline=../baseline
node performance/bin/compare-benchmarks.js ../results/head.json ../results/baseline.json HEAD baseline . .
```
