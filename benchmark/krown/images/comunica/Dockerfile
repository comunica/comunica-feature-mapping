# Comunica materialize-rml, prebuilt on the host (yarn build && yarn build:engines). Built by setup.sh.
FROM python:3.12-slim
COPY --from=node / /opt/node22
COPY --from=engine / /opt/comunica-feature-rml
COPY --from=common measure.py /opt/krown/measure.py
COPY run-comunica.js /opt/krown/run-comunica.js
ENV PATH=/opt/node22/bin:$PATH
WORKDIR /data
