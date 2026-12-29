#!/usr/bin/env python3
"""Builds report.html from report.template.html, the results of both benchmarks, and the results of earlier sessions.

  python3 build.py            writes report.html
  python3 build.py --digest   also prints the numbers that the text of the template uses

page-2026-12-22.*.json hold the medians of the runs of November and December, which ran on other machines. The report
only shows them in the table of all results."""
import collections, json, os, statistics as st, sys
from krown_labels import FAMILIES, FAMILY_KEYS, PANELS, esc, family_of, fmt_mb, fmt_n, fmt_s, label, ng, order_key, x_label

D = os.path.dirname(os.path.abspath(__file__))
SYN, KR = os.path.join(D, '../synthetic/results'), os.path.join(D, '../krown/results')
jsonl = lambda path: [json.loads(l) for l in open(path) if l.strip()] if os.path.exists(path) else []
med = lambda xs: st.median(xs) if xs else None
WL = ['pom1-csv', 'pom5-csv', 'pom20-csv', 'join-csv', 'pom1-json', 'pom5-json', 'pom20-json', 'join-json']
SIZES = [1000, 10000, 100000, 1000000]
PER_ROW = {'pom1': 2, 'pom5': 6, 'pom20': 21, 'join': 3.2}

# ---- synthetic: page id -> id in the ledger
SYN_ENGINES = {'mapping': 'main', 'comunica': 'draft', 'previous': 'previous', 'rocketrml': 'rocketrml', 'comake': 'comake', 'flexrml': 'flexrml', 'rmlmapper': 'rmlmapper'}


def synthetic():
    runs = collections.defaultdict(list)
    for r in jsonl(os.path.join(SYN, 'runs.jsonl')):
        runs[r['engine'], r['workload'], r['size']].append(r)
    rows = []
    for page, engine in SYN_ENGINES.items():
        for w in WL:
            failed = None
            for size in SIZES:
                rs = runs.get((engine, w, size), [])
                if not rs and not failed:
                    continue
                expected = round(PER_ROW[w.split('-')[0]] * size)
                row = {'engine': page, 'workload': w, 'size': size, 'runs': len(rs), 'expected': expected}
                ok = [r for r in rs if r['status'] == 'ok']
                row['okRuns'] = len(ok)
                if ok and len(ok) == len(rs):
                    wall, mem, mapped = [r['wallMs'] / 1000 for r in ok], [r['maxRssKB'] / 1024 for r in ok], [r['mapMs'] / 1000 for r in ok]
                    row.update(status='ok', quads=ok[0]['quads'], countOk=True, wallMedS=med(wall), wallMinS=min(wall), wallMaxS=max(wall),
                               mapMedS=med(mapped), rssMedMB=med(mem), rssMinMB=min(mem), rssMaxMB=max(mem), tputWall=ok[0]['quads'] / med(wall))
                elif rs:
                    bad = next(r for r in rs if r['status'] != 'ok')
                    row.update(status=bad['status'], error=bad.get('error'))
                    failed = size
                else:
                    row.update(status='skipped', error=f'not run: failed at {failed:,} rows')
                rows.append(row)
    return rows


# ---- KROWN: page id -> engine in the ledger
KR_ENGINES = {'mapping': 'ComunicaMain', 'comunica': 'ComunicaDraftRerun', 'morph8': 'MorphKGCLatest', 'morph1': 'MorphKGCLatest1P'}


