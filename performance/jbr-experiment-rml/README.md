# jbr experiment RML

This internal package contains [jbr](https://github.com/rubensworks/jbr.js) experiment types
that measure the materialization of RML mappings with Comunica Materialize RML:

- `ExperimentRmlSynthetic`: mappings with 1, 5 and 20 predicate-object maps and with a join,
  over generated tables of people and cities in CSV and JSON. Used by `performance/benchmark-synthetic`.

Each run materializes one mapping in a fresh Node.js process (`lib/materialize.ts`),
and records its wall-clock time, peak resident set size, and number of quads.

It also contains the scripts that the CI uses to report the results:

- `bin/compare.js <head results dir> <base results dir> <head sha> <base sha> <run URL> <history URL>`
  renders a pull request comment that compares the results of a pull request with those of its base.
- `bin/track.js <results dir>` converts results into the input of
  [github-action-benchmark](https://github.com/benchmark-action/github-action-benchmark).
