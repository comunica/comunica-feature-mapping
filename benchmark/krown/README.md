# KROWN benchmark: Comunica materialize-rml against Morph-KGC

The CSV instances of the performance track of the [KGCW Challenge 2026](https://github.com/kg-construct/kgc-challenge/tree/main/track_2_performance) (the KROWN benchmark in the new RML vocabulary), run through its official harness for three engines:

| Engine | What |
|---|---|
| `ComunicaRML` | This repository at commit 7082dbf, Node.js 22.23.5, `--max-old-space-size=10000`, one thread. |
| `MorphKGCLatest` | Morph-KGC 2.10.0 with default settings: 8 worker processes on this machine. |
| `MorphKGCLatest1P` | Morph-KGC 2.10.0 with `number_of_processes = 1`. |
| `ComunicaRMLPaired` | `ComunicaRML` re-run right before each `MorphKGCLatest1P` run, for back-to-back single-core ratios. |

Machine: 4 vCPU Intel Xeon VM, 15 GiB RAM, no swap, Docker Engine 29.9.3.

## Results

65 case directories (66 instances; two share parameters). Timeout 600 s. 3 repetitions up to 100K rows, 1 at 1M rows.

| | Ok | Timeout | Failed | Skipped after a timeout |
|---|---|---|---|---|
| `ComunicaRML` | 43 | 4 | 0 | 18 |
| `MorphKGCLatest` (8 processes) | 61 | 1 (out of memory at 50M quads) | 3 | 0 |
| `MorphKGCLatest1P` | 62 | 0 | 3 | 0 |

- **Comunica stops at 2^23 = 8,388,608 distinct quads.** All 4 timeouts had written exactly that many lines. The distinct actor keeps every quad string as a key of a plain object; `scripts/v8_object_probe.js` reproduces the stall at 2^23 keys (`results/v8_object_probe.log`). See issue #2.
- **Single core:** Comunica takes a median 2.12× as long as `MorphKGCLatest1P` (0.69–3.30×, 41 back-to-back pairs where both take under 60 s): 1.03–1.11× without joins, 1.44× with many triples maps, 1.96–2.55× with joins.
- **Against 8 processes:** a median 2.28× as long (0.70–5.22×, 43 instances).
- **Correctness:** on all 43 instances with outputs of both Comunica and Morph-KGC the outputs are the same set of triples, and every successful run has the expected number of distinct triples.
- The 3 failures are named-graph mappings that reference columns p21–p30, which the generated data does not have; failing is correct.

Per engine and case: `results/summary.csv`.

## Deviations from the official procedure

1. Two executor classes are added to the harness: `executors/comunicarml.py` and `executors/morphkgclatest.py`, with images built from `images/`.
2. Inside each container the engine runs under `images/common/measure.py`, which enforces the timeout and records wall time, peak RSS and PSS of the process tree, and CPU time.
3. `scripts/driver.py` replaces `exectool run`. It calls the same `Executor.run()`, keeps a resumable ledger, skips larger instances of a family after a timeout, checks the outputs, and waits 5 s between runs instead of 15 s.
4. 3 or 1 repetitions instead of 5.
5. Data is generated with the official generator through `scripts/fastgen.py`, which vectorises six per-cell loops. `scripts/verify_fastgen.py` checks that the output is byte-identical.
6. Morph-KGC 2.10.0 does not resolve `rml:RelativePathSource`, so `scripts/convert_for_morphkgc.py` gives its copy of each mapping the same path as a literal `rml:source`.

Not run: the 18 RML-CC (JSON) instances, which Comunica does not support, and the 10M-row instance, whose generator ran out of memory.

## Caveats

- **Two hosts and drift.** The container restarted during the main run and came back on a slower CPU (2.10 instead of 2.30 GHz; per-run field `host_cpu`). Both engines of an instance always ran back to back on one host, but absolute times from different parts of the run differ by up to about 30%. The one-process runs came later still; `results/drift_check.jsonl` has re-runs that were 2–17% slower than the originals. Ratios therefore use back-to-back pairs.
- On `mappings_20_5`, Comunica ran a second repetition after the first timed out, before the skip rule was fixed. Both are kept.
- For one named-graph instance, Morph-KGC wrote `out.nq` and the driver did not find it at first. Its count came from the file left by the measured run.

## Run it

```sh
yarn build && yarn build:engines   # in the repository root
cd benchmark/krown
./setup.sh                         # harness, Python environment, both images; needs Docker
.venv/bin/python scripts/generate.py
.venv/bin/python scripts/driver.py
.venv/bin/python scripts/drift_check.py raw_100000_20_0 mappings_10_5
.venv/bin/python scripts/make_1p_tree.py
.venv/bin/python scripts/driver.py --engines ComunicaRMLPaired,MorphKGCLatest1P --ledger results/runs_1p.jsonl --paired-max-s 60
.venv/bin/python scripts/aggregate.py
```

The driver is resumable: run the same command again after an interruption. `node scripts/print_plan.js <mapping>` prints the plan Comunica builds for a mapping.

## Runs of 29 December 2026

`results/runs_2026-12-29.jsonl` has a second round, with all engines on one machine: `ComunicaMain` (comunica-feature-mapping c508d10), `ComunicaDraftRerun` (7082dbf), `MorphKGCLatest` and `MorphKGCLatest1P`. The tables above are still those of November; `../report/build.py --digest` prints the ratios of the second round.

```sh
# ENGINE is a built checkout; repeat for 7082dbf
docker build -t krown/comunica-rml:c508d10 --build-context common=images/common \
  --build-context engine="$ENGINE" --build-context node="$NODE_DIR" images/comunica
.venv/bin/python scripts/make_comunica_trees.py
.venv/bin/python scripts/driver.py --engines ComunicaMain,ComunicaDraftRerun,MorphKGCLatest,MorphKGCLatest1P --ledger results/runs_2026-12-29.jsonl --paired-max-s 100
```

Main finishes 57 of the 65 instances and the draft 43. Joins take a median of 0.82× the draft's time, the other instances that both finish 1.67×. `results/distinct_2026-12-30.log` shows what removing duplicates costs on one large instance: about half of the time and nearly all of the memory. Set `ALLOW_DUPLICATES=1` to run `images/comunica/run-comunica.js` without it.

`make_comunica_trees.py` makes the source paths in the mappings relative to the mapping directory, for both versions of Comunica.

## Files

- `results/runs.jsonl`, `results/runs_1p.jsonl`: one line per run (the ledgers).
- `results/compare.jsonl`: output comparison per case. `results/expected.json`: expected counts from `scripts/expected.py`.
- `results/summary.csv`: written by `scripts/aggregate.py`, which also writes `summary.json` and `correctness.json`.