def krown():
    expected = json.load(open(os.path.join(KR, 'expected.json')))
    runs = collections.defaultdict(list)
    for r in jsonl(os.path.join(KR, 'runs_2026-12-29.jsonl')):
        runs[r['engine'], r['case']].append(r)
    november = collections.defaultdict(list)
    for r in jsonl(os.path.join(KR, 'runs.jsonl')):
        november[r['engine'], r['case']].append(r)
    cases = sorted({k for _, k in november}, key=lambda k: (FAMILY_KEYS.index(family_of(k)), order_key(k)))
    out = {}
    for case in cases:
        for page, engine in KR_ENGINES.items():
            rs = runs.get((engine, case), [])
            if not rs and page == 'comunica':
                # The draft is not run again where it reached its limit of 2^23 quads in November
                rs = [r for r in november['ComunicaRML', case] if r['status'] != 'ok']
            done = [r for r in rs if r['status'] not in ('skipped', 'not_run')]
            ok = [r for r in done if r['status'] == 'ok']
            if not rs:
                out[page, case] = {'status': 'not run', 'n': 0}
            elif ok and len(ok) == len(done):
                t = [r['harness_step_s'] for r in ok]
                exp = expected[case].get('expected')
                out[page, case] = {'status': 'ok', 'n': len(ok), 't': med(t), 'lo': min(t), 'hi': max(t), 'cpu': med([r['cpu_s'] for r in ok]),
                                   'rss': med([r['peak_tree_rss_mb'] for r in ok]), 'pss': med([r['peak_tree_pss_mb'] for r in ok]),
                                   'count': exp is None or all(r['output_lines'] == exp for r in ok) and any(r.get('distinct_lines') == exp for r in ok),
                                   'reference': next((r['reference_check'] for r in ok if 'reference_check' in r), None)}
            else:
                states = [r['status'] for r in (done or rs)]
                out[page, case] = {'status': next((s for s in ('timeout', 'failed') if s in states), states[0]), 'n': len(ok)}
    return cases, out, expected


def krown_data(cases, res):
    panels = []
    for pid, fam, title, xdesc, keep, connect in PANELS:
        keys = sorted([k for k in cases if family_of(k) == fam and (keep is None or keep(k))], key=ng if fam == 'named-graphs' else order_key)
        if pid == 'raw':
            keys.sort(key=lambda k: (int(k.split('_')[1]) * int(k.split('_')[2]), int(k.split('_')[1])))
        series = {}
        for page in KR_ENGINES:
            series[page] = []
            for k in keys:
                r = res[page, k]
                p = {'x': k, 'st': r['status'], 'n': r['n']}
                if r['status'] == 'ok':
                    p.update(t=r['t'], tlo=r['lo'], thi=r['hi'], rss=r['rss'], pss=r['pss'])
                elif r['status'] == 'failed':
                    p['why'] = 'missing columns' if fam == 'named-graphs' else 'error'
                series[page].append(p)
        panels.append({'id': pid, 'title': title, 'sub': xdesc, 'connect': connect, 'xs': [{'k': k, 's': x_label(pid, k), 'l': label(k)} for k in keys], 'series': series})
    return {'panels': panels, 'timeout_s': 600}


def ratios(cases, res, a, b):
    return {k: res[a, k]['t'] / res[b, k]['t'] for k in cases if res[a, k]['status'] == res[b, k]['status'] == 'ok'}


def stats(xs):
    xs = list(xs)
    return f'{med(xs):.2f}× <span class="muted">({min(xs):.2f}–{max(xs):.2f}) n={len(xs)}</span>' if xs else '–'


def family_table(cases, res):
    pairs = [('mapping', 'comunica'), ('mapping', 'morph1'), ('mapping', 'morph8'), ('comunica', 'morph1')]
    head = ''.join(f'<th class="num">{t}</th>' for t in ('Instances', 'Completed: current / draft / Morph 8P / Morph 1P', 'Current ÷ draft', 'Current ÷ Morph 1P', 'Current ÷ Morph 8P', 'Draft ÷ Morph 1P'))
    body = []
    for fam in [*FAMILY_KEYS, None]:
        keys = [k for k in cases if fam in (None, family_of(k))]
        completed = ' / '.join(str(sum(res[p, k]['status'] == 'ok' for k in keys)) for p in KR_ENGINES)
        body.append(f'<tr><td>{fam or "<b>All</b>"}</td><td class="num">{len(keys)}</td><td class="num">{completed}</td>'
                    + ''.join(f'<td class="num">{stats(ratios(keys, res, a, b).values())}</td>' for a, b in pairs) + '</tr>')
    return f'<div class="tbl-wrap"><table><thead><tr><th>Family</th>{head}</tr></thead><tbody>{"".join(body)}</tbody></table></div>'


