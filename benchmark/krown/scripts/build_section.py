#!/usr/bin/env python3
"""Build the KROWN section of /home/user/rml-benchmark/report.html.

Reads results/summary.json, results/correctness.json, results/published.json
and scripts/section_text.json (the prose and findings, written by hand from
the results). Writes the chart data (one panel per family; three series:
ComunicaRML, MorphKGCLatest, MorphKGCLatest1P) as a JSON script element that
the chart code in report.template.html draws, a per-family summary table, and
a collapsed table of all instances, and stores the HTML string in
/home/user/rml-benchmark/narrative.json under sections.KROWN.
Then run `node build-report.js` in /home/user/rml-benchmark.

Usage: build_section.py [--print]
"""
import html, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'results')
NARR = '/home/user/rml-benchmark/narrative.json'
E1, E2, E3 = 'ComunicaRML', 'MorphKGCLatest', 'MorphKGCLatest1P'
SERIES = [('comunica', E1), ('morph8', E2), ('morph1', E3)]
PUB = ['SDM-RDFizer', 'CARML', 'CARML-reactive']


def family_of(key):
    for prefix, fam in [('raw_', 'raw'), ('duplicates_', 'duplicates'), ('empty_', 'empty'),
                        ('mappings_', 'mappings'), ('joins_perc', 'joins-percentage'),
                        ('joins_duplicates', 'joins-duplicates'), ('joins_relations', 'joins-relation'),
                        ('joins_mutiple', 'joins-multiple'), ('namedgraph_', 'named-graphs')]:
        if key.startswith(prefix):
            return fam
FAMILIES = [
    ('raw', 'Data size (raw data)', 'One triples map, one predicate-object map per column, subject template on <code>id</code>. Rows and columns vary.'),
    ('duplicates', 'Duplicates', '100K rows, 20 columns; the given share of rows is overwritten with the same values, so they collapse to one subject and 20 triples.'),
    ('empty', 'Empty values', '100K rows, 20 columns; the given share of rows is overwritten with the string <code>NULL</code> (not an empty cell, and the mapping declares no null value, so every engine must emit it as a literal).'),
    ('mappings', 'Mappings', '100K rows, 30 columns; 1 to 30 triples maps over the same file, each with 5 predicate-object maps and its own subject template.'),
    ('joins-percentage', 'Joins: share of joinable rows', 'Two files of 100K rows; one referencing object map with one join condition on <code>id</code>; 0 to 100% of the rows match (1-1).'),
    ('joins-duplicates', 'Joins: duplicates in the join', 'Two files of 100K rows; join on <code>p1</code>; the parent file contains groups of 5, 10 or 15 rows with the same id.'),
    ('joins-relation', 'Joins: relation cardinality', 'Two files of 100K rows; join on <code>p1</code> with N-M cardinality, 50% of the rows joinable.'),
    ('joins-multiple', 'Joins: number of join conditions', 'Two files of 100K rows; 5, 10 or 15 join conditions in one referencing object map, N-M cardinality, 50% joinable.'),
    ('named-graphs', 'Named graphs', '1M rows, 20 columns; graph maps <code>http://example.org/graph{p<i>i</i>}</code> on each predicate-object map; the number of predicate-object maps (POM) and graph maps per POM (NG) varies.'),
]


FAMILY_KEYS = [f[0] for f in FAMILIES]


def esc(s):
    return html.escape(str(s), quote=True)


def fmt_n(n):
    if n is None:
        return '–'
    return f'{n:,}'


def fmt_s(s):
    if s is None:
        return '–'
    return f'{s:.2f}' if s < 10 else f'{s:.1f}' if s < 100 else f'{s:.0f}'


def fmt_mb(m):
    if m is None:
        return '–'
    return f'{m / 1024:.2f} GB' if m >= 1024 else f'{m:.0f} MB'


def label(key):
    if m := re.fullmatch(r'raw_(\d+)_(\d+)_0', key):
        n = int(m[1])
        return f"{n // 1000:,}K rows × {m[2]} col" if n < 1_000_000 else f"{n // 1_000_000}M rows × {m[2]} col"
    if m := re.fullmatch(r'duplicates_([\d.]+)_percentage', key):
        return f'{float(m[1]):g}% duplicate rows'
    if m := re.fullmatch(r'empty_([\d.]+)_percentage', key):
        return f'{float(m[1]):g}% NULL rows'
    if m := re.fullmatch(r'mappings_(\d+)_(\d+)', key):
        return f'{m[1]} TM × {m[2]} POM'
    if m := re.fullmatch(r'joins_perc_1-1_([\d.]+)', key):
        return f'1-1, {float(m[1]):g}% joinable'
    if m := re.fullmatch(r'joins_duplicates_(\d+)_([\d.]+)', key):
        return f'{float(m[2]):g}% dup., groups of {m[1]}'
    if m := re.fullmatch(r'joins_relations_(\d+)-(\d+)_([\d.]+)', key):
        return f'{m[1]}-{m[2]}, {float(m[3]):g}%'
    if m := re.fullmatch(r'joins_mutiple_(\d+)-(\d+)_(\d+)jc_([\d.]+)', key):
        return f'{m[1]}-{m[2]}, {m[3]} conditions'
    if m := re.fullmatch(r'namedgraph_(\d+)SM-NG_(\d+)POM-NG_(\d+)TM_(\d+)POM_\w+', key):
        return f'{m[4]} POM × {m[2]} NG'
    return key


