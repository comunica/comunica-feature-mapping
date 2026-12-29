#!/usr/bin/env python3
"""Build cases/ComunicaMain and cases/ComunicaDraftRerun from cases/ComunicaRML: the same metadata and hard-linked
data. The generator writes the absolute paths of the container ("/data/shared/data.csv") as rml:RelativePathSource with
root rml:MappingDirectory. Later versions of Comunica resolve such a path as RML-IO defines it, so it is made relative
to the mapping directory, for both engines alike. Usage: .venv/bin/python scripts/make_comunica_trees.py"""
import glob, os, re, shutil
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'cases', 'ComunicaRML', 'csv')
for dst in ('ComunicaMain', 'ComunicaDraftRerun'):
    n = changed = 0
    for meta in sorted(glob.glob(os.path.join(SRC, '*', 'metadata.json'))):
        key = os.path.basename(os.path.dirname(meta))
        shared = os.path.join(ROOT, 'cases', dst, 'csv', key, 'data', 'shared')
        os.makedirs(shared, exist_ok=True)
        shutil.copy2(meta, os.path.join(ROOT, 'cases', dst, 'csv', key, 'metadata.json'))
        for f in glob.glob(os.path.join(SRC, key, 'data', 'shared', '*')):
            t = os.path.join(shared, os.path.basename(f))
            if f.endswith('.ttl'):
                s = open(f).read()
                r = re.sub(r'rml:path "/data/shared/([^"]+)"', r'rml:path "\1"', s)
                changed += r != s
                open(t, 'w').write(r)
            elif not f.endswith(('.nt', '.nq')) and not os.path.exists(t):
                os.link(f, t)
        n += 1
    print(dst, n, 'cases,', changed, 'mappings with a relative path')
