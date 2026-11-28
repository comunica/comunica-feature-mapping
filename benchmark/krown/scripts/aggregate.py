#!/usr/bin/env python3
"""Aggregate results/runs.jsonl into results/summary.json and summary.csv, and
results/compare.jsonl + counts into results/correctness.json.

Time: the official KROWN step duration (harness_step_s: from container start
to container exit, sampled every 0.1 s by the official Collector) is the
primary time; engine_wall_s (measured inside the container around the engine
process only) is reported alongside. Memory: peak summed RSS of the engine's
process tree in the container (sampled every 0.1 s), and peak summed PSS.
Medians over the successful repetitions.

Also merges results/runs_1p.jsonl (engines MorphKGCLatest1P = Morph-KGC with
number_of_processes = 1, and ComunicaRMLPaired = Comunica re-run back to back
with it on the instances where its earlier median was below 60 s), and adds
drift_check (results/drift_check.jsonl) and single_core_pairs to summary.json.

Usage: aggregate.py
"""
import csv, json, os, re, statistics as st
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'results')
CFG = os.path.join(ROOT, 'harness', 'resources', 'scenarios-config')
ENGINES = {'ComunicaRML': 'Comunica materialize-rml 7082dbf', 'MorphKGCLatest': 'Morph-KGC 2.10.0',
           'MorphKGCLatest1P': 'Morph-KGC 2.10.0, number_of_processes = 1',
           'ComunicaRMLPaired': 'Comunica materialize-rml 7082dbf, re-run back to back with MorphKGCLatest1P'}
PAIR_MAX_S = 60
PRE_RESTART_CPU = 'Intel(R) Xeon(R) Processor @ 2.30GHz (runs before the container restart; recorded in the README, not per run)'
FAMILY_FILES = {'raw': 'benchmark-raw.json', 'duplicates': 'benchmark-duplicates-empty-values.json',
                'empty': 'benchmark-duplicates-empty-values.json', 'mappings': 'benchmark-mappings.json',
                'joins-percentage': 'benchmark-joins-percentage.json',
                'joins-duplicates': 'benchmark-joins-duplicates.json',
                'joins-relation': 'benchmark-joins-relation.json',
                'joins-multiple': 'benchmark-joins-multiple.json', 'named-graphs': 'benchmark-namedgraph.json'}


def case_key(gen, p):
    """Same directory names as the generators' path() methods."""
    if gen == 'RawData':
        return f"raw_{p['number_of_members']}_{p['number_of_properties']}_{p['value_size']}"
    if gen == 'Duplicates':
        return f"duplicates_{p['percentage']}_percentage"
    if gen == 'EmptyValues':
        return f"empty_{p['percentage']}_percentage"
    if gen == 'Mappings':
        return f"mappings_{p['number_of_tms']}_{p['number_of_poms']}"
    if gen == 'JoinsPercentage':
        return f"joins_perc_1-1_{p['percentage']}"
    if gen == 'JoinsDuplicate':
        return f"joins_duplicates_{p['number_of_duplicates']}_{p['percentage']}"
    if gen == 'JoinsRelation':
        return f"joins_relations_{p['n']}-{p['m']}_{p['percentage']}"
    if gen == 'JoinsMultiple':
        return f"joins_mutiple_{p['n']}-{p['m']}_{p['jc']}jc_{p['percentage']}"
    if gen == 'NamedGraph':
        return (f"namedgraph_{p['number_of_ng_s']}SM-NG_{p['number_of_ng_pom']}POM-NG_"
                f"{p['number_of_tms']}TM_{p['number_of_poms']}POM_{p['static']}")
    raise ValueError(gen)


def instances():
    out = defaultdict(list)
    for f in sorted(set(FAMILY_FILES.values())):
        cfg = json.load(open(os.path.join(CFG, f)))
        for inst in cfg['instances']:
            p = {k: v for k, v in inst['parameters'].items() if k not in ('engine', 'data_format')}
            out[case_key(inst['generator'], inst['parameters'])].append(
                {'id': inst['@id'], 'label': inst['name'], 'generator': inst['generator'], 'parameters': p})
    return out


