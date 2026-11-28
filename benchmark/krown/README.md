# KROWN (KGCW 2026 Track 2) on Comunica materialize-rml and Morph-KGC

Run of the CSV part of the performance track of the KGCW Challenge 2026 (4th edition;
kg-construct/kgc-challenge, `track_2_performance`, commit df475f9, which is the KROWN
benchmark adapted to the new RML vocabulary) for two engines:

- **ComunicaRML**: Comunica materialize-rml, `/home/user/comunica-feature-rml`,
  branch `claude/relaxed-wozniak-kzzyfd`, commit 7082dbf (used as built, not modified),
  Node.js 22.23.5 (V8 12.4.254.21), `--max-old-space-size=10000`. One process, one thread.
- **MorphKGCLatest**: Morph-KGC 2.10.0 (latest PyPI release on 2026-11-28), Python 3.12,
  default settings (8 worker processes = 2 x 4 CPUs, partial-aggregations partitioning,
  duplicate triples removed).
- **MorphKGCLatest1P**: the same image and settings with `number_of_processes = 1`, run on all
  65 case directories on 2026-11-28 after the main run (see "One-process Morph-KGC").

Machine: 4 vCPU Intel Xeon VM, 15 GiB RAM, no swap, Ubuntu 24.04, kernel 6.18,
Docker Engine 29.9.3 (cgroup v1, overlayfs). **Two hosts**: the container restarted
during the run (see "Restart and equivalence check"). Runs before the restart were on an
"Intel Xeon Processor @ 2.30GHz", runs after it on an "Intel Xeon Processor @ 2.10GHz"
(per-run field `host_cpu` in `results/runs.jsonl`; absent = before the restart).

## Scope

The track has 85 instances: 67 CSV instances in 8 KROWN families and 18 JSON instances that
need RML-CC collections. Run: the 66 CSV instances up to 1M rows = 65 case directories
(the joins-duplicates instances `1-1#50` and `duplicate/10` have identical parameters and
share `joins_duplicates_10_50.0`). Not run:

- the 18 RML-CC instances (out of scope; Comunica materialize-rml rejects RML-CC);
- the 10M-row data-size instance (`raw_10000000_20_0`): the official generator was killed
  by the kernel OOM killer while building it (13.9 GB anonymous RSS, 15 GiB machine), so
  no input exists. Attempted config: `results/raw10m_attempt.config.json`.

Repetitions: 3 for instances up to 100K rows (median, min-max), 1 for the 1M-row instances
(raw 1M and all named graphs). Timeout 600 s per run. Skip rule: after a timeout, the same
engine is not run on instances of the same family that are at least as large in rows and in
the size proxy of `driver.py:size_of` (output size: rows x columns, TMs x POMs, POMs x graph
maps), excluding the instance with the same size (recorded as `skipped`).

## Route: official harness, with stated changes

Docker works in this sandbox, so every measurement goes through the official KROWN
executor: `harness/bench_executor/executor.py` `Executor.run()` starts the engine's Docker
container, the official `Collector` samples host metrics every 0.1 s and writes
`metrics.csv`; the official step duration (first to last sample of the step) is the
primary time (`harness_step_s`). Deviations from the official procedure:

1. Two executor classes, `bench_executor/comunicarml.py` and
   `bench_executor/morphkgclatest.py` (modelled on `carml.py` / `morphkgc.py`), using
   images built locally from `images/`. `morphkgclatest.py` adds `number_of_processes`
   to the INI file only when `KROWN_MORPH_PROCESSES` is set (one-process runs only).
2. Inside each container the engine runs under `images/common/measure.py`, which enforces
   the 600 s timeout (kills the process tree) and records the engine process wall time,
   exit code, peak summed RSS of the process tree (sampled every 0.1 s), peak summed PSS
   (every 0.5 s) and CPU time (RUSAGE_CHILDREN).
