#!/usr/bin/env python3
"""Expected number of distinct triples/quads per case.

- raw, duplicates, empty values, mappings, named graphs: closed formula from
  the instance parameters (plus a check of the CSV header for references to
  columns that the generator did not create).
- joins (all four families): the result of the join depends on the random
  sampling in the generator, so the expected count is computed independently
  from the generated CSV files with pandas: the number of distinct
  (child subject, parent subject) pairs whose join columns are all equal.
  This is the only output of those mappings (the parent triples map has no
  predicate-object maps and no class).

Usage: expected.py <case dir> [...]   -> prints JSON per case
"""
import json, os, re, sys
import pandas as pd


def read(case, f):
    return pd.read_csv(os.path.join(case, 'data', 'shared', f), dtype=str,
                       keep_default_na=False)


def header(case, f='data.csv'):
    with open(os.path.join(case, 'data', 'shared', f)) as fh:
        return fh.readline().strip().split(',')


def join_pairs(case, keys, child_tpl='table1', parent_tpl='table2'):
    d1 = read(case, 'data1.csv')
    d2 = read(case, 'data2.csv')
    d1 = pd.DataFrame({'id_c': d1['id'], **{k: d1[k] for k in keys}})
    d2 = pd.DataFrame({'id_p': d2['id'], **{k: d2[k] for k in keys}})
    m = d1.merge(d2, on=keys)
    pairs = (child_tpl + '/' + m['id_c']) + ' ' + (parent_tpl + '/' + m['id_p'])
    return int(pairs.nunique()), int(len(m))


def expected(case):
    key = os.path.basename(case.rstrip('/'))
    meta = json.load(open(os.path.join(case, 'metadata.json')))
    r = {'case': key, 'name': meta['name']}
    if m := re.fullmatch(r'raw_(\d+)_(\d+)_(\d+)', key):
        n, p = int(m[1]), int(m[2])
        r.update(expected=n * p, method='formula N*P')
    elif m := re.fullmatch(r'duplicates_([\d.]+)_percentage', key):
        n, p, pct = 100000, 20, float(m[1])
        dup = int(n * pct / 100.0)
        r.update(expected=p * (n - dup) + (p if dup > 0 else 0),
                 method='formula P*(N-dupRows) + P (all duplicate rows collapse to one subject)')
    elif m := re.fullmatch(r'empty_([\d.]+)_percentage', key):
        n, p, pct = 100000, 20, float(m[1])
        nul = int(n * pct / 100.0)
        d = read(case, 'data.csv')
        empties = int((d[[f'p{i}' for i in range(1, p + 1)]] == '').sum().sum())
        r.update(expected=n * p, method='formula N*P: the generator writes the string "NULL", '
                 'not an empty cell, and the mapping declares no null value, so "NULL" is an ordinary value',
                 expected_if_NULL_were_null=p * (n - nul), empty_cells_in_csv=empties)
    elif m := re.fullmatch(r'mappings_(\d+)_(\d+)', key):
        tms, poms, n = int(m[1]), int(m[2]), 100000
        r.update(expected=tms * n * poms, method='formula TMs*N*POMs (subjects table/{p_i} differ per TM)')
    elif m := re.fullmatch(r'namedgraph_(\d+)SM-NG_(\d+)POM-NG_(\d+)TM_(\d+)POM_(\w+)', key):
        ngs, ngpom, tms, poms = map(int, m.groups()[:4])
        n = 1000000
        cols = set(header(case))
        missing = sorted({f'p{i}' for i in range(1, max(poms, ngpom) + 1)} - cols,
                         key=lambda c: int(c[1:]))
        r.update(expected=n * poms * ngpom if ngpom else n * poms,
                 method='formula N*POMs*graphMaps (each POM has graphMaps {p1}..{p_NG})')
        if missing:
            r.update(expected=None, missing_columns=missing,
                     formula_if_columns_existed=n * poms * ngpom,
                     method='undefined: the mapping references columns the generator did not create '
                            f'({missing[0]}..{missing[-1]}; data has p1..p20)')
    elif m := re.fullmatch(r'joins_perc_1-1_([\d.]+)', key):
        c, raw = join_pairs(case, ['id'])
        r.update(expected=c, join_rows=raw, method='pandas join on id')
    elif m := re.fullmatch(r'joins_duplicates_(\d+)_([\d.]+)', key):
        c, raw = join_pairs(case, ['p1'])
        r.update(expected=c, join_rows=raw, method='pandas join on p1')
    elif m := re.fullmatch(r'joins_relations_(\d+)-(\d+)_([\d.]+)', key):
        c, raw = join_pairs(case, ['p1'], 'table1', 'table1')
        r.update(expected=c, join_rows=raw, method='pandas join on p1 (both maps use template table1/{id})')
    elif m := re.fullmatch(r'joins_mutiple_(\d+)-(\d+)_(\d+)jc_([\d.]+)', key):
        jc = int(m[3])
        c, raw = join_pairs(case, [f'p{i}' for i in range(1, jc + 1)], 'table1', 'table1')
        r.update(expected=c, join_rows=raw, method=f'pandas join on p1..p{jc} (both maps use template table1/{{id}})')
    else:
        r.update(expected=None, method='unknown case')
    return r


if __name__ == '__main__':
    for c in sys.argv[1:]:
        print(json.dumps(expected(c)), flush=True)
