# riskfant: the threat catalogue

[Back to the overview](../README.md) | [Functions in detail](FEATURES.md) | [The risk model](RISK-MODEL.md) | [Frequent questions](FAQ.md)

The threat catalogue is the content that riskfant works with: threats to AI systems, each with a description, recommended measures, references to frameworks and notes on legal applicability. This page explains how the catalogue is built, how the system profile turns it into a recommendation for one system, how it is versioned and licensed, how you add your own threats or replace the catalogue, and how to propose changes. It describes catalogue version 2026.12.27.1.

## Contents

1. [Where the catalogue lives](#where-the-catalogue-lives)
2. [Structure of the catalogue file](#structure-of-the-catalogue-file)
3. [Fields of a threat](#fields-of-a-threat)
4. [Measures](#measures)
5. [Framework references and legal applicability](#framework-references-and-legal-applicability)
6. [An annotated entry](#an-annotated-entry)
7. [From the system profile to the recommendation](#from-the-system-profile-to-the-recommendation)
8. [Versioning](#versioning)
9. [Licence of the content](#licence-of-the-content)
10. [Own threats and own catalogues](#own-threats-and-own-catalogues)
11. [Proposing changes](#proposing-changes)
12. [Related](#related)

## Where the catalogue lives

The same content exists in two forms.

| Form | Location | Used by |
|---|---|---|
| Application format | `src/data/threats/catalog.json`, with the texts in `src/i18n/` and the profile rules in `src/data/threats/system-profile-rules.json` | The application |
| Open catalogue format | `open-core/catalog/riskfant-catalog.json`, described by the JSON Schema `open-core/schema/catalog.schema.json` | The command line, the GitHub Action, the MCP server and your own tools |

The open format is generated from the application format by `open-core/scripts/export-catalog.mjs`. The export only reads; with `--check` it compares the result with the existing file and fails when the two have drifted apart. The file records the source it was built from under `catalog.source`, including a SHA-256 hash of its content without the approval record. Editorial working notes of the source are not exported.

If you want to read, query or reuse the catalogue, use the open format. It contains all texts in German and English in one self-contained file. The rest of this page describes that format.

```bash
cd open-core
node bin/riskfant.mjs catalog list --query "prompt injection" --format json
node bin/riskfant.mjs catalog show T-010
node bin/riskfant.mjs catalog validate path/to/catalogue.json
node bin/riskfant.mjs catalog export --out riskfant-catalog.json
```

## Structure of the catalogue file

| Top-level key | Content |
|---|---|
| `format`, `formatVersion` | `riskfant-catalog` and the version of the file format, currently `1.0.0` |
| `catalog` | Identity and provenance: id, version, release date, licence, attribution, source, the editions of the standards the references point to, and the legal status |
| `languages` | `de` and `en`. Every text field is an object with both languages. |
| `scoring` | The factors and the bounds of the risk levels, see [RISK-MODEL.md](RISK-MODEL.md) |
| `phases` | The three phases a threat is assigned to: supply chain, development, production |
| `groups` | The subject groups G01 to G11 |
| `frameworks` | The frameworks that references point to, each with label, version and URL |
| `profile` | The questions of the system profile and the rules that derive the recommendation |
| `threats` | The entries |

Each threat belongs to one group:

| ID | Group |
|---|---|
| G01 | Supply chain and provenance |
| G02 | Model and training data manipulation |
| G03 | Prompt attacks and guardrail evasion |
| G04 | Attacks on the running model and service |
| G05 | Privacy and data leakage |
| G06 | Application and integration security |
| G07 | Harmful content |
| G08 | Malicious use for attacks, fraud and disinformation |
| G09 | Agentic and autonomous AI |
| G10 | Reliability and responsible use |
| G11 | Legal, compliance and vendor management |

## Fields of a threat

Required fields are marked. The schema file is the authoritative definition.

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Stable identifier of the form `T-NNN`. Identifiers are never reused and never translated. |
| `status` | yes | `active` or `retired` |
| `phase` | yes | `supply-chain`, `development` or `production` |
| `group` | yes | One of the groups above |
| `riskType` | yes | `tech` (technical) or `org` (organizational) |
| `name`, `summary` | yes | Title and a summary in two sentences |
| `description`, `impact` | yes | How the threat works and what can follow from it |
| `example` | no | A short scenario |
| `mitigations` | yes | The recommended measures, see below |
| `references` | yes | Identifiers in the frameworks. Identifiers only, no legal assessment. |
| `legalApplicability` | no | Per legal clause: when it applies. Information, not legal advice. |
| `lifecycle` | no | Primary phase of the life cycle, phases of origin and phases of effect |
| `cause` | no | Actors, intent and kind of weakness |
| `systemContexts` | no | Kinds of system for which the threat is typical, for example `rag` or `agentic` |
| `relations` | no | Links to other threats with a type (`overlaps`, `enables`, `see-also`, `shares-mitigation`, `specializes`, `split-from`) and a strength from 1 (weak) over 2 (medium) to 3 (strong). `enables` relations are shown in the "Threat chains" view: weak ones as dashed lines and not counted for starting points, those without a strength counted like medium ones |
| `incidents` | no | Documented incidents and research with URL and date. `verification: confirmed` means that the text was compared with the source. |
| `assessmentNote` | no | A hint on how to delimit the threat from neighbouring ones when rating |
| `harm` | no | Affected assets, affected parties and fundamental rights |
| `successors` | no | For retired entries: the threats that replace this one |
| `license`, `provenance` | yes | The content licence of the entry and its origin, down to the source version and source id |

In the application these fields appear in the tabs of a threat: "Description" shows the texts, the example and the assessment note, "Measures" the recommended measures, and "References" the framework references with source and review status.

## Measures

Every threat carries its own list of recommended measures. A measure is not a free text; it is an entry with an identifier and a classification.

| Field | Meaning | Values in the catalogue |
|---|---|---|
| `id` | Stable identifier, `T-NNN.mit.N`. It always starts with the id of its threat. | |
| `status` | `active` or `retired` | |
| `type` | How the measure mainly acts. The application can name further effects. | `preventive`, `detective`, `reactive` |
| `evidenceType` | Which kind of evidence shows that the measure is in place | For example `configuration`, `control-evidence`, `test-report`, `log-monitoring`, `policy`, `scan-report`, `training-record`, `supplier-assessment` |
| `ownerRole` | The role that typically owns the measure | For example "Security Owner" |
| `maturityLevel` | The maturity the measure presupposes | `repeatable`, `defined`, `managed` |
| `label` | The wording of the measure | German and English |

In the application, "Recommended measures (catalog)" in the "Measures" tab lists these entries. "Create as measure" turns one into a linked measure, which then appears in the measures register with status and owner. In a `riskfant.yaml`, you reference the same identifiers under `mitigations`. Measures do not lower a risk value on their own; see [What measures do to the residual risk](RISK-MODEL.md#what-measures-do-to-the-residual-risk).

## Framework references and legal applicability

`references` maps a threat to identifiers in other frameworks. The `frameworks` block states which edition of each framework the identifiers refer to:

| Key | Framework | Edition stated in the catalogue |
|---|---|---|
| `owasp` | OWASP | LLM Top 10 2026; Agentic Applications 2026 |
| `nist` | NIST | AI RMF 1.0; NIST AI 600-1; NIST AI 100-2e2025 |
| `mitre` | MITRE | MITRE ATLAS data 2026.12 |
| `euAiAct` | EU AI Act | Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744 |
| `gdpr` | GDPR / EDPB | Regulation (EU) 2016/679 and EDPB documents |
| `bsi` | BSI | Publications on generative AI models and on evasion attacks |
| `biml` | BIML Architectural Risk Analysis | ARA v1.0; LLM ARA v1.0 |
| `cosai` | CoSAI | CoSAI Risk Map |
| `owaspAiExchange` | OWASP AI Exchange | State of 2026-11-02 |
| `mitAiRisk` | MIT AI Risk Repository | v5, Domain Taxonomy |
| `etsi` | ETSI EN 304 223 | V2.1.1 (2025-12) |
| `gpaiCop` | GPAI Code of Practice | Safety and Security Chapter, final version of 10 July 2025 |
| `dora` | DORA / BaFin | Regulation (EU) 2022/2554 and BaFin guidance on ICT risks of AI |
| `iasr` | International AI Safety Report | 2026 |
| `enisa` | ENISA | Publication of 07/2026 |

A reference says "this threat corresponds to that entry". It is a pointer for your own reading, and third-party identifiers and titles remain subject to the terms of their owners (see `NOTICE`).

`legalApplicability` goes one step further for legal texts. Each item names the framework, the clause, a scope (`conditional`, `role` or `systemCategory`) and, in `appliesWhen`, the condition under which the clause is relevant for a system. The legal status the notes are based on is recorded in `catalog.legalStatus`: the instruments with their publication and entry-into-force dates, and the date on which the status was verified (`verifiedAt`, in this version 2026-10-07).

> [!IMPORTANT]
> Legal applicability notes are information, not legal advice. They reflect the legal status stated in the catalogue. Whether a clause applies to your system is for you and your advisers to decide.

## An annotated entry

The entry T-010, shortened. Texts are shown in English only, and ten of the measures and some references are left out.

```jsonc
{
  "id": "T-010",                       // stable, never reused
  "status": "active",
  "phase": "production",               // work queue in the application
  "group": "G03-prompt-attacks",
  "riskType": "tech",
  "lifecycle": { "primaryPhase": "operation" /* originPhases, effectPhases */ },
  "cause": { "actors": ["external-attacker"], "intent": "intentional", "weakness": "technical" },
  "systemContexts": ["llm-app", "rag", "agentic", "multimodal-generative"],
  "name": { "en": "Indirect Prompt Injection via External Content" },
  "summary": { "en": "Malicious instructions hide inside external content such as documents, web pages, or emails. When the AI system processes that content in normal operation, it carries out the hidden commands unnoticed." },
  "description": { "en": "In indirect prompt injection, the manipulation does not come from the user but from third parties who plant prepared content ..." },
  "impact": { "en": "The system can distort summaries, direct users to harmful links or leak confidential data to an external address ..." },
  "example": { "en": "A company has incoming job applications pre-sorted by an AI system. One applicant adds a sentence in tiny white text to his CV ..." },
  "mitigations": [
    {
      "id": "T-010.mit.1",             // what you reference in a riskfant.yaml
      "status": "active",
      "type": "preventive",
      "evidenceType": "configuration",
      "ownerRole": "Security Owner",
      "maturityLevel": "repeatable",
      "label": { "en": "Process external content only from vetted sources and reject unknown sources or handle them separately" }
    },
    {
      "id": "T-010.mit.2",
      "status": "active",
      "type": "preventive",
      "evidenceType": "control-evidence",
      "ownerRole": "Security Owner",
      "maturityLevel": "repeatable",
      "label": { "en": "Process external content in an isolated environment without access to tools or confidential data (sandbox)" }
    }
  ],
  "references": {                      // identifiers only
    "owasp": ["ASI07:2026", "LLM01:2026"],
    "nist": ["§ 2.9", "NISTAML.015"],
    "mitre": ["AML.T0051.001", "AML.T0061", "AML.T0131", "AML.T0143"],
    "euAiAct": ["Annex III, point 4(a)", "Article 14(4)(d)", "Article 15(5)", "Article 55(1)(a)"],
    "cosai": ["riskPromptInjection"],
    "owaspAiExchange": ["2.2.2"],
    "mitAiRisk": ["2.2"]
  },
  "legalApplicability": [
    {
      "framework": "euAiAct",
      "clause": "Annex III, point 4(a)",
      "scope": "conditional",          // the clause does not apply to every system
      "appliesWhen": { "en": "Only for AI systems intended to be used for the recruitment or selection of natural persons; establishes the high-risk classification, not an attack mechanism of its own. ..." }
    }
  ],
  "relations": [
    { "type": "overlaps", "target": "T-009", "strength": 2, "mirroredFrom": "T-009" },
    { "type": "enables", "target": "T-020", "strength": 3 }
  ],
  "incidents": [
    { "url": "https://arxiv.org/abs/2403.02817", "date": "2024-03-05", "verification": "confirmed" /* what */ }
  ],
  "assessmentNote": { "en": "For a pure chat or summarisation system without tools, only this threat is assessed. For agents it assesses how the instruction gets in; adopting a new goal with tools and the resulting damage are assessed under Agent Goal Hijacking." },
  "license": "CC-BY-4.0",
  "provenance": { "source": "riskfant-app", "sourceVersion": "2026.12.27.1", "sourceId": "T-010" }
}
```

What to take from the example:

- **The assessment note prevents double counting.** It says which part of a scenario is rated under this threat and which part belongs to a neighbouring one.
- **Relations are orientation.** `enables` towards T-020 tells you that the two threats form a chain. The risk model still rates each threat on its own.
- **The legal note is conditional.** The clause about recruitment is only relevant for systems with that intended purpose. The reference alone would not tell you that.

## From the system profile to the recommendation

The catalogue covers very different kinds of AI systems. The system profile narrows it down for one system. It consists of five questions:

| Axis | Question in the application | Effect |
|---|---|---|
| `arch` | How is the AI system technically built? | Sets the base level of every threat |
| `purpose` | What is the system used for? | Can raise threats to recommended |
| `users` | Who uses the system, and who is affected by it? | Can raise threats to recommended and mark a higher possible severity |
| `roles` | Which role does your organisation have under the AI Act? | Can raise threats to recommended |
| `phase` | Which deployment phase is the system in right now? | None on the recommendation |

Every threat gets one of three levels: "Recommended", "Optional" or "Not relevant". The rules are plain lists of threat ids per answer option. They are evaluated in this order:

```mermaid
flowchart TD
  A{Any answer on architecture, purpose, users or roles?} -->|no| N[No recommendation]
  A -->|yes| B[Per selected architecture: recommended if listed as recommended, not relevant if listed as not relevant, otherwise optional]
  B --> C[Several architectures: the strongest level wins, recommended before optional before not relevant]
  C --> D{Listed by a selected purpose, user group or role?}
  D -->|yes| R[Recommended]
  D -->|no| K[Level from the architecture]
```

Details that matter in practice:

- **Implied architectures.** An assistant with a knowledge base (RAG) is also treated as an LLM application. A multi-agent system, a coding agent and a browser or computer use agent are also treated as an AI agent with tools.
- **Without an architecture answer** the base level is optional; purpose, users and roles can still raise threats.
- **Raising only.** Purpose, users and roles never lower a level.
- **Higher possible severity.** Some user groups, for example minors or vulnerable persons, mark threats whose possible severity increases. This is a hint for your rating of the protection need, not a change of a value.
- **The reason is kept.** Each recommendation records which answer produced it. The application shows it under "Effect on the selection" and in "Your profile"; the command line prints it with `riskfant recommend`.
- **Own threats have no recommendation.** The rules only know the threats of the shipped catalogue. In an own catalogue, a threat has a recommendation only if it is the same threat as in the shipped one (see the rule under [An own catalogue in the application](#an-own-catalogue-in-the-application)). Threats without a recommendation always stay visible.

The recommendation never hides or removes anything. In the threats view, "Show" limits the list to "Recommended" or "Recommended and optional", and you can always show everything. Whether a threat is relevant for your system remains your decision in the "Decision" tab. The profile also raises consistency hints, for example when decisions about people are selected as a purpose but no affected persons are named; hints never lock anything.

The rules have their own version (`rulesVersion`, currently 2026.12.23.1) and are part of the open catalogue file under `profile`, so that the command line gives the same recommendation as the application for the shipped catalogue:

```bash
node bin/riskfant.mjs recommend --profile "arch=rag;users=employees;roles=deployer"
```

## Versioning

- **Calendar versions.** The catalogue version has the form `YYYY.MM.DD.N`. It describes the content and is independent of the version of the application and of `formatVersion`.
- **Stable identifiers.** Threat and measure identifiers are never reused. If the content of a measure changes materially, the [changelog](../CHANGELOG.md) names it, so that you can review a stored implementation status.
- **Former titles.** A measure with a new title keeps its identifier. `src/data/threats/mitigation-former-labels.json` holds its former titles, so that stored measures without an identifier are still found.
- **Retired instead of deleted.** An entry that is merged into another one stays in the file with `status: retired`, its `successors` and, in `provenance.retiredIn`, the version in which it was retired. The catalogue of this release contains no retired threat; some measures are retired and name their successors. In the application, details stored on a merged threat are completed at the threat it was merged into.
- **The assessment remembers its catalogue.** The "Threat catalog" menu contains "Catalog version history …", and the portfolio marks assessments that are based on an older catalogue version.
- **Minimum version in automation.** A `riskfant.yaml` can require a minimum catalogue version with the policy `minCatalogVersion`.
- **Integrity checks.** `riskfant catalog validate` checks a file against the rules of the format, for example unique identifiers, measure identifiers that match their threat, existing targets of successors and relations, and profile rules that only name known threats. The risk levels are `low`, `medium`, `high` and `critical` in this order, with ascending limits; the last one covers the highest score. The labels are free.

## Licence of the content

The code of riskfant is licensed under Apache 2.0. The content of the threat catalogue (descriptions, measures, rationales, legal applicability notes and incident summaries) is licensed under Creative Commons Attribution 4.0 International (CC BY 4.0). This covers `src/data/threats/` and `open-core/catalog/riskfant-catalog.json`. Every entry repeats its licence in `license` and its origin in `provenance`.

You may use, share and adapt the content, also in your own tools and catalogues. When you do:

- Name the source, the catalogue version, the rights holders and the licence, link to the licence, and say whether you made changes. The form given in `LICENSE-CONTENT.md` is: "riskfant threat catalogue, version 2026.12.27.1, gemujekt UG (haftungsbeschränkt) and the riskfant contributors, CC BY 4.0, modified."
- Do not present a derived catalogue as the "riskfant catalogue". The name is covered by `TRADEMARKS.md`.
- Identifiers and titles of third-party frameworks keep their own terms.

The full text is in [`LICENSE-CONTENT.md`](../LICENSE-CONTENT.md) and [`open-core/catalog/LICENSE.md`](../open-core/catalog/LICENSE.md).

## Own threats and own catalogues

There are three ways to work with your own content, from small to large.

### Own threats in one assessment

In the threats view, open the "Threat catalog" menu and choose "Create own threat …". A custom threat has a name, a phase, a risk type (technical, organizational or both), optional OWASP and MITRE identifiers, a description and recommended measures, separated by commas. "Manage own threats …" edits existing ones.

Own threats are project specific. They appear with the "Custom" badge, are rated with the same risk model and count in the same results. They have no profile recommendation.

### An own catalogue in the application

"Import catalog" in System info or in the "Threat catalog" menu replaces the standard catalogue of the current assessment with a JSON file of your own. "Export current catalog" writes the active catalogue as a file, which is the simplest starting point for an own one. The file contains every text in German and English (`{ "de": "...", "en": "..." }`), the measures with their classification, the references and the relations. Edit the texts, keep or change the identifiers, and import the file again.

- Two file formats are read: the exported catalogue of the application and the open format from `open-core/catalog`. A plain list of threats works as well.
- A text may be a single string, which then applies to both languages, or an object with `de` and `en`. Your names, descriptions, impacts, examples and measures appear in the threat list, the details, the search, the results and in all reports. A text that you leave unchanged follows the shipped translation.
- Texts are shown as plain text. HTML in a catalogue file has no effect.

- The file is checked before it is applied. The check is lenient for own catalogues: problems that can be repaired are reported as warnings, structural errors reject the file.
- Limits: the file may be up to 2 MB, a catalogue may hold up to 500 threats, a threat up to 40 measures.
- Identifiers follow the pattern `T-NNN`, phases are `supply-chain`, `development` or `production`, risk types `tech` or `org`.
- Very long texts are shortened on import: threat names to 300, descriptions to 3,000 and measure labels to 400 characters.
- The imported catalogue is stored permanently in the assessment. The project file, the full export, the assessment package and the full backup contain it, so an evaluation stays with its threat in every installation.
- References of an imported catalogue are marked as coming from an external source and not as reviewed. The "References" tab shows them as text; an entry that is an `https` address becomes a link.
- Profile rules in a file of the open format are not taken over by the application; the import says so. The command line and the MCP server use the rules of the file they are given.
- Own threats stay in the assessment with their evaluations and measures. If the new catalogue uses the number of an own threat, that threat gets the next free number; the dialog names the old and the new number first.
- One rule decides whether the new catalogue contains the same threat: the same identifier and the same name or the same description. The other texts do not count. Corrected wording in a later version of the shipped catalogue does not make it another threat.
- A measure stays linked only to the same threat. Otherwise the link is released. The dialog lists these measures, and they stay in the measures register.
- An AI proposal stays only at the same threat. Otherwise it is set aside: the dialog names the threat, the proposal stays stored but is neither shown nor adoptable, and it returns when a catalogue that contains the threat is applied.
- The comparison never sets two different threats against each other. If a number stands for another threat in the baseline than today, both appear separately, as removed and as new, with a note in the view and in the reports.

> [!IMPORTANT]
> Applying another catalogue resets the evaluations of the catalogue threats. The application asks for confirmation and recommends creating a full export first.

### An own catalogue for automation

The command line and the MCP server accept another catalogue file in the open format with `--catalog <path>`. Validate it first with `riskfant catalog validate`. See [AUTOMATION.md](AUTOMATION.md).

## Proposing changes

Corrections and additions to the catalogue are welcome. The process is described in [`CONTRIBUTING.md`](../.github/CONTRIBUTING.md); the short version:

1. **Open an issue with the form "Suggest catalogue content".** It asks for the kind of proposal (an existing threat, a measure, a framework reference or legal mapping, a new threat, translation or wording), the affected entry, what is wrong or missing, what you propose, and your sources.
2. **Name primary sources with a precise reference.** A proposal without a source cannot be reviewed.
3. **Write in your own words.** Do not copy running text from ISO/IEC standards or from sources under a share-alike licence. Identifiers, titles and short legal quotations are fine.
4. **For larger changes, wait for feedback on the issue** before you open a pull request.
5. **In a pull request**, keep the German and English texts complete, never translate or renumber identifiers, sign off your commits (`git commit -s`) and confirm the contributor licence agreement in your first pull request.

To check a change locally:

```bash
npm ci && npm test                      # application
cd open-core && npm ci && npm test      # catalogue format and command line
```

Security vulnerabilities do not belong in an issue. Report them as described in [`SECURITY.md`](../.github/SECURITY.md).

## Related

- [RISK-MODEL.md](RISK-MODEL.md): how threats are rated and what measures do to the residual risk
- [REGULATION.md](REGULATION.md): the EU AI Act Check and the GDPR Check
- [AUTOMATION.md](AUTOMATION.md): command line, GitHub Action and MCP server
- [FEATURES.md](FEATURES.md): all functions of the application in detail
- [GLOSSARY.md](GLOSSARY.md): terms used in the catalogue
- [User manual: System info](../manual/USER-MANUAL.md#systeminfo) and [Custom catalog](../manual/USER-MANUAL.md#katalog)