def med(xs):
    xs = [x for x in xs if x is not None]
    return round(st.median(xs), 3) if xs else None


def equivalence(runs):
    p = os.path.join(RES, 'equivalence_check.jsonl')
    if not os.path.exists(p):
        return None
    out = []
    for l in open(p):
        if l.strip():
            e = json.loads(l)
            before = [r for r in runs if r['engine'] == e['engine'] and r['case'] == e['case'] and r['status'] == 'ok']
            out.append({'engine': e['engine'], 'case': e['case'], 'at': e['at'], 'host_cpu': e.get('host_cpu'),
                        'after_restart_harness_s': e.get('harness_step_s'), 'after_restart_engine_s': e.get('engine_wall_s'),
                        'after_restart_rss_mb': e.get('peak_tree_rss_mb'),
                        'before_harness_s': [r['harness_step_s'] for r in before],
                        'before_engine_s': [r['engine_wall_s'] for r in before]})
    return out


def oneproc(by):
    p = os.path.join(RES, 'morph_oneproc.jsonl')
    if not os.path.exists(p):
        return None
    recs = defaultdict(list)
    for l in open(p):
        if l.strip():
            r = json.loads(l)
            recs[r['case']].append(r)
    out = []
    for k, rs in recs.items():
        ok = [r for r in rs if r['status'] == 'ok']
        default = [r for r in by.get(('MorphKGCLatest', k), []) if r['status'] == 'ok']
        out.append({'case': k, 'runs': len(rs), 'runs_ok': len(ok),
                    'status': 'ok' if len(ok) == len(rs) else rs[-1]['status'],
                    'harness_median_s': med([r['harness_step_s'] for r in ok]),
                    'harness_min_s': min((r['harness_step_s'] for r in ok), default=None),
                    'harness_max_s': max((r['harness_step_s'] for r in ok), default=None),
                    'peak_rss_mb': med([r['peak_tree_rss_mb'] for r in ok]),
                    'cpu_s': med([r['cpu_s'] for r in ok]),
                    'output_lines': sorted({r.get('output_lines') for r in ok}),
                    'default_8proc_harness_median_s': med([r['harness_step_s'] for r in default]),
                    'default_8proc_peak_rss_mb': med([r['peak_tree_rss_mb'] for r in default]),
                    'default_8proc_cpu_s': med([r['cpu_s'] for r in default]),
                    'host_cpu': sorted({r.get('host_cpu') for r in rs})})
    return out


def drift(runs):
    p = os.path.join(RES, 'drift_check.jsonl')
    if not os.path.exists(p):
        return None
    recs = defaultdict(list)
    for l in open(p):
        if l.strip():
            r = json.loads(l)
            recs[(r['engine'], r['case'])].append(r)
    out = []
    for (eng, k), rs in recs.items():
        before = [r['harness_step_s'] for r in runs if r['engine'] == eng and r['case'] == k and r['status'] == 'ok']
        now = [r['harness_step_s'] for r in rs if r['status'] == 'ok']
        out.append({'engine': eng, 'case': k, 'at': rs[0]['at'], 'host_cpu': rs[0].get('host_cpu'),
                    'original_harness_s': before, 'original_median_s': med(before),
                    'now_harness_s': now, 'now_median_s': med(now),
                    'change_pct': round(100 * (med(now) / med(before) - 1), 1) if before and now else None})
    return out


def pairs(rows):
    """Single-core ratio ComunicaRMLPaired / MorphKGCLatest1P (back to back),
    on instances where both medians are below PAIR_MAX_S."""
    by = {(r['engine'], r['case']): r for r in rows}
    out = []
    for r in rows:
        if r['engine'] != 'ComunicaRMLPaired' or r['status'] != 'ok':
            continue
        m = by.get(('MorphKGCLatest1P', r['case']))
        if not m or m['status'] != 'ok':
            continue
        if r['harness_median_s'] >= PAIR_MAX_S or m['harness_median_s'] >= PAIR_MAX_S:
            continue
        out.append({'case': r['case'], 'family': r['family'],
                    'comunica_s': r['harness_median_s'], 'morph1p_s': m['harness_median_s'],
                    'ratio': round(r['harness_median_s'] / m['harness_median_s'], 3),
                    'comunica_cpu_s': r['cpu_s'], 'morph1p_cpu_s': m['cpu_s']})
    rs = [p['ratio'] for p in out]
    return {'max_s': PAIR_MAX_S, 'n': len(out), 'median_ratio': med(rs),
            'min_ratio': min(rs, default=None), 'max_ratio': max(rs, default=None), 'pairs': out}


