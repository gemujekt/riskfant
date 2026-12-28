# riskfant: frequent questions

Short answers to the questions that come up most often, grouped by topic. Each answer links to the page that covers the subject in depth. If your question is not here, the [user manual](../manual/USER-MANUAL.md) describes every view and function, and [SUPPORT.md](../.github/SUPPORT.md) shows where each kind of question is in good hands.

## Contents

- [Getting started](#getting-started)
- [Data and privacy](#data-and-privacy)
- [Method](#method)
- [Regulation](#regulation)
- [Automation](#automation)
- [Licence and contributing](#licence-and-contributing)
- [Troubleshooting](#troubleshooting)
- [Related](#related)

## Getting started

**What is riskfant?**
An application for structured threat and risk assessments of AI systems. You describe a system once and work through three checks: threats and mitigations, the classification under the EU AI Act, and data protection under the GDPR. The result is a documented assessment with reports. See [FEATURES.md](FEATURES.md).

**Who is it for?**
For people who are responsible for an AI system and have to show what can go wrong, which rules apply and what has been done about it: product owners, security and data protection officers, compliance and risk functions, and the teams that build the system.

**How do I start?**
Open one of the online copies, [www.riskfant.com/riskfant/](https://www.riskfant.com/riskfant/) or [gemujekt.github.io/riskfant/](https://gemujekt.github.io/riskfant/), or download `index.html` from the [latest release](https://github.com/gemujekt/riskfant/releases/latest) and open it in your browser. Each address and the downloaded file have their own browser storage; assessments are not carried over automatically. On first start, a start view asks how you would like to begin. See [GETTING-STARTED.md](GETTING-STARTED.md).

**Do I need to install anything or create an account?**
No. The application is a single HTML file. There is no installation, no account and no licence confirmation.

**Which browsers are supported?**
A current desktop browser. Chrome and Edge are supported; in Firefox and Safari the application works and reminds you to keep a project file as a backup. The application is made for desktop and laptop computers. Saving continuously into a working file needs a browser that allows editing local files.

**Does it work without an internet connection?**
Yes. The downloaded file loads nothing at runtime. This is the right way for environments where nothing may be loaded from the internet.

**In which languages is it available?**
The interface is available in German and English. Reports can be created in either language, whatever the interface language is.

**Is there a manual?**
Yes, in [English](../manual/USER-MANUAL.md) and German, as Markdown, as a single HTML file and as PDF. The HTML and PDF editions are part of every release package. The application also has a built-in help with search and glossary.

## Data and privacy

**Where is my data stored?**
In the storage of your browser, on your device. The authoritative state is kept in IndexedDB; settings and a few technical markers are kept in `localStorage` and `sessionStorage`. See [ARCHITECTURE.md](ARCHITECTURE.md#data-storage-in-the-browser).

**Does riskfant send anything to a server?**
No. There is no server component and no telemetry, and the application calls no AI model. The Content Security Policy of the file allows connections to the application's own address only. See [ARCHITECTURE.md](ARCHITECTURE.md#what-runs-where).

**What about the online copies?**
The web server delivers the file like any other web page, so its operator processes the connection data of that request: GitHub for `gemujekt.github.io`, the web host of the provider for `www.riskfant.com`. What you enter afterwards stays in your browser. If that is not acceptable, use the downloaded file.

**How do I back up my work?**
Export a project file, save a version, download a full backup of all assessments, or link a working file that the application updates shortly after every change. Storage in the browser does not replace a file outside the browser. See [Saving, backing up, restoring](../manual/USER-MANUAL.md#speichern).

**How do I move an assessment to another device or browser?**
Export the project file, transfer it and choose **Project > Import project file** on the other side. The application checks the file, shows what it contains and asks whether it replaces the open assessment or is added as a new one.

**Can I use one working file on two devices?**
Yes, one after the other. If the file was continued on another device and nothing was changed here, riskfant takes over the newer state when you open the assessment. If both were changed, it writes nothing until you choose which state to keep. Use version 1.1.0 or later on both devices, because earlier versions overwrite the file without comparing. See [FEATURES.md](FEATURES.md#saving-versions-project-files-and-import).

**How do I delete my data?**
**Project > Data inventory & deletion** lists the data of the application in this browser and deletes it after confirmation, including local backup copies. This cannot be undone. Downloaded files and working files stay on your drive; you delete those yourself.

**Can other people see my assessments?**
Anyone with access to your browser profile can. Protect the device and the profile. Exported files contain your input, so pass them on to authorized people only.

**Can I encrypt what I hand over?**
Yes. Assessment packages and working files can be written in encrypted form. A separate key file is created with them, and the content cannot be opened without it. The name of the assessment, the scope and the time of the export stay readable in the file. See [ARCHITECTURE.md](ARCHITECTURE.md#encrypted-files).

**Can several people work on one assessment at the same time?**
No. The application in this repository is a single-user application without central storage. You pass states on as files, for example as an assessment package.

**Who is the controller for personal data I enter?**
Your organization, not the publisher of the software. The privacy notice under **Legal information** in the application has the details.

## Method

**How is a risk value calculated?**
In the standard model it is the sum of likelihood to occur (0 to 4), exploitability (0 to 4) and protection need (0 to 3). The sum maps to a level: up to 5 low, 6 to 8 medium, 9 to 10 high, 11 critical. See [RISK-MODEL.md](RISK-MODEL.md).

**What is the difference between inherent and residual risk?**
The inherent risk is the risk without measures. The residual risk is what remains with the measures that are actually implemented; planned measures count only once they are implemented. Protection need applies to both; likelihood and exploitability are set separately.

**Which threats does the catalogue cover?**
Threats across the supply chain, development and operation of AI systems, including threats specific to agents. Each entry has a description, an impact, mitigations and references to frameworks such as OWASP, NIST and MITRE ATLAS. See [CATALOGUE.md](CATALOGUE.md).

**Why are only some threats recommended for my system?**
The system profile decides. Its answers on architecture, purpose, users and roles sort the catalogue into recommended, optional and not relevant. Nothing is hidden: all threats stay in the assessment, in the counts and in the exports.

**Can I mark a threat as not relevant?**
Yes. Record the reason. The justification is part of the assessment, and the command line check treats a missing justification as a finding.

**What happens when I lower a residual risk without a measure?**
The application does not prevent it. The results view counts reductions that no measure supports separately, so they do not go unnoticed. As long as an implemented measure is missing, the system can only be released with conditions.

**Who decides on high residual risks, and for how long?**
A person who is responsible for the risk, under **Decision & release**. The decision names that person and ends on its date, after twelve months at most. It is a record, not a signature: the application has no accounts and does not check who enters it.

**Why can I not release the system?**
A required condition is open: missing required details, threats without a decision or rating, a high residual risk without a decision, a residual risk that rests on an ineffective measure, a legal check that is not completed or a running review. Each open condition leads to its place. Missing evidence and open obligations allow a release with conditions. A system classified as a prohibited practice can only be refused.

**What do I do after an incident or a change of model?**
Report it under **Review**. Fixed rules name the ratings, justifications, evidence and legal points that need another look; no risk value changes on its own. After completing the review, you renew the release.

**Where are decisions, evidence and the release documented?**
The PDF, Word and Excel reports of the AI Risk Check contain chapters on them as soon as something is recorded. The reports of the other two checks state the status of the release. The release note holds the decisions and the release on their own, and the CSV file of the Measures register states the latest evidence for each measure. The project file, the full export, the assessment package and the full backup contain everything.

**Can I choose what a report contains?**
Yes. **Select contents** lists the chapters that exist in the assessment, for PDF, Word and Excel reports and for the evidence package. The download buttons always create the complete report. After a selection, the document information names the chapters included.

**Why does a report not mention an area?**
Reports contain what is recorded in the assessment. An area that was not used, for example the release or a review, is left out without a note. If you made a selection, chapters you took out are missing as well.

**Can I use my own catalogue or my own risk model?**
Yes. You can add custom threats and import a structured catalogue of your own. A portfolio profile can carry additional measures, assessment notes and a different approved risk model. Changing the model after the assessment has begun is prevented.

**Does riskfant use AI to assess my system?**
No. Results follow fixed rules from your answers. An AI assistant of your choice can draft proposals outside the application; you adopt, edit or discard each one, and only what you adopt counts as assessed. See [AUTOMATION.md](AUTOMATION.md#the-proposal-file).

**Does riskfant test my system technically?**
No. It structures your details, decisions and justifications. It runs no scans and no tests against your system.

## Regulation

**Does riskfant give legal advice or certify compliance?**
No. riskfant supports your own assessment. It is not legal advice, it makes no binding conformity determination and it certifies nothing. Have classifications and risk values reviewed by qualified people before you base decisions on them.

**What does the EU AI Act Check do?**
A guided question tree leads to a risk class and to your roles. Every question names the articles it rests on. The result is a work list of obligations with article references and a tracker for their state. See [REGULATION.md](REGULATION.md).

**What does the GDPR Check do?**
It covers the processing of personal data in ten sections and includes the screening for a data protection impact assessment under Art. 35 GDPR. Contradictory answers are pointed out without changing your answers or the result.

**How current is the legal content?**
Both checks state the legal status they are based on. After changes in the law and after importing older states, the application asks for a new review. The catalogue JSON also names the legal status it reflects and the date on which it was verified.

**Why does a result differ although I changed no answer?**
A new version can contain changed rules. If the class or the obligation groups are different, the EU AI Act Check names the difference and asks you to confirm it once. The GDPR Check names the traffic light level at completion and the present one if they differ. The [changelog](../CHANGELOG.md) says which rules changed.

**Why is a result provisional or a review open?**
An answer it depends on is missing or unclear. "Clarify open answers" in the EU AI Act Check and the next step in the GDPR Check lead to the place. See [REGULATION.md](REGULATION.md).

**Does the Annex IV report replace the technical documentation?**
No. It lists the items of Annex IV with their state and gaps. Gaps are marked, never filled in. The technical documentation remains the task of the provider.

**Is a completed assessment evidence of compliance?**
No. Progress in the application is not evidence of legal compliance. The assessment documents your reasoning and your decisions; whether they are sufficient is a judgement for the responsible people in your organization.

## Automation

**How do I check my system in a pipeline?**
Keep a `riskfant.yaml` next to your code and run `riskfant assess`. The command ends with exit code `1` when a residual risk reaches your threshold. See [AUTOMATION.md](AUTOMATION.md#command-line).

**Is there a GitHub Action?**
Yes, in the root of this repository. It runs the check, writes SARIF, JSON and Markdown reports and adds the report to the job summary. See [AUTOMATION.md](AUTOMATION.md#github-action).

**What do the exit codes mean?**
`0` passed, `1` policy violated, `2` invalid input or usage, `3` tool error.

**How do I connect an AI assistant?**
With the MCP server in `open-core`. It is read-only, writes no files and opens no network connections. See [AUTOMATION.md](AUTOMATION.md#mcp-server) and the [MCP server guide](../open-core/docs/mcp.md).

**Does the application read my `riskfant.yaml`?**
No. The file in the repository and the assessment in the application are separate records that share the catalogue, the identifiers and the scoring. The way from the repository into the application is the proposal file, which a person reviews. See [AUTOMATION.md](AUTOMATION.md#how-the-check-relates-to-the-assessment-in-the-application).

**Can I use the catalogue as data?**
Yes. `open-core/catalog/riskfant-catalog.json` is the catalogue as versioned JSON with a JSON Schema, with stable identifiers, licence and provenance on every entry.

## Licence and contributing

**Under which licence is riskfant published?**
The code is licensed under the Apache License 2.0, the content of the threat catalogue under CC BY 4.0. Third-party components are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

**Is the application in this repository restricted in any way?**
No. It is the complete single-user application without feature restrictions. The threat catalogue and its legal status continue to be maintained in the open under CC BY 4.0. riskfant is open core: the commercial offering provides onboarding, support with a named contact and an update service for new catalogue versions and legal changes. It is separate and not part of this repository.

**May I reuse the catalogue?**
Yes, under CC BY 4.0. Name the source, the catalogue version, the rights holders and the licence, link to the source and indicate changes. See `LICENSE-CONTENT.md` in the repository root.

**May I distribute a modified version?**
The Apache License 2.0 allows it under its conditions. Include `LICENSE`, `NOTICE` and the third-party licence texts and mark your changes. The name and logo are not covered by the licences, so a modified version needs its own name. See `TRADEMARKS.md`.

**How can I contribute?**
With reproducible bug reports, corrections to the catalogue, translations, documentation and focused code changes. Read [CONTRIBUTING.md](../.github/CONTRIBUTING.md) first. Every contribution needs agreement to the Contributor License Agreement and a `Signed-off-by` line in each commit.

**How do I report a vulnerability?**
Privately, as described in [SECURITY.md](../.github/SECURITY.md), with synthetic data and never in a public issue.

## Troubleshooting

**I used an online copy and now the other one or the downloaded file is empty. Why?**
The browser keeps data separately for each address an application is opened from. Export a project file from one and import it into the other.

**My assessments are gone after clearing browser data.**
Clearing the site data removes the stored assessments. Restore them from a project file, a full backup or a working file. The storage status dialog shows whether the browser protects the storage from being cleared.

**Version 1.0.x no longer started or showed an error in a view. Is my data lost?**
No. In 1.0.x, a date that does not exist, for example 2026-31-12, or a catalogue of your own together with a portfolio profile could keep the application from starting. The data stayed in the browser. Do not clear the browser data; open version 1.1.0 or later in the same browser profile and at the same address. If you use the downloaded file, put the new `index.html` in the place of the old one.

**The application says the assessment is open in another tab.**
Only one tab may save changes at a time, so that two tabs cannot overwrite each other. Close the other tab or window and select **Check again**.

**An import is rejected.**
The message names the reason. A file from a newer version of the application needs an update of the application first. A failed integrity check means the file was changed or damaged after the export; use the original export. A file of another type has its own entry in the **Project** menu or under **Exports & reports**. See [ARCHITECTURE.md](ARCHITECTURE.md#project-files-and-import).

**I cannot link a working file.**
Linking a working file needs a browser that allows editing local files. Without it, use project files and the full backup.

**I exported a file but cannot find it.**
A triggered download does not confirm that the file was kept. Check the download folder and the download settings of your browser.

**The checksum of my download does not match.**
Do not use the file. Download the release files again from the [releases page](https://github.com/gemujekt/riskfant/releases) and run `shasum -a 256 -c SHA256SUMS.txt` in the folder that contains all of them.

**The build fails.**
Check the versions first: Node.js 24.22.1 or later within version 24 and npm 11.19.1 or later within version 11. Install with `npm ci`, not `npm install`. See [ARCHITECTURE.md](ARCHITECTURE.md#build-and-test-commands).

**`riskfant assess` ends with exit code 2.**
The system description has an error: a syntax error, a YAML tag such as `!!map`, an unknown field, or an unknown threat, mitigation or profile option. An empty value for an option, for example `--unassessed ""` from a variable that is not set, ends with `2` as well; leave the option out instead. `riskfant validate` lists the errors, and `riskfant profile` lists the valid option ids.

**The tools of the MCP server do not appear in my assistant.**
Use an absolute path in the configuration, Node.js 22.12 or later, and run `npm ci` in `open-core`. Start the server by hand and read the message on standard error.

## Related

- [FEATURES.md](FEATURES.md): every function in detail
- [GETTING-STARTED.md](GETTING-STARTED.md): the first assessment step by step
- [RISK-MODEL.md](RISK-MODEL.md): how risk values are calculated
- [REGULATION.md](REGULATION.md): the EU AI Act Check and the GDPR Check
- [CATALOGUE.md](CATALOGUE.md): the threat catalogue
- [AUTOMATION.md](AUTOMATION.md): CLI, GitHub Action, MCP server and proposal files
- [ARCHITECTURE.md](ARCHITECTURE.md): storage, import checks, security and build
- [GLOSSARY.md](GLOSSARY.md): terms used in the application and the documentation
- [User manual](../manual/USER-MANUAL.md), [SECURITY.md](../.github/SECURITY.md) and [CONTRIBUTING.md](../.github/CONTRIBUTING.md)
