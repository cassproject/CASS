# How we would like reports written

## Layout and length
- Under one page, in this order: Summary, Affected versions, Attacker's starting position, Reproduction, Suggested fix.
- One root cause per report. If several endpoints share it, list them in the same report.

## What every report should state
- Whether the caller must be signed in, and as whom (nobody, an ordinary user, an owner, an administrator).
- Any setting that must differ from the default.
- Whether the fault is in CaSS or in the `cassproject` library.
- A reproduction as a mocha test in the style of `src/test`, or as curl commands against a local server.
