# riskfant: architecture and security

riskfant handles assessments that organizations usually do not want to hand to a third party. The architecture follows from that requirement: the application is one HTML file that runs entirely in the browser, with no server behind it. This page describes how the file is built, where data lives, how files are checked on import, which protections are built in and where their limits are. It is written for people who review the tool before using it and for people who want to change the code.

## Contents

- [Design at a glance](#design-at-a-glance)
- [What runs where](#what-runs-where)
- [The single-file build](#the-single-file-build)
- [Module structure](#module-structure)
- [Data storage in the browser](#data-storage-in-the-browser)
- [Project files and import](#project-files-and-import)
- [Encrypted files](#encrypted-files)
- [Output handling and sanitising](#output-handling-and-sanitising)
- [Content Security Policy](#content-security-policy)
- [Dependencies and supply chain](#dependencies-and-supply-chain)
- [Repository layout](#repository-layout)
- [Build and test commands](#build-and-test-commands)
- [The application and open-core](#the-application-and-open-core)
- [Threat model and limits](#threat-model-and-limits)
- [Related](#related)

## Design at a glance

| Decision | Consequence |
|---|---|
| One HTML file, no server component | Nothing you enter is transmitted. There is no login, no account and no telemetry. |
| All logic in the browser | Results follow fixed rules from your answers. The application calls no AI model. |
| Storage in the browser profile | The working state stays on your device and leaves it only as a file you export. |
| Files as the only exchange format | Project files, backups and reports are created on request and checked on import. |
| Strict Content Security Policy | Network connections are limited to the application's own address, inline code is pinned by hash. |
| Release with checksums, SBOM and VEX | You can verify what you run and see which components are inside. |

## What runs where

Everything runs in one browser tab. The interface, the assessment logic, the catalogue, the legal content and the report generators are part of the file. Files on your drive are the only way data enters or leaves.

```mermaid
flowchart LR
  subgraph Browser["Browser tab (one origin)"]
    UI[Interface] --> Logic[Assessment logic and catalogue]
    Logic --> Store[(Browser storage)]
    Logic --> Reports[Report and export generators]
    Import[Import checks] --> Logic
  end
  Reports -->|download on request| Files[Files on your drive]
  Files -->|file you select| Import
  Store -.->|optional, continuous| Work[Linked working file]
  Server[Server or AI service]
  Logic x--x|no network connection| Server
```

How this can be checked in the repository:

- The application source in `src/` contains no network calls. A search for `fetch(`, `XMLHttpRequest`, `WebSocket`, `sendBeacon` and `EventSource` finds no call sites there.
- Some bundled libraries for PDF and image output contain generic loading code. The policy described under [Content Security Policy](#content-security-policy) restricts every connection to the application's own address (`connect-src 'self'`), so such code cannot reach another host.
- The page sets `referrer` to `no-referrer`, forbids form submissions (`form-action 'none'`) and forbids frames and plug-in content (`frame-src 'none'`, `object-src 'none'`).

> [!NOTE]
> There are two online copies, <https://www.riskfant.com/riskfant/> and <https://gemujekt.github.io/riskfant/>. When you use one of them, the web server delivers the file like any other web page, so its operator (the web host of the provider or GitHub) processes the connection data of that request. What you enter afterwards stays in your browser. If that is not acceptable, download `index.html` from a release and open it from your drive.

## The single-file build

### Why one file

A single file can be copied, archived, checked against one checksum and opened without installation or network access. It also makes the boundary of the tool easy to review: what is not in the file is not part of the application.

### How it is produced

`npm run build` runs two steps: it compiles the typed domain core in `packages/domain-core/` and then runs the Vite build configured in `vite.config.js`, which writes `dist/index.html`.

```mermaid
flowchart TD
  A[packages/domain-core: TypeScript] -->|compile| B[Domain core as JavaScript]
  B --> C[Vite bundle of src/]
  C --> D[Inline all scripts, styles and assets into index.html]
  D --> E[Embed SBOM and VEX as a JSON data block]
  E --> F[Pin inline scripts and styles by SHA-256 in the CSP]
  F --> G[dist/index.html]
  G -->|npm run release| H[Release package with licences and checksums]
```

- **Inlining.** `vite.config.js` disables CSS code splitting and inlines all assets. The inliner in `scripts/vite-plugins/singlefile.mjs` is maintained in this repository; it is derived from `vite-plugin-singlefile` (MIT, attribution in `scripts/vite-plugins/singlefile.LICENSE`).
- **Embedded inventory.** `scripts/vite-plugins/supply-chain.mjs` embeds the component list and the vulnerability assessment into the file as a JSON data block. The application shows them under **Legal information**.
- **Policy pinning.** `scripts/vite-plugins/csp-hash.mjs` runs last, computes the hashes of the final inline content and rewrites the policy.

### Reproducible build

The build timestamp is fixed per release in `vite.config.js`; `SOURCE_DATE_EPOCH` overrides it. Building the same source with the toolchain named in `package.json` therefore yields the same file. The checks of this repository print the SHA-256 of the built `index.html` for every run, so you can compare it with `SHA256SUMS.txt` of a release.

## Module structure

```mermaid
flowchart TD
  UI[src/ui-v2: interface, views, dialogs] --> Core[src/core: state, persistence, import, recovery]
  UI --> Export[src/export: PDF, Word, Excel, CSV, JSON, OSCAL, evidence package]
  UI --> Data[src/data: threat catalogue, EU AI Act, GDPR, risk models]
  Core --> Domain[packages/domain-core: scoring, risk models, catalogue queries]
  Export --> Domain
  Core --> Data
  UI --> Utils[src/utils: sanitising and safe rendering]
  Data -. exported as JSON .-> OC[open-core/catalog]
  OC --> Tools[open-core: CLI, MCP server, GitHub Action]
```

The domain core is free of browser APIs, which is why its rules can be tested in Node.js. The report generators for Word, Excel and ZIP files are small writers in `src/export/` without third-party code; PDF output uses jsPDF.

### Extension points

riskfant is complete as a local application. Where a later extension is expected to plug in, the code offers a documented seam instead of switches:

| Seam | Module | Default | How an extension uses it |
|---|---|---|---|
| Measures provider | `src/measures/measure-provider.js` | Measures stored in the browser (`measure-store.js`) | Call `registerMeasureProvider()` with an object that implements the contract described in the module header (`listMeasures`, `createMeasure`, `patchMeasure`, `transitionMeasure`, `assignMeasure`, `addComment`). Export snapshots and assessment packages then read measures through it. |
| Proposal files | `open-core/schema/proposals.schema.json` | Written by the MCP server | Any tool that writes a file valid against the schema can hand proposals to the application; a person adopts, edits or discards each one. |
| Threat catalogue | `open-core/catalog/` and the catalogue import | Catalogue shipped with the release | A catalogue file in the documented format can be imported in the application and used by the CLI. |

An extension must keep the local application fully working without it. New features should not depend on a seam being filled.

## Data storage in the browser

The application saves every change automatically. It uses the storage mechanisms of the browser and nothing else. The entries are listed by name in the [data protection notes](DATA-PROTECTION-NOTES.md), which `scripts/data-protection-notes.mjs` writes from what the built application really stores; `npm run docs:data-protection:check` compares both.

| Mechanism | What is stored | Removed by "Data inventory & deletion" |
|---|---|---|
| IndexedDB, assessment database | The authoritative state: assessment documents, revisions, recovery points and the list of assessments in the portfolio | Yes |
| IndexedDB, working-file links | The browser's handle and the file name of a linked working file, with checksums of the state last matched with it; for an encrypted working file also the private key while continuous saving is active | Yes |
| `localStorage` | A journal of changes that are not yet confirmed in the database, restore metadata, the backup reminder and the time of the last project backup | Yes |
| `localStorage` | Language and appearance | Only when you choose to delete settings as well |
| `localStorage` | A note during the start: the id of the assessment that is being opened and the number of aborted starts. No assessment content | Yes |
| `sessionStorage` | View state of this tab. While an answer of the EU AI Act Check is being corrected, the answers concerned; after a status file was read, the previous state of that check | Answers and state yes; everything ends with the tab |
| `localStorage`, `sessionStorage` | Short-lived technical markers: the lock that keeps two tabs from writing at the same time, and hand-over markers when a tab reloads. No assessment content | No, they expire |

Further properties:

- **Separation by origin.** Browsers separate storage by the address a page is opened from and by browser profile. Each of the two hosted copies and a downloaded file therefore has its own state. A [project file](#project-files-and-import) carries it across.
- **Own names, shared origin.** All databases and keys of riskfant carry the fixed id `partition-riskfant` (`src/core/storage-partition.js`), so another application at the same address does not overwrite them by accident. The id is the same for every build and is not an access barrier: every page of the same origin can read this storage.
- **One writer.** Two tabs of the same build never write at the same time. The application uses the Web Locks API where the browser offers it. A second tab shows a notice and does not save until the first one is closed.
- **One damaged assessment does not lock the others.** If the assessment opened last cannot be read, the start opens another one or the portfolio. After two starts in a row that were aborted with the same assessment, the next one leaves it closed and shows the portfolio.
- **Working files are compared before each write.** The link keeps checksums of the state last matched with the file, and the file holds a random identifier for every browser that has written it, with the number of its writes. If the file holds another state, it is taken over when it builds on the own one and nothing was changed here. Otherwise the application writes nothing until the user decides.
- **Bounded documents.** Every stored document is parsed with limits on size, depth and number of values before it is used.
- **Eviction.** Browsers may clear site data. The storage status dialog shows whether the browser protects the storage from being cleared, and the application reminds you to create a backup file after changes.

### Deleting data

- **In the application:** **Project > Data inventory & deletion** lists the data of this application in this browser and deletes it after confirmation, including the local backup copies. The deletion is verified by reading back and cannot be undone.
- **In the browser:** clearing the site data of the address removes everything, including settings.
- **Outside the browser:** downloaded files and linked working files stay on your drive. You delete those yourself.

## Project files and import

### File types

| File | Purpose | Format |
|---|---|---|
| Project file (`.ai-risk-project.json`) | Backup of one assessment outside the browser and the way to another device | JSON with schema version and SHA-256 payload hash |
| Full export | Complete, re-importable state of all modules, with the comments and history of the measures | JSON with schema version |
| Full backup | All assessments stored in this browser in one file, in several files above about 50 MB | JSON |
| Assessment package | Handover with a selectable scope; comments, history and ticket references of the measures can be left out | Readable JSON, or an encrypted file with a separate key file |
| Working file | Continuously saved state of one assessment | Readable JSON, or an encrypted file with a separate key file |
| Status files | State of the EU AI Act Check or the GDPR Check | JSON |
| Proposal file (`.riskfant-proposals.json`) | Machine-drafted proposals for review, see [AUTOMATION.md](AUTOMATION.md#the-proposal-file) | JSON with SHA-256 payload hash |

A project file contains your input and stable identifiers. It does not contain the catalogue texts, the legal references or report output; the application restores those from its own content on import.

### What happens on import

```mermaid
flowchart TD
  A[File selected] --> B{Size within limit?}
  B -- no --> X[Rejected with a typed message]
  B -- yes --> C{Valid JSON, expected file type?}
  C -- no --> X
  C -- yes --> D{Version readable by this build?}
  D -- no --> X
  D -- yes --> E{Structure, value ranges and integrity hash correct?}
  E -- no --> X
  E -- yes --> F[Preview: content and compatibility]
  F --> G{You confirm}
  G -- cancel --> H[Open assessment unchanged]
  G -- replace or add as new --> I[State written]
```

The checks for a project file, as implemented in `src/core/`:

- **Size and shape.** At most 10 MiB. Nesting depth, number of values, array lengths and object sizes are bounded. Keys that could alter object prototypes (`__proto__`, `prototype`, `constructor`) are refused.
- **Closed structure.** Only known fields are accepted at every level. An unknown field is an error, not something that is silently ignored.
- **Integrity.** The file carries a SHA-256 hash over its canonical JSON (keys sorted, no whitespace). A file that was changed or damaged after export fails this check.
- **Catalogue and risk model.** The file names the catalogue version and the risk model it was created with. A file that refers to threats or mitigations this build does not know is rejected with a message that asks for an update. A file of an assessment with an imported catalogue carries that catalogue in full; it is validated like a direct catalogue import. A file of an assessment with a portfolio profile carries that profile, and with it the risk model of the ratings. A measure of the profile may be linked to a threat that the catalogue of the assessment does not contain; the file is read, and the measure is not offered for that threat.
- **No silent replacement.** An invalid file never opens a confirmation dialog. A cancelled confirmation never touches the open assessment. Before replacing an assessment with content, the application offers to back it up first.

Every failure maps to one typed reason, for example file too large, not JSON, wrong file type, newer version, integrity check failed or incompatible risk model, and the message says what to do next.

### Version handling

Version checks are strict and differ by file type:

| File | Rule |
|---|---|
| Project file, full export, status files | Only the current schema version is read; there is no conversion of other versions. A newer version is reported as coming from a newer application, any other version is rejected as unsupported. The project file and the full export also declare the minimum reader version and the capabilities they need; a higher reader version or an unknown capability is rejected. |
| Catalogue files, comparison baselines | Rejected when the major schema version is newer than this build supports, or when the file declares a minimum reader version above this build. |
| Proposal file | The format version must be `1.0.0`. A different catalogue version produces a notice, not a refusal. |

In all three cases a file from a newer application is reported as such and is not partially imported.

## Encrypted files

Assessment packages and working files can be written in encrypted form. The content is encrypted with AES-256-GCM. The content key is wrapped with RSA-OAEP using a 4096-bit key and SHA-256. Keys are generated in the browser with the Web Crypto API. The private key is saved as a separate key file, and the encrypted file cannot be opened without it. Keep the key file apart from the encrypted file.

The encrypted file shows the name of the assessment, the scope, the time of the export and a checksum of the content without the key; the name is also part of the suggested file name. The storage of the browser itself is not protected by this encryption. See [Threat model and limits](#threat-model-and-limits).

## Output handling and sanitising

Text that you enter, and text that arrives through an imported file, is treated as data. Three mechanisms work together:

1. **Text nodes instead of markup.** The interface builds its elements through one helper (`src/ui-v2/lib/dom.js`). Dynamic values are written with `textContent` or as attribute values, so the browser never parses them as HTML. The helper's markup option is reserved for static markup from the source.
2. **DOMPurify where markup is rendered.** The few places that insert a string containing markup, such as dialog bodies, translated texts with formatting and hint texts of the classification questions, pass it through DOMPurify first (`src/utils/sanitize.js`, `src/utils/render-safe.js`). The configuration is an allow-list of structural elements and a short list of attributes. Scripts, frames, forms, SVG, style elements, `style` attributes and event handler attributes are removed, and link targets are limited to `http`, `https`, `mailto`, `tel` and relative addresses.
3. **Escaping in templates.** Where older view code assembles HTML strings, dynamic values are escaped before insertion.

DOMPurify is pinned to an exact version in `package.json`, and an override keeps transitive dependencies on that same version.

Two further details reduce the attack surface: actions on elements are dispatched through a registry of known handlers and never by looking up a function name on `window`, and spreadsheet exports write text as inline strings, so a value that starts with `=` is not interpreted as a formula.

## Content Security Policy

The built file carries its policy in a `meta` element. This is the policy of the release build, with the hash values shortened:

```text
default-src 'self';
script-src 'self' 'sha256-…';
style-src 'self' 'unsafe-hashes' 'sha256-…';
img-src 'self' data: blob:;
font-src 'self' data:;
connect-src 'self';
object-src 'none';
frame-src 'none';
base-uri 'self';
form-action 'none';
```

- There is no `'unsafe-inline'` and no `'unsafe-eval'`. The inlined scripts run because their exact SHA-256 hashes are listed. Any other inline script, including an injected event handler attribute, is blocked by the browser.
- Styles are pinned the same way. `'unsafe-hashes'` permits only those `style` attribute values whose hashes are listed; the build collects them from the final file.
- `connect-src 'self'` limits connections to the application's own address. For a file opened from your drive there is no such server.
- During development the source `index.html` uses a simpler policy; the build replaces it. Changes to the policy need tests, see [CONTRIBUTING.md](../.github/CONTRIBUTING.md).

## Dependencies and supply chain

### What is inside the application

The application has three direct runtime dependencies: `dompurify` for sanitising, and `jspdf` with `jspdf-autotable` for PDF reports. Their transitive dependencies and the inline icon set are part of the file as well. Everything else in `package.json` is build and test tooling and is not distributed.

| Document | Where | Content |
|---|---|---|
| `docs/THIRD_PARTY_NOTICES.md` | Repository | Every component with version, licence and scope: part of the built application or build tooling only |
| `THIRD_PARTY_LICENSES.md` | Release package | Full licence texts of every third-party component inside the application |
| `SBOM.cdx.json` | Release package and embedded in the file | Component list in CycloneDX 1.6, with the SHA-256 of `index.html` in the external copy |
| `VEX.cdx.json` | Release package and embedded in the file | Statement per known advisory on how it affects this release, CycloneDX 1.6 |
| `security/vex-ledger.json` | Repository | The reviewed statements from which the VEX is generated |
| `SHA256SUMS.txt` | Release package | SHA-256 checksums of all files of the package |

### Verifying a release

```sh
shasum -a 256 -c SHA256SUMS.txt
```

On Windows, `Get-FileHash -Algorithm SHA256 index.html` returns the value to compare. The release package also contains the licence files, the trademark rules and the user manual in English and German as HTML and PDF.

Releases also carry a build provenance attestation. The maintainer builds the package; the release workflow of this repository builds it again from the tagged commit and attests the files that came out identical. `gh attestation verify index.html --repo gemujekt/riskfant` confirms this for the application, the same command works for `riskfant-mcp.mjs` and the other files listed below. `npm run build && node scripts/verify-release.mjs <folder>` makes the same comparison on your own computer.

### How the checks run

- **Pull requests and pushes** run lint, the check of relative imports, the tests, the build, the smoke tests of the built file and of the development server, the browser test for typed input and a secret scan, print the checksum of the built file, test the developer tools and run the GitHub Action of this repository against a bundled example (`.github/workflows/ci.yml`). CodeQL and OpenSSF Scorecard run on their own (`codeql.yml`, `scorecard.yml`), Dependabot proposes updates of the GitHub Actions and security updates of the npm packages; other npm updates are made by hand. Third-party actions are pinned to commit hashes.
- **Releases** are rebuilt from their tag on GitHub. The workflow compares `index.html`, `favicon.svg`, `riskfant-mcp.mjs` (with the catalogue inside it), the README, the licence files, the SBOM, the VEX and the checksum list byte for byte with the published ones. Only if all are identical does it attest them (`.github/workflows/release.yml`, `scripts/verify-release.mjs`). The HTML and PDF editions of the user manual are produced by the maintainers from `manual/` and added to the package (`RISKFANT_MANUAL_EDITIONS` in `scripts/package-release.mjs`); a build without them yields the package without these four files. They are covered by the checksums; the workflow does not rebuild them and does not attest them.
- **The copy on GitHub Pages** (`gemujekt.github.io/riskfant`) is not built separately. The publishing workflow downloads the files of a published release, verifies them against `SHA256SUMS.txt` and serves exactly these files (`.github/workflows/pages.yml`). A release starts that workflow on the default branch, because the Pages environment accepts deployments from there only.
- **Installation** uses `npm ci` with the lockfile. The GitHub Action installs its one runtime dependency with `--ignore-scripts`.

## Repository layout

| Path | Content |
|---|---|
| `src/ui-v2/` | Interface: shell, shared views, and one module each for the AI Risk Check, the EU AI Act Check, the GDPR Check and AI proposals |
| `src/core/` | State, automatic saving, persistence (`persistence/`), import checks (`import/`), recovery and backup formats (`recovery/`) |
| `src/data/` | Threat catalogue, EU AI Act and GDPR content with their legal status, risk models |
| `src/export/` | Report and export generators, integrity helpers |
| `src/portfolio/` | Several assessments side by side, assessment packages, working files, customization |
| `src/measures/`, `src/services/`, `src/threat-profiles/` | Measures register, scoring and comparison services, system profile rules |
| `src/components/`, `src/utils/`, `src/i18n/` | Dialogs and notices, sanitising and safe rendering, German and English texts |
| `packages/domain-core/` | Typed domain core in TypeScript with its own tests |
| `open-core/` | Developer tools: CLI, MCP server, schemas, examples and the catalogue as JSON |
| `scripts/` | Build, release packaging, test runner, Vite plugins (`vite-plugins/`) |
| `tests/` | Node tests of the application; the list that `npm test` runs is `tests/open-source-tests.json`. The browser tests are in `browser/` |
| `security/` | VEX ledger |
| `manual/` | User manual in English and German as Markdown; the HTML and PDF editions are attached to every release |
| `docs/` | This documentation |
| `brands/` | Logo and theme |
| `.github/` | Workflows, issue forms, pull request template |
| `action.yml` | GitHub Action that runs `riskfant assess` |
| `index.html`, `vite.config.js` | Entry document and build configuration |

## Build and test commands

Requirements from `package.json`: Node.js 24.22.1 or later within version 24, npm 11.19.1 or later within version 11. `.nvmrc` names the Node.js version.

| Command | Effect |
|---|---|
| `npm ci` | Install the dependencies exactly as locked. Do not use `npm install` for builds. |
| `npm run build` | Compile the domain core and build the single file `dist/index.html` |
| `npm test` | Compile the domain core and run the Node test set, each test in its own process |
| `npm run test:smoke` | Open the built file in a headless browser in German and English and fail on page or console errors |
| `npm run test:browser` | Check in the built file that typed input is kept: reload, close, undo and change of view |
| `npm run test:e2e` | Run the browser tests of the built file with Playwright |
| `npm run dev` | Start the Vite development server |
| `npm run release` | Build, then assemble the release package in `dist/release/` |

The developer tools have their own package and need Node.js 22.12 or later:

```sh
cd open-core
npm ci
npm test
```

## The application and open-core

`open-core/` is a separate Node.js package. It does not share code with the application at runtime, and the application does not need it.

| Shared | How |
|---|---|
| Catalogue | `open-core/catalog/riskfant-catalog.json` is generated from the catalogue of the application by `open-core/scripts/export-catalog.mjs`. Threat and mitigation identifiers are the same on both sides. |
| Scoring | Both use the additive standard model and the same risk bands, see [RISK-MODEL.md](RISK-MODEL.md). |
| Recommendation rules | The rules that derive recommended threats from a system profile carry a rules version that both sides state. |
| Proposal file | The MCP server writes it, the application reads it. The schema is `open-core/schema/proposals.schema.json`. |

The tools keep the same boundaries as the application. The CLI reads a system description and a catalogue file, writes the report files you ask for and opens no network connections. The MCP server is read-only and writes no files. Details: [AUTOMATION.md](AUTOMATION.md).

## Threat model and limits

### What the design protects against

| Concern | Protection |
|---|---|
| Assessment content reaching a third party | No server component, no network calls in the application code, `connect-src 'self'` |
| Script injection through entered or imported text | Text nodes instead of markup, DOMPurify, hash-pinned policy without `'unsafe-inline'` |
| Malformed or oversized import files | Size and structure limits, closed schemas, typed rejection before anything is written |
| Files from a newer or foreign format | Explicit version lists, reader version and capability checks |
| Damaged or altered files | SHA-256 payload hash in project and proposal files, checksum list in the evidence package; its check refuses files that are not listed, listed twice or carry an unsafe path, and stops at 1000 files or 256 MB of unpacked data |
| A damaged download, or a file that differs from the published release | Release checksums, reproducible build, build provenance attestation for the files the release workflow has built again |
| Two tabs overwriting each other | Single-writer lock: only one tab saves at a time |
| A working file continued on another device | Comparison before each write; if both states changed, nothing is written until the user decides |
| Loss of browser storage | Backup reminder, project file, full backup, linked working file, recovery points |

### What it does not protect against

- **Access to the browser profile.** Anyone who can use your browser profile can view the stored assessments. Protect the device, the user account and the profile. Shared or public computers are not suitable for confidential assessments.
- **Other pages of the same origin.** Browsers let every page of an origin read the same storage. For the hosted copies these are the other pages under `www.riskfant.com` and `gemujekt.github.io`; for a file opened from the drive some browsers count all local HTML files as one origin.
- **A compromised browser or device.** Malicious browser extensions and malware on the device can read what the browser can read. The application cannot detect them.
- **Authorship.** The payload hashes detect damage and later changes. They are not signatures and do not prove who created a file.
- **A compromised release channel.** Checksums are published next to the files they describe, so whoever can replace the files can replace the checksums too. The build provenance attestation and an own build from the tag (`npm ci && npm run build`, same SHA-256) are the independent checks.
- **Exported files.** Reports, project files and backups contain your input in readable form unless you chose the encrypted variant. Pass them on to authorized people only and store key files separately.
- **Storage that the browser clears.** Storage in the browser does not replace a backup file. A triggered download also does not confirm that the file was kept; check your download folder.
- **Modified builds.** The checksums apply to the released file. A fork or a file from another source is outside the scope of the project's security policy.
- **Correctness of your assessment.** The application structures your answers and applies fixed rules. It does not test your AI system, it gives no legal advice and it does not certify compliance.

### Scope of the security policy

In scope are the application code in this repository, the built single file and the release package. The latest release line is supported. Report vulnerabilities privately as described in [SECURITY.md](../.github/SECURITY.md), with synthetic data and never in a public issue.

## Related

- [FEATURES.md](FEATURES.md): every function in detail
- [RISK-MODEL.md](RISK-MODEL.md): how risk values are calculated
- [AUTOMATION.md](AUTOMATION.md): CLI, `riskfant.yaml`, GitHub Action, MCP server and proposal files
- [FAQ.md](FAQ.md): frequent questions
- [User manual](../manual/USER-MANUAL.md): saving, backing up, restoring and deleting data
- [SECURITY.md](../.github/SECURITY.md): supported versions and how to report a vulnerability
- [CONTRIBUTING.md](../.github/CONTRIBUTING.md): setup, ground rules and tests required for changes
