# riskfant: getting started

[Back to the overview](../README.md) | [Functions in detail](FEATURES.md) | [Risk model](RISK-MODEL.md) | [Glossary](GLOSSARY.md) | [User manual](../manual/USER-MANUAL.md)

This guide takes you through a first assessment, from opening the file to the exported report. It uses a small fictitious example system so that every step has concrete values. Each step ends with the result you should see, and the stumbling blocks are collected at the end.

> [!NOTE]
> riskfant is guidance for self-assessment. It is not legal advice and does not make a binding conformity determination. The example system and all its ratings are fictitious.

## Contents

- [Before you start](#before-you-start)
- [The example system](#the-example-system)
- [Step 1: open the application](#step-1-open-the-application)
- [Step 2: describe the system](#step-2-describe-the-system)
- [Step 3: answer the system profile](#step-3-answer-the-system-profile)
- [Step 4: decide on the threats](#step-4-decide-on-the-threats)
- [Step 5: rate a threat and plan measures](#step-5-rate-a-threat-and-plan-measures)
- [Step 6: read the results](#step-6-read-the-results)
- [Step 7: classify under the EU AI Act](#step-7-classify-under-the-eu-ai-act)
- [Step 8: check data protection](#step-8-check-data-protection)
- [Step 9: follow the measures](#step-9-follow-the-measures)
- [Step 10: save a version](#step-10-save-a-version)
- [Step 11: export the report and a backup](#step-11-export-the-report-and-a-backup)
- [Common stumbling blocks](#common-stumbling-blocks)
- [What next](#what-next)
- [Related](#related)

## Before you start

You need a current browser on a desktop or laptop computer. Nothing is installed, and no account is created.

It helps to have three things at hand:

- a short description of the system: what it does, how it is built, who uses it,
- the name of the person who is responsible for it,
- an idea of the data it processes and how sensitive that data is.

You do not have to finish in one sitting. riskfant saves every change automatically in the browser, and you can continue later in the same browser profile.

## The example system

The guide assesses a fictitious assistant: a public assistant that answers customer questions from a knowledge base. It is in a pilot with selected customers, and your organisation uses it under its own authority without having developed the underlying model.

The guide rates one threat in full, "Indirect Prompt Injection via External Content". This is the same example as in [the risk model](RISK-MODEL.md#worked-examples), so you can compare your screen with the numbers there.

## Step 1: open the application

1. Open one of the online copies, <https://www.riskfant.com/riskfant/> or <https://gemujekt.github.io/riskfant/>, or download `index.html` from the latest release and open it with a double click. All of them give you the same application. The downloaded file also works without an internet connection.
2. Look at the layout: the navigation on the left, the header at the top and the work area.
3. Open "System overview" in the "System profile" group of the navigation.

**Expected result.** An empty assessment named "New assessment" is open. Under "Next step", the system overview tells you what to do next. Each navigation entry shows its state: completed, in progress, review needed or open.

> [!TIP]
> The two online copies and the downloaded file each keep their own data, because the browser stores data per address of the application. Assessments are not carried over automatically. Decide on one of them for your work. A project file carries a state from one to the other.

## Step 2: describe the system

1. Open "System info" in the navigation. A click on the system name in the header leads there too.
2. Enter a name under "System / project name", for example `Customer assistant`.
3. Enter the responsible person under "Owner / responsible person".
4. Add a short description: one or two sentences on what the system does.
5. Leave the certifications empty unless a certificate has really been checked.

<img src="media/riskfant-view-system-info-en.webp" alt="System info: name and owner, the catalogue in use and the system type, user group and deployment phase of the example system" width="920">

**Expected result.** The header shows the new name. The top of the view shows how many of the five required details are recorded: name, system type, phase, user group and responsibility. System type, user group and phase are not entered here; they follow from the system profile in the next step.

## Step 3: answer the system profile

The system profile consists of five questions. Several answers per question are possible. The info icon next to an option explains what is meant, gives examples and shows what the choice does to the recommendation.

Answer the questions for the example as follows.

| Question | Answer in the example |
|---|---|
| How is the AI system technically built? | "Knowledge-based assistant (RAG)" |
| What is the system used for? | "Direct interaction with people" |
| Who uses the system, and who is affected by it? | "Customers and registered public" |
| Which role does your organisation have under the AI Act? | "Deployer" |
| Which deployment phase is the system in right now? | "Pilot" |

**Expected result.** "Your profile" sums up the answers. "Effect on the selection" shows how many threats are now recommended, optional or not relevant by the profile. All five required details are recorded.

**Why this matters.** The profile sets priorities for the next step. It hides nothing: all threats stay in the assessment, in the counts and in the exports. The deployment phase goes into reports but does not filter threats.

## Step 4: decide on the threats

1. Open "Threats" in the "AI Risk Check" group.
2. Look at "Threat selection by system profile" above the list. Under "Show", choose "Recommended" to start with the threats that are typical for your profile. This only changes the view.
3. Select the first threat in the list. Its work area opens on the right.
4. Read the assessment note in the "Decision" tab. The "Description" tab explains the threat with its impact and an example and states why it is recommended for your profile.
5. Answer "Is this threat relevant to the system?" with Yes or No. With No, record why the threat does not apply.
6. Continue with the next threat. The up arrow and down arrow keys move through the list.

**Expected result.** The share of decided threats at the top grows. Each threat shows its state: "Not decided yet", "Not relevant", "Relevant, rating open" or "Relevant, fully rated".

**Deciding several threats at once.** If a whole group does not apply, mark the threats with the checkboxes or with "Select all" and decide them in one step with the same rationale. The filters help to select the right ones, for example by risk group or phase.

> [!TIP]
> A "No" is a result, not a gap. A reviewer will ask why a threat does not apply, so write the rationale for a reader who does not know the system.

## Step 5: rate a threat and plan measures

Now rate one relevant threat completely. Use the search above the list to find "Indirect Prompt Injection via External Content" and answer the relevance question with Yes.

### Rate the inherent risk

1. Open the "Assessment" tab.
2. Set the protection need. In the example the assistant can reach strictly confidential customer data, so the team chooses 3.
3. Set likelihood to occur and exploitability for the inherent risk, that is, the risk without any measure. In the example both are 4.

**Expected result.** The inherent risk shows the risk value 11 and the risk level "Critical", because 4 + 4 + 3 = 11. The position in the matrix is marked.

### Plan measures

1. Open the "Measures" tab. It lists the recommended measures from the catalogue.
2. Add the measure "Process external content only from vetted sources and reject unknown sources or handle them separately" to the Measures register.
3. If your system needs a measure that the catalogue does not list, record it with "Create as measure".

**Expected result.** The measure appears at the threat as linked, with status and owner. "Measures" in the header shows the number of open measures.

### Rate the residual risk

1. Return to the "Assessment" tab.
2. Set likelihood to occur and exploitability for the residual risk, that is, the risk with the measures that are actually implemented. In the example the measure is already in place, so the team rates both with 3 and records the status of the measure in step 9.

**Expected result.** The residual risk shows the risk value 9 and the risk level "High", because 3 + 3 + 3 = 9. The protection need stays the same for both ratings.

| | Protection need | Likelihood to occur | Exploitability | Risk value | Risk level |
|---|---|---|---|---|---|
| Inherent risk | 3 | 4 | 4 | 11 | Critical |
| Residual risk | 3 | 3 | 3 | 9 | High |

**Keyboard.** In a rating scale, the keys 0 to 4 set a level, Delete clears it, and the left arrow and right arrow keys move the focus.

> [!TIP]
> While no measure is effective yet, "Adopt inherent risk as residual risk" sets both ratings to the same values. Lower the residual risk only for measures that are implemented, and link the measure that carries the reduction.

Repeat this step for the other relevant threats. You can stop at any point and continue later.

## Step 6: read the results

1. Open "Results" in the "AI Risk Check" group.
2. Read the notice at the top. With the example, a residual risk is high, so the notice names the next step: formally accept these residual risks or plan further measures.
3. Look at the two matrices, one for the inherent risk and one for the residual risk. Rows are the likelihood to occur, columns the exploitability. The number in a cell is the number of threats there.
4. Click a cell to limit the list below to its threats. "Open" leads back to a threat.

<img src="media/riskfant-view-results-en.webp" alt="Results view: the decision notice, the key figures for relevant threats by residual risk level and the inherent risk matrix" width="920">

**Expected result.** The key figures show the number of relevant threats and their distribution across the risk levels, before and after measures. The example threat appears in the list with its inherent risk, its residual risk and the change between them.

**Why this matters.** The view does not change any value. It shows where decisions are needed. High and critical residual risks require an explicit decision by those responsible: further measures or a documented risk acceptance.

## Step 7: classify under the EU AI Act

1. Open "Classification" in the "EU AI Act Check" group.
2. Answer the questions one by one. They are organised in the phases "AI system check", "Entity type", "High-Risk", "Scope" and "Obligations and exceptions". Only the questions that apply after your previous answers are asked.
3. Open "Legal context & definitions" whenever a term is unclear. Each answer names its article.
4. If you cannot answer a question yet, choose "Not sure, flag it" and keep working.
5. When the tree is complete, open "Result & obligations".

**Expected result.** After each answer, the right side shows the provisional classification, the roles and the obligation groups so far. "Result & obligations" then shows the risk class, the roles and a work list of obligations with article references. Obligations that do not apply yet under the timeline of the regulation are shown as preparation.

This guide does not state a classification for the example. The result depends on your answers, and it has to be reviewed by the responsible legal experts before you rely on it.

> [!TIP]
> To change an answer, click it under "Path so far" or click a phase at the top. Your other answers are kept and taken over again as far as the questions still apply.

## Step 8: check data protection

1. Open "Assessment" in the "GDPR Check" group.
2. Start with the first section, the scope of application. The column on the left shows the ten sections with their progress.
3. For each question choose Yes, No or "Not applicable". "Explanation" explains the question, and "What if?" shows the effect of a different answer.
4. Use the comment to record your rationale, especially where the answer is not obvious.
5. Open "Result & report" when the questions are answered, and complete the assessment there.

<img src="media/riskfant-view-gdpr-result-en.webp" alt="Result and report of the GDPR Check: the privacy risk, the verdict on the DPIA obligation with its reasoning and the completion notice" width="920">

**Expected result.** The column on the right develops with your answers: progress, the DPIA obligation and the open points in the tabs "Verdict", "Checkpoints", "Evidence" and "Overlap". "Result & report" states whether a data protection impact assessment may be required, with the reasoning.

**Why this matters.** Progress shows how many of the visible questions are answered. It is not evidence of legal compliance, and the DPIA screening does not replace a formal DPIA by the controller.

## Step 9: follow the measures

1. Open the "Measures register" in the "Management" group, or click "Measures" in the header.
2. Select the measure from step 5 and open it with "Edit".
3. Enter the responsible person and a due date, and set the priority.
4. Set the status. In the example the measure is already in place, so it is implemented.
5. Try "From open checkpoints". It proposes measures for open points of the modules, for example from the GDPR Check.

<img src="media/riskfant-view-measures-register-en.webp" alt="Measures register: key figures by status, the filter row and the list of measures with the detail of the selected measure" width="920">

**Expected result.** The tiles at the top count open, implemented and overdue measures. The measure shows its link to the threat, and its history records your changes.

**Why this matters.** The register is where the assessment turns into work. When a measure is implemented later, you set its status here and rate the residual risk of the linked threat again.

## Step 10: save a version

1. Press Ctrl+S, or choose "Save version …" in the "Project" menu. On a Mac, Cmd replaces Ctrl.
2. Enter a change note, for example `First assessment after the kickoff`. The note is required.
3. Leave the option that keeps this state as the comparison baseline switched on.
4. Confirm.

**Expected result.** The version number in the header rises, the version appears in the "Version history", and the browser downloads a backup file of this version. The state is now the baseline of the "Comparison" view: when you change a rating later, the comparison shows what improved or deteriorated since this version.

## Step 11: export the report and a backup

1. Open "Exports & reports" in the "Management" group.
2. Limit the view to the AI Risk Check on the left. Each card states what the file contains.
3. Download the PDF report of the AI Risk Check. Choose German or English as the report language.
4. If you worked on the other modules, download their PDF reports too, or create a Word report that combines the modules you select.
5. Choose "Export project file" in the "Project" menu and store the file in a safe place.

**Expected result.** The PDF report contains the risk assessment with the matrices, the assessed threats and the linked measures. The project file has the ending `.ai-risk-project.json`. It is your backup outside the browser and the way to another device.

You now have a first assessment with a documented position on the threats, a rated example, a measure with an owner, a saved version and a report.

## Common stumbling blocks

| What happens | Why | What to do |
|---|---|---|
| The assessment is gone in another browser or on another device. | The working state is tied to the browser profile and the device. | Export a project file and import it there with "Import project file …". |
| The downloaded file or the other online copy is empty although you have already worked. | The browser stores data separately for each origin of the application. | Carry the state across with a project file. |
| The rating scales of a threat cannot be used. | Rating and measures are unlocked only after the relevance decision "Yes". | Answer the question in the "Decision" tab first. |
| A threat stays at "Relevant, rating open". | A value counts as assessed only once all factors are chosen, for both the inherent risk and the residual risk. | Complete the missing factors in the "Assessment" tab. |
| "Comparison" shows "No baseline loaded". | No comparison baseline has been set yet. | Save a version, capture the current state or load an earlier project file. |
| The results count a reduction without a supporting measure. | The residual risk is below the inherent risk, but no measure is linked to the threat. | Link the measure that carries the reduction, or correct the rating. |
| A threat you expected is missing in the list. | "Show" or another filter limits the view. | Reset the filters. No threat is removed by the profile. |
| The download seems to have worked, but the file is not there. | A triggered download does not confirm that the file has been kept. | Check your download folder. |
| Continuous saving into a working file is not offered. | It requires a browser that allows editing local files. | Use another browser for this function, or back up with project files. |
| A PDF cannot be imported again. | Reports are for readers, not for re-import. | Keep a project file or a full export next to every report. |
| The classification asks for a new review after an import. | After importing an older state, the application requires you to review and reconfirm it. | Go through the path, check the answers and confirm. |

## What next

- **Finish the threats.** Work through the remaining recommended threats, then the optional ones. See [Assessing threats](FEATURES.md#assessing-threats).
- **Understand the numbers.** [The risk model](RISK-MODEL.md) explains factors, levels and matrices and continues the example with a second measure.
- **Go deeper into the legal checks.** [REGULATION.md](REGULATION.md) describes what the EU AI Act Check and the GDPR Check cover and where their limits are.
- **Assess a second system.** Create it with "New assessment …" in the "Project" menu and manage both in the [Portfolio](FEATURES.md#portfolio).
- **Hand the assessment over.** Use an assessment package, openly readable or encrypted. See [Saving, versions, project files and import](FEATURES.md#saving-versions-project-files-and-import).
- **Adapt riskfant to your organisation.** Add custom threats, import your own catalogue or assign a portfolio profile with your own risk model. See [Customization](FEATURES.md#customization-your-own-risk-model-measures-and-notes) and [CATALOGUE.md](CATALOGUE.md).
- **Bring the assessment into your repository.** The command line, the GitHub Action and the MCP server are described in [AUTOMATION.md](AUTOMATION.md).
- **Look up a term.** The [glossary](GLOSSARY.md) defines every term used in the application and in these documents.

## Related

- [Functions in detail](FEATURES.md)
- [The risk model](RISK-MODEL.md)
- [EU AI Act and GDPR](REGULATION.md)
- [The threat catalogue](CATALOGUE.md)
- [Automation](AUTOMATION.md)
- [Architecture and security](ARCHITECTURE.md)
- [Frequent questions](FAQ.md)
- [Glossary](GLOSSARY.md)
- [User manual](../manual/USER-MANUAL.md)
