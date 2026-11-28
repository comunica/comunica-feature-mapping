# Morph-KGC 2.10.0 (latest PyPI release on 2026-11-28), installed offline from wheels
# fetched on the host with: pip download morph-kgc==2.10.0 -d wheels --python-version 3.12 --only-binary=:all: ...
# Build: docker build -t krown/morph-kgc:2.10.0 images/morphkgc
FROM python:3.12-slim
COPY wheels /tmp/wheels
RUN pip install --no-index --find-links /tmp/wheels morph-kgc==2.10.0 && rm -rf /tmp/wheels
COPY measure.py /opt/krown/measure.py
WORKDIR /data
