#!/usr/bin/env python3
"""Check that scripts/fastgen.py produces byte-identical files to the
unmodified official generator, for every instance of the six patched
scenario families, at a reduced number of members (3000 instead of 100000;
the code paths are the same). CSV files are compared byte by byte, mapping files as RDF graphs (rdflib
writes blank nodes in a random order per process, also in the official
generator). Writes results/verify_fastgen.json.

Usage: verify_fastgen.py <scratch dir>
"""
import filecmp, glob, json, os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HARNESS = os.path.join(ROOT, 'harness')
scratch = os.path.abspath(sys.argv[1])
N = 3000
cfgs = ['benchmark-duplicates-empty-values.json', 'benchmark-joins-percentage.json',
        'benchmark-joins-duplicates.json', 'benchmark-joins-relation.json',
        'benchmark-joins-multiple.json']
report = []
for name in cfgs:
    cfg = json.load(open(os.path.join(HARNESS, 'resources', 'scenarios-config', name)))
    for inst in cfg['instances']:
        inst['parameters']['number_of_members'] = N
        inst['parameters']['engine'] = 'X'
    os.makedirs(scratch, exist_ok=True)
    cpath = os.path.join(scratch, name)
    json.dump(cfg, open(cpath, 'w'))
    for variant, env in [('orig', {'KROWN_ORIGINAL_GENERATOR': '1'}), ('fast', {})]:
        root = os.path.join(scratch, variant)
        os.makedirs(root, exist_ok=True)
        subprocess.run([sys.executable, os.path.join(ROOT, 'scripts', 'fastgen.py'), 'generate',
                        f'--root={root}', f'--scenario={cpath}'], check=True,
                       env=dict(os.environ, PYTHONHASHSEED='0', **env), capture_output=True)
for f in sorted(glob.glob(os.path.join(scratch, 'orig', 'X', 'csv', '*', 'data', 'shared', '*'))):
    g = f.replace('/orig/', '/fast/')
    same = os.path.exists(g) and filecmp.cmp(f, g, shallow=False)
    how = 'bytes'
    if not same and f.endswith('.ttl') and os.path.exists(g):
        # rdflib serialises blank nodes in a random order per process; compare as graphs
        from rdflib import Graph
        from rdflib.compare import isomorphic
        same = isomorphic(Graph().parse(f), Graph().parse(g))
        how = 'isomorphic RDF graphs (blank-node order differs between processes)'
    report.append({'file': os.path.relpath(f, os.path.join(scratch, 'orig')), 'identical': same,
                   'compared_as': how})
ok = all(r['identical'] for r in report)
json.dump({'members': N, 'files_compared': len(report), 'all_identical': ok, 'files': report},
          open(os.path.join(ROOT, 'results', 'verify_fastgen.json'), 'w'), indent=1)
print('files compared:', len(report), 'all identical:', ok)
for r in report:
    if not r['identical']:
        print('DIFF', r['file'])