def order_key(key):
    nums = [float(x) for x in re.findall(r'\d+(?:\.\d+)?', key)]
    if key.startswith('namedgraph_'):
        return (0 if nums[1] == 1 else 1 if nums[3] == 1 else 2, nums[3], nums[1])
    if key.startswith('raw_'):
        return (nums[0], nums[1])
    if key.startswith('joins_duplicates'):
        return (nums[0] != 10, nums[1], nums[0])
    return tuple(nums)



def short_label(key):
    """x-axis label in a family chart."""
    if m := re.fullmatch(r'raw_(\d+)_(\d+)_0', key):
        n = int(m[1])
        return (f'{n // 1000}K' if n < 1_000_000 else f'{n // 1_000_000}M') + f'\n×{m[2]}'
    if m := re.fullmatch(r'(?:duplicates|empty)_([\d.]+)_percentage', key):
        return f'{float(m[1]):g}%'
    if m := re.fullmatch(r'mappings_(\d+)_(\d+)', key):
        return f'{m[1]}'
    if m := re.fullmatch(r'joins_perc_1-1_([\d.]+)', key):
        return f'{float(m[1]):g}%'
    if m := re.fullmatch(r'joins_duplicates_(\d+)_([\d.]+)', key):
        return f'{float(m[2]):g}%\ng{m[1]}'
    if m := re.fullmatch(r'joins_relations_(\d+)-(\d+)_([\d.]+)', key):
        return f'{m[1]}-{m[2]}'
    if m := re.fullmatch(r'joins_mutiple_(\d+)-(\d+)_(\d+)jc_([\d.]+)', key):
        return f'{m[1]}-{m[2]}\n{m[3]}'
    return key  # named graphs: see x_label


# family panels: (id, family, title, x description, key filter, connect points)
def ng(key):
    m = re.fullmatch(r'namedgraph_(\d+)SM-NG_(\d+)POM-NG_(\d+)TM_(\d+)POM_\w+', key)
    return int(m[4]), int(m[2])  # POMs, graph maps per POM


PANELS = [
    ('raw', 'raw', 'Data size', 'rows × columns (1 POM per column)', None, True),
    ('duplicates', 'duplicates', 'Duplicates', 'share of duplicate rows (100K × 20)', None, True),
    ('empty', 'empty', 'Empty values', 'share of NULL rows (100K × 20)', None, True),
    ('mappings', 'mappings', 'Mappings', 'triples maps, 5 POMs each (100K rows)', None, True),
    ('jperc', 'joins-percentage', 'Joins: joinable share', 'share of rows that join, 1-1 (100K)', None, True),
    ('jdup', 'joins-duplicates', 'Joins: duplicates', 'joinable share, group size g (100K)', None, False),
    ('jrel', 'joins-relation', 'Joins: cardinality', 'N-M relation, 50% joinable (100K)', None, False),
    ('jmul', 'joins-multiple', 'Joins: join conditions', 'N-M relation, number of conditions (100K)', None, False),
    ('ngpom', 'named-graphs', 'Named graphs: POMs', 'POMs, 1 graph map each (1M rows)', lambda k: ng(k)[1] == 1, True),
    ('ngng', 'named-graphs', 'Named graphs: graph maps', 'graph maps per POM, 1 POM (1M rows)', lambda k: ng(k)[0] == 1, True),
    ('ng5', 'named-graphs', 'Named graphs: 5 graph maps', 'POMs, 5 graph maps each (1M rows)', lambda k: ng(k)[1] == 5, True),
]


def x_label(panel_id, key):
    if panel_id in ('ngpom', 'ng5'):
        return str(ng(key)[0])
    if panel_id == 'ngng':
        return str(ng(key)[1])
    return short_label(key)