def full_table(cases, res, expected):
    published = json.load(open(os.path.join(KR, 'published.json')))['cases']
    def time(r):
        return f'<td class="num">{fmt_s(r["t"])}</td>' if r['status'] == 'ok' else f'<td class="num"><span class="pill {"bad" if r["status"] in ("timeout", "failed") else "na"}">{r["status"]}</span></td>'
    memory = lambda r, key='rss': f'<td class="num">{fmt_mb(r.get(key))}</td>'
    def pub(p, first):
        style = ' style="border-left:2px solid var(--rule)"' if first else ''
        if not p:
            return f'<td class="num muted"{style}>–</td>'
        t = fmt_s(p['median_s'])
        return f'<td class="num"{style}>' + (f'<span class="pill warn" title="{esc(p["doubtful"])}">{t} ?</span>' if p.get('doubtful') else t) + '</td>'
    ratio = ratios(cases, res, 'mapping', 'comunica')
    rows = []
    for k in cases:
        m, c, m8, m1 = (res[p, k] for p in KR_ENGINES)
        ok = [r for r in (m, c, m8, m1) if r['status'] == 'ok']
        exp = expected[k].get('expected')
        check = '–' if not ok else '<span class="pill na">undefined</span>' if exp is None else \
            '<span class="pill ok">ok</span>' if all(r.get('count', True) and r.get('reference') is not False for r in ok) else '<span class="pill warn">differs</span>'
        rows.append(f'<tr><td>{family_of(k)}</td><td>{esc(label(k))}</td><td class="num">{fmt_n(exp) if exp is not None else "undefined"}</td>{time(m)}<td class="num">{f"{ratio[k]:.2f}×" if k in ratio else "–"}</td>{time(c)}{time(m8)}{time(m1)}'
                    f'{memory(m)}{memory(c)}{memory(m8)}{memory(m8, "pss")}{memory(m1)}<td>{check}</td>'
                    + ''.join(pub(published.get(k, {}).get(e), i == 0) for i, e in enumerate(('SDM-RDFizer', 'CARML', 'CARML-reactive'))) + '</tr>')
    head = '<th>Family</th><th>Instance</th>' + ''.join(f'<th class="num">{t}</th>' for t in ('Expected triples', 'Current', '÷ draft', 'Draft', 'Morph 8P', 'Morph 1P', 'RSS current', 'RSS draft', 'RSS Morph 8P', 'PSS Morph 8P', 'RSS Morph 1P')) \
        + '<th>Check</th><th class="num" style="border-left:2px solid var(--rule)">SDM-RDFizer*</th><th class="num">CARML*</th><th class="num">CARML-reactive*</th>'
    return f'<div class="tbl-wrap" style="max-height:560px"><table><thead><tr>{head}</tr></thead><tbody>{"".join(rows)}</tbody></table></div>'


