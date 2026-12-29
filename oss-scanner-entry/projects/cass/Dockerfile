# CaSS (Node.js) with the Elasticsearch it stores its data in, so the server and its tests run without a network.
FROM docker.elastic.co/elasticsearch/elasticsearch:9.5.3 AS elasticsearch

FROM node:26-bookworm
COPY --from=elasticsearch /usr/share/elasticsearch /usr/share/elasticsearch
# Elasticsearch refuses to run as root.
RUN useradd --system --home-dir /usr/share/elasticsearch elasticsearch \
    && printf '%s\n' 'discovery.type: single-node' 'xpack.security.enabled: false' 'xpack.ml.enabled: false' \
         'ingest.geoip.downloader.enabled: false' 'network.host: 127.0.0.1' \
         'cluster.routing.allocation.disk.threshold_enabled: false' \
         > /usr/share/elasticsearch/config/elasticsearch.yml \
    && printf '%s\n' '-Xms1g' '-Xmx1g' > /usr/share/elasticsearch/config/jvm.options.d/heap.options \
    && chown -R elasticsearch /usr/share/elasticsearch

# start-elasticsearch: starts it on 127.0.0.1:9200 if it is not running, and waits until it answers.
RUN cat > /usr/local/bin/start-elasticsearch <<'SCRIPT'
#!/bin/bash
es=http://127.0.0.1:9200
curl -fs $es >/dev/null && exit 0
# Elasticsearch looks up its own host name, which nothing resolves without a network.
getent hosts "$(hostname)" >/dev/null || echo "127.0.0.1 $(hostname)" >> /etc/hosts
setpriv --reuid=elasticsearch --regid=elasticsearch --clear-groups \
    env HOME=/usr/share/elasticsearch /usr/share/elasticsearch/bin/elasticsearch >/tmp/elasticsearch.log 2>&1 &
for _ in $(seq 300); do curl -fs $es >/dev/null && exit 0; kill -0 $! 2>/dev/null || break; sleep 1; done
tail -50 /tmp/elasticsearch.log; exit 1
SCRIPT

# start-cass: the server, on http://localhost:8080/api/
RUN cat > /usr/local/bin/start-cass <<'SCRIPT'
#!/bin/bash
start-elasticsearch && cd /src && exec node src/main/server.js
SCRIPT

# cass-test [files]: mocha tests; all of the server's by default. 0.harness.test.js starts the server they call.
RUN cat > /usr/local/bin/cass-test <<'SCRIPT'
#!/bin/bash
start-elasticsearch && cd /src || exit 1
[ $# -gt 0 ] || set -- 'src/**/*.test.js'
CLOSE=true exec npx --no-install mocha --exit --timeout 60000 src/test/0.harness.test.js "$@"
SCRIPT
RUN chmod +x /usr/local/bin/start-elasticsearch /usr/local/bin/start-cass /usr/local/bin/cass-test

# The CASE and ASN adapters fetch these files from schema.cassproject.org whenever they run. Keep copies, and answer
# fetch() from them, so the adapters work without a network. No other request is changed.
RUN cd /opt && for file in 0.4/index.json 0.4/jsonld1.1/cass2caseTerms 0.4/jsonld1.1/case2cassTerms \
        0.4/jsonld1.1/cass2asnTerms 0.4/jsonld1.1/ceasn2cassConceptsTerms imscasev1p0_context_v1p0.jsonld; do \
      curl -fsSL --retry 3 --create-dirs -H 'Accept: application/json' -o "schema/$file" \
        "https://schema.cassproject.org/${file%index.json}" || exit 1; done
RUN cat > /opt/offline-schema.js <<'SCRIPT'
const fs = require('node:fs');
const files = { '0.4/': '0.4/index.json' };
const realFetch = globalThis.fetch;
globalThis.fetch = async function (url, options) {
    const path = /^https:\/\/schema\.cassproject\.org\/([\w./]+)$/.exec(String(url?.url ?? url))?.[1];
    const file = path && '/opt/schema/' + (files[path] ?? path);
    if (!file || path.includes('..') || !fs.existsSync(file) || !fs.statSync(file).isFile()) return realFetch(url, options);
    return new Response(fs.readFileSync(file), { headers: { 'content-type': 'application/json' } });
};
SCRIPT
ENV NODE_OPTIONS=--require=/opt/offline-schema.js

ENV ELASTICSEARCH_ENDPOINT=http://127.0.0.1:9200 PORT=8080 CASS_LOOPBACK=http://localhost:8080/api/

COPY . /src
WORKDIR /src
RUN npm install --no-audit --no-fund
# A quick check that the image works; a failing test does not fail the build. Elasticsearch is then stopped and its
# data removed: it will not start again on files copied into an image layer.
RUN cass-test src/test/1.skyrepo.multiget.test.js || echo "WARNING: tests reported failures"; \
    pkill -u elasticsearch; while pgrep -u elasticsearch >/dev/null; do sleep 1; done; \
    rm -rf /usr/share/elasticsearch/data/* /usr/share/elasticsearch/logs/*
