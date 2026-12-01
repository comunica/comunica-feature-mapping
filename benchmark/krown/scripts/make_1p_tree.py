#!/usr/bin/env python3
"""Build the case trees for the one-process runs: cases/MorphKGCLatest1P (from
cases/MorphKGCLatest) and cases/ComunicaRMLPaired (from cases/ComunicaRML). Per
case, metadata.json is copied (resource unchanged, the same executor class) and
data/shared/* are hard links to the source files (mapping(s), data). The executor
then writes results/run_N and its config inside the new tree, leaving the
original trees untouched.
Usage: .venv/bin/python scripts/make_1p_tree.py"""
import glob, os, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for src, dst in [('MorphKGCLatest', 'MorphKGCLatest1P'), ('ComunicaRML', 'ComunicaRMLPaired')]:
    SRC = os.path.join(ROOT, 'cases', src, 'csv')
    DST = os.path.join(ROOT, 'cases', dst, 'csv')
    n = 0
    for meta in sorted(glob.glob(os.path.join(SRC, '*', 'metadata.json'))):
        key = os.path.basename(os.path.dirname(meta))
        d = os.path.join(DST, key)
        os.makedirs(os.path.join(d, 'data', 'shared'), exist_ok=True)
        shutil.copy2(meta, os.path.join(d, 'metadata.json'))
        for f in glob.glob(os.path.join(SRC, key, 'data', 'shared', '*')):
            if f.endswith(('.nt', '.nq')):
                continue
            t = os.path.join(d, 'data', 'shared', os.path.basename(f))
            if not os.path.exists(t):
                os.link(f, t)
        n += 1
    print(n, 'cases in', DST)