3. The driver (`scripts/driver.py`) replaces `exectool run`: it calls the same
   `Executor.run()` per case and repetition, keeps its own resumable ledger
   (`results/runs.jsonl`), applies the skip rule, counts and compares outputs, and deletes
   them. Cooldown between runs 5 s instead of the official 15 s (`KROWN_COOLDOWN`).
4. 3 / 1 repetitions instead of the challenge's 5.
5. Data generation uses the official generator through `scripts/fastgen.py`, which
   replaces six per-cell pandas loops by vectorised assignments with the same random calls,
   and sets `PYTHONHASHSEED=0` (the join generators iterate over a Python set).
   `scripts/verify_fastgen.py` checks byte-identical CSV output and isomorphic mappings
   against the unmodified generator at 3,000 rows (`results/verify_fastgen.json`: 95 files,
   all identical).
6. Morph-KGC 2.10.0 does not resolve
   `rml:source [ a rml:RelativePathSource ; rml:root rml:MappingDirectory ; rml:path "/data/shared/data.csv" ]`
   (it takes the blank node label as a file name: `FileNotFoundError`). Its copy of each
   mapping is converted by `scripts/convert_for_morphkgc.py` to
   `rml:source "/data/shared/data.csv"` (same path, nothing else changed; the original is
   kept as `mapping.rml.original.ttl`). The named-graph mappings already use the literal
   form and are unchanged. Data files are hard links to the files the other engine reads.
7. Output checking, which the harness does not do (see "Correctness").

## Results (files)

- `results/runs.jsonl`: one line per run (298 lines), including `skipped` / `not_run`.
- `results/summary.json`, `results/summary.csv`: per engine and case (130 rows): family,
  instance ids and parameters, runs, status, median/min/max of harness time and engine wall
  time, peak RSS and PSS (MB), CPU s, distinct triples, expected count, count check, host CPU.
  `summary.json` also holds `equivalence_check`, `morph_oneproc`, `drift_check` and
  `single_core_pairs`; its rows include the `MorphKGCLatest1P` and `ComunicaRMLPaired` engines.
- `results/correctness.json`: per case, expected count, both engines' distinct counts and
  checks, and the set comparison (`results/compare.jsonl`).
- `results/published.json`: participant medians (SDM-RDFizer, CARML, CARML-reactive) from
  the challenge result zips, with doubtful cells marked (`scripts/published.py`; hardware:
  Intel Xeon Gold 5220 @ 2.20 GHz, 16 GiB RAM, per the KGCW 2026 challenge report).
- `results/morph_oneproc.jsonl`: first, partial one-process Morph-KGC measurements (7 instances;
  superseded by `runs_1p.jsonl`, kept for the record, no longer shown in the report).
- `results/runs_1p.jsonl`, `results/driver_1p.log`: one-process Morph-KGC (`MorphKGCLatest1P`) on
  all instances, and Comunica re-run back to back with it (`ComunicaRMLPaired`).
- `results/drift_check.jsonl`: host-drift check before the one-process runs.
- `results/equivalence_check.jsonl`: re-runs after the restart (rep 99, not in runs.jsonl).
- `results/profile/`: CPU profiles of Comunica on mappings_1_5 and mappings_10_5 (host,
  `node --cpu-prof`), their summaries (`scripts/profile_summary.js`), and the plan of
  mappings_20_5 (`scripts/print_plan.js`, parse only).
- `results/v8_object_probe.log` (and the earlier `v8_object_dictionary_probe.log`):
  stand-alone probe of the plain-object string set used by Comunica's DISTINCT.
- Report section: `/home/user/rml-benchmark` (`<!--KROWN-->` in `report.template.html`,
  `sections.KROWN` in `narrative.json`, written by `scripts/build_section.py` from the
  result files and the prose in `scripts/section_text.json`). The section has one chart per
  family (named graphs: three) drawn by the template's chart code from an embedded JSON
  element (`krown-data`), a per-family table and a collapsed table of all instances; setup and
  incident detail is kept here, not on the page.

