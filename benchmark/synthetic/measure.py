#!/usr/bin/env python3
"""measure.py <timeout_s> <command...>: runs a command, kills its process group after the timeout, and prints the wall
time and the peak RSS of its largest process, also of processes that it starts itself (such as Java)."""
import json, os, resource, signal, subprocess, sys, time
start = time.monotonic()
process = subprocess.Popen(sys.argv[2:], start_new_session=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, errors='replace')
try:
    out, err = process.communicate(timeout=float(sys.argv[1]))
    timeout = False
except subprocess.TimeoutExpired:
    os.killpg(process.pid, signal.SIGKILL)
    out, err = process.communicate()
    timeout = True
wall = time.monotonic() - start
print(json.dumps({'wallMs': wall * 1000, 'maxRssKB': resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss, 'timeout': timeout,
                  'code': process.returncode, 'stdout': out[-2000:], 'stderr': err[-4000:]}))
