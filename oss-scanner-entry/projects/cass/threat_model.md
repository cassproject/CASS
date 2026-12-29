# Threat model

## What this project does and where untrusted input enters
CaSS (Competency and Skills System) is a Node.js server that stores, shares and converts competency frameworks, and records assertions about what people know. Everything is JSON-LD, kept in Elasticsearch. It is often reachable from the Internet.

All HTTP and WebSocket input is untrusted, whether or not the caller is signed in:
- the repository API: `/api/data`, `/api/sky/repo/*` (search, multiGet, multiPut, multiDelete), `/api/ping`
- the import and export adapters in `src/main/server/cartridge/adapter`: CASE, CTDL-ASN, ASN, SCD, Open Badges, xAPI, JSON-LD, MCP. They parse uploaded and fetched documents.
- the signature sheet header or form field, and OIDC, JWT and Platform One tokens
- stored objects: anyone who can write one chooses its contents, which the adapters, profile calculation and search later read

The operator, the environment variables and Elasticsearch itself are trusted. Elasticsearch must not be reachable by users.

## Access rules the server must keep
- An object with `@owner` may be changed or deleted only by a request signed by one of its owners, or by an administrator.
- An object with `@reader` may be read only by its owners, its readers or an administrator, by any route: get, search, multiGet, history, exports, profiles, WebSocket messages.
- A signature sheet must not be accepted if it is forged or expired.
- One request's identity must never be used for another request.
- Private keys, salts and the contents of encrypted values must never be returned to anyone not entitled to them.

## Attacks we designed for
From the project's threat model for key-based access control (KBAC), first written in 2016 and updated here to match the current code. It assumes users hold their own keys. With single sign-on the server uses keys on the user's behalf, so there a compromised server can read what those users can.

| Attacker | Operation | Attack | What should protect the user | What remains |
| --- | --- | --- | --- | --- |
| On the network | Login | Reads the traffic | HTTPS. The username and password are sent only as PBKDF2 hashes; the secret that decrypts the user's private keys is never sent. | |
| On the network | Read, write, delete | Reads the traffic | HTTPS. Sensitive data is also encrypted for its readers (RSA-2048 and AES, with a random AES key each time). | Encrypted data can be stored and attacked later. |
| On the network | Read, write, delete | Replays a captured request | HTTPS, and signature sheets that expire (after about five minutes in our clients). | A signature sheet proves who the caller is, not what was asked. It can be reused until it expires. |
| On the network | Read, write | Changes the data | HTTPS. Data can be signed by its owner. | |
| On the network | Read, write, delete | Drops or redirects requests | | The data is not delivered, stored or deleted. |
| Controls the server | Login | Reads stored accounts | Private keys are stored encrypted with a secret that is not on the server. | |
| Controls the server | Read, write, delete | Reads, changes or withholds data | Sensitive data is encrypted and data can be signed. | Data can be withheld or a delete ignored, and users' IP addresses and key fingerprints can be collected. |
| Controls the user's browser or computer | Any | Malicious browser, plugin or keylogger | None. | That user's keys are compromised, and what they see or upload can be changed. |
| Controls the website serving the client | Any | Malicious JavaScript | None. Client code is best served from a trusted, signed source. | The keys and passwords of everyone who then uses the site, and what they see or upload. |

The last two are outside what KBAC can protect against. A flaw in CaSS that lets someone get into that position, such as stored script in a page CaSS serves, is in scope.

## Components that matter most / least
- Most: `src/main/server/skyRepo` (above all `kbac.js`, `put.js`, `multiput.js`, `get.js`, `multiget.js`, `search.js`), `skyId.js`, `shims/auth*`, `shims/levr.js`, `shims/cassproject.js`, then the adapters and `profile`.
- In scope: `node_modules/cassproject`, our own library (https://github.com/cassproject/cass-npm). It does the signing, encryption and JSON-LD handling. Say so when the fault is there.
- Out of scope: the other packages in `node_modules`, unless CaSS uses them unsafely; `src/test`; the `cass-editor` and `src/main/webapp` submodules (the web editor, a separate repository).

## How to exercise it
- `start-cass` runs Elasticsearch and the server on http://localhost:8080/api/ . The API is described at `/api/swagger.json`.
- `cass-test src/test/<file>` runs one test file and `cass-test` runs them all, which takes several minutes. Tests start the server themselves, so stop `start-cass` first.
- Without a network, `8.ceasn.test.js` fails because it downloads example frameworks, and so does the concept scheme test in `7.adapters.identities.asn.test.js`. The other server tests pass. The image has copies of the files the CASE and ASN adapters fetch from schema.cassproject.org (`/opt/offline-schema.js`).
- `src/test/1.skyrepo.*.test.js` show how to sign requests and check who may read and write.
- `CONFIGURATION.md` and `ENVIRONMENT.md` list the settings; `DESIGN.md` section 3.5 describes the security design.

## How you rate severity
- Critical: without credentials, running code on the server, obtaining private keys, becoming another user or an administrator, or changing owned objects at will.
- High: the same with an ordinary account; reading `@reader`-protected objects or decrypting values without being entitled to; making the server fetch internal addresses and return the result.
- Medium: one unauthenticated request that stops the server or keeps it busy for minutes; stored script that runs in a page CaSS itself serves.
- Low: denial of service that needs many requests or very large input; information that helps an attacker but is not itself protected.
- Rate one step lower if it needs a setting that is off by default, and name the setting.

## Intended behavior, please do not report
- An object without `@owner` can be read and changed by anyone. This is how public frameworks work; `NO_PUBLIC=true` turns off anonymous writes.
- An object with `@owner` but no `@reader` can be read by anyone.
- Open Badges are public, including to callers who are not signed in.
- Settings documented as insecure or for development, and the certificates and keys in the repository, which are for testing.
- SHA-1 signatures being accepted unless `REJECT_SHA1` is set. It is kept for old clients.