Outcome in short: Comunica 43 ok, 4 timeouts (all at exactly 8,388,608 output lines:
mappings_20_5, raw_1000000_10_0, namedgraph 10POM-NG and 10POM), 18 skipped. Morph-KGC 61
ok, 3 failed (named-graph mappings referencing columns p21..p30 that the data lacks;
`ValueError: Usecols do not match columns`), 1 timeout (namedgraph 5POM-NG x 10POM, 50M
quads: a worker was OOM-killed). All 43 cases with two outputs: identical sets, expected
counts.

## Correctness

For each successful run the driver counts output lines; for the first successful run per
engine and case it sorts the distinct lines (`LC_ALL=C sort -u`) and, when both engines have
an output, compares the two sets (`comm`). Expected counts: `scripts/expected.py`
(formulas from the parameters; for joins an independent pandas join over the generated CSV).
The data has no blank nodes, so line-set equality is graph equality. The 10M-row instance
would have skipped the sort (disk); it was not run.

## Incidents and their handling

- **Second timeout run on mappings_20_5 (Comunica)**: before the restart, the driver ran
  repetition 2 after repetition 1 had timed out (the skip/no-retry logic was fixed
  afterwards). Both timeouts are kept; repetition 3 is `not_run`.
- **Restart**: processes and the Docker daemon were lost; images, virtualenv, data and
  results survived. The images were not rebuilt (created 10:31/10:32 UTC, before the
  restart). The driver resumed from `runs.jsonl`.
- **Morph-KGC writes `out.nq`** for N-Quads output although `output_file = out.nt`; the
  harness only moves `shared/*.nt`, and the driver initially looked only for `out.nt`. For
  `namedgraph_0SM-NG_1POM-NG_1TM_1POM_False` the Morph-KGC count was taken from the file left
  by the measured run (noted in its record), and Comunica's side of the set comparison came
  from an untimed re-run (`scripts/correctness_rerun.py`; noted in compare.jsonl). The
  driver was then interrupted during Comunica's run on the next case (that partial run was
  discarded and re-run from scratch), fixed to find `out.nt`/`out.nq` and to delete both,
  and restarted.
- **OOM kill during Morph-KGC namedgraph 5POM-NG x 10POM**: the kernel log shows the global
  OOM killer killing a python3 worker (2.1 GB anon RSS) in the Morph-KGC container about
  70 s into the run; the run hit the 600 s timeout with 45M of 50M lines written.

## Restart and equivalence check

After the restart the VM reported "Intel Xeon Processor @ 2.10GHz" instead of 2.30 GHz.
`scripts/equivalence_check.py` re-ran raw_100000_20_0 and mappings_10_5 per engine (and, later, also mappings_1_5)
(harness s; before the restart: 3 runs):

| engine / case | before | after, 11:41-11:44 | after, 13:5x (3 runs) |
|---|---|---|---|
| Comunica raw_100000_20_0 | 10.47-10.98 | 21.18 (cold cache), 12.10 | 13.58-14.57 |
| Morph-KGC raw_100000_20_0 | 4.58-4.80 | 14.87 (cold cache), 4.89 | 5.51-6.13 |
| Comunica mappings_10_5 | 46.87-50.18 | 54.67, 52.80 | 60.94-62.26 |
| Morph-KGC mappings_10_5 | 8.75-9.25 | 10.62, 10.72 | 11.02-12.16 |
| Comunica mappings_1_5 | 4.27-4.47 | - | 5.61-6.05 |
| Morph-KGC mappings_1_5 | 2.55 | - | 3.07-3.29 |

So the new host was 2-22% slower than the old one right after the restart, and a further
3-25% slower two hours later (steal time stayed at about 1-2%). Instances were not mixed
across the restart (both engines of an instance were measured back to back on one host),
but absolute times of rows measured at different times differ by up to about 30% for
reasons outside the engines. Families measured before the restart: raw up to 100K rows,
duplicates, empty values, mappings (except Morph-KGC mappings_30_5); everything else after.

