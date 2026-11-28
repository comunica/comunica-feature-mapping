#!/usr/bin/env python3
"""Post-restart equivalence check: re-run already-measured instances once per
engine through the same driver code path (run_one) and append the records to
results/equivalence_check.jsonl (not to runs.jsonl). Outputs are deleted.
Usage: .venv/bin/python scripts/equivalence_check.py CASE [CASE ...]"""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import driver
for key in sys.argv[1:]:
    for engine in driver.ENGINES:
        rec, out = driver.run_one(engine, key, 99)
        rec['purpose'] = 'post-restart equivalence check (rep 99, not part of runs.jsonl)'
        if os.path.exists(out):
            os.remove(out)
        for f in glob.glob(os.path.join(driver.CASES, engine, 'csv', key, 'data', 'shared', '*.nt')):
            os.remove(f)
        driver.append(os.path.join(driver.RES, 'equivalence_check.jsonl'), rec)
        print(engine, key, rec['status'], rec.get('harness_step_s'), rec.get('engine_wall_s'),
              rec.get('peak_tree_rss_mb'), rec.get('output_lines'), flush=True)
