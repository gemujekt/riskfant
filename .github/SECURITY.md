# Security

riskfant is a single-file web application that runs locally in the browser. It has no server component, sends no assessment data anywhere and stores assessments in the browser's own storage. The built file carries a strict Content Security Policy without `unsafe-inline` or `unsafe-eval` and embeds its SBOM and VEX.

## Supported versions

| Version | Supported |
|---|---|
| Latest release line | Yes |
| Older releases | No |

## Reporting a vulnerability

Never report a vulnerability in a public issue. Use one of these private channels:

1. **GitHub private vulnerability reporting** (preferred): [Report a vulnerability](https://github.com/gemujekt/riskfant/security/advisories/new) in the Security tab of this repository.
2. **E-mail** to **Patrick.Thoma@gemujekt.de** if you cannot use GitHub.

Include the affected version or commit, steps to reproduce with synthetic data, the expected boundary and the impact. You can write in English or German. Do not send real assessments, credentials or personal data.

**What happens next.** We confirm receipt within 7 days and tell you whether we can reproduce the report. We aim to publish a fix within 90 days and agree the date of disclosure with you. Fixed vulnerabilities are published as a GitHub security advisory, in the changelog and in the VEX of the next release. We name you in the advisory if you wish.

## Verifying a release

Release packages are published at https://github.com/gemujekt/riskfant/releases. Every release package contains `SHA256SUMS.txt`, `SBOM.cdx.json` and `VEX.cdx.json`. Check the files with `shasum -a 256 -c SHA256SUMS.txt` before you deploy them. The maintainer builds the package; the release workflow then builds it again from the tag and compares the files. The files that match, among them `index.html` and `riskfant-mcp.mjs`, carry a GitHub build provenance attestation; check it with `gh attestation verify index.html --repo gemujekt/riskfant`. The HTML and PDF editions of the user manual are not rebuilt and are covered by the checksums only. The SBOM lists every component inside the application; the VEX records the reviewed statements on known vulnerabilities at release time. For a current result, scan `SBOM.cdx.json` yourself.

## Scope

In scope: the application code in this repository, the built single file and the release package. Out of scope: commercial offerings and services, forks and modified builds.
