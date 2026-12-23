<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/riskfant-logo-dark.svg">
  <img src=".github/assets/riskfant-logo-light.svg" alt="riskfant" width="340">
</picture>

### AI risk assessment that makes teams ready to decide

Describe your AI system once. riskfant takes you through its threats, the EU AI Act and the GDPR,<br>
and leaves you with reports that reviewers, auditors and management can follow.<br>
Open source, in your browser, with no account and no server.

[Deutsch](docs/README.de.md) | [User manual](manual/USER-MANUAL.md) | [Releases](https://github.com/gemujekt/riskfant/releases) | [Changelog](CHANGELOG.md)

[![Latest release](https://img.shields.io/github/v/release/gemujekt/riskfant?label=release&color=b64a1b)](https://github.com/gemujekt/riskfant/releases/latest)
[![Checks](https://github.com/gemujekt/riskfant/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/gemujekt/riskfant/actions/workflows/ci.yml)
[![Code: Apache 2.0](https://img.shields.io/badge/code-Apache%202.0-263244)](LICENSE)
[![Catalogue: CC BY 4.0](https://img.shields.io/badge/catalogue-CC%20BY%204.0-263244)](LICENSE-CONTENT.md)

**[Open riskfant in your browser](https://www.riskfant.com/riskfant/)**

<a href="https://www.riskfant.com/riskfant/"><img src="docs/media/riskfant-tour-en.webp" alt="Animated walk through an example assessment: system overview, threats with inherent and residual risk, the risk matrices of the results view, the classification under the EU AI Act, the measures register and the exports" width="920"></a>

<sub>The recordings show fictitious example systems with fictitious assessments.</sub>

</div>

## Start in a minute

| Way | How |
|---|---|
| **In the browser** | Open [www.riskfant.com/riskfant](https://www.riskfant.com/riskfant/) or the copy on [GitHub Pages](https://gemujekt.github.io/riskfant/). |
| **As one file** | Download `index.html` from the [latest release](https://github.com/gemujekt/riskfant/releases/latest) and open it with a double click. It needs no installation and no internet connection. |
| **From source** | With the Node.js version from `.nvmrc`: `npm ci`, then `npm run build`. The result is `dist/index.html`. More in [CONTRIBUTING.md](.github/CONTRIBUTING.md#development-setup). |

All three give you the same application. Use a current desktop browser: Chrome and Edge are supported; in Firefox and Safari the application works and reminds you to keep a backup file. The browser keeps your assessments separately for each address, and a project file carries them from one to another.

New to the subject? [Getting started](docs/GETTING-STARTED.md) takes you through a first assessment.

## Why riskfant

Anyone who introduces an AI system gets the same questions sooner or later. What can go wrong? Which rules apply to us? What have we done about it, and where is that written down? riskfant puts the answers in one place. Every risk value, every classification and every measure can be traced back to an answer you gave.

<table>
  <tr>
    <td width="33%" valign="top"><b>For those who assess</b><br>A fixed path from the system description to the report. The application shows the next step and what is still open.</td>
    <td width="33%" valign="top"><b>For those who review</b><br>Every value carries its justification, its measures and its sources. Saved versions and the comparison show what changed and when.</td>
    <td width="33%" valign="top"><b>For those who build</b><br>The same catalogue and the same scoring run in your repository, in every build and in your AI assistant.</td>
  </tr>
</table>

> [!NOTE]
> riskfant is guidance for self-assessment. It is not legal advice, a certificate or a conformity assessment, and it does not scan your system. You set every rating yourself.

## How an assessment runs

The system profile comes first because the three checks build on it. The checks are independent of each other, so you can do only the one you need. The pictures link to their animations.

### 1. Describe the system once

Name, owner and five short questions: how the system is built, what it is used for, who uses it and who is affected, which role your organization has, and which phase the system is in. The answers decide which threats are recommended. Threats that do not fit the profile stay available and are marked as such.

### 2. Assess the threats

The catalogue describes each threat with its impact, an example and references to frameworks such as OWASP, NIST and MITRE ATLAS, and it includes threats specific to agents. You decide whether a threat is relevant, rate the inherent risk, adopt measures or add your own, and rate the residual risk that remains. riskfant points out ratings that do not fit together, for example a lower residual risk without an implemented measure.

<a href="docs/media/riskfant-threat-assessment-en.webp"><img src="docs/media/riskfant-threat-assessment-still-en.webp" alt="a threat is opened, a recommended measure is adopted and set to implemented, then the residual exploitability is rated lower and the residual risk falls from medium to low" width="920"></a>

### 3. Classify under the EU AI Act

A guided question tree leads to the risk class and to your roles. Each question names the articles it rests on, and a panel next to it shows after every answer what changes. The result is a work list of obligations with article references and deadlines.

<a href="docs/media/riskfant-eu-ai-act-en.webp"><img src="docs/media/riskfant-eu-ai-act-still-en.webp" alt="the question tree of the EU AI Act Check is answered question by question, the provisional classification changes from minimal risk to limited risk with transparency duties, and the result page lists the obligation groups" width="920"></a>

### 4. Check data protection

The GDPR Check covers the processing of personal data, from scope and roles to legal bases, data subject rights and transfers. It includes the screening for a data protection impact assessment under Art. 35 GDPR.

### 5. Follow the measures

The measures from all checks meet in one register, with status, owners, due dates, comments and a history. A rejected or deferred measure stays visible with its decision.

<a href="docs/media/riskfant-measures-register-en.webp"><img src="docs/media/riskfant-measures-register-still-en.webp" alt="a measure in the register is set to implemented, and the key figures for open measures and implemented measures change accordingly" width="920"></a>

### 6. Report and hand over

| Format | For whom | What it contains |
|---|---|---|
| PDF report per check | Management, business units, reviewers | Risk matrices, assessed threats and linked measures; classification with decision path and obligations; GDPR screening with the verdict on the impact assessment |
| Word report | Reviewers who comment in the document | The reports of the chosen checks, editable, in German or English |
| Excel workbook and CSV | Risk, compliance and project teams | Every threat with its ratings, measure plan and review context; the measures register |
| Evidence package | Audit and internal review | Reports of all checks from one frozen state, the machine-readable state and a checksum list |
| Annex IV report | Providers and deployers under the EU AI Act | State and gaps of the technical documentation, in OSCAL format or as a deployer dossier |
| Field-mapped export | Your own tools | Columns, data types and field mapping from a profile you define |
| Full export and project file | Yourself | The complete state with the comments and history of the measures, for backup, moving to another device or continuing later |

### And beyond a single assessment

- **Portfolio and versions:** several assessments side by side, saved versions, and a comparison that shows what changed.
- **Risk models and customization:** the standard model or one of two further models, with your own assessment notes and standard measures.
- **Your own catalogue:** import a catalogue of your own and add custom threats.
- **AI proposals:** an AI assistant drafts proposals from your repository or from documents. You adopt, change or discard each one; only what a person adopts counts as assessed.

A closer look at every function: [Functions in detail](docs/FEATURES.md).

## How the risk is calculated

Likelihood to occur (0 to 4) + exploitability (0 to 4) + protection need (0 to 3) = risk value

| Sum | 0 to 5 | 6 to 8 | 9 to 10 | 11 |
|---|---|---|---|---|
| **Risk level** | Low | Medium | High | Critical |

Every relevant threat is rated twice: the inherent risk without measures, and the residual risk that remains with the measures you have implemented. A lower residual risk without an implemented measure is flagged. Two further models, a 3 × 3 matrix and a compact model, are available for organizations with a different method. Scales, examples and limits: [the risk model](docs/RISK-MODEL.md).

## Your data stays with you

- **No account, no telemetry.** Assessments live in the storage of your browser and leave it only when you export them. The application calls no AI model and loads nothing from third parties.
- **Verifiable releases.** Every release comes with SHA-256 checksums, a component list (SBOM) and a vulnerability assessment (VEX). Building the tagged source yields the same `index.html`.
- **Online copies.** The web host delivers the page and processes the connection data of that request, on GitHub Pages this is GitHub. What you enter stays in your browser. If that is not acceptable for you, use the downloaded file.

Details: [Architecture and security](docs/ARCHITECTURE.md) and [data protection notes](docs/DATA-PROTECTION-NOTES.md).

## For developers

The folder [`open-core/`](open-core/README.md) brings the same catalogue and the same scoring into your repository. Keep a `riskfant.yaml` next to your code and let the build fail when a residual risk reaches your threshold:

```yaml
- uses: actions/checkout@v7
- uses: gemujekt/riskfant@v1.0.0
  with:
    file: riskfant.yaml
```

- **GitHub Action and command line:** complete workflow with code scanning, other CI systems and all options in [Automation](docs/AUTOMATION.md)
- **MCP server:** read-only access to the catalogue and the scoring for AI assistants, set up as described in the [MCP server guide](open-core/docs/mcp.md)
- **Catalogue as data:** versioned JSON with a JSON Schema in [`open-core/catalog/`](open-core/catalog)

## Documentation

| Topic | Page |
|---|---|
| First assessment, step by step | [Getting started](docs/GETTING-STARTED.md) |
| Every view and function | [Functions in detail](docs/FEATURES.md), [user manual](manual/USER-MANUAL.md) |
| Risk values and risk levels | [The risk model](docs/RISK-MODEL.md) |
| Basis of the EU AI Act Check and the GDPR Check | [Regulation](docs/REGULATION.md) |
| Reading, extending or replacing the catalogue | [The threat catalogue](docs/CATALOGUE.md) |
| Structure of the code, build and security | [Architecture and security](docs/ARCHITECTURE.md) |
| Terms and quick answers | [Glossary](docs/GLOSSARY.md), [frequent questions](docs/FAQ.md) |

## Get involved

[Report a bug](https://github.com/gemujekt/riskfant/issues/new?template=bug_report.yml), [suggest an improvement](https://github.com/gemujekt/riskfant/issues/new?template=feature_request.yml) or [suggest catalogue content](https://github.com/gemujekt/riskfant/issues/new?template=catalogue_content.yml), in English or German. Before you change code or texts, read [CONTRIBUTING.md](.github/CONTRIBUTING.md). Please never post real assessments, credentials or personal data. Report vulnerabilities privately as described in [SECURITY.md](.github/SECURITY.md).

## Open core, license and contact

This repository contains the complete single-user application, without feature restrictions. Onboarding, support and an update service are offered separately at [www.riskfant.com](https://www.riskfant.com/).

Code: [Apache License 2.0](LICENSE). Threat catalogue: [CC BY 4.0](LICENSE-CONTENT.md). Further notices: [NOTICE](NOTICE) and [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md). The name and logo are not covered by these licenses, see [TRADEMARKS.md](TRADEMARKS.md).

Contact: Patrick.Thoma@gemujekt.de
