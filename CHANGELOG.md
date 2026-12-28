# Changelog

All notable changes to riskfant are listed here. Versions follow semantic versioning. Entries after 1.0.0 follow the sections of [Keep a Changelog](https://keepachangelog.com/): Added, Changed, Fixed, Security. "Upgrading" says what to do or to know when you update.

## About the version numbers

Three version numbers appear in a release:

- **Application version** (for example 1.0.0): the single-file application, the release package, the developer tools in `open-core/` and the GitHub Action. They are released together and carry the same number.
- **Catalogue version** (for example 2026.12.23.1): the content of the threat catalogue, dated by its editorial state. It changes when threats, mitigations or references change, and it is shown in the application, in reports and in the output of `riskfant assess`.
- **File format versions** (for example `riskfant: 1` in `riskfant.yaml` or 1.0.0 for proposal files): they change only when the format changes. The release notes say which earlier formats a release reads.

## 1.1.0 (December 2026)

This version leads from the assessment to a documented release: decisions on residual risks, evidence of effectiveness, the release itself and reviews after changes. It adds threat chains and selectable report contents and brings threat catalog 2026.12.27.1. If you update from 1.0.x, read [Upgrading](#upgrading) first.

### Added

- **Start view.** On the first start, and for a new assessment without a name of its own, riskfant asks how you would like to begin: with your own system, with one of two fictional examples or with an existing file. It recognizes the type of a file by its content and explains why a file cannot be opened.
- **Decision and release.** High and critical residual risks are decided by name and for a limited time, one by one or together. The system can then be released, released with conditions or refused. The release note is available as HTML and text.
- **Evidence of effectiveness.** The measures register records who checked a measure, when, how and with which result, where the evidence is kept and how long it is valid. It can be filtered by the state of the evidence, sorted by the reduction a measure carries and exported as CSV.
- **Review after changes.** After a change to the system, for example a new model or an incident, the view names the ratings, evidence and legal points that need another look and leads through them to completion.
- **State of the release.** The system overview shows it together with the cards "Decide", "Prove" and "Keep current". The portfolio shows the release and the next review of every assessment and has a filter for reviews that are due.
- **Threat chains.** The view shows which relevant threats enable others, directly or via other threats, with strength and reason, and ranks starting points for further measures. The chain can be saved as SVG or PNG.
- **Select contents.** For the PDF, Word and Excel reports, the comparison report and the evidence package you choose the chapters. Numbering, table of contents and references follow the selection. The download buttons still create the complete report.
- **New report chapters.** The PDF, Word and Excel reports of the AI Risk Check contain decisions, evidence, threat chains, release and reviews where something is recorded. The CSV file contains the decisions.
- **Notes on the system profile.** The EU AI Act Check, the GDPR Check and System info point out answers that do not fit the system profile. The answers stay as they are.
- **Smaller additions.** Measures created in the register can be linked to threats, and the catalog menu and System info lead back from a custom catalog to the shipped one.
- **Browser tests** of the built file for contributors: `npm run test:e2e` and `npm run test:browser`.

### Changed

#### Threat catalog

- The catalog is version 2026.12.27.1. Texts, measures, references and legal notes were checked against their sources and corrected. The references follow MITRE ATLAS 2026.12 and version 5 of the MIT AI Risk Repository.
- Two measures against poisoned training data are new: T-004.mit.8 and T-004.mit.9. Several measures have more precise titles; assessments and files with a former title still lead to the same measure.
- The links between threats were revised. Links whose source and target describe the same matter were removed, missing ones were added, for example from indirect prompt injection to agent goal hijacking, and reasons that contradicted the description of a threat were corrected.

#### EU AI Act Check

- **Open answers.** "Unclear", "not established" and "not evidenced" count as open, like "Not yet determined" before. The check, the portfolio and the reports then call the result provisional.
- **Changed results.** If changed rules lead to another class or to other obligation groups, the check shows the difference and asks for one confirmation. Before, every answer had to be reviewed again.
- **AI literacy (Art. 4)** follows from every provider or deployer role, also from one that is stated only in the territorial scope or with a transparency function.
- **Legacy systems (Art. 111(2)).** If a first unit was placed on the market or put into service before the date of application and no significant design change is recorded, all outputs name the transition rule instead of a date, and the obligations do not count as applicable now. For a system under both Annex I and Annex III the earlier date counts, and the check asks for legal review of this point; a stored answer has to be confirmed once.
- **Systems that are high-risk only under Annex I, Section B (Art. 2(2)).** The Annex IV report and the deployer dossier are marked as not applicable. AI literacy and transparency obligations are shown as "applicability open" and do not count as applicable now.
- **Systems under Annex III and Annex I, Section B.** The high-risk obligations name December 2, 2027 only. Before, August 2, 2028 stood beside it, although the obligations of Chapter III do not apply through Section B.
- **Roles.** Distributors and importers no longer count as deployers. For the Annex IV report and the deployer dossier, every recorded role counts, not only the primary one.
- **Fundamental rights impact assessment (Art. 27).** A use for creditworthiness or for life and health insurance is enough if it is named only in the question on Art. 27. A note asks you to complete the answer on Annex III.
- **Other obligation groups.** A prohibited practice no longer removes the obligations for a general-purpose AI model. A product manufacturer without a high-risk system keeps its obligation group, unless a free and open-source license excludes the system (Art. 2(12)).
- The former start dates of the high-risk obligations, August 2, 2026 and August 2, 2027, are no longer shown as current law.

#### GDPR Check

- **Review open.** While an answer is missing on which the obligation to carry out a DPIA depends, the result is "Review open" and the traffic light "Not evaluated". Before, it could say "No mandatory trigger" and "Low". If the other answers already point to a DPIA, that result stays, and beside a recommended DPIA the check asks for the missing answers.
- **DPIA required.** Monitoring of publicly accessible areas on a large scale is enough on its own (Art. 35(3)(c)), and so is a stated high residual risk (Art. 35(1)).
- **DPIA recommended.** Once every answer the obligation depends on is given, the recommendations ask you to carry it out or to record why you do not.
- **Data protection officer.** For private bodies in Germany, a required DPIA leads to the recommendation to appoint one, a presumed DPIA to the recommendation to review the duty (Section 38(1) BDSG).
- **GDPR not applicable.** After such an answer, no further question, obligation or recommendation follows, and the assessment can be completed. Answers already given are kept.
- **Must-list.** The questions on the German list appear only for private bodies in Germany.
- **Changed traffic light.** If the same answers lead to another level than at completion, the note names both and asks you to confirm.

#### Reports and files

- Reports, workbooks and CSV files describe what the assessment contains. Areas that were not used are no longer listed as missing.
- The Word report has the same chapters as the PDF reports, with numbers and a table of contents. Wide tables are in landscape format.
- The evidence package contains the reports of the checks that were used instead of always all six. Its machine-readable state contains decisions, evidence, release and the links of measures, so that reading it back keeps them, and names what was left out.
- The workbook and the CSV file of the GDPR Check contain the obligations by role with their evidence. The workbook also contains details for the record of processing activities, plausibility notes and the relation to the AI Act.
- In the workbook of the AI Risk Check, the sheet "Decisions" is now called "Decision log". The empty form at the end of the reports is called "Form for statement and signature".
- If the data exceeds about 50 MB, the full backup consists of several files, each of which can be restored on its own.

#### Command line and GitHub Action

- Empty values for options, YAML tags, a justification that consists of white space and a custom catalog without the four risk levels in ascending order are no longer accepted.
- New warnings point out a residual risk that is lower without an implemented measure and risk values on a threat marked as not relevant. They do not change the result.
- A system description that cannot be read produces all requested reports with the reason. Reports from an earlier run are removed at the start.
- The category in code scanning is derived from the path of the file, and paths with spaces or special characters are written correctly.

#### Interface

- "Next step" in the system overview names one step across all areas, the most urgent first, and proposes the report only when nothing else is open.
- The results and the rating of a threat show the state of the decision and lead to it. Key figures and matrices appear with the first rating; while ratings are missing, a note says how many.
- The assessment of the threats counts as completed only when the residual risks are assessed as well.
- "Search and jump" finds areas by what people look for there, for example "incident" or "PDF". Lists of residual risks use one order everywhere.
- The language switch warns about input that is not saved in every form, not only in the measures register.
- Input fields, switches, placeholders and notes have more contrast. Opened selection lists follow the colors of the application and show long names in full, in browsers that support this.

### Fixed

- **Start with a date that does not exist or a custom catalog.** A text with an impossible date, for example "2026-31-12", or a custom catalog together with a portfolio profile that refers to a threat missing in it no longer keeps the application from starting or a view from opening. Affected browser data opens again with 1.1.0; do not delete it.
- **One assessment no longer locks the others.** The application also starts when an assessment is damaged, when the browser crashed right after an assessment was deleted, or when the clock of the computer was set back. A damaged assessment is marked as "not readable" instead of appearing empty.
- **Working file on several devices.** A working file that was continued on another device is no longer overwritten. If nothing was changed here, riskfant takes over the newer state; if both were changed, it asks. A slow write no longer replaces a newer one, and a file that would be too large to be read again is refused before anything is written. Deleting the saved state or replacing the open assessment leaves the file unchanged.
- **Switching between assessments.** Switching, reloading or closing at the wrong moment could write the content of one assessment into another. Each write now belongs to its assessment, and input that could not be stored is no longer lost when another assessment is renamed or deleted.
- **Input is kept.** Evidence texts and the fundamental rights impact assessment are stored while typing. Drafts in the measures register survive every other click, and the browser asks before the page is closed. "Undo" takes back only its own step and no longer touches later input or another assessment. Text typed or a control clicked right after a dialog or section opens reaches its target.
- **Backups that could not be restored.** The full backup of a large assessment or of an assessment with a selected or extended catalog reported success but could not be read back, and above 50 MB no backup was created. Both work now, and an assessment that cannot be restored is named. The backup reminder appears only after a change.
- **Import and packages.** The status file of the EU AI Act Check is checked for type, version and structure before it replaces anything, and the previous state can be restored until the tab is closed. A status file of the GDPR Check no longer replaces the system details. Previews name the modules, decisions, evidence and releases a file contains, a double click no longer imports twice, and packages contain only the chosen modules.
- **Custom catalogs.** Recommendations and reasons of the shipped catalog appear only for threats that are the same. A catalog without an identifier or version no longer prevents the project file, a refused catalog file names the entries concerned, and reports attribute only riskfant texts to the riskfant catalog.
- **Correcting answers in the EU AI Act Check.** Opening an earlier answer and closing the tab no longer loses the later ones. After a change of the primary role, answers that name the former role ask for confirmation, and ending a correction no longer writes answers of another assessment.
- **EU AI Act reports.** The deployer dossier lists the recorded obligations under Art. 26 and Art. 27 also before they apply. The PDF links measures to their obligation group, states how much of the impact assessment is documented and names only those DORA topics for which there is evidence.
- **GDPR reports.** Progress, completion, must-list and obligations read as in the check. Obligations that do not apply are no longer marked as open, and the assessment package no longer contradicts the application.
- **Measures.** Excel and CSV state the status from the register. The report of the AI Risk Check contains the measures of custom threats, owner and due date, and measures without a link. A reduction is called proven only if an implemented measure carries it. Measures confirmed as effective stay linked, and links in the register open the requirement or checkpoint itself.
- **Two reports in a row.** A German and an English report requested shortly after each other no longer mix their languages.
- **Details in exports.** Reports show certifications, description and system type as set in System info. OSCAL, the Annex IV report, the dossier and the GDPR workbook state the version of the assessment. Word keeps line breaks, the field-mapped export leaves missing numbers empty instead of writing 0, and file names keep system names in other scripts.
- **Due dates.** West of UTC, dates no longer appear a day early, and a measure is overdue only after the end of the local day.
- **No early all-clear.** Navigation, overview, portfolio and decision view wait until the residual risks are rated. A protection need that was not chosen no longer appears as "0", the filter "Measures" no longer counts rejected measures as planned, and the portfolio filter for high risks includes prohibited practices.
- **Links, keys and print.** An address with an unknown threat or measure says so, the link to a threat works in the downloaded file in Firefox, Alt + arrow in a text field no longer changes the view, pressing Ctrl + S twice opens one dialog, and views print completely.
- **MCP server.** `build_proposal_file` counts characters like the application, so that it no longer creates files that the application refuses.
- **Component list.** SBOM and VEX conform to the CycloneDX 1.6 schema and list the same components.

### Security

- YAML tags such as `!!omap` could make parts of a `riskfant.yaml` disappear from the check without a message, so that a file from a pull request passed. Files with tags are refused.
- An empty value for `--unassessed` switched off the check for threats without an assessment. It is refused with exit code 2.
- If the check could not read the system description, the job summary could show a report that the pull request had brought along. Only reports of the same run appear there now.
- A prepared file with a very large number of dates could make every start crash. Such a file opens now.
- In the secret scan of this repository, the exception for checksums applies to checksum files only.

### Upgrading

- **If 1.0.x no longer starts,** do not delete the browser data. Open 1.1.0 in the same browser profile and at the same address, or put the new `index.html` in the place of the old one.
- **Working files.** Update every device that uses the same working file. 1.0.x overwrites a newer state without asking.
- **Results can differ although no answer has changed.** Some of these changes appear without a prompt. In the EU AI Act Check, results with unclear answers count as provisional, legacy systems show the transition rule of Art. 111(2) instead of a date, and it can change whether the Annex IV report and the deployer dossier apply. For systems that are high-risk only under Annex I, Section B, AI literacy and transparency no longer count as applicable now. In the GDPR Check, the verdict can differ for monitoring of publicly accessible areas on a large scale, a stated high residual risk and missing answers on the DPIA obligation; a note appears only if the traffic light changes as well. Please review completed assessments.
- **Measures with a changed meaning.** Three measures keep their identifier but ask for something different. If one of them is recorded as implemented, review that status; in the application, a "Review" with the change "New threat catalog" lists the threats concerned.
  - T-018.mit.3 covers model output that is displayed, for example HTML, Markdown and terminal output. Checking and encoding output for a target system such as a database is T-018.mit.2.
  - T-038.mit.10: falling below a threshold triggers an alert and a safe operating mode. It no longer starts retraining or a return to the previous version automatically.
  - T-042.mit.2 covers how namespaces or partitions are assigned to tenants centrally and created and deleted together with the tenant. The separation of the tenants' data is T-042.mit.1.
- **T-054.mit.3 and T-054.mit.5** now describe tests that create no prohibited material. If you carry out one of these measures, review your test procedure.
- **Pipelines.** A check that passed with 1.0.x can fail because of the stricter input rules. Leave out options without a value, write YAML values without tags and state a justification in words. If code scanning still lists findings under the former category `riskfant/<system id>/`, delete that category once.
- **MCP server.** `riskfant-mcp.mjs` carries the catalog, so replace it together with the application. Proposals from an earlier server open as a new assessment but cannot be added to an open one.
- **Names in files.** Decisions, evidence and the release name the people responsible. Reports with these chapters, the release note, the CSV files and the evidence package contain the names. "Select contents" takes the chapters out of a report; the machine-readable state in the evidence package stays complete.
- **Files for earlier versions.** Project files with decisions, evidence, a release or a review, or with one of the two new measures, need 1.1.0; earlier versions refuse them. Version 1.0.1 opens full backups, assessment packages, working files and the browser storage of 1.1.0; it keeps decisions, evidence, release and reviews but does not show them. A project file exported with 1.0.1 afterwards no longer contains them. An evidence package with fewer than six reports can be verified with 1.1.0 or later.
- Assessments and files from 1.0.x open without conversion.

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
