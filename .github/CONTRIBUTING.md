# Contributing

Thank you for your interest in riskfant. Contributions are welcome: reproducible bug reports, corrections to the catalogue, translations, documentation and focused code changes. You can write in English or German.

## How this repository is maintained

This repository is where riskfant is developed. Every change, including the maintainer's own, reaches `main` through a pull request, and issues and discussions take place here.

1. **Open a pull request** against `main` from a branch of your fork. For anything larger than a small fix, agree on the direction in an issue first.
2. **Checks run automatically.** The continuous integration runs the checks listed below for every pull request. A pull request can only be merged when all of them pass.
3. **Review.** The maintainer reviews the change, may ask for adjustments and approves it. Push follow-up commits to the same branch; there is no need to open a new pull request.
4. **Merge.** An approved pull request is merged on GitHub, and your authorship stays in the history of `main`. `main` accepts signed commits only; GitHub signs the merge commit. We recommend signing your own commits as well (`git commit -S -s`), so that their origin can be verified.
5. **Release.** Releases are cut from `main` with a signed tag. The maintainer assembles the release package from that tag with `npm run release`, including checksums, an SBOM and a VEX. The release workflow then builds the package again from the tag, compares every file it can build byte for byte with the published one and records a build provenance attestation for these files. The HTML and PDF editions of the user manual are not among them.

## Ways to contribute

- **Report a bug or suggest an improvement.** Use the [issue forms](https://github.com/gemujekt/riskfant/issues/new/choose). Start from a concrete problem and synthetic example data.
- **Improve the catalogue.** Tell us when a threat, a mitigation or a reference is wrong, outdated or missing, and name your source.
- **Change code or texts.** For anything larger than a small fix, open an issue first so that we can agree on the direction before you invest time.
- **Report a vulnerability.** Only through the private channel in [SECURITY.md](SECURITY.md), never in a public issue.

## Development setup

Requires Node.js 24.22.1 (see `.nvmrc`) and npm 11.19.1 or later within version 11.

```sh
git clone https://github.com/gemujekt/riskfant.git
cd riskfant
npm ci
npm run dev      # development server at http://localhost:5173/
npm run build    # single file dist/index.html
npm test         # Node test set
```

The developer tools have their own package: `cd open-core && npm ci && npm test`.

### Checks

The same checks run in the continuous integration for every pull request.

| Command | What it checks |
|---|---|
| `npm run lint` | ESLint. Errors fail, warnings are reported. |
| `npm run check:imports` | Every relative import points to a file in the repository. |
| `npm test` | The Node test set. |
| `npm run build` | The single file builds with its Content Security Policy, SBOM and VEX. |
| `npm run test:smoke` | Opens the built file in headless Chromium. |
| `npm run test:dev-smoke` | Starts the development server and opens it in headless Chromium. |
| `npm run test:browser` | Input safety of the built file in headless Chromium. |
| `npm run test:e2e` | The paths through the built file in German and English, with Playwright. |

The smoke tests and the browser tests need the Chromium of Playwright once: `npx playwright install chromium`.

**Adding a test.** The Node test set runs the files listed in `tests/open-source-tests.json`. A new test file in `tests/` runs only after you add its path to that list.

### What the configuration files are for

| Path | Purpose |
|---|---|
| `index.html` | Entry page of the application for the development server and the build. |
| `vite.config.js` | Build configuration, including the fixed build date of the release. `npm run dev` needs no further setup. |
| `security/release-compliance.profile.json` | Product and provider data for the SBOM, the VEX and the legal notice. |
| `scripts/eslint.config.js` | Rules for `npm run lint`. If your editor runs ESLint itself, point it to this file. |
| `security/vex-ledger.json` | Reviewed statements on known vulnerabilities, from which the VEX is generated. |
| `brands/riskfant/` | Logos, colours, fonts and contact data of the interface. |
| `.github/gitleaks.toml` | Rules for the secret scan in the continuous integration. |

### Build variables

You do not need to set any variable. These are the ones you may meet:

| Variable | Effect |
|---|---|
| `SOURCE_DATE_EPOCH` | Overrides the fixed build date from `vite.config.js`. |
| `RISKFANT_SKIP_I18N_CHECK` | Skips the check that German and English texts are complete. Only for local experiments. |

## Ground rules

- Use `npm ci`, never `npm install`, for builds.
- `npm run lint`, `npm run check:imports`, `npm run build` and `npm test` must pass.
- Keep German and English texts complete; stable IDs and user input are never translated.
- Never commit build output (`dist/`), real assessments, credentials or personal data.
- Catalogue content: write your own descriptions. Do not copy running text from ISO/IEC standards or from CC BY-SA sources (for example OWASP or BIML); identifiers, titles and short legal quotations with source are fine. Cite every source.
- Changes to persistence, import/export or the Content Security Policy need tests.

## Contributor License Agreement and sign-off

Every contribution needs two things:

1. **Agreement to the [Contributor License Agreement](CLA.md).** With your first pull request, post the sentence given in the CLA as a comment in that pull request. You keep your copyright. You grant the maintainer and the recipients of riskfant a license to use, change and distribute your contribution under any license terms, including the Apache License 2.0 and commercial terms (section 2 of the CLA). Please read the CLA before you agree; the English text is binding.
2. **A `Signed-off-by` line in each commit** (`git commit -s`). It records that you have the right to submit the change under the Developer Certificate of Origin 1.1 (https://developercertificate.org).

Pull requests without both cannot be merged.

## Pull requests

Describe the behaviour change, how you tested it and its limits. The pull request form lists the points we check. Keep pull requests focused: one concern per pull request is easier to review and to merge.

The [code of conduct](CODE_OF_CONDUCT.md) applies in all project spaces.
