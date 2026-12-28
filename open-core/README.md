# riskfant open core: user guide

riskfant checks AI systems against a threat catalogue, inside your repository: as a command line tool in CI, as an MCP server for agents and IDEs, and as a versioned catalogue in JSON. Everything runs locally, with no account and no network connection. [Deutsche Fassung](README.de.md).

Requires Node.js 22.12 or later. Start from the source code:

```bash
cd open-core && npm ci
```

```bash
node bin/riskfant.mjs --help
```

The tools are not published on npm. The packages `riskfant` and `riskfant-mcp` there are placeholders of this project without content; run the tools from this repository.

The examples below write `riskfant …` for short; from the source code the call is `node bin/riskfant.mjs …`. Messages and generated files are English by default; add `--lang de` for German. `riskfant assess` follows the `language` of the file unless `--lang` is given.

## 1. Create a system description

The profile describes the system with five questions. `riskfant profile` lists all valid options (in the MCP server: `list_profile_options`):

| Question | Examples of options |
|---|---|
| `arch` architecture | `classicMl`, `llmApp`, `rag`, `embeddedCopilot`, `toolAgent`, `multiAgent`, `codingAgent` |
| `purpose` purpose | `directInteraction`, `contentGeneration`, `decisionSupport`, `processAutomation` |
| `users` users and affected persons | `employees`, `developers`, `customersPublic`, `minors`, `affectedDecisionSubjects` |
| `roles` role of the organisation | `provider`, `deployer`, `importer`, `distributor`, `gpaiProvider` |
| `phase` phase | `planning`, `development`, `pilot`, `production` |

```bash
riskfant init --profile "arch=rag;users=employees;roles=deployer" --id hr-assistant --name "HR assistant"
```

This writes `riskfant.yaml`. The recommended threats are in it as commented blocks; nothing is assessed in advance. One assessment per threat:

```yaml
threats:
  T-009:
    inherent: { likelihood: 3, exploitability: 3 }   # without measures
    residual: { likelihood: 2, exploitability: 1 }   # with the measures that are in place
    protectionNeed: 2                                # optional, otherwise the system-wide value
    justification: Fixed prompt template, permissions enforced outside the model.
    mitigations:
      T-009.mit.2: implemented     # implemented | planned | open | not-applicable
      T-009.mit.7: planned
    acceptedUntil: 2027-03-31      # optional: documented risk acceptance
  T-046:
    relevant: false
    justification: No persistent memory.
```

Score = likelihood (0 to 4) + exploitability (0 to 4) + protection need (0 to 3). Levels: up to 5 low, up to 8 medium, up to 10 high, 11 critical.

## 2. Assess

```bash
riskfant assess riskfant.yaml
```

A freshly created file fails this check on purpose: recommended threats without an assessment count as a failure until you assess them or set `--unassessed warn`.

The residual risk is what remains with the measures that are actually in place. Planned measures count only once they are implemented; a residual risk that is lower without an implemented measure gets a warning, which does not change the result.

The file is refused with exit code 2 if it contains YAML tags (`!!map`, `!name`) or aliases, and so is an empty value for an option, for example from a variable that is not set. A justification that consists of white space counts as missing.

Several files are checked together (`riskfant assess systems/*/riskfant.yaml`); the worst single result decides.

| Option | Effect |
|---|---|
| `--fail-on low\|medium\|high\|critical\|none` | fails from this residual risk level (default from `policy.failOn`, otherwise `high`) |
| `--max-score <n>` | fails when a residual risk score exceeds n |
| `--unassessed fail\|warn\|ignore` | how to treat recommended threats without an assessment (default `fail`) |
| `--format text\|json\|markdown\|sarif` | output on the console |
| `--output <format>=<path>` | also write a report file, can be repeated |
| `--lang en\|de` | language of messages and reports (default: `language` of the file, else en) |
| `--date YYYY-MM-DD` | reference date for risk acceptances |
| `--catalog <path>` | use another catalogue in the same format |

**Exit codes:** 0 passed, 1 policy violated, 2 invalid input or usage, 3 tool error.

