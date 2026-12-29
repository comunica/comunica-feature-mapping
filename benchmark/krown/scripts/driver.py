#!/usr/bin/env python3
"""Resumable benchmark driver.

Runs every generated case for every engine through the official KROWN
executor (harness/bench_executor/executor.py: Executor.run, which starts the
engine's Docker container, samples host metrics with the official Collector
and writes results/run_N/metrics.csv). One measurement at a time.

After each run it reads the in-container measurement (/data/measure.json,
written by images/common/measure.py), the official step duration from
metrics.csv, counts the output lines, and (first successful run per engine and
case) the distinct lines and a hash of the sorted distinct lines. When both
engines have produced an output for a case, the two sorted sets are compared
and the result is appended to results/compare.jsonl. Outputs are then deleted.

Appends one JSON line per run to results/runs.jsonl; finished runs are
skipped on restart.

Usage: .venv/bin/python scripts/driver.py [--only REGEX] [--max-rows N] [--plan]
                                         [--engines E1,E2] [--ledger FILE]

--engines selects engines (default ComunicaRML,MorphKGCLatest). The extra
engine MorphKGCLatest1P is Morph-KGC with number_of_processes = 1; it uses its
own case tree cases/MorphKGCLatest1P (scripts/make_1p_tree.py: metadata.json
copied, data/shared hard-linked to the MorphKGCLatest files), so the official
executor writes its results/run_N there. --ledger sets the runs file (default
results/runs.jsonl; the one-process runs use results/runs_1p.jsonl). With an
engine list that is not the default pair, set comparison against the other
engine is replaced by comparing the hash of the sorted distinct lines with the
MorphKGCLatest record in results/runs.jsonl (see check_against_reference).
"""
import glob, hashlib, json, os, re, shutil, subprocess, sys, time
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'harness'))
sys.path.insert(0, os.path.join(ROOT, 'scripts'))
import bench_executor.executor as exmod  # noqa: E402
from bench_executor.executor import Executor  # noqa: E402
from expected import expected  # noqa: E402

exmod.WAIT_TIME = int(os.environ.get('KROWN_COOLDOWN', '5'))  # official: 15 s
ENGINES = ['ComunicaRML', 'MorphKGCLatest']
# engine name -> (executor resource, data subdirectory, extra env); the case
# tree is cases/<engine name>
ENGINE_SPEC = {
    'ComunicaRML': ('ComunicaRML', 'comunicarml', {}),
    'MorphKGCLatest': ('MorphKGCLatest', 'morphkgclatest', {}),
    # Morph-KGC with one worker process (separate tree, scripts/make_1p_tree.py)
    'MorphKGCLatest1P': ('MorphKGCLatest', 'morphkgclatest', {'KROWN_MORPH_PROCESSES': '1'}),
    # Comunica re-run back to back with MorphKGCLatest1P (same engine and image)
    'ComunicaRMLPaired': ('ComunicaRML', 'comunicarml', {}),
    # A later version of Comunica, and the draft re-run next to it (trees by scripts/make_comunica_trees.py)
    'ComunicaMain': ('ComunicaRML', 'comunicarml', {'KROWN_COMUNICA_VERSION': 'c508d10'}),
    'ComunicaDraftRerun': ('ComunicaRML', 'comunicarml', {'KROWN_COMUNICA_VERSION': '7082dbf'}),
}
CASES = os.path.join(ROOT, 'cases')
RES = os.path.join(ROOT, 'results')
RUNS = os.path.join(RES, 'runs.jsonl')
COMPARE = os.path.join(RES, 'compare.jsonl')
WORK = os.path.join(ROOT, 'work')
INTERVAL = 0.1
FAMILY_ORDER = ['raw', 'duplicates', 'empty', 'mappings', 'joins-percentage',
                'joins-duplicates', 'joins-relation', 'joins-multiple', 'named-graphs']


def family(key):
    for prefix, fam in [('raw_', 'raw'), ('duplicates_', 'duplicates'), ('empty_', 'empty'),
                        ('mappings_', 'mappings'), ('joins_perc', 'joins-percentage'),
                        ('joins_duplicates', 'joins-duplicates'), ('joins_relations', 'joins-relation'),
                        ('joins_mutiple', 'joins-multiple'), ('namedgraph_', 'named-graphs')]:
        if key.startswith(prefix):
            return fam
    raise ValueError(key)


def rows_of(key):
    if m := re.match(r'raw_(\d+)_', key):
        return int(m[1])
    if key.startswith('namedgraph_'):
        return 1000000
    return 100000