## One-process Morph-KGC and host drift (2026-11-28, 14:31-16:40 UTC)

Run after the main run, on the 2.10 GHz host, with the same harness, wrapper, timeout,
repetitions and skip rule (`scripts/driver.py --engines ComunicaRMLPaired,MorphKGCLatest1P
--ledger results/runs_1p.jsonl --paired-max-s 60`; ledger `results/runs_1p.jsonl`, 270 lines).

- **Host drift check first** (`scripts/drift_check.py`, `results/drift_check.jsonl`, 3 runs each,
  median vs the original median in runs.jsonl, both originals from before the restart):
  Comunica raw_100000_20_0 10.66 -> 12.33 s (+15.6%), mappings_10_5 47.3 -> 53.0 s (+12.1%);
  Morph-KGC raw_100000_20_0 4.68 -> 4.79 s (+2.3%), mappings_10_5 9.05 -> 10.60 s (+17.0%).
  Drift exceeded about 15%, so Comunica was re-run back to back with the one-process runs.
- **Engines**: `MorphKGCLatest1P` = same image, `number_of_processes = 1` in the INI file
  (`KROWN_MORPH_PROCESSES=1`; checked in the generated INI). `ComunicaRMLPaired` = Comunica,
  same image, run immediately before `MorphKGCLatest1P` on each instance whose earlier
  ComunicaRML median was below 60 s (41 instances). Both use separate case trees
  (`scripts/make_1p_tree.py`: metadata copied, data/shared hard-linked) so the executor's
  `clean()` and `results/run_N` do not touch the original trees.
- **Correctness**: the first successful output per engine and instance was sorted (`sort -u`),
  counted and hashed; the hash is compared with the first MorphKGCLatest output in runs.jsonl
  (ComunicaRML where Morph-KGC had none) as `reference_check`. All 62 successful
  MorphKGCLatest1P cases and all 41 ComunicaRMLPaired cases have the expected count; 61 of the 62
  one-process outputs (and all 41 paired outputs) have the reference hash. The exception,
  namedgraph 5POM-NG x 10POM (50M quads), has no reference output (8-process run timed out).
- **Outcome**: MorphKGCLatest1P 62 ok, 3 failed (the same three named-graph instances with
  missing columns p21..p30; exit code 1 after 8-36 s; the harness log was empty, an untimed
  manual re-run of the 30POM-NG instance showed `ValueError: Usecols do not match columns ...
  ['p27']`), no timeouts. It finished namedgraph 5POM-NG x 10POM in 448.9 s at 2.65 GB peak RSS
  (the 8-process run was OOM-killed). Nothing was dropped.
- **Single-core ratio** (`summary.json: single_core_pairs`, ComunicaRMLPaired /
  MorphKGCLatest1P harness medians, both < 60 s): median 2.12, range 0.69-3.30, n = 41.
  ComunicaRMLPaired vs the original ComunicaRML on the same instances: median 1.00 (0.88-1.25).
- `results/morph_oneproc.jsonl` (the 7 earlier one-process runs, no count check, written into
  the original MorphKGCLatest tree) is superseded and no longer used in the report.

## Re-run

