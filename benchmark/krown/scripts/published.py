#!/usr/bin/env python3
"""Extract published KGCW 2026 Track 2 results (participant submissions in
kg-construct/kgc-challenge, track_2_performance/results/*.zip, unpacked in
/home/user/rml-official-benchmarks/kgcw2026-results) for the CSV instances.

Per engine and case: the median, min and max of the step duration over the
submitted runs (stats.csv, 'duration_*'), the number of runs, and the
host-wide RAM maximum of the median run (summary.csv memory_ram_max, which
is system-wide used RAM, not process memory).

Hardware stated in the challenge report: VM with Intel Xeon Gold 5220 @
2.20 GHz, 16 GiB RAM, 120 GiB storage (core count not stated).

A cell is marked doubtful when a 1M-row instance has a median below 15 s
(far below the same engine's time on comparable 1M-row instances; typical
of a run that stopped early), or when the case's mapping references
columns that do not exist in the generated data (see expected.json), or
when the median implies more than 1.5M output triples per second (the
engines' rates on the other instances are 0.1-0.5M/s).

Usage: published.py > results/published.json
"""
import csv, glob, json, os, sys

BASE = '/home/user/rml-official-benchmarks/kgcw2026-results'
ENGINES = {'SDM-RDFizer': 'SDM-RDFizer_results/home/citius/kgc-challenge/track_2_performance/SDMRDFizer/csv',
           'CARML': 'carml_performance/home/citius/kgc-challenge/track_2_performance/CARML/csv',
           'CARML-reactive': 'carml_reactive_performance/home/citius/kgc-challenge/track_2_performance/CARML-reactive/csv'}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
exp = json.load(open(os.path.join(ROOT, 'results', 'expected.json')))


def rows_of(key):
    import re
    if m := re.match(r'raw_(\d+)_', key):
        return int(m[1])
    return 1000000 if key.startswith('namedgraph_') else 100000


out = {}
for eng, rel in ENGINES.items():
    for d in sorted(glob.glob(os.path.join(BASE, rel, '*'))):
        key = os.path.basename(d)
        st = os.path.join(d, 'results', 'stats.csv')
        su = os.path.join(d, 'results', 'summary.csv')
        if not os.path.exists(st):
            continue
        with open(st) as f:
            row = next(r for r in csv.DictReader(f) if r['step'] == '1')
        vals = json.loads(row['duration_values'])
        ram = None
        if os.path.exists(su):
            with open(su) as f:
                srow = next(r for r in csv.DictReader(f) if r['step'] == '1')
                ram = round(int(srow['memory_ram_max']) / 2**30, 2)
        rec = {'median_s': float(row['duration_median']), 'min_s': float(row['duration_min']),
               'max_s': float(row['duration_max']), 'runs': len(vals), 'values_s': vals,
               'host_ram_max_gib': ram, 'doubtful': None}
        reasons = []
        if rows_of(key) >= 1000000 and rec['median_s'] < 15:
            reasons.append('1M-row instance finished in under 15 s')
        e = exp.get(key, {})
        if e.get('expected') and e['expected'] / rec['median_s'] > 1.5e6:
            reasons.append(f"implies {e['expected'] / rec['median_s'] / 1e6:.1f}M triples/s for "
                           f"{e['expected'] / 1e6:g}M expected triples, far above this engine's rate elsewhere")
        if e.get('missing_columns'):
            reasons.append('mapping references columns missing from the data ('
                           + e['missing_columns'][0] + '..' + e['missing_columns'][-1] + ')')
        if reasons:
            rec['doubtful'] = '; '.join(reasons)
        out.setdefault(key, {})[eng] = rec
json.dump({'source': 'kg-construct/kgc-challenge track_2_performance/results (participant zips), '
                     'stats.csv duration_median over submitted runs',
           'hardware': 'VM, Intel Xeon Gold 5220 @ 2.20 GHz, 16 GiB RAM, 120 GiB storage (KGCW 2026 challenge report, Sec. 3.2)',
           'cases': out}, sys.stdout, indent=1)