def size_of(key):
    """Monotone size proxy used for ordering and for the skip-after-timeout rule."""
    nums = [float(x) for x in re.findall(r'\d+(?:\.\d+)?', key)]
    if key.startswith('raw_'):
        return nums[0] * nums[1]
    if key.startswith('mappings_'):
        return nums[0] * nums[1]
    if key.startswith('namedgraph_'):
        # SM-NG, POM-NG, TM, POM
        return nums[3] * max(nums[1], 1)
    if key.startswith('joins_mutiple'):
        return nums[0] * 100 + nums[1] * 10 + nums[2]
    return sum(nums)


def load_runs():
    done = {}
    if os.path.exists(RUNS):
        with open(RUNS) as f:
            for line in f:
                if line.strip():
                    r = json.loads(line)
                    done[(r['engine'], r['case'], r['rep'])] = r
    return done


def append(path, rec):
    with open(path, 'a') as f:
        f.write(json.dumps(rec) + '\n')


def sh(cmd):
    return subprocess.run(cmd, shell=True, check=True, capture_output=True, text=True).stdout


def step_duration(metrics_csv):
    """Official KROWN step duration: last minus first sample of step 1."""
    import csv
    ts, ram = [], []
    with open(metrics_csv) as f:
        for row in csv.DictReader(f):
            if row['step'] == '1':
                ts.append(float(row['timestamp']))
                ram.append(int(row['memory_ram']))
    if not ts:
        return None, None
    base = ram[1] if len(ram) > 1 else ram[0]  # row 0 is the all-zero initial row
    return round(ts[-1] - ts[0], 3), round((max(ram) - base) / 1e6, 1)


def host_cpu():
    with open('/proc/cpuinfo') as f:
        for line in f:
            if line.startswith('model name'):
                return line.split(':', 1)[1].strip()


def run_one(engine, key, rep):
    case_dir = os.path.join(CASES, engine, 'csv', key)
    _, sub, env = ENGINE_SPEC[engine]
    os.environ.pop('KROWN_MORPH_PROCESSES', None)
    os.environ.pop('KROWN_COMUNICA_VERSION', None)
    os.environ.update(env)
    with open(os.path.join(case_dir, 'metadata.json')) as f:
        data = json.load(f)
    case = {'directory': case_dir, 'data': data}
    ex = Executor(case_dir, verbose=False)
    mjson = os.path.join(case_dir, 'data', sub, 'measure.json')
    if os.path.exists(mjson):
        os.remove(mjson)
    t0 = time.time()
    ok = ex.run(case, INTERVAL, rep, False)
    host_s = time.time() - t0 - exmod.WAIT_TIME
    run_dir = os.path.join(case_dir, 'results', f'run_{rep}')
    rec = {'engine': engine, 'case': key, 'family': family(key), 'rows': rows_of(key), 'rep': rep,
           'harness_success': ok, 'host_s_incl_container': round(host_s, 3),
           'at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
           'host_cpu': host_cpu()}
    if env:
        rec['env'] = dict(env)
    m = {}
    if os.path.exists(mjson):
        with open(mjson) as f:
            m = json.load(f)
    rec['status'] = m.get('status', 'failed' if not ok else 'unknown')
    rec['exit_code'] = m.get('exit_code')
    rec['engine_wall_s'] = m.get('wall_s')
    rec['peak_tree_rss_mb'] = round(m['peak_tree_rss_kb'] / 1024, 1) if m else None
    rec['peak_tree_pss_mb'] = round(m['peak_tree_pss_kb'] / 1024, 1) if m else None
    rec['max_single_rss_mb'] = round(m['max_single_rss_kb'] / 1024, 1) if m else None
    rec['cpu_s'] = round(m['cpu_user_s'] + m['cpu_sys_s'], 2) if m else None
    mcsv = os.path.join(run_dir, 'metrics.csv')
    if os.path.exists(mcsv):
        rec['harness_step_s'], rec['harness_host_ram_delta_mb'] = step_duration(mcsv)
    log = os.path.join(run_dir, 'log.txt')
    if rec['status'] != 'ok' and os.path.exists(log):
        with open(log, errors='replace') as f:
            lines = [l.rstrip() for l in f if 'ERROR' in l or 'Error' in l or 'error' in l]
        rec['error_tail'] = lines[-12:]
    # output
    # The harness moves shared/*.nt into the run directory. Morph-KGC writes
    # N-Quads output to out.nq instead of the configured out.nt, which the
    # harness leaves in shared/; look in both places for both names.
    out = os.path.join(run_dir, sub, 'out.nt')
    for cand in (os.path.join(run_dir, sub, 'out.nt'), os.path.join(run_dir, sub, 'out.nq'),
                 os.path.join(case_dir, 'data', 'shared', 'out.nt'),
                 os.path.join(case_dir, 'data', 'shared', 'out.nq')):
        if os.path.exists(cand):
            out = cand
            break
    if os.path.exists(out):
        rec['output_lines'] = int(sh(f"wc -l < '{out}'").strip())
        rec['output_bytes'] = os.path.getsize(out)
    return rec, out


