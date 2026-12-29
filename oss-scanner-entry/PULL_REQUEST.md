Title: Enrol projects/cass

## Enrol `projects/cass`

I have verified each of the following before submitting this project (tick each box by changing `[ ]` to `[x]`):

- [x] I am a core maintainer of this project.
- [x] I accept the [OSS Scanner terms](https://red.anthropic.com/oss-scanner/terms/).
- [x] I confirm that I believe my project meets the inclusion criteria and is an established project that users depend on.
- [x] `project.yaml` follows the README (one project per PR; `tools/validate.py` passes locally).
- [x] `tools/check <name>` builds the project, and its tests run in the shell that follows.
- [x] `primary_contact` must be the email address of the primary security contact.
- [x] There is a `Dockerfile` that builds the project (required) in one of two places: in the project's repository at the path `dockerfile:` names, or next to `project.yaml` in this repo.
- [x] `threat_model.md` is written for this project (recommended but optional), placed in the same way: in the repository at the path `threat_model:` names, or next to `project.yaml` in this repo.

Context: CaSS (Competency and Skills System) is an open-source server for publishing and exchanging competency and skills frameworks, and for recording signed, optionally encrypted assertions about what people know. It is a network service that parses documents from anyone who can reach it (JSON-LD, CASE, CTDL-ASN, ASN, xAPI), checks signatures, controls access with public keys, and can hold users' private keys and personal data about learners. It has been developed since 2015, its Docker image has about 92,000 pulls, and its npm library `cassproject` is downloaded about 17,000 times a month.
