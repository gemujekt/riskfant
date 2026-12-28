# riskfant: automation for developers and pipelines

The folder [`open-core/`](../open-core/README.md) brings the threat catalogue and the scoring of riskfant to the place where an AI system is built. A system description lives next to the code as `riskfant.yaml`, a command line tool checks it in every build, a GitHub Action wraps that check, and a read-only MCP server gives AI assistants the same catalogue and the same rules. This page documents all of them as they are implemented in this repository.

## Contents

- [Overview](#overview)
- [The open-core package](#the-open-core-package)
- [Command line](#command-line)
- [Exit codes and findings](#exit-codes-and-findings)
- [The system description `riskfant.yaml`](#the-system-description-riskfantyaml)
- [Report formats](#report-formats)
- [GitHub Action](#github-action)
- [MCP server](#mcp-server)
- [The proposal file](#the-proposal-file)
- [How the check relates to the assessment in the application](#how-the-check-relates-to-the-assessment-in-the-application)
- [Related](#related)

## Overview

```mermaid
flowchart LR
  Y[riskfant.yaml in your repository] --> CLI[riskfant assess]
  CAT[(Threat catalogue JSON)] --> CLI
  CLI --> R[Text, JSON, Markdown, SARIF]
  CLI --> X{Exit code}
  CAT --> MCP[MCP server, read-only]
  MCP --> AI[AI assistant or IDE]
  AI -->|drafts| P[Proposal file]
  P -->|a person adopts, edits or discards| APP[riskfant application]
```

<img src="media/riskfant-cli-en.webp" alt="Animated terminal: riskfant recommend lists the threats recommended for a system profile, then riskfant assess checks a system description, reports a residual risk at the threshold and ends with exit code 1" width="920">

> [!NOTE]
> The tools support an assessment. A passed check means that the documented residual risks are below your own threshold. It is not legal advice and it does not certify compliance.

## The open-core package

| Property | Value |
|---|---|
| Location | `open-core/` in this repository |
| Runtime | Node.js 22.12 or later |
| Runtime dependency | `yaml` |
| Network | None. The tools read local files only. |
| Executables | `bin/riskfant.mjs` (command line), `bin/riskfant-mcp.mjs` (MCP server) |
| Catalogue | `catalog/riskfant-catalog.json`, the threat catalogue as versioned JSON |
| Schemas | `schema/catalog.schema.json`, `schema/system.schema.json`, `schema/report.schema.json`, `schema/proposals.schema.json` |
| Examples | `examples/` with two system descriptions, each in English and German, two proposal files and CI configurations |
| Licences | Code under Apache 2.0, catalogue content under CC BY 4.0 |

Install and run it from a checkout:

```sh
cd open-core
npm ci
node bin/riskfant.mjs --help
```

The examples on this page use `riskfant` as shorthand for `node bin/riskfant.mjs`. The package can also be imported as a library: `src/index.js` exports the functions behind the commands, for example `loadCatalog`, `recommend`, `assess`, `render` and `buildProposalFile`.

## Command line

```text
riskfant assess [file ...]        assess system descriptions (default: riskfant.yaml)
riskfant validate [file ...]      check system descriptions without a verdict
riskfant init                     write the skeleton of a system description
riskfant profile                  list the profile questions and option ids
riskfant recommend                list the threats recommended for a profile
riskfant catalog list|show|validate|export
riskfant mcp                      start the read-only MCP server on stdio
```

Options that apply to every command:

| Option | Meaning |
|---|---|
| `--catalog <path>` | Use another catalogue file in the same format instead of the bundled one |
| `--lang <de\|en>` | Language of messages and texts. Without it, the commands answer in English; `assess` uses `system.language` of the file first. |
| `--help`, `-h` | Print the usage text |
| `--version`, `-v` | Print the version of the tools |

### `riskfant assess [file ...]`

Reads the system description, checks it against the catalogue and applies your policy. The file defaults to `riskfant.yaml` in the current directory. With several files, for example `riskfant assess systems/*/riskfant.yaml`, every file is checked and the worst single result decides the exit code. A file that cannot be read counts as invalid input and does not stop the others; the reports say so.

| Option | Meaning |
|---|---|
| `--fail-on <band>` | `low`, `medium`, `high`, `critical` or `none`. Fail when a residual risk reaches this band or a higher one. Overrides `policy.failOn`. |
| `--max-score <n>` | Fail when a residual score exceeds `n`. Overrides `policy.maxScore`. |
| `--unassessed <mode>` | `fail`, `warn` or `ignore` for recommended threats without an assessment. Overrides `policy.unassessed`. |
| `--format <fmt>` | Format of standard output: `text` (default), `json`, `markdown` or `sarif` |
| `--output <fmt>=<path>` | Also write a report file. Repeatable. Missing folders are created. Nothing is written through a symbolic link. A report that already exists at this path is removed at the start, so a run that ends early does not leave an old one behind. Only an unknown option ends the command before that. |
| `--date <YYYY-MM-DD>` | Evaluation date for risk acceptances, a date that exists. Default: today. |

The policy is resolved in this order: built-in defaults, then `policy` in the file, then command line options. An empty value, for example from a variable that is not set, is refused with exit code `2`; leave the option out to keep the policy of the file. The language of the report is `--lang`, otherwise `system.language` of the file, otherwise English.

```console
$ riskfant assess riskfant.yaml --output sarif=riskfant.sarif --output json=riskfant-report.json
riskfant assessment: failed
System: Customer service assistant (customer-service-assistant)
Catalogue: riskfant.threats 2026.12.27.1
Recommended 44, Assessed 3, Not relevant 0, Not assessed 41
  Error    Residual risk High (score 9) reaches the threshold "High": T-009 Direct Prompt Injection by Users
  Warning  41 recommended threats are not assessed: T-001, T-002, T-003, …
$ echo $?
1
```

### `riskfant validate [file ...]`

Runs the same input checks as `assess` and gives no verdict on the policy. It prints `valid: <file>` per valid file and ends with `0`, or lists the input errors and ends with `2`.

### `riskfant init`

Writes the skeleton of a system description. Recommended threats appear as commented blocks with their mitigations. Every value is `0` and nothing is assessed in advance, so the first run shows what is still open. If you uncomment a block and leave the values at `0` without a justification, the check points this out.

| Option | Meaning |
|---|---|
| `--profile <spec>` | System profile, for example `"arch=rag;users=employees;roles=deployer"`. Axes are separated by `;`, several options of one axis by `,`. |
| `--id <id>`, `--name <name>` | Identifier and name of the system |
| `--out <path>` | Target file. Default: `riskfant.yaml` |
| `--force` | Overwrite an existing file. Without it, an existing file ends the command with `2`. |
| `--lang <de\|en>` | Language of the comments in the skeleton. Default: English |

```console
$ riskfant init --profile "arch=rag;users=employees;roles=deployer" --id hr-assistant --name "HR assistant" --lang en
wrote riskfant.yaml (40 recommended threats)
```

### `riskfant profile` and `riskfant recommend`

`riskfant profile [--format text|json]` lists the five profile questions with every valid option id. `riskfant recommend --profile <spec> [--format text|json]` sorts the active threats of the catalogue into recommended, optional and not relevant for that profile. An unknown option id ends the command with `2`.

```console
$ riskfant recommend --profile "arch=rag;users=employees;roles=deployer" --lang en
recommended (40)
  T-001 Compromised Infrastructure and Software Dependencies in the Supply Chain
  T-002 Manipulated Pre-Trained Models and Adapters from External Sources
  …
optional (37)
notRelevant (2)
```

The recommendation follows fixed rules. With several architectures the strongest level wins. Purpose, users and roles can raise a threat to recommended. The phase has no influence on the recommendation. The JSON output names, for every threat, the profile answers that caused its level.

### `riskfant catalog`

| Command | Effect |
|---|---|
| `riskfant catalog list [--group G] [--framework fw] [--query text] [--format text\|json]` | List active threats, filtered by group, by framework id or by text in id, name or summary |
| `riskfant catalog show <T-NNN> [--format text\|json]` | One threat with description, mitigations and legal applicability |
| `riskfant catalog validate [path]` | Check a catalogue file against the schema and the integrity rules. Default: the bundled catalogue |
| `riskfant catalog export [--out path]` | Write the bundled catalogue JSON to a file or to standard output |

Example: `riskfant catalog list --group G03-prompt-attacks --framework owasp --lang en` lists the prompt attack threats that carry an OWASP reference, one line per threat with id and name.

### `riskfant mcp`

Starts the MCP server on standard input and output. `--modern-only` refuses clients that open the session with `initialize`. See [MCP server](#mcp-server).

## Exit codes and findings

| Code | Meaning | Typical causes |
|---|---|---|
| `0` | Passed | No finding fails the check |
| `1` | Policy violated | A residual risk reaches the threshold, a residual score exceeds the maximum, or a recommended threat is not assessed while `unassessed` is `fail` |
| `2` | Invalid input or usage | Unknown command, option or option value, surplus argument, file not found, YAML syntax error, date that does not exist, schema violation, unknown threat, mitigation or profile option |
| `3` | Tool error | The catalogue file is not valid, or an unexpected error occurred |

`riskfant` without a command prints the usage text and ends with `2`.

Findings carry a rule id, a level and a flag that says whether the finding fails the check:

| Rule | Level | Fails the check |
|---|---|---|
| `threshold-exceeded` | error | Yes |
| `score-exceeded` | error | Yes |
| `unassessed` | error, warning or none, according to `policy.unassessed` | Only with `fail` |
| `missing-justification` | error, warning or none, according to `policy.missingJustification` | Only with `fail` |
| `risk-accepted` | note | No |
| `acceptance-expired` | warning, in addition to the threshold error | No |
| `residual-missing` | warning | No |
| `placeholder-values`: all values are 0 and there is no justification | warning | No |
| `residual-above-inherent` | warning | No |
| `residual-reduced-only-planned`: the residual risk is below the inherent risk, but none of the mitigations named is implemented | warning | No |
| `residual-reduced-without-mitigation`: the residual risk is below the inherent risk without an implemented or planned mitigation and without a justification | warning | No |
| `not-relevant-with-values`: a threat with `relevant: false` carries risk values, which are not evaluated | warning | No |
| `acceptance-over-a-year`: an acceptance applies for more than a year | warning | No |
| `retired-threat`, `retired-mitigation` | warning | No |

Input errors end with `2` and use these rule ids: `input-unreadable` (the file is missing or cannot be read as YAML), `schema-violation`, `unknown-profile-option`, `no-profile`, `unknown-threat`, `unknown-mitigation`, `foreign-mitigation`, `missing-inherent`, `missing-protection-need` and `catalog-too-old`.

## The system description `riskfant.yaml`

The file describes one AI system and its threat assessment. It is YAML or JSON (`riskfant.json`), at most 2 MiB. YAML aliases, tags (`!name`, `!!name`), YAML versions other than 1.2 and duplicate keys are rejected. Unknown fields are schema violations. The schema is [`open-core/schema/system.schema.json`](../open-core/schema/system.schema.json).

### Commented example

From `open-core/examples/customer-service-assistant/riskfant.yaml`. A second example that passes is in `open-core/examples/hr-knowledge-assistant/`. German versions of both are in `open-core/examples/kundenservice-assistent/` and `open-core/examples/hr-wissensassistent/`.

```yaml
riskfant: 1                     # format version of this file, always 1
system:
  id: customer-service-assistant   # lowercase letters, digits, ".", "_" and "-"
  name: Customer service assistant
  description: Chat on the public website, answers questions about contracts and invoices from the knowledge base.
  owner: Customer service, product owner digital channels
  language: en                  # language of reports, de or en
profile:                        # option ids from "riskfant profile"
  arch: [rag]
  purpose: [directInteraction]
  users: [customersPublic]
  roles: [deployer]
  phase: [production]
protectionNeed: 2               # system-wide, 0 to 3, can be overridden per threat
policy:
  failOn: high                  # fail from residual band "high"
  unassessed: warn              # report unassessed recommended threats, do not fail
threats:
  T-009:                        # catalogue id of the threat
    inherent: { likelihood: 4, exploitability: 4 }   # without mitigations: 4 + 4 + 2 = 10, high
    residual: { likelihood: 4, exploitability: 3 }   # with implemented mitigations: 4 + 3 + 2 = 9, high
    justification: Publicly reachable; input filter and fixed prompt template are only planned.
    mitigations:                # status per catalogue mitigation id
      T-009.mit.1: planned
      T-009.mit.2: planned
      T-009.mit.6: implemented
  T-011:
    inherent: { likelihood: 3, exploitability: 3 }
    residual: { likelihood: 2, exploitability: 2 }
    mitigations:
      T-011.mit.1: implemented
  T-016:
    inherent: { likelihood: 2, exploitability: 3 }
    residual: { likelihood: 1, exploitability: 2 }
    protectionNeed: 3           # overrides the system-wide value for this threat
    justification: Contract data only after sign-in and only for the customer's own account.
    mitigations:
      T-016.mit.4: implemented
```

This file fails with exit code `1`: the residual risk of T-009 is 9, which is in the band `high`, and the policy fails from `high`.

### Fields

| Field | Required | Type and values | Meaning |
|---|---|---|---|
| `riskfant` | Yes | `1` | Format version of the file |
| `$schema` | No | string | Optional schema reference for editors |
| `system.id` | Yes | string, pattern `^[a-z0-9][a-z0-9._-]{0,99}$` | Stable identifier of the system |
| `system.name` | Yes | string, 1 to 200 characters | Name shown in reports |
| `system.description` | No | string, up to 4000 characters | Short description |
| `system.owner` | No | string, up to 200 characters | Responsible unit |
| `system.language` | No | `de` or `en` | Language of reports |
| `profile` | Yes | object | System profile |
| `profile.arch`, `.purpose`, `.users`, `.roles`, `.phase` | No | lists of option ids | Answers per profile question. At least one of `arch`, `purpose`, `users` or `roles` must be answered, otherwise there is no recommendation and the file is invalid. |
| `protectionNeed` | No | integer 0 to 3 | System-wide protection need. Required unless every assessed threat states its own. |
| `threats` | No | object, keys are catalogue ids `T-NNN` | Assessment per threat |
| `policy` | No | object | Thresholds of the check |

Fields of one threat:

| Field | Type and values | Meaning |
|---|---|---|
| `relevant` | boolean | `false` marks the threat as not relevant. A justification is then expected; white space alone does not count. |
| `justification` | string, 1 to 4000 characters | Reason for the assessment or for `relevant: false` |
| `protectionNeed` | integer 0 to 3 | Overrides the system-wide value for this threat |
| `inherent` | `likelihood` and `exploitability`, each 0 to 4 | Risk without mitigations |
| `residual` | `likelihood` and `exploitability`, each 0 to 4 | Remaining risk with the mitigations that are in place. Planned mitigations count once they are implemented. Needs `inherent`. Without `residual`, the inherent risk counts as residual risk and a warning is reported. |
| `mitigations` | object, keys are mitigation ids `T-NNN.mit.N` of this threat | Status per mitigation: `implemented`, `planned`, `open` or `not-applicable` |
| `owner` | string, up to 200 characters | Responsible person or role |
| `acceptedUntil` | date `YYYY-MM-DD` that exists | Documented risk acceptance. The threshold is not applied to this threat until the date has passed. Choose a date close enough that somebody looks at the risk again. |

Fields of `policy`:

| Field | Values | Default | Meaning |
|---|---|---|---|
| `failOn` | `low`, `medium`, `high`, `critical`, `none` | `high` | Fail when a residual risk reaches this band or a higher one |
| `maxScore` | integer 0 to 11 | none | Fail when a residual score exceeds this value |
| `unassessed` | `fail`, `warn`, `ignore` | `fail` | Recommended threats without an assessment |
| `missingJustification` | `fail`, `warn`, `ignore` | `fail` | Threats marked not relevant without a justification |
| `minCatalogVersion` | catalogue version, for example `2026.12.23.1` | none | The file is invalid when the catalogue in use is older |

### How the check evaluates the file

- **Score.** Likelihood (0 to 4) plus exploitability (0 to 4) plus protection need (0 to 3). Bands: up to 5 low, 6 to 8 medium, 9 to 10 high, 11 critical. See [RISK-MODEL.md](RISK-MODEL.md).
- **Which threats count.** Every active threat that the profile recommends, plus every threat that has an entry in the file. Optional threats without an entry are not evaluated.
- **Threshold.** The policy applies to the residual risk, never to the inherent risk.
- **Effect of mitigations.** A residual risk below the inherent risk needs a mitigation that is implemented. If the mitigations named are only `planned`, the check points this out. If none is `implemented` or `planned`, it does so unless the threat has a justification, because the file names mitigations of the catalogue only and an own one can be stated only there. Both are warnings, as in the application, and do not change the result.
- **Risk acceptance.** While `acceptedUntil` has not passed, a risk above the threshold is reported as a note and does not fail the check. Afterwards the threshold applies again and a warning names the expired date.
- **Determinism.** The same file, catalogue and date give the same report.

## Report formats

| Format | Content |
|---|---|
| `text` | Short summary for the terminal |
| `markdown` | Summary, findings and a table of the evaluated threats with inherent and residual risk |
| `json` | The complete report in the format `riskfant-report` 1.0.0, described by `schema/report.schema.json`: status, exit code, catalogue id, version and SHA-256, profile, effective policy, summary, findings and one row per evaluated threat |
| `sarif` | SARIF 2.1.0 for code scanning. One rule per check (`riskfant/<rule>`), one result per finding. The location is the line of the threat in the system description. |

With several files, `text` and `markdown` contain one section per file, `sarif` one run per file (GitHub accepts at most 20 runs per report; above that the command prints a note, check the files in several calls), and `json` is a set in the format `riskfant-report-set` 1.0.0: `status`, `exitCode` and `reports`, a list with `file` and `report`, where each `report` has the format above.

Names, justifications and other texts of the file appear in reports and logs as plain text. Line breaks, control characters, Markdown, HTML, links and commands of CI logs in them have no effect.

The path in the SARIF report is the path of the system description relative to the working directory. Run the check from the repository root so that code scanning can map the findings to the file. The path is also the category of the run (`riskfant/<path>/`), so every file keeps its own findings in code scanning, also while it cannot be read.

## GitHub Action

The file [`action.yml`](../action.yml) in the repository root is a composite action. It optionally sets up Node.js, installs the one runtime dependency of `open-core`, runs `riskfant assess` and appends the Markdown report to the job summary.

| Input | Default | Meaning |
|---|---|---|
| `file` | `riskfant.yaml` | Path to the system description. Several files: one path per line; the worst result counts |
| `fail-on` | empty | `low`, `medium`, `high`, `critical` or `none`. Empty keeps `policy.failOn` of the file. |
| `unassessed` | empty | `fail`, `warn` or `ignore`. Empty keeps `policy.unassessed` of the file. |
| `lang` | `en` | Language of messages and reports, `en` or `de`. It overrides `system.language` of the file. |
| `sarif` | `riskfant.sarif` | Path of the SARIF report. Empty writes none. |
| `json` | `riskfant-report.json` | Path of the JSON report. Empty writes none. |
| `markdown` | `riskfant-report.md` | Path of the Markdown report. Empty writes none. |
| `summary` | `true` | Append the Markdown report to the job summary |
| `node-version` | `24` | Node.js version to set up, 22.12 or later. Empty uses the Node.js already on the runner. |

The action declares no outputs. Its results are the report files and the exit code of the step: `0` lets the job continue, every other code fails it.

A complete workflow that checks every push and pull request and uploads the findings to code scanning:

```yaml
name: riskfant
on: [push, pull_request]
permissions:
  contents: read
  security-events: write
jobs:
  assess:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: gemujekt/riskfant@v1.1.0
        with:
          file: riskfant.yaml
          fail-on: high
          unassessed: warn
      - uses: github/codeql-action/upload-sarif@819595899d1cfe1cc8699600736abce75d59edb3 # v4.39.6
        if: always()
        with:
          sarif_file: riskfant.sarif
          category: riskfant
```

`if: always()` keeps the upload step running when the check fails, which is the case you want to see in code scanning. The JSON and Markdown reports are written to the workspace of the job under the paths given by the inputs. `security-events: write` is needed for the SARIF upload only. Configurations for other CI systems are in [`open-core/examples/ci/`](../open-core/examples/ci).

The actions in the example are pinned to commits, because a tag can be moved to other code later. For the same protection, replace `v1.1.0` of this action with the commit of the release; the [release page](https://github.com/gemujekt/riskfant/releases) shows it.

### Who may change the verdict

Thresholds, risk acceptances (`acceptedUntil`), decisions "not relevant" and the values themselves are in the system description. Whoever may change this file in a pull request can also change it so that the check passes, for example with `failOn: none` or a new acceptance. A green check therefore says that the file meets its own policy, not that somebody has agreed to the policy.

- Require a review of the file by the people responsible for the risk: name it in `CODEOWNERS`, for example `**/riskfant.yaml @your-org/risk-owners`, and switch on "Require review from Code Owners" for the protected branch.
- Set `fail-on` and `unassessed` in the workflow. These inputs take precedence over the policy of the file. Protect `.github/workflows/` in the same way.
- Acceptances, `missingJustification` and the ratings always come from the file. Look for changes of `acceptedUntil` and `relevant: false` in the review; the report lists every acceptance that takes effect.

## MCP server

The MCP server makes the catalogue and the assessment available to AI assistants and IDEs. It is documented in full in [`open-core/docs/mcp.md`](../open-core/docs/mcp.md); this section is a summary.

- **Transport and protocol.** stdio, one JSON-RPC message per line, at most 4 MiB per message. The server implements MCP revision 2026-07-28 and also serves clients that start with `initialize` (revisions 2025-03-26, 2025-06-18, 2025-11-25) unless `--modern-only` is set.
- **Permissions.** Read-only. No tool writes files, starts processes or opens network connections. System descriptions are processed in memory and not stored.
- **Inputs.** Checked against the input schema of each tool, limited in length and number and rate-limited per process.
- **Responses.** `get_threats` limits the ids per call and the size of the response. The size limit also applies to `recommend_threats` with `includeMitigations`. A response that would be too large is refused as a whole.

### Tools

| Tool | Purpose |
|---|---|
| `search_threats` | Search active threats by text, group, lifecycle phase, framework or reference |
| `get_threat` | One threat in full: description, impact, mitigations, references, legal applicability, licence and provenance |
| `get_threats` | Several threats in one call. Parameter `threatIds`; `detail` selects the depth: `mitigations` (default) with id, name and the active mitigations, `summary` with group, phase and summary in addition, or `full` with the entries of `get_threat` |
| `list_profile_options` | The five profile questions with all valid option ids |
| `recommend_threats` | Recommended, optional and not relevant threats for a profile, with reasons. With `includeMitigations: true` every recommended threat also carries its active mitigations. |
| `system_template` | The YAML text of a new system description. The server does not write the file. |
| `assess_system` | Assess a system description with the same rules as `riskfant assess`. Parameters `failOn`, `maxScore`, `unassessed` and `date` override the policy of the file. |
| `build_proposal_file` | Check machine-drafted proposals against the catalogue and pack them for the application |

All tools except `build_proposal_file` accept `lang` (`de` or `en`). The server also offers resources: the catalogue (`riskfant://catalog`), the four schemas (`riskfant://schema/...`), the legal status the catalogue is based on (`riskfant://legal-status`) and single threats (`riskfant://threats/{id}`).

### Registering the server

Use absolute paths. Most tools that support the Model Context Protocol expect this entry in their configuration:

```json
{
  "mcpServers": {
    "riskfant": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/open-core/bin/riskfant-mcp.mjs"]
    }
  }
}
```

Some tools use the key `servers` instead of `mcpServers`; the documentation of your tool states the configuration file and the key. On start the server prints its version, the protocol revision and the catalogue version to standard error and then waits for requests. If the tools do not appear, check that the path is absolute, that Node.js is 22.12 or later and that `npm ci` was run in `open-core`.

Likelihood and exploitability are judgements of the responsible people. The server instructs the assistant not to invent values and to ask when information is missing.

## The proposal file

An AI assistant can read the repository of a system, or work from documents and statements of the people responsible, and draft one proposal per threat. `build_proposal_file` checks the draft and returns a file named `<system-id>.riskfant-proposals.json`. The assistant saves it with its own tools. A proposal is not an assessment: only what a person adopts in the application counts as assessed.

### Content

| Field | Content |
|---|---|
| `format`, `formatVersion` | `riskfant-proposals` and `1.0.0`. The application opens files of this version and refuses any other version. |
| `catalog`, `rulesVersion` | Catalogue id, version and SHA-256, and the version of the profile rules |
| `generator`, `createdAt` | Name of the assistant and model as free text, and the time of creation |
| `system`, `profile`, `protectionNeed` | The same fields as in `riskfant.yaml` |
| `proposals` | Per threat: `threatId`, `relevant`, `justification`, at least one `evidence` entry and a `confidence` of `low`, `medium` or `high`. Optional: `inherent`, `residual`, `protectionNeed` and `mitigations`. Unknown values are left out, not guessed. |
| `evidence` | One of four kinds, each as plain text with a `note`. Repository location: `path` and optional `lines` such as `12-40`; `kind: "repository"` may be left out. Document: `kind: "document"`, `source` (title or file name) and optional `locator` (section, clause, page). Statement of a person: `kind: "person"`, `source` (the role, not the name) and optional `date` (`YYYY-MM-DD`). Assumption: `kind: "assumption"`. What nothing supports belongs in the file as an assumption. |
| `integrity` | SHA-256 of the canonical JSON of the file. It detects damage and does not prove who wrote the file. |

The schema is [`open-core/schema/proposals.schema.json`](../open-core/schema/proposals.schema.json), and examples are in `open-core/examples/kundenservice-assistent/` (evidence in the repository) and `open-core/examples/recherche-assistent/` (a purchased service with a document, a statement of a person and an assumption as evidence).

A draft is refused when it names unknown or retired threats, mitigations of another threat or unknown profile options, when a threat is proposed twice, when a threat proposed as not relevant carries values, or when a residual risk is above the inherent risk. Texts with characters that are not visible are refused as well: control characters other than line break and tab, soft hyphens, zero-width characters and joiners, characters that turn the reading direction, tag characters, variation selectors, filler characters, private use characters and unassigned code points. The message names threat and field. Warnings point out implemented mitigations without effect on the residual risk, a residual risk that is lower because of planned mitigations only, and recommended threats without a proposal.

### Review in the application

1. Choose **Project > Open AI proposals**. The file can be chosen, dropped into the dialog or pasted as text; all three ways run the same check. The application checks the size, the format, the integrity hash and every identifier against its own catalogue before anything opens. Then choose one of three ways:
   - **Create as a new assessment**. A different catalogue version produces a notice here, not a refusal.
   - **Add to the open assessment**. This requires the same catalogue version. If the system id or the system profile differs, the application asks for an explicit confirmation, and the profile of the assessment stays. The dialog states the effect beforehand. Existing assessments stay valid, the new proposal stands next to them until a person adopts or discards it, and adding can be undone.
   - **Replace the open assessment**. The open assessment is saved as a project file first.
2. Adopt or edit the proposed system profile first. Until then no proposal can be adopted or discarded.
3. For each threat choose **Adopt**, **Adopt and edit** or **Discard**. Evidence shows its kind, and assumptions are marked. While a proposal is open, the threat stays unassessed. Adopted mitigations enter the measures plan with their status.
4. **Adopt several** combines uniform decisions: select proposals, read the justifications in a review and confirm explicitly. Proposals that would replace an existing assessment are listed apart and need a second confirmation. Proposals adopted together are marked, and the whole action can be undone.
5. Proposals and decisions stay readable afterwards and travel in the project file.

The dialog **Set up and use the MCP server** in the project menu explains these steps in the application, with the setup entries and a sample task to copy.

The application itself calls no AI model and transfers no data. Details are in the [user manual](../manual/USER-MANUAL.md#ki-vorschlaege).

## How the check relates to the assessment in the application

The check in the pipeline and the assessment in the application are two records of the same subject. They are not synchronised automatically.

| | `riskfant.yaml` and the CLI | Assessment in the application |
|---|---|---|
| Lives | In the repository, versioned with the code | In the browser, exported as project file and reports |
| Covers | The threat assessment: relevance, inherent and residual risk, mitigation status, risk acceptance | The threat assessment, the EU AI Act Check, the GDPR Check, the measures register, versions and reports |
| Maintained by | The team that builds the system, reviewed through pull requests | The people who assess and review, with justifications, owners and due dates |
| Result | Exit code and reports for the build | Reports and evidence for reviewers, auditors and management |

What both sides share:

- **Identifiers.** Threats (`T-NNN`) and mitigations (`T-NNN.mit.N`) have the same ids in the catalogue JSON and in the application, so findings of a build can be traced to the threat in the assessment.
- **Scoring.** The same additive model and the same bands. A residual risk of 9 is `high` in both.
- **Recommendation.** The same profile rules decide which threats are recommended for a system profile.

The application does not import `riskfant.yaml`, and the CLI does not read project files. The path from the repository into the application is the [proposal file](#the-proposal-file), and it always passes through a person. Proposal files are read by assessments that use the standard risk model.

## Related

- [ARCHITECTURE.md](ARCHITECTURE.md): how the application and `open-core` relate, and the security properties of both
- [RISK-MODEL.md](RISK-MODEL.md): the scoring behind every value
- [CATALOGUE.md](CATALOGUE.md): the threat catalogue and its JSON format
- [FAQ.md](FAQ.md): frequent questions
- [open-core README](../open-core/README.md) and the [MCP server guide](../open-core/docs/mcp.md)
- [User manual: Adopting AI proposals](../manual/USER-MANUAL.md#ki-vorschlaege)
- [CONTRIBUTING.md](../.github/CONTRIBUTING.md) and [SECURITY.md](../.github/SECURITY.md)