def chart_data(rows):
    by = {(r['engine'], r['case']): r for r in rows}
    panels = []
    for pid, fam, title, xdesc, filt, connect in PANELS:
        keys = sorted({r['case'] for r in rows if r['family'] == fam and (filt is None or filt(r['case']))},
                      key=(lambda k: ng(k)) if fam == 'named-graphs' else order_key)
        if pid == 'raw':  # by number of triples
            keys.sort(key=lambda k: (int(k.split('_')[1]) * int(k.split('_')[2]), int(k.split('_')[1])))
        series = {}
        for sid, eng in SERIES:
            pts = []
            for k in keys:
                r = by.get((eng, k))
                if r is None:
                    pts.append({'x': k, 'st': 'not run'})
                    continue
                p = {'x': k, 'st': r['status'], 'n': r['runs_ok']}
                if r['status'] == 'ok':
                    p.update(t=r['harness_median_s'], tlo=r['harness_min_s'], thi=r['harness_max_s'],
                             rss=r['peak_rss_mb'], pss=r['peak_pss_mb'])
                elif r['status'] == 'failed':
                    p['why'] = 'missing columns' if fam == 'named-graphs' else 'error'
                pts.append(p)
            series[sid] = pts
        panels.append({'id': pid, 'title': title, 'sub': xdesc, 'connect': connect,
                       'xs': [{'k': k, 's': x_label(pid, k), 'l': label(k)} for k in keys], 'series': series})
    return panels


def t_cell(r, cls='num'):
    if r is None:
        return f'<td class="{cls}">–</td>'
    st = r['status']
    if st == 'ok':
        return f'<td class="{cls}">{fmt_s(r["harness_median_s"])}</td>'
    pill = {'timeout': 'bad', 'failed': 'bad'}.get(st, 'na')
    return f'<td class="{cls}"><span class="pill {pill}">{esc(st)}</span></td>'


def m_cell(r):
    if r is None or r['status'] != 'ok':
        return '<td class="num">–</td>'
    return f'<td class="num">{fmt_mb(r["peak_rss_mb"])}</td>'


def check_cell(key, rs, corr):
    """Count check per engine, set comparison (Comunica vs Morph-KGC 8) and the
    one-process output hash against the reference output."""
    c = corr.get(key, {})
    ok = [r for r in rs if r and r['status'] == 'ok']
    if not ok:
        return '<td>–</td>'
    if c.get('expected') is None:
        return '<td><span class="pill na">undefined</span></td>'
    bad = [r for r in ok if r['count_check'] != 'ok']
    bad += [r for r in ok if r['engine'] == E3 and r.get('reference_check') is False]
    if c.get('sets_identical') is False:
        bad.append('set')
    if bad:
        return '<td><span class="pill warn">differs</span></td>'
    return '<td><span class="pill ok">ok</span></td>'


def pub_cell(p):
    if p is None:
        return '<td class="num muted">–</td>'
    t = fmt_s(p['median_s'])
    if p.get('doubtful'):
        return f'<td class="num"><span class="pill warn" title="{esc(p["doubtful"])}">{t} ?</span></td>'
    return f'<td class="num">{t}</td>'


def full_table(rows, corr, pub, exp):
    by = {(r['engine'], r['case']): r for r in rows}
    keys = sorted({r['case'] for r in rows if r['engine'] == E1},
                  key=lambda k: (FAMILY_KEYS.index(family_of(k)), order_key(k)))
    h = ['<div class="tbl-wrap" style="max-height:560px"><table>',
         '<thead><tr><th>Family</th><th>Instance</th><th class="num">Expected triples</th>'
         '<th class="num">Comunica</th><th class="num">Morph 8P</th><th class="num">Morph 1P</th>'
         '<th class="num">RSS Comunica</th><th class="num">RSS Morph 8P</th><th class="num">PSS Morph 8P</th><th class="num">RSS Morph 1P</th>'
         '<th>Check</th><th class="num" style="border-left:2px solid var(--rule)">SDM-RDFizer*</th>'
         '<th class="num">CARML*</th><th class="num">CARML-reactive*</th></tr></thead><tbody>']
    for k in keys:
        r1, r2, r3 = (by.get((e, k)) for e in (E1, E2, E3))
        e = exp.get(k, {}).get('expected')
        p = pub.get(k, {})
        pss = f'<td class="num">{fmt_mb(r2["peak_pss_mb"])}</td>' if r2 and r2['status'] == 'ok' else '<td class="num">–</td>'
        h.append(f'<tr><td>{esc(family_of(k))}</td><td>{esc(label(k))}</td>'
                 f'<td class="num">{fmt_n(e) if e is not None else "undefined"}</td>'
                 f'{t_cell(r1)}{t_cell(r2)}{t_cell(r3)}{m_cell(r1)}{m_cell(r2)}{pss}{m_cell(r3)}'
                 f'{check_cell(k, (r1, r2, r3), corr)}'
                 f'{pub_cell(p.get(PUB[0])).replace("<td", "<td style=\"border-left:2px solid var(--rule)\"", 1)}'
                 f'{pub_cell(p.get(PUB[1]))}{pub_cell(p.get(PUB[2]))}</tr>')
    h.append('</tbody></table></div>')
    return '\n'.join(h)


