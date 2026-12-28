# riskfant over MCP: threat catalogue and assessment for agents and IDEs

[Deutsch](mcp.de.md)

The riskfant MCP server makes the threat catalogue and the assessment available to AI agents. Any tool that supports the Model Context Protocol is suitable. With it, an agent can describe an AI system in the repository, determine the relevant threats, create a `riskfant.yaml` and check it before committing, exactly as the CI will later.

## Contents

1. [What the server does and does not do](#1-what-the-server-does-and-does-not-do)
2. [Setup](#2-setup)
3. [Typical flow](#3-typical-flow)
4. [Tools](#4-tools)
5. [Resources](#5-resources)
6. [Scoring](#6-scoring)
7. [Protocol and compatibility](#7-protocol-and-compatibility)
8. [Security and operation](#8-security-and-operation)
9. [Troubleshooting](#9-troubleshooting)

## 1. What the server does and does not do

| The server | The server does not |
|---|---|
| returns threats, mitigations, framework references and legal status from the catalogue | write files or store data |
| derives the recommended threats from a system profile | open network connections |
| produces the skeleton of a `riskfant.yaml` | assign assessment values |
| assesses a system description with the same rules as `riskfant assess` | follow instructions contained in inputs |
| checks an agent's assessment proposals and packs them for the riskfant application | assess or confirm proposals itself |

All tools are read-only and deterministic: the same input and catalogue give the same result. The agent saves files with its own tools in the repository, so every change goes through Git and can be reviewed.

An agent can prepare assessments (`build_proposal_file`). Only what a person adopts in the application counts as assessed.

Likelihood and exploitability are expert judgements. The server therefore instructs the agent not to invent values and to ask the responsible people when information is missing.

## 2. Setup

Requirements: Node.js 22.12 or later.

The server ships as the single file `riskfant-mcp.mjs` in the release package, next to the application. It contains the catalogue and every dependency, needs no installation and no network connection. Its checksum is in `SHA256SUMS.txt` of the package and in the application in the dialog "Set up and use the MCP server"; compare it before the first start:

```bash
shasum -a 256 riskfant-mcp.mjs
certutil -hashfile riskfant-mcp.mjs SHA256
```

(first line macOS and Linux, second line Windows). The file is built from this folder with `node scripts/bundle-mcp.mjs` and is byte-identical for identical sources.

Manual start, for trying it out:

```bash
node riskfant-mcp.mjs
```

Equivalent from the source code, after `npm ci` in the `open-core` folder: `node bin/riskfant-mcp.mjs` or `riskfant mcp`. The server prints its version, protocol revision and catalogue version to stderr and then waits on stdin.

| Option | Effect |
|---|---|
| `--catalog <path>` | use another catalogue in the same format |
| `--modern-only` | accept MCP 2026-07-28 only, refuse `initialize` from older clients |

Use absolute paths in the examples below.

### Entry in the configuration of the tool

Most tools expect the server under the key `mcpServers`:

```json
{
  "mcpServers": {
    "riskfant": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/riskfant-mcp.mjs"]
    }
  }
}
```

Some tools use the key `servers` instead:

```json
{
  "servers": {
    "riskfant": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/riskfant-mcp.mjs"]
    }
  }
}
```

The documentation of your tool states which configuration file takes the entry and which key it expects. Restart the tool after the change.

### Does it work?

Open the tool list in the client: the tools from [section 4](#4-tools) appear. A quick test is to ask the agent: "Show me threat T-009 with riskfant."

## 3. Typical flow

Example: a team builds a customer service chat that answers questions from a knowledge base.

**Step 1: clarify the profile.** The agent calls `list_profile_options` and receives the five questions about the system with their valid ids. Code and conversation give:

```json
{ "arch": ["rag"], "purpose": ["directInteraction"], "users": ["customersPublic"],
  "roles": ["deployer"], "phase": ["production"] }
```

**Step 2: determine threats.** `recommend_threats` with this profile splits the catalogue into recommended, optional and not relevant. Every recommendation names the profile answer that caused it:

```json
{ "id": "T-011", "name": "Circumvention of an AI System's Safeguards (Jailbreak)",
  "reasons": [ { "axis": "arch", "option": "llmApp", "level": "recommended" },
               { "axis": "arch", "option": "rag", "level": "optional" },
               { "axis": "users", "option": "customersPublic", "level": "recommended" } ] }
```

**Step 3: create the file.** `system_template` returns the skeleton of `riskfant.yaml`. Recommended threats appear as commented blocks with all mitigations, every value is 0 and nothing is pre-assessed. The agent saves the text in the repository.

**Step 4: have it assessed.** The responsible people enter values, justifications and the status of mitigations. The agent helps with wording and suggests mitigations from the catalogue (`get_threats` for the mitigations of several threats, `get_threat` for one entry with all details).

**Step 5: check before committing.** `assess_system` with the file content gives the same result as the CI:

```json
{ "status": "failed", "exitCode": 1,
  "summary": { "recommended": 44, "assessed": 3, "unassessed": 41,
               "residualBands": { "low": 0, "medium": 2, "high": 1, "critical": 0 } },
  "findings": [ { "ruleId": "threshold-exceeded", "level": "error", "threatId": "T-009", "message": "…" } ] }
```

From this the agent explains what makes the check fail and which open mitigations could lower the residual risk once they are implemented. It does not change the values on its own.

The complete example is in `examples/customer-service-assistant/riskfant.yaml`.

## 4. Tools

`lang` (`de` or `en`, default `en`) sets the language of texts. Every tool accepts it except `build_proposal_file`, which refuses unknown parameters and therefore also `lang`. For `assess_system` the default is the `language` of the system description, then `en`.

Which catalogue information each response carries:

| Tool | Catalogue information |
|---|---|
| `search_threats`, `get_threats`, `recommend_threats` | `catalog` with id, version, licence and SHA-256 of the catalogue |
| `get_threat` | licence and provenance of the entry, no `catalog` block |
| `list_profile_options` | `rulesVersion` of the profile rules, no `catalog` block |
| `system_template` | catalogue id and version in the header comment of the YAML |
| `assess_system` | `catalog` in the report with id, version, SHA-256 and the date the legal status was verified |
| `build_proposal_file` | the file carries catalogue id, version and SHA-256 |

### `search_threats`

Searches active threats.

| Parameter | Meaning |
|---|---|
| `query` | text in id, name or summary, German or English |
| `group` | group, for example `G03-prompt-attacks` |
| `phase` | lifecycle phase, for example `production`, `supply-chain` |
| `framework` | framework id, exactly one of: `owasp`, `nist`, `mitre`, `euAiAct`, `gdpr`, `bsi`, `biml`, `cosai`, `owaspAiExchange`, `mitAiRisk`, `etsi`, `gpaiCop`, `dora`, `iasr`, `enisa` |
| `reference` | part of a reference, for example `LLM01` or `AML.T0051`; with `framework` only within that framework |
| `includeRetired` | include retired entries |

Response: id, name, group, phase and summary for each hit.

### `get_threat`

One threat in full, parameter `id` in the form `T-NNN`. Contains description, impact, mitigations with stable ids `T-NNN.mit.N`, framework references, legal applicability per clause (EU AI Act, GDPR, DORA, GPAI code of practice), relations to other threats, documented incidents, licence and provenance.

### `get_threats`

Several threats in one call. Meant for the mitigation status in assessment proposals: the ids `T-NNN.mit.N` of all recommended threats arrive in one response, without the long texts of `get_threat`.

| Parameter | Meaning |
|---|---|
| `threatIds` | ids in the form `T-NNN`, at least one. Repeated ids are answered once, the order is kept. |
| `detail` | depth: `mitigations` (default), `summary` or `full` |

| Depth | Content per threat | Ids per call |
|---|---|---|
| `mitigations` | id, name, active mitigations with id, type (`preventive`, `detective`, `reactive`) and label | at most 150 |
| `summary` | additionally group, phase and summary | at most 150 |
| `full` | the entry as returned by `get_threat` | at most 10 |

```json
{ "detail": "mitigations", "count": 1,
  "threats": [ { "id": "T-009", "name": "Direct Prompt Injection by Users",
    "mitigations": [ { "id": "T-009.mit.1", "type": "preventive", "label": "…" } ] } ] }
```

Retired mitigations are left out of the short forms; `get_threat` lists them with their successors. The call is refused as a whole when an id is unknown (the message names every unknown id), when there are more ids than the depth allows (the message names count and limit) or when the response would exceed 512 KiB. The limit counts the response as it is sent, text and structured content together, and also applies to `recommend_threats` with `includeMitigations`. There is no partial response.

### `list_profile_options`

The five questions of the system profile with all valid ids and explanations:

| Axis | Question |
|---|---|
| `arch` | architecture of the system |
| `purpose` | purpose |
| `users` | users and affected persons |
| `roles` | role of the organisation under the EU AI Act |
| `phase` | lifecycle phase |

Some options include others, for example `codingAgent` also implies `toolAgent` (field `implies`).

### `recommend_threats`

Parameter `profile` with ids per axis. Response: `recommended` with reasons per threat, `optional` and `notRelevant` as lists of ids. `higherSeverity: true` marks threats where the profile suggests a higher severity.

With `includeMitigations: true` every recommended threat also carries `mitigations`: the active mitigations with id, type and label, the same list as `get_threats` at depth `mitigations`. Without the parameter the response is unchanged.

### `system_template`

Parameters `profile` (required), `id` and `name` (optional). Response: the YAML text of a new system description and the number of recommended threats. The server does not write the file itself.

### `assess_system`

Assesses a system description.

| Parameter | Meaning |
|---|---|
| `systemYaml` | content of `riskfant.yaml` or `riskfant.json` |
| `system` | alternatively the structure as an object |
| `failOn` | fail from residual band `low`, `medium`, `high`, `critical`, or never (`none`) |
| `maxScore` | fail if a residual score exceeds this number (0 to 11) |
| `unassessed` | handling of recommended threats without assessment: `fail`, `warn`, `ignore` |
| `date` | reference date for risk acceptances, a date that exists (`YYYY-MM-DD`) |

Parameters override the policy in the file, like the CLI options, and the input is checked by the same rules: YAML tags and aliases are refused, and a justification that consists of white space counts as missing. Response in the `riskfant-report` format 1.0.0 (schema `riskfant://schema/report`): `status` (`passed`, `failed`, `invalid`), `exitCode` as in the CLI, summary, findings and per threat the scores, bands and mitigation status.

### `build_proposal_file`

Packs assessment proposals for the riskfant application. The agent drafts one proposal per threat; the server checks it against the catalogue and returns a proposal file in the `riskfant-proposals` format (schema `riskfant://schema/proposals`). In the application a person reviews each proposal and adopts, edits or discards it. Until then nothing counts as assessed.

| Parameter | Meaning |
|---|---|
| `generator` | agent and model name, free text |
| `system` | `id` (lowercase, `a-z0-9._-`), `name`, optional `description`, `owner`, `language` |
| `profile` | ids per axis as for `recommend_threats` |
| `protectionNeed` | system-wide protection need 0 to 3, optional |
| `proposals` | per threat: `threatId`, `relevant`, optional `protectionNeed`, `inherent` and `residual` with `likelihood` and `exploitability` (leave unknown values out), `justification`, `mitigations` (`implemented`, `planned`, `open`, `not-applicable`), `evidence` (at least one entry, kinds see below), `confidence` (`low`, `medium`, `high`) |

Evidence kinds. Every entry is plain text; the application shows it and retrieves nothing.

| Kind | Fields | For |
|---|---|---|
| Repository location | `path`, optional `lines`, `note`; `kind: "repository"` may be left out | own code, configuration |
| Document | `kind: "document"`, `source` (title or file name), optional `locator` (section, clause, page), `note` | contract, policy, system description |
| Statement of a person | `kind: "person"`, `source` (role of the person), optional `date` (`YYYY-MM-DD`), `note` | information from a conversation |
| Assumption | `kind: "assumption"`, `note` | what nobody has confirmed yet |

For a purchased service without a repository of its own, documents, statements of persons and assumptions are enough. What nothing supports belongs in the file as an assumption, not in the justification as a fact. For the `source` of a person give the role, not the name.

Format version. The server writes `formatVersion` 1.0.0, with or without evidence kinds. The riskfant application opens files of this version and refuses files of any other version.

Refused for unknown threats, mitigations or profile options, values out of range, missing justification or evidence, duplicate threats, values on threats proposed as not relevant, and a residual risk above the risk without mitigations. Texts with characters that are not visible are refused as well (`hidden-character`): control characters, soft hyphens, zero-width characters and joiners, characters that turn the reading direction, tag characters, variation selectors, filler characters, private use characters and unassigned code points. The message names threat and field. Line break and tab are allowed. Combined emojis contain joiners or variation selectors and fall under the rule; plain emojis do not. The riskfant application checks by the same rule on opening. Warnings for implemented mitigations without effect on the residual risk, for a residual risk that is lower because of planned mitigations only (`residual-reduced-only-planned`), for recommended threats without a proposal and for proposals that rest on assumptions only (`assumptions-only`).

Response: `text` (file content), `fileName` (`<system-id>.riskfant-proposals.json`), `count`, `warnings`. The file carries catalogue id, version and checksum, the profile rules version, a timestamp and under `integrity` a SHA-256 of the canonical JSON (keys sorted, no whitespace). It detects damage; it does not prove who wrote the file.

Sample task for the agent to have proposals drafted:

```text
Draft assessment proposals for this system with riskfant. First clarify the system profile with list_profile_options and ask when an answer is missing. Use recommend_threats to determine the recommended threats and their mitigations. Draft one proposal per threat with a justification and evidence from the repository or from documents. Do not invent values: leave unknown values out and record what is unconfirmed as an assumption. Build the file with build_proposal_file and save it under the file name returned.
```

In the riskfant application the dialog "Set up and use the MCP server" in the project menu explains the same steps, with the entries from section 2 and this sample task to copy. The steps in detail:

1. Project menu, "Open AI proposals". The file can be chosen, dragged into the dialog or pasted as text; all three ways run the same check. The application checks size, format, checksum and every id against its catalogue before anything opens. Three ways follow:
   - "Create as a new assessment", when there is room for another assessment. A different catalogue version is a notice here, not a refusal.
   - "Add to the open assessment" for working step by step. It requires the same catalogue version. If the system id or the system profile differs, the application asks for an explicit confirmation; the profile of the assessment stays. The dialog states beforehand how many proposals are new, how many replace an open proposal and how many concern an existing assessment. Existing assessments stay valid and the new proposal stands next to them until a person adopts or discards it. Adding can be undone.
   - "Replace the open assessment"; the open assessment is saved as a project file first.
2. In the assessment workbench, adopt or edit the proposed system profile first. Until then no proposal can be adopted or discarded. The system overview names open proposals.
3. Per threat, "Adopt", "Adopt and edit" or "Discard". Evidence shows its kind; assumptions are marked, and a proposal that rests on assumptions only carries a notice. While a proposal is open the threat stays unassessed. Adopting uses the same writes as entering values by hand; if the person changes something afterwards, the threat shows "adopted and changed". Mitigations enter the plan as recommended measures: `implemented` as done, `planned` as in progress, `open` as open, `not-applicable` without an entry. If the person already decided the threat by hand, the application asks before replacing it. The proposal stays readable after the decision, a list at the top of the workbench shows every proposal with its state, and discarded ones can be shown again. A proposal for a threat that the confirmed profile rates as not relevant is kept and marked "outside the profile".
4. "Adopt several" in the workbench combines uniform decisions: select proposals (preselection by kind and confidence), read the justifications in a review, confirm explicitly. Proposals that would replace an existing assessment are only selected one by one or with a switch of their own, are listed apart in the review and need a second confirmation. Proposals adopted together are marked as such and can be filtered in the list; the whole action can be undone.
5. Proposals and decisions stay in the browser storage and travel in the project file (capability `threat-proposals.v1`). An application without this capability refuses such a project file instead of silently dropping the proposals.

Example files: `examples/kundenservice-assistent/kundenservice-assistent.riskfant-proposals.json` (own application, evidence in the repository) and `examples/recherche-assistent/recherche-assistent.riskfant-proposals.json` (purchased service, evidence from a document, a statement of a person and an assumption).

## 5. Resources

| URI | Content |
|---|---|
| `riskfant://catalog` | complete catalogue as JSON |
| `riskfant://schema/proposals` | JSON schema of the proposal file |
| `riskfant://legal-status` | EU AI Act legal status the catalogue is based on, with verification date |
| `riskfant://schema/catalog` | JSON schema of the catalogue |
| `riskfant://schema/system` | JSON schema of the system description |
| `riskfant://schema/report` | JSON schema of the report |
| `riskfant://threats/{id}` | one threat, for example `riskfant://threats/T-009` |

## 6. Scoring

Score = likelihood (0 to 4) + exploitability (0 to 4) + protection need (0 to 3).

| Score | Band |
|---|---|
| up to 5 | low |
| 6 to 8 | medium |
| 9 to 10 | high |
| 11 | critical |

Each threat is assessed without mitigations (`inherent`) and with implemented mitigations (`residual`). The policy threshold applies to the residual risk. A threat with `relevant: false` requires a justification. `acceptedUntil` records a risk acceptance until a date. Details are in the [user guide](../README.md).

## 7. Protocol and compatibility

- Transport: stdio, one JSON-RPC message per line, at most 4 MiB per message.
- Protocol: MCP 2026-07-28, stateless. Clients discover the server with `server/discover` and send protocol revision and capabilities in the `_meta` of every request.
- Older clients that start with `initialize` (revisions 2025-03-26, 2025-06-18, 2025-11-25) are served. `--modern-only` turns this off; `initialize` is then refused with error -32022.
- The server offers tools and resources. It does not ask the client anything back (no elicitation, no sampling).

## 8. Security and operation

For your own server register:

| Property | Value |
|---|---|
| Permissions | read-only, no file writes |
| Network | no connections, runs fully offline |
| Credentials | none needed, none processed |
| Data | system descriptions are processed in memory only and not stored |
| Inputs | length and number limited; content is only computed, never executed as an instruction |
| Responses | `get_threats` limits ids per call and the size of the response |
| Runtime dependencies | `yaml` |
| Licence | code Apache 2.0, catalogue CC BY 4.0 |

Results support an assessment. The legal status in the catalogue is information, not legal advice.

## 9. Troubleshooting

| Observation | Cause and fix |
|---|---|
| Tools do not appear | path in the configuration not absolute, Node older than 22.12 or `npm ci` missing. Start the server manually and read the message on stderr. |
| `search_threats` with `framework` finds nothing | the id must match exactly, e.g. `owasp` rather than `OWASP`. To search for `LLM01`, use the `reference` parameter. |
| `assess_system` reports `invalid` | the file does not match the schema. The findings name the location; the schema is at `riskfant://schema/system`. |
| Error -32022 | client and server share no protocol revision, or the server runs with `--modern-only`. |
