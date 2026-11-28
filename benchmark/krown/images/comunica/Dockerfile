# Comunica materialize-rml (branch claude/relaxed-wozniak-kzzyfd, commit 7082dbf, prebuilt on the host)
# Build: docker build -t krown/comunica-rml:7082dbf \
#   --build-context engine=/home/user/comunica-feature-rml --build-context node=/opt/node22 images/comunica
FROM python:3.12-slim
COPY --from=node / /opt/node22
COPY --from=engine / /opt/comunica-feature-rml
COPY run-comunica.js /opt/krown/run-comunica.js
COPY measure.py /opt/krown/measure.py
ENV PATH=/opt/node22/bin:$PATH
WORKDIR /data