def summarize_output(engine, key, out, rec):
    """Sort distinct lines, count, hash; keep the sorted file in work/ for comparison."""
    os.makedirs(WORK, exist_ok=True)
    sorted_path = os.path.join(WORK, f'{engine}__{key}.sorted.nt')
    sh(f"LC_ALL=C sort -u -S 3G --parallel=4 -T '{WORK}' '{out}' -o '{sorted_path}'")
    rec['distinct_lines'] = int(sh(f"wc -l < '{sorted_path}'").strip())
    rec['sorted_sha256'] = sh(f"sha256sum '{sorted_path}'").split()[0]
    rec['blank_node_lines'] = int(sh(f"grep -c '_:' '{sorted_path}' || true").strip() or 0)
    return sorted_path


def compare(key):
    a, b = (os.path.join(WORK, f'{e}__{key}.sorted.nt') for e in ENGINES)
    res = {'case': key, 'family': family(key)}
    if not (os.path.exists(a) and os.path.exists(b)):
        return None
    res['only_in_' + ENGINES[0]] = int(sh(f"LC_ALL=C comm -23 '{a}' '{b}' | wc -l").strip())
    res['only_in_' + ENGINES[1]] = int(sh(f"LC_ALL=C comm -13 '{a}' '{b}' | wc -l").strip())
    res['common'] = int(sh(f"LC_ALL=C comm -12 '{a}' '{b}' | wc -l").strip())
    res['identical'] = res['only_in_' + ENGINES[0]] == 0 and res['only_in_' + ENGINES[1]] == 0
    if not res['identical']:
        res['example_only_in_' + ENGINES[0]] = sh(f"LC_ALL=C comm -23 '{a}' '{b}' | head -5").splitlines()
        res['example_only_in_' + ENGINES[1]] = sh(f"LC_ALL=C comm -13 '{a}' '{b}' | head -5").splitlines()
    return res


def check_against_reference(engine, key, rec):
    """For engines outside the default pair: compare count and sorted-set hash
    with the first successful MorphKGCLatest (else ComunicaRML) run in runs.jsonl."""
    ref = None
    with open(os.path.join(RES, 'runs.jsonl')) as f:
        for line in f:
            r = json.loads(line)
            if r['case'] == key and r.get('sorted_sha256') and r['engine'] in ('MorphKGCLatest', 'ComunicaRML'):
                if ref is None or r['engine'] == 'MorphKGCLatest' and ref['engine'] != 'MorphKGCLatest':
                    ref = r
    if ref is None:
        rec['reference_check'] = None
        return
    rec['reference_engine'] = ref['engine']
    rec['reference_check'] = (ref['sorted_sha256'] == rec['sorted_sha256']
                              and ref['distinct_lines'] == rec['distinct_lines'])


