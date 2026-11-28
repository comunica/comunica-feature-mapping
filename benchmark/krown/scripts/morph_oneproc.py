#!/usr/bin/env python3
"""Morph-KGC limited to one worker process (number_of_processes = 1 in the
INI file, via KROWN_MORPH_PROCESSES=1), on selected instances, through the
same executor path as the driver (driver.run_one). 3 repetitions up to 100K
rows, 1 above. Appends to results/morph_oneproc.jsonl; resumable; outputs deleted.
Usage: .venv/bin/python scripts/morph_oneproc.py CASE [CASE ...]"""
import glob, json, os, sys
os.environ['KROWN_MORPH_PROCESSES'] = '1'
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import driver
OUT = os.path.join(driver.RES, 'morph_oneproc.jsonl')
done = set()
if os.path.exists(OUT):
    done = {(json.loads(l)['case'], json.loads(l)['rep']) for l in open(OUT) if l.strip()}
engine = 'MorphKGCLatest'
for key in sys.argv[1:]:
    for rep in range(1, (3 if driver.rows_of(key) <= 100000 else 1) + 1):
        if (key, rep) in done:
            continue
        rec, out = driver.run_one(engine, key, rep)
        rec['number_of_processes'] = 1
        if os.path.exists(out):
            os.remove(out)
        for f in glob.glob(os.path.join(driver.CASES, engine, 'csv', key, 'data', 'shared', '*.nt')):
            os.remove(f)
        driver.append(OUT, rec)
        print(key, rep, rec['status'], rec.get('harness_step_s'), rec.get('engine_wall_s'),
              rec.get('peak_tree_rss_mb'), rec.get('cpu_s'), rec.get('output_lines'), flush=True)
        if rec['status'] != 'ok':
            break