```sh
cd /home/user/krown-benchmark
python3 -m venv .venv && .venv/bin/pip install -r harness/requirements.txt morph-kgc==2.10.0
nohup dockerd > /tmp/dockerd.log 2>&1 &          # if no daemon is running

# images (python:3.12-slim base; node copied from the host, engine prebuilt)
docker build -t krown/comunica-rml:7082dbf \
  --build-context engine=/home/user/comunica-feature-rml --build-context node=/opt/node22 images/comunica
.venv/bin/pip download morph-kgc==2.10.0 -d images/morphkgc/wheels --python-version 3.12 \
  --only-binary=:all: --platform manylinux2014_x86_64 --platform manylinux_2_17_x86_64 \
  --platform manylinux_2_28_x86_64 --platform any
docker build -t krown/morph-kgc:2.10.0 images/morphkgc

# data + mappings (65 case directories; --with-10m needs far more than 15 GiB RAM)
.venv/bin/python scripts/generate.py
.venv/bin/python scripts/verify_fastgen.py /tmp/verify_fastgen

# measurements (resumable; restart the same command after an interruption)
.venv/bin/python scripts/driver.py --max-rows 100000 >> results/driver.log 2>&1
.venv/bin/python scripts/driver.py >> results/driver.log 2>&1

# extra measurements
.venv/bin/python scripts/equivalence_check.py raw_100000_20_0 mappings_10_5
.venv/bin/python scripts/morph_oneproc.py raw_100000_20_0 mappings_1_5 mappings_10_5 mappings_20_5 \
  joins_mutiple_3-5_10jc_50.0 raw_1000000_10_0 namedgraph_0SM-NG_1POM-NG_1TM_5POM_False   # superseded

# one-process Morph-KGC on everything, Comunica back to back where its earlier median < 60 s
.venv/bin/python scripts/drift_check.py raw_100000_20_0 mappings_10_5
.venv/bin/python scripts/make_1p_tree.py
.venv/bin/python scripts/driver.py --engines ComunicaRMLPaired,MorphKGCLatest1P \
  --ledger results/runs_1p.jsonl --paired-max-s 60 >> results/driver_1p.log 2>&1

# diagnosis of Comunica's limit (host, not Docker)
node scripts/print_plan.js cases/ComunicaRML/csv/mappings_20_5/data/shared/mapping.rml.ttl
timeout 120 node --max-old-space-size=10000 scripts/v8_object_probe.js
# CPU profile: run images/comunica/run-comunica.js with node --cpu-prof and
# COMUNICA_RML=/home/user/comunica-feature-rml/engines/materialize-rml on a copy of the
# mapping with rml:path "data.csv", then: node scripts/profile_summary.js <file>.cpuprofile

# aggregation and report section
.venv/bin/python scripts/published.py > results/published.json
.venv/bin/python scripts/aggregate.py
.venv/bin/python scripts/build_section.py && (cd /home/user/rml-benchmark && node build-report.js)
```

One measurement by hand (what the executor runs):

```sh
C=cases/ComunicaRML/csv/raw_100000_20_0/data
docker run --rm -v $PWD/$C/shared:/data/shared -v $PWD/$C/comunicarml:/data krown/comunica-rml:7082dbf \
  python3 /opt/krown/measure.py /data/measure.json 600 -- node --max-old-space-size=10000 \
  /opt/krown/run-comunica.js /data/shared/mapping.rml.ttl /data/shared/out.nt /data/shared
```

## Files

- `scripts/generate.py`, `scripts/fastgen.py`, `scripts/verify_fastgen.py`: data generation.
- `scripts/convert_for_morphkgc.py`: the one mapping change for Morph-KGC.
- `scripts/expected.py`: expected distinct triple counts (`results/expected.json`).
- `scripts/driver.py`: runs everything (`runs.jsonl`, `compare.jsonl`, `driver.log`).
- `scripts/equivalence_check.py`, `scripts/morph_oneproc.py`, `scripts/correctness_rerun.py`,
  `scripts/drift_check.py`, `scripts/make_1p_tree.py`: the extra runs described above.
- `scripts/aggregate.py`: `summary.json`, `summary.csv`, `correctness.json`.
- `scripts/published.py`: participant results, `results/published.json`.
- `scripts/build_section.py`, `scripts/section_text.json`: the report section.
- `images/`: Dockerfiles, the Node.js runner and the measuring wrapper.
- `harness/`: copy of the challenge harness plus the two executor classes.
- `cases/`: generated data and mappings (outputs deleted after each run).
