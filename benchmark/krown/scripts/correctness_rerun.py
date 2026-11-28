#!/usr/bin/env python3
"""Untimed output regeneration for the set comparison, used when a measured
run's output was not kept (see README, "Incidents"). Runs the same container
command as the executor (measure.py wrapper, 600 s limit) with docker run,
sorts the distinct lines into work/, and, when both engines' sorted files are
present, appends the comparison to results/compare.jsonl with a note.
Nothing is written to runs.jsonl.

Usage: .venv/bin/python scripts/correctness_rerun.py CASE ENGINE [ENGINE]
       (ENGINE = ComunicaRML | MorphKGCLatest | existing:PATH_TO_OUTPUT@ENGINE)
"""
import os, subprocess, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import driver

key = sys.argv[1]
for spec in sys.argv[2:]:
    if spec.startswith('existing:'):
        path, engine = spec[len('existing:'):].split('@')
        out = path
    else:
        engine = spec
        case = os.path.join(driver.CASES, engine, 'csv', key, 'data')
        if engine == 'ComunicaRML':
            cmd = ['docker', 'run', '--rm', '-v', f'{case}/shared:/data/shared', '-v', f'{case}/comunicarml:/data',
                   'krown/comunica-rml:7082dbf', 'python3', '/opt/krown/measure.py', '/data/measure-rerun.json', '600',
                   '--', 'node', '--max-old-space-size=10000', '/opt/krown/run-comunica.js',
                   '/data/shared/mapping.rml.ttl', '/data/shared/rerun.out', '/data/shared']
            out = f'{case}/shared/rerun.out'
        else:
            raise SystemExit('only ComunicaRML reruns are implemented')
        os.makedirs(f'{case}/{engine.lower()}', exist_ok=True)
        subprocess.run(cmd, check=True)
    rec = {}
    driver.summarize_output(engine, key, out, rec)
    print(engine, key, rec, flush=True)
    os.remove(out)
c = driver.compare(key)
if c is not None:
    c['note'] = 'compared from an untimed re-run of the engine output (measured run output was not kept)'
    driver.append(driver.COMPARE, c)
    for e in driver.ENGINES:
        os.remove(os.path.join(driver.WORK, f'{e}__{key}.sorted.nt'))
    print(json.dumps(c))
