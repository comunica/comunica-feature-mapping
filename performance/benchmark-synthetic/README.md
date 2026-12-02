# Benchmark Synthetic

This internal package benchmarks Comunica Materialize RML on generated tables of people and cities,
in CSV and in JSON, with four mappings:

| Mapping | Triples maps | Quads per person |
|---|---|---|
| 1 POM | a subject template, a class, and `age` as `xsd:integer` | 2 |
| 5 POMs | + an IRI template, a language-tagged `name`, and two plain literals | 6 |
| 20 POMs | + 15 plain literals | 21 |
| join | a person with `name` and a join to a city map on `city_id = id` | 3, plus 2 per city (one city per 10 people) |

Every run materializes one mapping in a fresh Node.js process, serializes its quads as N-Quads,
and checks their number. A run that fails or generates the wrong number of quads fails the benchmark.

Run `yarn run performance` from within this package to run all combinations:

| Combination | Rows | Runs | Warmup runs |
|---|---|---|---|
| 0 | 100,000 | 1 | 0 |
| 1 | 1,000 | 5 | 1 |
| 2 | 10,000 | 5 | 1 |
| 3 | 100,000 | 3 | 1 |
| 4 | 1,000,000 | 1 | 0 |

`yarn run performance:ci` runs combination 0 only, which is what the CI runs as well.
The results are written to `combinations/combination_<id>/output/results.json`.

On pull requests, the CI runs combination 0 twice for the pull request and twice for its base, alternately,
and comments the comparison on the pull request.
On the main branch, it charts the results over the commits on GitHub Pages.

After changing `jbr-experiment.json.template` or `jbr-combinations.json`, run `yarn run jbr generate-combinations`.