def ratio_stats(xs):
    import statistics
    if not xs:
        return '–'
    return f'{statistics.median(xs):.2f}× <span class="muted">({min(xs):.2f}–{max(xs):.2f})</span>'


def family_table(rows, pairs):
    by = {(r['engine'], r['case']): r for r in rows}
    h = ['<div class="tbl-wrap"><table>',
         '<thead><tr><th>Family</th><th class="num">Instances</th><th class="num">Completed: Comunica / Morph 8P / Morph 1P</th>'
         '<th class="num">Comunica ÷ Morph 8P</th><th class="num">Comunica ÷ Morph 1P, back to back</th></tr></thead><tbody>']
    tot = [0, 0, 0, 0]
    all8, allp = [], []
    for fam in FAMILY_KEYS:
        keys = sorted({r['case'] for r in rows if r['family'] == fam and r['engine'] == E1})
        if not keys:
            continue
        done = [sum(1 for k in keys if by.get((e, k)) and by[(e, k)]['status'] == 'ok') for e in (E1, E2, E3)]
        r8 = [by[(E1, k)]['harness_median_s'] / by[(E2, k)]['harness_median_s'] for k in keys
              if by[(E1, k)]['status'] == 'ok' and by.get((E2, k)) and by[(E2, k)]['status'] == 'ok']
        rp = [p['ratio'] for p in pairs['pairs'] if p['family'] == fam]
        all8 += r8
        allp += rp
        tot = [tot[0] + len(keys)] + [tot[i + 1] + done[i] for i in range(3)]
        h.append(f'<tr><td>{esc(fam)}</td><td class="num">{len(keys)}</td><td class="num">{done[0]} / {done[1]} / {done[2]}</td>'
                 f'<td class="num">{ratio_stats(r8)}</td><td class="num">{ratio_stats(rp)}'
                 f'{" <span class=muted>n=" + str(len(rp)) + "</span>" if rp else ""}</td></tr>')
    h.append(f'<tr><td><b>All</b></td><td class="num">{tot[0]}</td><td class="num">{tot[1]} / {tot[2]} / {tot[3]}</td>'
             f'<td class="num">{ratio_stats(all8)} <span class="muted">n={len(all8)}</span></td>'
             f'<td class="num">{ratio_stats(allp)} <span class="muted">n={len(allp)}</span></td></tr>')
    h.append('</tbody></table></div>')
    return '\n'.join(h)


CHART_BLOCK = """<div class="controls">
  <div class="seg" id="kMetric" role="group" aria-label="Measure">
    <button type="button" data-m="t" aria-pressed="true">Time</button><button type="button" data-m="rss" aria-pressed="false">Peak RSS</button><button type="button" data-m="pss" aria-pressed="false">Peak PSS</button>
  </div>
</div>
<div class="legend" id="kLegend"></div>
<div class="charts" id="kCharts"></div>"""


def main():
    summary = json.load(open(os.path.join(RES, 'summary.json')))
    corr = {c['case']: c for c in json.load(open(os.path.join(RES, 'correctness.json')))}
    pub = json.load(open(os.path.join(RES, 'published.json')))['cases']
    text = json.load(open(os.path.join(ROOT, 'scripts', 'section_text.json')))
    rows, exp = summary['rows'], summary['expected']
    pairs = summary['single_core_pairs']
    data = {'panels': chart_data(rows), 'timeout_s': summary['env']['timeout_s']}
    parts = [text['intro'], text['findings'], CHART_BLOCK, text['chart_note'],
             '<script type="application/json" id="krown-data">'
             + json.dumps(data, separators=(',', ':'), ensure_ascii=False).replace('<', '\\u003c') + '</script>',
             '<h3>Per family</h3>', family_table(rows, pairs), text['family_table_note'],
             '<details><summary>All 65 instances (median seconds, peak memory, checks, published values)</summary>',
             full_table(rows, corr, pub, exp), text['table_note'], '</details>',
             '<h3>Limitations</h3>', text['limits']]
    section = '\n'.join(parts)
    if '--print' in sys.argv:
        print(section)
        return
    narr = json.load(open(NARR))
    narr['sections']['KROWN'] = section
    with open(NARR, 'w') as f:
        json.dump(narr, f, indent=1, ensure_ascii=False)
    print(f'narrative.json: sections.KROWN = {len(section)} chars')


if __name__ == '__main__':
    main()
