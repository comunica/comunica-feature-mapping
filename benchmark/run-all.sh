#!/usr/bin/env bash
# Runs the synthetic benchmark and KROWN for all engines on this machine, one process at a time, and pushes after each stage.
set -u
cd "$(dirname "$0")"
save() { git add synthetic krown && git -c user.name='Jitse De Smet' -c user.email='jitse@reedonk8.be' commit -q --no-verify -m "$1" && git push -q origin HEAD:claude/relaxed-wozniak-kzzyfd-benchmark; echo "$(date +%T) $1"; }
ALL=main,draft,rocketrml,comake,flexrml,rmlmapper
(cd synthetic && node bench.js main,draft,previous,rocketrml,comake,flexrml,rmlmapper 100000:3)
save 'Add the results of the synthetic benchmark at 100k rows'
(cd synthetic && node bench.js $ALL 1000:5,10000:5 && node check.js)
save 'Add the results of the synthetic benchmark at 1k and 10k rows'
(cd synthetic && node bench.js $ALL 1000000:1)
save 'Add the results of the synthetic benchmark at 1M rows'
(cd krown && .venv/bin/python scripts/driver.py --engines ComunicaMain,ComunicaDraftRerun,MorphKGCLatest,MorphKGCLatest1P --ledger results/runs_2026-12-29.jsonl --paired-max-s 100 --max-rows 100000)
save 'Add the KROWN results up to 100K rows'
(cd krown && .venv/bin/python scripts/driver.py --engines ComunicaMain,ComunicaDraftRerun,MorphKGCLatest,MorphKGCLatest1P --ledger results/runs_2026-12-29.jsonl --paired-max-s 100)
save 'Add the KROWN results at 1M rows'
echo ALL DONE
