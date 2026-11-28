#!/usr/bin/env python3
"""Run one engine command inside the container and measure it.

measure.py <result.json> <timeout_s> -- <command...>

Records: wall time of the engine process (monotonic clock), exit code,
status (ok / failed / timeout), peak summed RSS of all processes in the
container except this wrapper (sampled every 0.1 s), peak summed PSS
(sampled every 0.5 s), max RSS of the largest single descendant
(getrusage RUSAGE_CHILDREN) and CPU time of the descendants.
In a container the PID namespace holds only the engine's process tree,
so "all processes but me" is the engine's process tree.
"""
import json, os, resource, signal, subprocess, sys, time

out_path, timeout_s = sys.argv[1], float(sys.argv[2])
cmd = sys.argv[sys.argv.index('--') + 1:]
PAGE_KB = os.sysconf('SC_PAGE_SIZE') // 1024
me = os.getpid()


def pids():
    for d in os.listdir('/proc'):
        if d.isdigit() and int(d) != me:
            yield d


def tree_rss_kb():
    tot = 0
    for d in pids():
        try:
            with open(f'/proc/{d}/statm') as f:
                tot += int(f.read().split()[1]) * PAGE_KB
        except (OSError, IndexError, ValueError):
            pass
    return tot


def tree_pss_kb():
    tot = 0
    for d in pids():
        try:
            with open(f'/proc/{d}/smaps_rollup') as f:
                for line in f:
                    if line.startswith('Pss:'):
                        tot += int(line.split()[1])
                        break
        except (OSError, IndexError, ValueError):
            pass
    return tot


t0 = time.monotonic()
p = subprocess.Popen(cmd, start_new_session=True)
peak_rss = peak_pss = 0
status = None
i = 0
while True:
    try:
        rc = p.wait(timeout=0.1)
        break
    except subprocess.TimeoutExpired:
        pass
    peak_rss = max(peak_rss, tree_rss_kb())
    if i % 5 == 0:
        peak_pss = max(peak_pss, tree_pss_kb())
    i += 1
    if time.monotonic() - t0 > timeout_s:
        status = 'timeout'
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except OSError:
            pass
        rc = p.wait()
        break
wall = time.monotonic() - t0
ru = resource.getrusage(resource.RUSAGE_CHILDREN)
if status is None:
    status = 'ok' if rc == 0 else 'failed'
res = {
    'status': status, 'exit_code': rc, 'wall_s': round(wall, 3),
    'peak_tree_rss_kb': max(peak_rss, ru.ru_maxrss), 'peak_tree_pss_kb': peak_pss,
    'max_single_rss_kb': ru.ru_maxrss,
    'cpu_user_s': round(ru.ru_utime, 3), 'cpu_sys_s': round(ru.ru_stime, 3),
    'timeout_s': timeout_s, 'cmd': cmd,
}
with open(out_path, 'w') as f:
    json.dump(res, f)
print('MEASURE', json.dumps(res), flush=True)
sys.exit(124 if status == 'timeout' else rc)