Thresholds and risk acceptances are in the file itself. Have changes to it reviewed by the people responsible for the risk, see [Who may change the verdict](../docs/AUTOMATION.md#who-may-change-the-verdict).

Further commands: `riskfant validate` (checks the file only), `riskfant recommend --profile …`, `riskfant catalog list|show|validate|export`.

## 3. In CI

On GitHub Actions the shortest way is the action of this repository, see the [README of the repository](../README.md). Ready-made examples for other systems are in `examples/ci/`:

| System | File in your repository |
|---|---|
| Forgejo Actions | `.forgejo/workflows/riskfant.yml` from `examples/ci/forgejo/riskfant.yml` |
| GitLab CI | `.gitlab-ci.yml` from `examples/ci/gitlab/.gitlab-ci.yml` |
| GitHub Actions, spelled out | `.github/workflows/riskfant.yml` from `examples/ci/github/riskfant.yml` |

All of them fetch a release tag of this repository, run `riskfant assess riskfant.yaml`, store JSON, SARIF and Markdown as artifacts and fail as soon as the exit code is not 0. Try one without a runner:

```bash
node scripts/ci-dry-run.mjs --config examples/ci/forgejo/riskfant.yml --repo examples/kundenservice-assistent
```

With `--docker` the steps run inside the container image of the job, without network.

## 4. MCP server for agents and IDEs

```bash
riskfant mcp            # or: node bin/riskfant-mcp.mjs
```

Without `npm ci`: the release package carries the server as the single file `riskfant-mcp.mjs` with the catalogue and all dependencies (`node riskfant-mcp.mjs`, checksum in `SHA256SUMS.txt`). It is built from this folder with `node scripts/bundle-mcp.mjs`.

The server speaks MCP revision 2026-07-28 over stdio, read-only. Clients that still send `initialize` (2025-11-25) are served; `--modern-only` turns that off. Entry in a client configuration (the form depends on the client):

```json
{
  "mcpServers": {
    "riskfant": { "command": "node", "args": ["/path/to/open-core/bin/riskfant-mcp.mjs"] }
  }
}
```

Tools: `search_threats`, `get_threat`, `get_threats`, `list_profile_options`, `recommend_threats`, `system_template`, `assess_system`, `build_proposal_file`. Resources: `riskfant://catalog`, `riskfant://legal-status`, `riskfant://schema/catalog|system|report|proposals`, `riskfant://threats/{id}`. The server writes no files; the agent itself stores a template from `system_template` in the repository.

Setup per client, a worked example, all parameters and the facts for a server record: [docs/mcp.md](docs/mcp.md).

## 5. Catalogue

`catalog/riskfant-catalog.json` is the threat catalogue (schema `schema/catalog.schema.json`). Every threat has a stable identifier `T-NNN`, mitigations `T-NNN.mit.N`, its own licence statement and a statement of provenance. Superseded entries stay in the catalogue with their successor.

The catalogue is complete. Besides texts, mitigations and framework identifiers it states per clause when an obligation from the EU AI Act, the GDPR, DORA or the GPAI code of practice applies (`legalApplicability`), relations between threats, documented incidents and, under `catalog.legalStatus`, the legal status of the EU AI Act it reflects (Regulation 2024/1689, Omnibus 2026/1744, dates of application, review date). `riskfant catalog show T-001` shows the legal status per threat. The legal status is information, not legal advice.

```bash
riskfant catalog validate [path]
```

In this repository `node open-core/scripts/export-catalog.mjs` regenerates the catalogue from the source of the application; `--check` reports differences.

## 6. What is in this folder

| Path | Content |
|---|---|
| `bin/` | entry points `riskfant.mjs` and `riskfant-mcp.mjs` |
| `src/` | headless library, command line, MCP server |
| `schema/` | JSON Schemas: catalogue, system description, report, proposals |
| `catalog/` | threat catalogue (generated from the assessment application) |
| `docs/` | MCP server guide ([EN](docs/mcp.md), [DE](docs/mcp.de.md)) |
| `examples/` | system descriptions of two systems in English (`customer-service-assistant/`, `hr-knowledge-assistant/`) and German (`kundenservice-assistent/`, `hr-wissensassistent/`), proposal files for the application (`kundenservice-assistent/`, `recherche-assistent/`) and the CI examples (`ci/`) |
| `scripts/` | catalogue export and CI dry run |
| `test/` | `npm test` |

## 7. Licences

Code: Apache License 2.0 ([LICENSE](LICENSE)). Catalogue content: CC BY 4.0 ([catalog/LICENSE.md](catalog/LICENSE.md)); when you pass it on, name the source, the catalogue version and the licence and mark your changes.

## 8. Tests

```bash
npm test
```