def digest(rows, cases, res):
    get = {(r['engine'], r['workload'], r['size']): r for r in rows}
    old = json.load(open(os.path.join(D, 'page-2026-12-22.synthetic.json')))
    was = {(r['engine'], r['workload'], r['size']): r for r in old['rows']}
    for size in SIZES[::-1]:
        print(f'\n{size} rows: s (MB); ratio to the draft [on 22 Dec]; ratio to the faster of rocketrml, comake')
        for w in WL:
            cell = lambda e: (lambda r: '-' if not r else f"{r['wallMedS']:.2f} ({r['rssMedMB']:.0f})" if r['status'] == 'ok' else r['status'])(get.get((e, w, size)))
            t = lambda e, src=get: (src.get((e, w, size)) or {}).get('wallMedS')
            js = min([x for x in (t('rocketrml'), t('comake')) if x], default=None)
            div = lambda a, b: f'{a / b:.2f}x' if a and b else '-'
            print(f"  {w:10s} main {cell('mapping'):16s} draft {cell('comunica'):16s} prev {cell('previous'):16s} | main/draft {div(t('mapping'), t('comunica'))}  prev/draft {div(t('previous'), t('comunica'))} [{div(t('mapping', was), t('draft', was))}]  main/prev {div(t('mapping'), t('previous'))} | main/js {div(t('mapping'), js)} draft/js {div(t('comunica'), js)} | "
                  + '  '.join(f'{e} {cell(e)}' for e in ('rocketrml', 'comake', 'flexrml', 'rmlmapper')) + f"  now/nov {'/'.join(div(t(e), t(e, was)) for e in ('comunica', 'rocketrml', 'comake'))}")
    if any(r['status'] == 'ok' for r in res.values()):
        strip = lambda s: s.replace('<span class="muted">', '').replace('</span>', '')
        print('\nKROWN')
        for fam in [*FAMILY_KEYS, None]:
            keys = [k for k in cases if fam in (None, family_of(k))]
            print(f"  {fam or 'all':17s} completed {[sum(res[p, k]['status'] == 'ok' for k in keys) for p in KR_ENGINES]} of {len(keys)}  main/draft {strip(stats(ratios(keys, res, 'mapping', 'comunica').values()))}  main/1P {strip(stats(ratios(keys, res, 'mapping', 'morph1').values()))}  main/8P {strip(stats(ratios(keys, res, 'mapping', 'morph8').values()))}  draft/1P {strip(stats(ratios(keys, res, 'comunica', 'morph1').values()))}")
        for k in cases:
            print('   ', k, ' '.join(f"{p}:{fmt_s(res[p, k]['t']) + '/' + str(round(res[p, k]['rss'])) + 'MB' if res[p, k]['status'] == 'ok' else res[p, k]['status']}" for p in KR_ENGINES), 'WRONG' if any(res[p, k].get('count') is False or res[p, k].get('reference') is False for p in KR_ENGINES) else '')


def main():
    old = json.load(open(os.path.join(D, 'page-2026-12-22.synthetic.json')))
    rows, (cases, res, expected) = synthetic(), krown()
    ledger = jsonl(os.path.join(SYN, 'runs.jsonl')) or [{}]
    correctness = json.load(open(os.path.join(SYN, 'correctness.json'))) if os.path.exists(os.path.join(SYN, 'correctness.json')) else []
    page = {v: k for k, v in SYN_ENGINES.items()}
    correctness = [{**r, 'engine': page[r['engine']]} for r in correctness]
    keep = ('engine', 'workload', 'size', 'runs', 'okRuns', 'status', 'quads', 'countOk', 'wallMedS', 'wallMinS', 'wallMaxS', 'mapMedS', 'rssMedMB', 'tputWall', 'error')
    earlier = [{k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items() if k in keep} for r in old['rows']]
    data = {'env': {'cpu': ledger[0].get('cpu'), 'node': ledger[0].get('node'), 'from': ledger[0].get('at'), 'to': ledger[-1].get('at')},
            'rows': [{k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items()} for r in rows], 'earlier': earlier,
            'correctness': correctness, 'ablation': old['ablation']}
    dump = lambda x: json.dumps(x, separators=(',', ':'), ensure_ascii=False).replace('<', '\\u003c')
    html = open(os.path.join(D, 'report.template.html')).read()
    for mark, text in {'/*DATA*/': dump(data), '/*KROWN-DATA*/': dump(krown_data(cases, res)), '<!--KROWN-FAMILIES-->': family_table(cases, res), '<!--KROWN-ALL-->': full_table(cases, res, expected)}.items():
        if html.count(mark) != 1:
            print(f'template has {html.count(mark)} times {mark}')
        html = html.replace(mark, text)
    open(os.path.join(D, 'report.html'), 'w').write(html)
    print(f'report.html: {len(html) / 1024:.0f} KB')
    if '--digest' in sys.argv:
        digest(rows, cases, res)


main()
