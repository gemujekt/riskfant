# Changelog

All notable changes to riskfant are listed here. Versions follow semantic versioning. Entries after 1.0.0 follow the sections of [Keep a Changelog](https://keepachangelog.com/): Added, Changed, Fixed, Security.

## About the version numbers

Three version numbers appear in a release:

- **Application version** (for example 1.0.0): the single-file application, the release package, the developer tools in `open-core/` and the GitHub Action. They are released together and carry the same number.
- **Catalogue version** (for example 2026.12.23.1): the content of the threat catalogue, dated by its editorial state. It changes when threats, mitigations or references change, and it is shown in the application, in reports and in the output of `riskfant assess`.
- **File format versions** (for example `riskfant: 1` in `riskfant.yaml` or 1.0.0 for proposal files): they change only when the format changes. The release notes say which earlier formats a release reads.

## 1.0.1 (December 2026)

### Changed

- GDPR reports in PDF, Word, Excel and CSV use the same names for checkpoints and recommended actions as the application.
- Three checkpoints have more precise names: "Safeguards under Art. 22(2)(b) or (3) missing", "Processor duties not documented" and, in German only, "Speicher- und Löschfristen fehlen".
- The English question on retention and deletion periods now asks, like the German one, whether the periods are defined and technically implemented. Check your answer if you assessed in English.
- English texts in reports and tables follow the US spelling of the application. Your own input, German texts and official titles stay as they are.

### Fixed

- "Back up & restore" names the kind of the chosen file, for example "Assessment package", instead of an internal word.
- PDF and Word reports carry the local date. Shortly after midnight they showed the previous day.
- The English interface no longer mixes "organisation" and "organization" in assessments with a comparison baseline.
- Texts with very long runs of spaces, dots, hyphens or brackets no longer slow down the import, the start and the exports.
- `THIRD_PARTY_LICENSES.md` lists each license file once, so the release package is the same whether it is built on macOS or Linux.

### Security

- The row of a threat accepts only a whole number as its number, independent of the checks during import.
- The build reads style attributes for the Content Security Policy as a browser does: each character reference is decoded once.

Assessments and files from 1.0.0 open unchanged. The threat catalogue is still version 2026.12.23.1.

## 1.0.0, first release (December 2026)

The first release describes what the application can do.

- Complete single-user application under the Apache License 2.0: system profile, EU AI Act classification and obligations, GDPR and data protection impact assessment, threat catalogue with mitigations, measures register, portfolio, comparison and PDF reports.
- Threat catalogue content under CC BY 4.0, in the application and as versioned JSON with schema in `open-core/`.
- Developer tools in `open-core/`: `riskfant assess` for CI (JSON, SARIF, Markdown) and an MCP server for AI assistants.
- Field-level export with your own mapping profiles: create, duplicate, edit, import and save profiles in an editor with a live preview of the first rows. No vendor-specific templates are shipped.
- Release package with license texts of all bundled components, SBOM, VEX and SHA-256 checksums.
- User manual in English and German in `manual/` as Markdown; the single-file HTML and PDF editions are part of the release package.
- AI proposals per threat: import a proposal file that an AI assistant creates with the MCP tool `build_proposal_file`, then adopt, change or discard each proposal. Decisions stay visible; open proposals appear in the system overview.
- AI proposals can be added to the open assessment. The dialog shows the effect beforehand; existing assessments stay valid, the new proposal stands next to them, and the step can be undone.
- "Adopt several" adopts uniform AI proposals together: selection with a preselection by kind and confidence, a review of the justifications and an explicit confirmation. Proposals adopted together are marked and can be filtered, and the whole action can be undone.
- A proposal file can also be dropped into the dialog "Open AI proposals" or pasted as text, with the same checks as a chosen file.
- Proposal file format 1.0.0 with evidence kinds: repository location, document, statement of a person and assumption. Proposals that rest on assumptions only are marked.
- MCP server with the tools `search_threats`, `get_threat`, `get_threats` (several threats in one call with a selectable depth), `list_profile_options`, `recommend_threats` (optionally with the mitigations of the recommended threats), `system_template`, `assess_system` and `build_proposal_file`.
- Dialog "Set up and use the MCP server" in the project menu, in the dialog "Open AI proposals" and in the help: what the server does, setup entries to copy, a sample task, and opening, checking and adopting in numbered steps.
- Texts with characters that are not visible (for example control characters, zero-width characters or characters that turn the reading direction) are refused in proposal files, in the application and in the MCP server by the same rule. The message names threat and field.
- Project file with the measures register: exporting and importing an assessment keeps its register entries with status, owners and links.
- Plausibility notes in the GDPR check and in the residual risk assessment: contradictory answers are pointed out without changing answers or results.
- A saved version becomes the baseline for the comparison, so the comparison report shows what changed since that version.
