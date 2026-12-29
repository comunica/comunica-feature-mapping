#!/usr/bin/env bash
# Fetches the official harness, installs its Python dependencies and builds the two engine images.
# Run from benchmark/krown after `yarn build && yarn build:engines` in the repository root.
set -euo pipefail
cd "$(dirname "$0")"

# The KROWN harness of the KGCW Challenge 2026, track 2, with the two executor classes of this benchmark
if [ ! -d harness ]; then
  git clone --filter=blob:none --sparse https://github.com/kg-construct/kgc-challenge.git harness-repo
  git -C harness-repo sparse-checkout set track_2_performance
  git -C harness-repo checkout -q df475f9
  mv harness-repo/track_2_performance harness && rm -rf harness-repo
fi
cp executors/*.py harness/bench_executor/

python3 -m venv .venv
.venv/bin/pip install -q -r harness/requirements.txt 'pandas==3.0.*' morph-kgc==2.10.0  # the generator needs pandas < 3.1

NODE_DIR="${NODE_DIR:-$(dirname "$(dirname "$(command -v node)")")}"
docker build -t krown/comunica-rml:7082dbf --build-context common=images/common \
  --build-context engine=../.. --build-context node="$NODE_DIR" images/comunica

.venv/bin/pip download -q morph-kgc==2.10.0 -d images/morphkgc/wheels --python-version 3.12 \
  --only-binary=:all: --platform manylinux2014_x86_64 --platform manylinux_2_17_x86_64 \
  --platform manylinux_2_28_x86_64 --platform any
docker build -t krown/morph-kgc:2.10.0 --build-context common=images/common images/morphkgc