def main():
    runs = [json.loads(l) for l in open(os.path.join(RES, 'runs.jsonl')) if l.strip()]
    main_runs = list(runs)
    p1 = os.path.join(RES, 'runs_1p.jsonl')
    if os.path.exists(p1):
        runs += [json.loads(l) for l in open(p1) if l.strip()]
    exp = json.load(open(os.path.join(RES, 'expected.json')))
    pub = json.load(open(os.path.join(RES, 'published.json')))['cases'] \
        if os.path.exists(os.path.join(RES, 'published.json')) else {}
    insts = instances()
    by = defaultdict(list)
    for r in runs:
        by[(r['engine'], r['case'])].append(r)
    rows = []
    for (eng, key), rs in sorted(by.items(), key=lambda kv: (kv[0][1], kv[0][0])):
        rs = sorted(rs, key=lambda r: r['rep'])
        ok = [r for r in rs if r['status'] == 'ok']
        executed = [r for r in rs if r['status'] not in ('skipped', 'not_run')]
        statuses = sorted({r['status'] for r in executed}) or sorted({r['status'] for r in rs})
        status = 'ok' if executed and len(ok) == len(executed) else (
            [s for s in ('timeout', 'failed') if s in statuses] or statuses)[0]
        e = exp.get(key, {})
        distinct = next((r.get('distinct_lines') for r in ok if r.get('distinct_lines') is not None), None)
        lines = sorted({r.get('output_lines') for r in ok})
        if not ok:
            check = None
        elif e.get('expected') is None:
            check = 'n/a'
        else:
            check = 'ok' if distinct == e['expected'] and lines == [distinct] else 'differs'
        err = next((r.get('error_tail') for r in executed if r['status'] != 'ok' and r.get('error_tail')), None)
        row = {
            'engine': eng, 'engine_label': ENGINES[eng], 'case': key, 'family': rs[0]['family'],
            'rows': rs[0]['rows'], 'instances': insts.get(key, []),
            'runs_planned': len(rs), 'runs_executed': len(executed), 'runs_ok': len(ok), 'status': status,
            'reason': next((r.get('reason') for r in rs if r.get('reason')), None),
            'harness_median_s': med([r.get('harness_step_s') for r in ok]),
            'harness_min_s': min((r['harness_step_s'] for r in ok), default=None),
            'harness_max_s': max((r['harness_step_s'] for r in ok), default=None),
            'engine_median_s': med([r.get('engine_wall_s') for r in ok]),
            'engine_min_s': min((r['engine_wall_s'] for r in ok), default=None),
            'engine_max_s': max((r['engine_wall_s'] for r in ok), default=None),
            'peak_rss_mb': med([r.get('peak_tree_rss_mb') for r in ok]),
            'peak_pss_mb': med([r.get('peak_tree_pss_mb') for r in ok]),
            'cpu_s': med([r.get('cpu_s') for r in ok]),
            'triples_distinct': distinct, 'output_lines': lines[0] if len(lines) == 1 else lines or None,
            'expected': e.get('expected'), 'count_check': check,
            'failed_after_s': next((r.get('engine_wall_s') for r in executed if r['status'] != 'ok'), None),
            'failed_peak_rss_mb': next((r.get('peak_tree_rss_mb') for r in executed if r['status'] != 'ok'), None),
            'error': err[-3:] if err else None,
            'host_cpu': sorted({r.get('host_cpu') or PRE_RESTART_CPU for r in executed}) or None,
            'notes': sorted({r['note'] for r in rs if r.get('note')}) or None,
            'reference_check': next((r.get('reference_check') for r in ok if 'reference_check' in r), None),
            'reference_engine': next((r.get('reference_engine') for r in ok if 'reference_engine' in r), None),
        }
        rows.append(row)
    summary = {
        'env': {
            'machine': '4 vCPU VM, 15 GiB RAM, no swap, Ubuntu 24.04, kernel 6.18. Runs up to the restart '
                       '(raw <=100K, duplicates, empty, mappings except Morph-KGC mappings_30_5): Intel Xeon '
                       'Processor @ 2.30GHz; after the restart (everything else): Intel Xeon Processor @ 2.10GHz '
                       '(per-run field host_cpu). See equivalence_check.',
            'docker': 'Docker Engine 29.9.3 (cgroup v1, overlayfs)',
            'harness': 'KROWN executor of kg-construct/kgc-challenge track_2_performance at df475f9 '
                       '(Executor.run + Collector, 0.1 s sampling), two added executor classes, cooldown 5 s instead of 15 s',
            'engines': ENGINES, 'timeout_s': 600,
            'repetitions': '3 for instances up to 100K rows, 1 above',
        },
        'rows': rows, 'expected': exp, 'published': pub,
        'equivalence_check': equivalence(main_runs),
        'morph_oneproc': oneproc(by),
        'drift_check': drift(main_runs),
        'single_core_pairs': pairs(rows),
    }
    json.dump(summary, open(os.path.join(RES, 'summary.json'), 'w'), indent=1)
    cols = ['engine', 'family', 'case', 'instance_ids', 'parameters', 'rows', 'runs_executed', 'runs_ok', 'status',
            'harness_median_s', 'harness_min_s', 'harness_max_s', 'engine_median_s', 'engine_min_s',
            'engine_max_s', 'peak_rss_mb', 'peak_pss_mb', 'cpu_s', 'triples_distinct', 'expected',
            'count_check', 'reference_check', 'reason', 'host_cpu']
    with open(os.path.join(RES, 'summary.csv'), 'w', newline='') as f:
        w = csv.writer(f)
        w.writerow(cols)
        for r in rows:
            w.writerow([r['engine'], r['family'], r['case'],
                        ' '.join(i['id'] for i in r['instances']),
                        json.dumps(r['instances'][0]['parameters'] if r['instances'] else {}),
                        r['rows'], r['runs_executed'], r['runs_ok'], r['status'],
                        *[' / '.join(r[c]) if isinstance(r[c], list) else r[c] for c in cols[9:]]])
    # correctness
    comps = {}
    if os.path.exists(os.path.join(RES, 'compare.jsonl')):
        for l in open(os.path.join(RES, 'compare.jsonl')):
            if l.strip():
                c = json.loads(l)
                comps[c['case']] = c
    corr = []
    keys = sorted({r['case'] for r in rows})
    for k in keys:
        rr = {r['engine']: r for r in rows if r['case'] == k}
        c = comps.get(k, {})
        bn = {r['engine']: r.get('blank_node_lines') for r in runs if r['case'] == k and r.get('blank_node_lines') is not None}
        corr.append({'case': k, 'family': rr[next(iter(rr))]['family'], 'expected': exp.get(k, {}).get('expected'),
                     'expected_method': exp.get(k, {}).get('method'),
                     **{f'{e}_distinct': rr.get(e, {}).get('triples_distinct') for e in ENGINES},
                     **{f'{e}_status': rr.get(e, {}).get('status') for e in ENGINES},
                     **{f'{e}_count_check': rr.get(e, {}).get('count_check') for e in ENGINES},
                     'sets_identical': c.get('identical'), 'set_compare': c or None,
                     'blank_node_lines': bn})
    json.dump(corr, open(os.path.join(RES, 'correctness.json'), 'w'), indent=1)
    print(f'{len(rows)} rows -> summary.json, summary.csv; {len(corr)} cases -> correctness.json')


if __name__ == '__main__':
    main()
