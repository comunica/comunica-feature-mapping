# Benchmarks of RML engines

| Directory | What |
|---|---|
| `synthetic/` | 8 generated CSV and JSON workloads, 1k to 1M rows: Comunica, RocketRML, comake, FlexRML, RMLMapper |
| `krown/` | The CSV instances of the KROWN benchmark, in Docker: Comunica and Morph-KGC. See [its README](krown/README.md) |
| `report/` | Builds one page with charts from the raw results of both |

The raw results are in `synthetic/results/runs.jsonl` and `krown/results/runs_2026-12-29.jsonl`, one line per process.

## Run it

The Comunica versions are separate checkouts of this repository, built with `yarn install --frozen-lockfile`, in the
directory `CHECKOUTS` (default: `engines-under-test` next to this checkout). Their names are in `synthetic/engines.js`.
The Java reference needs `synthetic/vendor/rmlmapper-8.1.0-r380-all.jar` (Maven Central, `be.ugent.rml:rmlmapper:8.1.0`,
classifier `r380-all`) and a Java runtime.

```sh
cd synthetic
npm install
node gen.js 1000 10000 100000 1000000
node bench.js main,draft,comake 100000:3   # engines, rows:repetitions
node check.js                              # compares the outputs at 1k and 10k rows
cd ..
python3 report/build.py                    # writes report/report.html
```

`node semi-space.js <engine,...> <workload,...> <rows:repetitions,...>` compares the default young generation of V8 with a
larger one (`results/semi-space.jsonl`).

`synthetic/experiments/` measures where main spends its time compared with comake: `layers.js` adds one layer at a time,
and `sync-term-functions.patch` is a prototype (against the compiled files of c508d10) that evaluates the term functions
of a mapping without promises.

Finished runs are skipped, so an interrupted command can be run again. `run-all.sh` runs both benchmarks the way they
were run on 29 December. It also commits and pushes after each stage.
