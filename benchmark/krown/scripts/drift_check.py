#!/usr/bin/env python3
"""Host-drift check before the one-process Morph-KGC runs: re-run
already-measured instances, 3 repetitions per engine (ComunicaRML, MorphKGCLatest),
through the same driver code path (run_one), and append to results/drift_check.jsonl
(rep 98 in the executor's results dir; not part of runs.jsonl). Outputs deleted.
Usage: .venv/bin/python scripts/drift_check.py CASE [CASE ...]"""
import glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import driver
for key in sys.argv[1:]:
    for engine in driver.ENGINES:
        for i in range(1, 4):
            rec, out = driver.run_one(engine, key, 98)
            rec['purpose'] = f'host-drift check before the one-process runs (repetition {i}/3)'
            rec['drift_rep'] = i
            if os.path.exists(out):
                os.remove(out)
            for f in glob.glob(os.path.join(driver.CASES, engine, 'csv', key, 'data', 'shared', '*.n[tq]')):
                os.remove(f)
            driver.append(os.path.join(driver.RES, 'drift_check.jsonl'), rec)
            print(engine, key, i, rec['status'], rec.get('harness_step_s'), rec.get('engine_wall_s'),
                  rec.get('peak_tree_rss_mb'), rec.get('output_lines'), flush=True)