def main():
    global RUNS, ENGINES
    args = sys.argv[1:]
    if '--ledger' in args:
        RUNS = os.path.abspath(args[args.index('--ledger') + 1])
    if '--engines' in args:
        ENGINES = args[args.index('--engines') + 1].split(',')
    # --paired-max-s S: run ComunicaRMLPaired and ComunicaDraftRerun only on instances whose earlier
    # ComunicaRML median harness time (runs.jsonl) is below S seconds
    paired_max = float(args[args.index('--paired-max-s') + 1]) if '--paired-max-s' in args else None
    paired_ok = set()
    if paired_max is not None:
        import statistics
        prior = {}
        with open(os.path.join(RES, 'runs.jsonl')) as f:
            for line in f:
                r = json.loads(line)
                if r['engine'] == 'ComunicaRML':
                    prior.setdefault(r['case'], []).append(r)
        for k, rs in prior.items():
            ts = [r['harness_step_s'] for r in rs if r['status'] == 'ok']
            if ts and all(r['status'] == 'ok' for r in rs) and statistics.median(ts) < paired_max:
                paired_ok.add(k)
    pair = ENGINES == ['ComunicaRML', 'MorphKGCLatest']
    only = args[args.index('--only') + 1] if '--only' in args else None
    max_rows = int(args[args.index('--max-rows') + 1]) if '--max-rows' in args else None
    keys = sorted({os.path.basename(os.path.dirname(p)) for p in
                   glob.glob(os.path.join(CASES, ENGINES[0], 'csv', '*', 'metadata.json'))},
                  key=lambda k: (rows_of(k) > 100000, rows_of(k), FAMILY_ORDER.index(family(k)), size_of(k), k))
    if only:
        keys = [k for k in keys if re.search(only, k)]
    if max_rows:
        keys = [k for k in keys if rows_of(k) <= max_rows]
    if '--plan' in args:
        for k in keys:
            print(family(k), rows_of(k), size_of(k), k)
        return
    exp_cache_path = os.path.join(RES, 'expected.json')
    exp_cache = json.load(open(exp_cache_path)) if os.path.exists(exp_cache_path) else {}
    compared = set()
    if os.path.exists(COMPARE):
        with open(COMPARE) as f:
            compared = {json.loads(l)['case'] for l in f if l.strip()}
    for key in keys:
        if key not in exp_cache:
            exp_cache[key] = expected(os.path.join(CASES, ENGINES[0], 'csv', key))
            json.dump(exp_cache, open(exp_cache_path, 'w'), indent=1)
        reps = 3 if rows_of(key) <= 100000 else 1
        for engine in ENGINES:
            if engine in ('ComunicaRMLPaired', 'ComunicaDraftRerun') and paired_max is not None \
                    and key not in paired_ok:
                continue
            done = load_runs()
            # skip rule: a timeout on a strictly smaller instance of the same family
            # (rows <= and size <=, not both equal)
            blocker = None
            for (e, k, r), rec in done.items():
                if e == engine and rec['status'] == 'timeout' and family(k) == family(key) \
                        and rows_of(k) <= rows_of(key) and size_of(k) <= size_of(key) \
                        and (rows_of(k), size_of(k)) != (rows_of(key), size_of(key)):
                    blocker = k
            for rep in range(1, reps + 1):
                if (engine, key, rep) in done:
                    continue
                prev = [done.get((engine, key, r)) for r in range(1, rep)]
                if blocker or any(p and p['status'] in ('timeout', 'failed', 'skipped', 'not_run') for p in prev):
                    st = 'skipped' if blocker else 'not_run'
                    rec = {'engine': engine, 'case': key, 'family': family(key), 'rows': rows_of(key),
                           'rep': rep, 'status': st,
                           'reason': (f'timed out on smaller instance {blocker}' if blocker
                                      else 'earlier repetition did not succeed; not retried'),
                           'at': datetime.now(timezone.utc).isoformat(timespec='seconds')}
                    append(RUNS, rec)
                    done[(engine, key, rep)] = rec
                    print(f'{engine:15s} {key:45s} rep {rep}: {st}', flush=True)
                    continue
                rec, out = run_one(engine, key, rep)
                sorted_exists = os.path.exists(os.path.join(WORK, f'{engine}__{key}.sorted.nt'))
                # 10M-row instance: no sorted distinct copy (disk: the output alone is ~13 GB);
                # only the line count is recorded
                if pair:
                    need_summary = not sorted_exists and key not in compared
                else:  # first successful run of this engine and case
                    need_summary = not any(d.get('distinct_lines') is not None for (e, k, _), d in done.items()
                                           if e == engine and k == key)
                if rec['status'] == 'ok' and os.path.exists(out) and need_summary \
                        and rows_of(key) < 10000000:
                    sp = summarize_output(engine, key, out, rec)
                    if not pair:
                        check_against_reference(engine, key, rec)
                        os.remove(sp)
                if os.path.exists(out):
                    os.remove(out)
                # clean any other leftovers of the run in shared/
                for f in glob.glob(os.path.join(CASES, engine, 'csv', key, 'data', 'shared', '*.n[tq]')):
                    os.remove(f)
                append(RUNS, rec)
                done[(engine, key, rep)] = rec
                print(f"{engine:15s} {key:45s} rep {rep}: {rec['status']:8s} "
                      f"harness {rec.get('harness_step_s')} s, engine {rec.get('engine_wall_s')} s, "
                      f"rss {rec.get('peak_tree_rss_mb')} MB, lines {rec.get('output_lines')}, "
                      f"distinct {rec.get('distinct_lines')}", flush=True)
        if pair and key not in compared:
            c = compare(key)
            if c is not None:
                append(COMPARE, c)
                compared.add(key)
                print(f"compare {key}: identical={c['identical']} {c}" if not c['identical']
                      else f'compare {key}: identical', flush=True)
                for e in ENGINES:
                    os.remove(os.path.join(WORK, f'{e}__{key}.sorted.nt'))
            elif all((e, key, 1) in load_runs() for e in ENGINES):
                append(COMPARE, {'case': key, 'family': family(key), 'identical': None,
                                 'note': 'not compared: at least one engine produced no output'})
                compared.add(key)
                for e in ENGINES:
                    p = os.path.join(WORK, f'{e}__{key}.sorted.nt')
                    if os.path.exists(p):
                        os.remove(p)


if __name__ == '__main__':
    main()
