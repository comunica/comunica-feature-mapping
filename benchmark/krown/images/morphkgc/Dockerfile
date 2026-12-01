# Morph-KGC 2.10.0, installed offline from wheels that setup.sh downloads. Built by setup.sh.
FROM python:3.12-slim
COPY wheels /tmp/wheels
RUN pip install --no-index --find-links /tmp/wheels morph-kgc==2.10.0 && rm -rf /tmp/wheels
COPY --from=common measure.py /opt/krown/measure.py
WORKDIR /data
