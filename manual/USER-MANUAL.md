# riskfant: User manual

[Deutsch](BENUTZERHANDBUCH.md) | [PDF version](https://github.com/gemujekt/riskfant/releases/latest/download/riskfant-user-manual.pdf)

**riskfant in the browser.** riskfant takes you through the risk assessment of an AI system in a structured way: from describing the system and assessing the AI threats to the classification under the EU AI Act and the GDPR assessment with DPIA screening. The application runs entirely in your browser, with no sign-up and no data transfer. This manual explains every view and every function in the order in which you work on an assessment.

riskfant version 1.1.0, as of December 28, 2026

> The screenshots show fictitious example systems with fictitious assessments. The version of the application (for example 1.0.0) and the version of an assessment (for example v2.0) refer to different things. Answered questions and planned measures are not evidence of legal compliance.

- **In the browser:** no installation, account or server
- **One system profile:** shared basis for the AI Risk Check, the EU AI Act Check and the GDPR Check
- **Project file:** `.ai-risk-project.json` for backup and moving to another device
- **Open license:** Apache 2.0 for the application, CC BY 4.0 for the content

## Contents

1. [What riskfant does](#ueberblick)
2. [Getting started](#erste-schritte)
3. [Creating and opening assessments](#assessments)
4. [The workflow of an assessment](#ablauf)
5. [System info and system profile](#systeminfo)
6. [Assessing threats](#bedrohungen)
7. [Results](#auswertung)
8. [Threat chains](#wirkungsketten)
9. [Comparison](#vergleich)
10. [EU AI Act Check](#eu-ki-vo)
11. [GDPR Check](#dsgvo)
12. [Measures register](#massnahmen)
13. [Decision & release](#freigabe)
14. [Review](#ueberpruefung)
15. [Exports and reports](#exporte)
16. [Saving, backing up, restoring](#speichern)
17. [Portfolio and customization](#portfolio)
18. [Adopting AI proposals](#ki-vorschlaege)
19. [Custom catalog, custom threats](#katalog)
20. [Help, search and keyboard shortcuts](#hilfe)
21. [Data protection and data sovereignty](#datenschutz)
22. [Responsible use](#verantwortung)

<a id="ueberblick"></a>

## What riskfant does

riskfant helps you assess AI systems in a structured way and document the results traceably. All modules build on the shared system profile with the details of your system. Three modules build on it; you can work on them individually or together.

### What the application does

- **AI Risk Check:** assesses the AI-specific threats of the standard catalog, including agent-specific threats, each with inherent risk and residual risk.
- **EU AI Act Check:** classifies your system under the EU AI Act with a guided question tree and derives the obligations with article references.
- **GDPR Check:** assesses the processing of personal data in ten sections, including a screening for a data protection impact assessment (DPIA) under Art. 35 GDPR.
- **Measures register:** lists all measures from the three modules in one place, with status, owners and due dates.
- **Exports and reports:** PDF and Word reports, Excel workbooks, machine-readable states and a verifiable evidence package.
- **Portfolio:** manages several assessments side by side, each stored on its own.

### What it does not do

- riskfant is guidance for self-assessment. It is not legal or professional advice and does not make a binding conformity determination.
- The application does not test your system technically. It structures your details, decisions and rationales.
- There is no shared editing of one state by several people and no central storage. You pass states on as files.
- Storage in the browser does not replace a backup file outside the browser.

![System overview of an example assessment: the navigation with the state of the work steps on the left, the next step in the middle and one card each for the AI Risk Check, the EU AI Act Check and the GDPR Check](images/riskfant-systemuebersicht-en.jpg)

*System overview. The state of all modules at a glance, with the next step above. A click opens the screenshot at full size.*

<a id="erste-schritte"></a>

## Getting started

### Starting the application

- **Online:** [www.riskfant.com/riskfant](https://www.riskfant.com/riskfant/) and the copy on [GitHub Pages](https://gemujekt.github.io/riskfant/) open the application in the browser. The first time, the start view appears, where you assess your own system, look at an example or open a file.
- **HTML file:** every [release on GitHub](https://github.com/gemujekt/riskfant/releases/latest) contains the same application as a single HTML file (index.html). You open the file in the browser; no installation is needed, and the application also works without an internet connection.
- **Browser:** use a current browser on a desktop or laptop computer. Saving continuously into a working file requires a browser that allows editing local files. Chrome and Edge are supported. The application also runs in Firefox and Safari; a notice at the bottom reminds you of the backup file there, and the working file is not available.

All of them store your input locally in the browser, separated by browser profile and by the origin of the application. Each of the two online addresses and the downloaded file therefore keep a state of their own; assessments do not appear automatically elsewhere. A [project file](#speichern) carries it across. There is no license confirmation and no restriction of features.

### Layout of the interface

The interface consists of the navigation on the left, the header at the top and the work area.

- **Navigation:** the “System profile” group contains “System overview” and “System info”. One group per module follows with the views of that module: “AI Risk Check”, “EU AI Act Check” and “GDPR Check”. The “Management” group contains “Decision & release”, “Measures register”, “Review”, “Exports & reports” and “Portfolio”.
- **State per entry:** the entries for the work steps show their state: completed, in progress, review needed or open. “System overview”, “Threat chains”, “Exports & reports” and “Portfolio” have no state of their own and carry a symbol, and so does “Review” while nothing is due. A short note below most entries tells you, for example, how many threats are decided.
- **Next step:** under “Next step”, the “System overview” names exactly one step across all areas, the most urgent first: missing required details, open ratings, ineffective measures, a running review, open decisions, overdue measures, checks that are not completed, the release, missing evidence and open obligations of the EU AI Act. After that it suggests a comparison baseline. It leads to the report only when none of these is open. If no threat has been decided yet but the EU AI Act Check or the GDPR Check has been started, it leads there first. One click takes you straight to the right place. Exports remain available at any time.
- **From result to release:** the state of the release is shown at the top right of the “System overview”. Three cards show what follows the assessment: “Decide” names the high and critical residual risks without a decision, “Prove” measures checked as ineffective and implemented measures without valid evidence, “Keep current” a running review or the next date. While the assessment is open, the cards only explain what follows later.

![System overview after the release: the state “Released with conditions” and the next step at the top, the three checks in the middle, the cards Decide, Prove and Keep current at the bottom](images/riskfant-handbuch-systemuebersicht-en.jpg)

*From result to release. The residual risks are decided and the system is released with conditions; evidence for implemented measures is still missing.*

### The header

| Element | Function |
|---|---|
| Hide navigation | The button at the far left hides the navigation and shows it again. |
| System | Name and version of the open assessment. Clicking it opens System info. |
| Search and jump | Finds threats, questions, obligations, measures and areas, an area also by words such as “incident” or “PDF”. Shortcut Ctrl+K. |
| Storage status | Dot and time of the last automatic save. A click shows storage status and backup. |
| Measures | Opens the Measures register and shows the number of open measures; with none open, that of implemented measures whose effectiveness is still open. |
| Project | Menu with working state, import, backup and data protection. |
| Language | Switches the interface between German and English. Your input stays unchanged. |
| Light/dark | Switches the color scheme of the interface. |
| Legal information | License, imprint, privacy notice, third-party overview and the legal notices for the modules. |
| Help & guide | The built-in help with guide, frequently asked questions, glossary and keyboard shortcuts. |
| Maximize work area | Hides the header and the navigation. Press Ctrl+B or use the button at the bottom left to show both again. |

<a id="assessments"></a>

## Creating and opening assessments

An assessment is the evaluation of exactly one AI system. On the first start, riskfant asks how you would like to start. A new assessment that you give no name of its own asks the same question; with a name of its own, System info opens at once.

- **Your own system:** “Fill in the system profile” leads to the assessment of your own system.
- **Example:** under “Get to know riskfant with an example” you open one of two fictional, fully assessed systems. The example is created as an assessment of its own, is marked as a fictional learning example and can be deleted in the portfolio.
- **Existing file:** with “Open an existing file” you choose a file or drag it into the window. riskfant recognizes project files, assessment packages, encrypted files, full exports, backups and AI proposals and shows the content before anything is adopted.

An empty, unnamed assessment does not stay behind in the portfolio. As soon as you have entered something, riskfant opens the system overview at the start.

![Start view of a new assessment: assessing your own system and the area for an existing file on the left, two examples on the right, the course of an assessment in five steps below](images/riskfant-handbuch-startansicht-en.jpg)

*Start view. Your own system, an example or an existing file; the course of an assessment is shown below.*

1. **Create a new assessment:** choose “New assessment …” in the “Project” menu or the “New assessment” button in the “Portfolio”. The previous assessment stays unchanged in the portfolio; if you wish, you can also save it as a project file first.
2. **Open an existing state:** “Import project file …” in the “Project” menu reads in a project file. Before taking it over, the application shows what the file contains and whether it fits. You decide whether the file replaces the open assessment or is added as a new assessment.
3. **Switch between assessments:** the “Portfolio” lists all assessments in this browser. Clicking a row opens the assessment with exactly its state.

Project file, versions and backup are covered in [Saving, backing up, restoring](#speichern); managing several assessments is covered in [Portfolio and customization](#portfolio).

<a id="ablauf"></a>

## The workflow of an assessment

Every assessment follows the same order: complete System info, work through the views of the modules in the navigation from top to bottom, manage measures, decide on residual risks and the release, export. You can switch between views at any time in the navigation or with Alt and the arrow keys; in most views of the three checks, buttons lead on as well.

| View | Content | Result |
|---|---|---|
| System info | Name, ownership, certifications, threat catalog and the system profile with its questions | Recommendation per threat and context for all reports |
| Threats | Relevance, assessment and measures per threat | Inherent risk and residual risk per threat |
| Results | Key figures, risk matrices, list by residual risk | Overall picture and need for decisions |
| Threat chains | Links between relevant threats, starting points for measures | Points where one measure can counter several threats |
| Comparison | Current state against a comparison baseline | Change per threat and comparison report |
| Classification | Guided question tree on the EU AI Act | Risk class, roles and obligation groups |
| Result & obligations | Obligations with article references as a work list | State of the requirements with evidence |
| Assessment | GDPR questions in ten sections | Progress and live verdict |
| Result & report | Result of the GDPR and DPIA assessment | DPIA screening, checkpoints and completion |
| Measures register | Measures of all modules with status, due dates and evidence | Proven effectiveness of the measures |
| Decision & release | High and critical residual risks, conditions for the release | Decisions with a date and the release note |
| Review | Changes to the system and the points they affect | A checked state after a change, dates |

<a id="systeminfo"></a>

## System info and system profile

System info is the shared basis of all modules. Name, ownership, system type, user group and deployment phase appear in the reports. These five details are required. The top of the view shows how many of them are recorded.

### Name and ownership

You record “System / project name”, “Owner / responsible person” and a short description. Optionally you add an internal application reference and a reference in the governance, risk and compliance tool. You do not enter system type, user group and deployment phase by hand: they follow from the system profile and appear that way in reports and exports. If one is missing, the link next to it leads to the question it follows from.

### Certifications and assurance evidence

You can select ISO/IEC 27001, ISO/IEC 42001, ISO/IEC 27701:2025 and ISA/IEC 62443. Activate an entry only if certificate, scope, issuer, accreditation and validity have been checked. The entry appears in the reports of all three modules.

### The system profile

- **Five questions:** architecture, purpose and function, users and affected persons, role of the organization and deployment phase. The answers determine which threats are recommended. Nothing is hidden by this: all threats stay in the assessment, in the counts and in the exports.
- **Info field per option:** the info icon next to an option explains what is meant, gives examples and exclusions and shows what the choice does to the recommendation.
- **Summary:** “Your profile” sums up the answers; “Edit” takes you back to the question. The reset button clears the profile.
- **Effect on the selection:** next to the questions you see how many threats are recommended, optional or not relevant by the profile. A note states for how many threats the chosen user groups increase the possible severity.
- **Deployment phase:** it describes the current stage of use and goes into exports and reports, but does not filter threats. The phase of a threat in the catalog describes where the threat arises.

### Threat catalog

The “Threat catalog” area names the active catalog with its date and the number of custom threats. From here you import your own catalog, export the current one and manage custom threats, see [Custom catalog, custom threats](#katalog).

![System info with the system profile: the questions with the chosen answers on the left, the summary of the profile and its effect on the threat selection on the right](images/riskfant-handbuch-systemprofil-en.jpg)

*System profile. The answers set priorities for the assessment; their effect on the selection is shown on the right.*

<a id="bedrohungen"></a>

## Assessing threats

In the “Threats” view you decide for each threat in the catalog whether it is relevant to your system, and you assess the relevant ones. The list is on the left, the work area of the selected threat on the right. The top shows what share has been decided.

### List, selection and filters

- **Threat selection by system profile:** the area above the list shows how many threats are recommended, optional or not relevant by the profile. “Show” limits the list to “Recommended” or “Recommended and optional”. This only changes the view.
- **Work queue:** the row states per phase (supply chain, development, production) how many threats are decided.
- **Search and filters:** you filter by phase, type, status, risk group, inherent risk, residual risk, source, framework and measures, and you sort by number, name, residual risk, inherent risk or “Open first”. The search also finds a threat by its number, for example “10”, “#10” or “T-010”. Terms of up to three characters count only as whole words.
- **Joint decision:** mark several threats with the checkboxes or “Select all” to decide them in one step, for example all threats of one risk group as not relevant with the same rationale.
- **Risk levels and catalog:** “Risk levels” shows the levels of the active risk model, “Catalog” the catalog in use and custom threats.

### The work area of a threat

| Tab | Content |
|---|---|
| Decision | The assessment note separates the threat from related threats. Below it you answer “Is this threat relevant to the system?” with Yes or No. If No, you give a rationale for why the threat does not apply. |
| Assessment | Protection need plus likelihood to occur and exploitability, separately for the inherent risk (without measures) and the residual risk (with the implemented measures). The position in the matrix and an optional risk rationale complete the values. |
| Measures | Recommended measures from the catalog, which you plan for the threat one by one or all at once, and your own measures. “Create as measure” takes a planned measure into the Measures register with status, owner and due date. Linked measures appear with status and owner. |
| Description | Description, impact and an example, plus risk type, risk group, phase, the reason for the recommendation from your system profile and relations to other threats. |
| References | Mapping to frameworks and sources such as OWASP, NIST, MITRE ATLAS, BSI and the EU AI Act, each with source and review status. |

### How the risk value is derived

In the standard model: risk value = likelihood to occur + exploitability + protection need. Protection need ranges from 0 (low, public) to 3 (critical, strictly confidential) and applies to inherent risk and residual risk together. Likelihood to occur and exploitability each range from 0 to 4 and are set separately for both. The risk value is mapped to a risk level:

- Low (0 to 5)
- Medium (6 to 8)
- High (9 to 10)
- Critical (11)

- **Inherent risk first:** assess the risk without measures first, then the residual risk with the measures actually implemented. “Adopt inherent risk as residual risk” sets both to the same values while no measure is effective yet.
- **Back up a reduction:** if the residual risk is below the inherent risk, an implemented, linked measure should carry the reduction. If the measure is in the register, its status there counts. A measure whose last check found no effect carries no reduction. If the reduction rests on planned or ineffective measures only, the application points this out. The results view counts reductions without supporting measures separately.
- **Other risk models:** through a portfolio profile, an assessment can use a different approved risk model, for example with the factors likelihood and impact. Each threat shows which factors apply when you assess it. Changing the model after the assessment has begun is prevented.

![Threats view: the list with inherent risk and residual risk per threat on the left, the Assessment tab with protection need, likelihood to occur and exploitability on the right](images/riskfant-handbuch-bewertung-en.jpg)

*Assessing a threat. Protection need applies to both; you set likelihood to occur and exploitability separately for before and after.*

![Measures tab of a threat: recommended measures from the catalog, one of them already linked in the Measures register](images/riskfant-handbuch-bedrohung-massnahmen-en.jpg)

*Measures per threat. One click plans a catalog recommendation for the threat; “Create as measure” takes it into the Measures register.*

<a id="auswertung"></a>

## Results

The results view sums up the assessment across all relevant threats. It does not change any values; it shows where decisions are needed.

- **Decision notice:** if residual risks are high or critical, a notice at the top states how many of them still need a decision and leads to [Decision & release](#freigabe).
- **Key figures:** number of relevant threats, distribution across the risk levels for inherent risk and residual risk, the mean before and after, and reductions without supporting measures. Key figures and matrices appear with the first rating. While ratings are missing, a note says how many and leads to them.
- **Risk matrices:** one matrix each for inherent risk and residual risk, with likelihood to occur in the rows and exploitability in the columns. The large number is the number of threats in the cell, with their risk value or its range below. The color shows the highest risk level in the cell, including protection need. Clicking a cell limits the list to it.
- **List:** all relevant threats, assessed ones first, sorted by residual risk, with change and status in the register. “Open” leads to the threat.
- **Export:** the exports of the AI Risk Check are available at the end of the view, see [Exports and reports](#exporte).

![Results of the AI Risk Check: key figures per risk level, with the matrix for inherent risk and the matrix for residual risk below](images/riskfant-auswertung-en.jpg)

*Results. Key figures and both risk matrices; clicking a cell filters the list below.*

<a id="wirkungsketten"></a>

## Threat chains

Some threats enable others. A poisoned knowledge base, for example, can carry hidden instructions into an AI system. The “Threat chains” view shows the links that the threat catalog names between the relevant threats of your assessment. Risk values do not change.

- **Chain:** the selected threat is in the middle. The threats that enable it are on the left, the threats it enables are on the right, the strongest links first. Each card states the residual risk, the strength of the link and the reason.
- **Strength:** a link is strong, medium or weak. This is a judgment of the threat catalog. Weak links are drawn as dashed lines and do not count for starting points and threats enabled indirectly.
- **Selection:** select a card to move its threat to the center. If there are several relevant threats, the list above leads to each of them as well. The switch next to it also shows threats that are not relevant or not yet decided.
- **Measures and indirect links:** below the chain are the existing measures and the threats enabled indirectly. Indirectly means via one or more other threats. The path is stated next to each of them.
- **Starting points for further measures:** the table ranks threats that enable others. The residual risk level comes first, then the number of threats enabled directly, then of those enabled indirectly. A measure at such a point can also counter the threats it enables; check this in each case.
- **Saving a picture:** “Download SVG” and “Download PNG” save the chain shown for reports and presentations. The buttons appear as soon as the chain shows a link.

The PDF report, the Word report and the Excel workbook of the AI Risk Check contain the links and starting points as a chapter of their own. For a custom catalog without such links, the view shows a notice.

![Threat chains view: the selected threat in the middle, the threat that enables it on the left, four threats it enables on the right, each with residual risk, strength and reason](images/riskfant-handbuch-wirkungsketten-en.jpg)

*Chain of a threat. The threats that enable it are on the left, the threats it enables are on the right.*

![Threat chains view, further down: the chain of a high residual risk, with existing measures, threats enabled indirectly and the table of starting points with rank, residual risk and number of enabled threats below](images/riskfant-wirkungsketten-en.jpg)

*Starting points. The table below the chain ranks the threats where one measure can counter several others.*

<a id="vergleich"></a>

## Comparison

The comparison sets the current state against a comparison baseline and shows for each threat whether the residual risk has improved, deteriorated or stayed unchanged, whether the inherent risk or the protection need has changed while the residual risk stayed the same, whether its status has changed or whether the threat is new.

- **Baseline from file:** you load an earlier project file or a full export as the comparison baseline. The file must use the same risk model.
- **Baseline from a version:** you capture the current state as the baseline. When you save a version, its state is captured as the comparison baseline; you can clear the option in the dialog, and the dialog says when this replaces an existing baseline. There is exactly one baseline, saved in the assessment. You load older states from a file.
- **Key figures and filters:** the tiles count deteriorated, improved, unchanged, new and removed threats, status changes and threats whose rating changed while the residual risk stayed the same. The tabs above the table filter accordingly.
- **Replace or remove the baseline:** the buttons at the top of the view swap the comparison baseline or remove it.
- **Comparison report:** you export the result as a PDF in German or English or as an Excel workbook. For the PDF you can select the contents, see [Exports and reports](#exporte).

> Without a baseline, the navigation shows “No baseline loaded”. “No comparison value” appears for threats that are not rated in one of the two states.

![Comparison in the AI Risk Check: key figures for deteriorated, improved and unchanged threats, with the table of the change in residual risk per threat below](images/riskfant-comparison-en.jpg)

*Comparison. Change per threat against the comparison baseline.*

<a id="eu-ki-vo"></a>

## EU AI Act Check

The EU AI Act Check classifies your system under Regulation (EU) 2024/1689 in two views. Below the title you find the legal status on which questions and obligations are based.

### Classification

- **Question tree:** you answer the questions in the phases “AI system check”, “Entity type”, “High-Risk”, “Scope” and “Obligations and exceptions”. Only the questions that apply after your previous answers are asked.
- **What is checked:** role, for example provider, deployer, importer or distributor; prohibited practices under Art. 5; high-risk AI system under Art. 6 in conjunction with Annex I or Annex III; transparency obligations under Art. 50; and whether the system is out of scope.
- **Help per question:** “Legal context & definitions” explains the terms; each answer names its article. “Not sure, flag it” records an open question so you can keep working.
- **Live result:** after each answer, the right side shows the provisional classification, the order of the risk classes, the roles and the obligation groups so far.
- **Open answers:** if an answer leaves something open because it is not yet determined, unclear or not evidenced, the result stays provisional. The check, the portfolio and the reports point this out. “Clarify open answers” leads to the first open answer.
- **Changing answers:** click an answer under “Path so far” or a phase at the top. Your other answers are kept and taken over again as far as the questions still apply.
- **Imported classification:** after importing an older state, the application requires you to review and reconfirm the classification before you rely on it.
- **New questions:** if a newer version of the application contains an additional question on your path, the stored classification is open at this point. Your other answers are kept.
- **Changed rules:** if the same answers lead to a different result in a newer version of the application, the check names the obligation groups that are added or removed and any change of the classification. Check the result and choose “Confirm changed result”. This is needed once; answers and ticks are kept.

![Classification in the EU AI Act Check: the phases of the question tree at the top, the question about the entity type with the roles as answers in the middle, the provisional classification and the path so far on the right](images/riskfant-handbuch-einstufung-en.jpg)

*Classification. Each answer names its article; the provisional classification and the path so far are on the right.*

### Result & obligations

- **Result:** risk class, roles and how far the requirements applicable now are met. General-purpose AI models carry a designation of their own, because the risk classes apply to AI systems.
- **Work list:** the obligations are grouped by obligation group with article references. You check off requirements, add evidence and keep track of deadlines. Filters separate open and done requirements as well as those applicable now, applicable later, voluntary and superseded.
- **Preparation:** obligations that do not apply yet under the timeline of the regulation are shown as preparation. “Start date open” means that the regulation does not clearly settle the start date; you can still check off the requirement. If the system is high-risk only under Annex I, Section B, it is open whether the obligations on AI literacy and transparency apply, because Art. 2(2) does not name them. They are marked accordingly and do not count as applicable now.
- **Legacy systems:** if you stated that a first unit of the high-risk system was placed on the market or put into service before the date of application and recorded no significant design change, the transition rule of Art. 111(2) applies. The obligations concerned then name this rule instead of a date and do not count as applicable now. If the system is high-risk under both Annex I and Annex III, the earlier date counts, December 2, 2027. Next to it stands August 2, 2030, by which providers and deployers of systems for public authorities must meet the requirements in any case.
- **Reconfirm:** if the content or the legal source of a requirement changes, the application states the reason and asks for a new confirmation. Check marks and evidence stay visible.
- **Compliance tracker:** the column on the right shows progress per requirement area and leads to the Measures register.

> The label “limited risk” is not a separate statutory risk class. What counts is the specific classification and the obligations that follow from it.

![Result and obligations in the EU AI Act Check: risk class, role and progress at the top, the obligation groups with article references below and the compliance tracker on the right](images/riskfant-eu-ai-act-en.jpg)

*Result & obligations. Obligation groups with article references as a work list.*

<a id="dsgvo"></a>

## GDPR Check

The GDPR Check assesses the processing of personal data under Regulation (EU) 2016/679 in two views. The evaluation follows fixed rules; each question names its article.

### Assessment

- **Ten sections:** scope of application, role determination, data categories and sensitivity, legal bases, data subject rights, technical and organizational measures, processing and transfers, DPIA obligation and threshold assessment, notification obligations, and accountability and documentation. The column on the left shows progress per section.
- **Answers:** for each question you choose Yes, No or “Not applicable”. “Explanation” explains the question, “What if?” shows the effect of a different answer, and the comment records your rationale.
- **Filters:** above the list of questions you limit the view to open questions, questions with an effect or questions with a comment.
- **Live verdict:** the column on the right shows progress, the DPIA obligation and the open points in the tabs “Verdict”, “Checkpoints”, “Evidence” and “Overlap”.
- **Role:** for a processor, duties that only the controller has do not count for the traffic light, checkpoints and recommendations. Risks of the data count for every role. Where a processor determines purposes and means itself, it is considered a controller (Art. 28(10) GDPR); create a separate assessment for that processing.
- **Plausibility notes:** if answers in different sections contradict each other, for example “no special categories” next to biometric data in the must-list, a note at the section links to the questions. The same applies if an answer does not fit the system profile. The notes also appear in the report. They change neither an answer nor the result.
- **More:** the menu creates a backup point, shows existing backups, confirms the completion again or starts a new GDPR assessment.

Progress is based on the answered visible questions. A completion with open questions is marked accordingly. Open questions are not included in the result, with one exception: if the DPIA obligation depends on an open question, the result is “Review open”, and the traffic light shows “Not evaluated” instead of a low risk and states the reason. “No mandatory trigger” appears only once all answers it depends on are available. If the other answers already point to a DPIA, that result stays. If the DPIA is only recommended, a recommendation of high priority asks for the missing answers, because an obligation can still follow from them. For public bodies and other countries you check the list of the competent supervisory authority under Art. 35(4) outside the application. If the GDPR does not apply according to your answers on the scope, no further question is asked and you can complete the assessment; answers already given are kept.

![Assessment in the GDPR Check: progress per section on the left, the questions with answers and comment in the middle, the live verdict with the DPIA obligation on the right](images/riskfant-dsgvo-en.jpg)

*Assessment. Progress per section, questions with article references and the live verdict.*

### Result & report

- **DPIA obligation:** the field at the top states whether a data protection impact assessment may be required, with the reasoning and the review status of the must-list under Art. 35(4).
- **Completion:** this is where you complete the assessment. If legal sources change later, the view points this out and asks you to review the completion and confirm it again where appropriate. If the same answers lead to a different traffic light level in a newer version of the application, the note names both levels and you confirm the completion again.
- **Expandable sections:** DPIA reasoning with the WP 248 criteria and the traffic light, progress per section, data protection checkpoints with recommendations, records of processing activities under Art. 30 and the state of obligations by role.
- **Export:** the button leads to the exports of the GDPR Check.

> The DPIA screening follows Art. 35 GDPR and the WP 248 criteria endorsed by the European Data Protection Board. The numerical weighting is a product heuristic. The GDPR Check does not replace a formal DPIA by the controller.

![Result and report in the GDPR Check: DPIA obligation with reasoning, completion note, key figures and expandable sections](images/riskfant-handbuch-dsgvo-ergebnis-en.jpg)

*Result & report. DPIA obligation, completion and the sections with the details.*

<a id="massnahmen"></a>

## Measures register

The “Measures register” under “Management” lists all measures of the assessment in one place, whether they come from the AI Risk Check, the EU AI Act Check or the GDPR Check or were created in the register.

- **Creating measures:** “Create measure” records a measure of your own. “From open checkpoints” proposes measures for open points of the modules. You add catalog measures directly at the threat.
- **Status:** planned, in progress, implemented, verified effective, deferred, rejected or risk accepted. The tiles at the top count open, implemented and overdue measures.
- **Details per measure:** description, responsible person, due date, priority, origin, system and a unique number. “Edit” opens the measure; the history records changes.
- **Links:** measures can be linked to threats, obligations and checkpoints of the modules.
- **Filters:** status, origin, system, evidence, search and “Overdue”. Overdue measures are highlighted. The order “Largest reduction first” shows which checks matter most.
- **CSV export:** the export follows the filters you have set and states the latest evidence for each measure. The preset status “Active” leaves out measures that are verified effective, rejected or accepted as a risk; choose “All” for the whole register. Column headers, status and dates are in the interface language.

![Measures register: key figures by status, filter row, the list of measures on the left and the details of the selected measure on the right](images/riskfant-handbuch-massnahmen-register-en.jpg)

*Measures register. Key figures, filters, list and the details of the selected measure.*

### Recording evidence of effectiveness

For every implemented measure, the register holds who checked its effectiveness, when and how, with which result, and where the evidence is kept. The catalog names suitable evidence. An effective result sets the measure to “Verified effective”. An ineffective result opens it again. If a lower residual risk relies on it, rate the risk higher if another measure still lowers it, or reset it to the inherent risk. riskfant never changes a risk value on its own.

If you select a file, riskfant stores its name and its checksum (SHA-256). The file stays with you. Use “Check file” later to find out whether it is unchanged. Evidence is valid for 6, 12 or 24 months and has to be renewed afterwards. After a reported change or a check without effect, only a check that took place later counts.

![Measures register with a measure checked as effective: result, check, validity, location, file with checksum and the “Check file” button on the right](images/riskfant-handbuch-nachweis-en.jpg)

*Evidence of effectiveness. The measure shows result, date of the check, validity, location and the checksum of the file.*

<a id="freigabe"></a>

## Decision & release

High and critical residual risks need a decision. Open “Decision & release” in the navigation or follow the notice in the results. The residual risks and their state are on the left, the basis of the decision is on the right: risk values, measures with the state of their evidence, enabled threats and the justification of the rating.

- **Accept risk:** the residual risk is carried for a limited time.
- **Further measure:** you choose a measure, which is then in the measures register with due date and owner.
- **Restrict use:** you record which function or area of use is dropped.

Every decision names a person and a date, twelve months ahead at most. After that date the risk is open again. The same applies when the risk value or the risk model changes, or when the chosen further measure is rejected or deferred. You can record one decision for several residual risks at once and see a preview first. Earlier decisions stay in the history.

![Residual risks tab: two high residual risks with their state on the left, the basis of the decision and the completed “Accept risk” form with person, end date, conditions and justification on the right](images/riskfant-handbuch-entscheidung-en.jpg)

*Decision on a residual risk. Basis, type of decision, person, end date and justification are on one page.*

The “Release” tab lists the conditions, each open one with the way to the place where you can meet it. Once all of them are met, you can release the system. Some are always required, others allow a release with conditions while they are open:

| Condition | While it is open |
|---|---|
| Required details of System info complete | no release |
| All threats decided and assessed | no release |
| High and critical residual risks decided | no release |
| No residual risk rests on an ineffective measure | no release |
| Lowered residual risks rest on implemented measures | release with conditions |
| Measures for high residual risks proven effective | release with conditions |
| EU AI Act Check completed | no release; if only obligations that already apply are open, release with conditions |
| GDPR Check completed | no release; if only evidence or the DPIA review is open, release with conditions |
| No gap of high priority in the GDPR Check | release with conditions |
| No running review | no release |

![Release tab: the decision on the system with person, next review and conditions on the left, the conditions for the release on the right, one of them still open](images/riskfant-handbuch-freigabe-en.jpg)

*Release of the system. One condition is open, so a release with conditions is possible.*

The line on measures for high residual risks appears only once such a measure is implemented. Once the open points are settled, riskfant points out that a release without conditions is possible. A system that is classified as a prohibited practice under the EU AI Act can only be refused. You can refuse at any time.

The release note records who decided and when, and can be downloaded as HTML or text, also under “Exports & reports”. It is not a signature and always shows the state on the day of the decision. New effective evidence and progress on measures leave the release valid. If the system profile, ratings, decisions or the legal checks change, or a check turns out weaker, the notice names the areas that changed and you renew the release. It is due on the date of the next review, or earlier when a decision or evidence ends. A duplicated assessment keeps the decisions but needs a release of its own.

Decisions, evidence, release and reviews are part of the project file, the full export, the state in the evidence package, the assessment package and the full backup. As soon as any of this is recorded, the PDF report, the Word report and the Excel workbook of the AI Risk Check contain chapters on it as well. The reports of the EU AI Act Check and the GDPR Check state the status of the release.

<a id="ueberpruefung"></a>

## Review

Under “Review” you report what has changed in the system: model, tool, data source, architecture, user group, purpose, incident or threat catalog. Based on fixed rules, riskfant names the ratings, justifications, evidence and legal points that need another look. After a new threat catalog this includes adopted recommendations that no longer exist or that now ask for something different. If only the date of the next review has come and nothing has changed, start the regular review.

1. **Set the scope:** describe the change and enter its day; checks from that day on count. Take out what is not affected and record the reason. There is no fixed assignment for your own threats; you select what is affected.
2. **Check the points:** after the start, open each place, check your entries and tick the point off. Risk values never change on their own.
3. **Complete:** no release is possible until the review is complete, and affected evidence is due for renewal. After that, a notice says what the review means for the release.

![Review view before the start: nine kinds of change with a new data source selected, the description with its day and the preview of the affected points below](images/riskfant-handbuch-ueberpruefung-en.jpg)

*Reporting a change. The affected points follow from the kind of change.*

![Running review after a new data source: progress at the top, the points with the justification so far, residual risk, “Open” and the “Checked” box below](images/riskfant-ueberpruefung-en.jpg)

*Running review. Each point leads to its place and is ticked off after the check.*

While a review is running, you can report a further change, for example an incident; its points are added. A review that was not needed is discarded with a reason.

Below are the dates the release depends on and the history of earlier reviews.

<a id="exporte"></a>

## Exports and reports

You find all reports and data exports under “Exports & reports”, organized by audience: reports for management and business units; review, audit and evidence; handover to other tools; backup and continued work; import and backup points. On the left you search the formats and limit the view to one module. Each card states what the file contains and tells you when nothing has been recorded in the module yet. The current state is saved before every export.

| Area | Export | Format | Use |
|---|---|---|---|
| **AI Risk Check** | PDF report | PDF | Risk assessment with matrices, assessed threats and measures; where available decisions, evidence, threat chains, release and reviews |
|  | Comparison report | PDF, XLSX | Changes against the comparison baseline |
|  | Excel workbook | XLSX | All threats with assessment, measures and framework references; where available decisions, evidence, threat chains, release and reviews on sheets of their own |
|  | CSV export | CSV | Risk assessment per threat, the register of measures and the decisions on residual risks |
|  | Risk matrix as an image | SVG, PNG | Both matrices side by side, for example for slides |
|  | Threat chain as an image | SVG, PNG | Chain of the threat chosen last with residual risk, strength and reason |
| **EU AI Act Check** | PDF report | PDF | Classification report with risk class, decision path and obligations |
|  | Excel workbook | XLSX | Classification, obligations and state per requirement |
|  | Status file | JSON | Re-importable state with answers, decision path and completed obligation items |
|  | Decision path as an image | SVG, PNG | Every answered step with question and answer |
| **GDPR Check** | PDF report | PDF | GDPR screening with DPIA assessment and linked measures |
|  | Excel workbook | XLSX | All questions with answer, article and comment, DPIA result, recommendations, details for the record of processing activities and obligations by role |
|  | CSV export | CSV | Questionnaire, recommendations, DPIA verdict and obligations by role |
|  | Status file | JSON | Re-importable state of the GDPR assessment |
| **Across modules** | Release note | HTML, TXT | Decision on the use of the system with the decisions on high and critical residual risks |
|  | Word report | DOCX | Editable version of the reports; contents, output and report language can be chosen |
|  | Evidence package | ZIP | Reports of the checks that were used, machine-readable state, checksum list and provenance details |
|  | Annex IV report | JSON, OSCAL | State of the technical documentation under Annex IV, in OSCAL format or as a deployer dossier under Art. 26 |
|  | Field-mapped export | CSV, JSON | Assessment of the EU AI Act Check in a target format you define |
|  | Measures register | CSV | Measures according to the filters in the register, with the latest evidence |
|  | Full export | JSON | Complete, re-importable state of all modules with the entire measures register, including comments, history and ticket references |
|  | Project file | JSON | Backup outside the browser and moving to another device |

### Contents of the reports

A report reflects what the assessment contains. What you have not used, for example decisions, evidence or the release, is not mentioned. Ratings that are still open are named where a result would otherwise be misunderstood.

- **Complete report:** the download buttons always create the report with everything available.
- **Select contents:** “Select contents” shows the chapters that exist in this assessment. You take out what should not be in the report. The button is on the PDF reports including the comparison report, on the Excel workbooks of the three checks and on the evidence package. The Word report always starts with this selection. For PDF and Word you also choose the language here.
- **Always included:** cover, table of contents and document information are part of every report, in Excel the sheet with the overview or the document information. If you have taken out chapters, the row “Chapters included” there states what the report contains.
- **Remembered selection:** the application remembers the selection per assessment until you reload or close the page.
- **Files for backup and continued work:** project file, full export and full backup are always complete and have no selection.

![“Select contents” dialog for the PDF report of the AI Risk Check: chapters with checkboxes, two of them cleared, and the report language below](images/riskfant-handbuch-inhalte-en.jpg)

*Selecting contents. The dialog offers the chapters that exist in this assessment.*

| Check | Chapters, where available |
|---|---|
| **AI Risk Check** | Management summary; Scope, method and limitations; Risk register; Threat evaluations; Measure register; Decisions on residual risks; Evidence of effectiveness; Threat chains; Release of the system; Reviews after changes; Threats assessed as not relevant; Open catalog entries; Framework references; Form for statement and signature. In the comparison report also: Version comparison |
| **EU AI Act Check** | Summary; Scope, method and limitations; Classification and decision path; Obligation review; Fundamental rights impact assessment (Art. 27); DORA governance evidence (financial sector); Measures for the obligations; Status of the release; Legal sources; Form for statement and signature |
| **GDPR Check** | Summary; Scope, method and limitations; DPIA determination under Art. 35; Details for the record of processing activities; Detailed answers; Plausibility notes; Obligations by role; Dual regulation: EU AI Act and GDPR; Measures for the checkpoints; Status of the release; Legal status; Form for statement and signature |

- **Excel:** the workbooks hold the contents on sheets of their own. They have no scope chapter and no form.
- **Form:** the form for statement and signature is empty and is filled in outside the application. You record the release of the system under “Decision & release”.
- **Dual regulation:** the chapter appears once the AI system has been classified in the EU AI Act Check.
- **DORA:** the chapter appears for high-risk AI systems for creditworthiness or for life and health insurance, once at least one threat is relevant. It names only topics for which the assessment contains evidence.

### Notes on individual exports

- **Word report:** you choose the contents for each check you have used and the report language, and with several checks also whether one combined document or one document per module is created. The document has a cover page, numbered chapters and a table of contents that can be updated.
- **Evidence package:** the ZIP archive contains the PDF report and the Excel report of every check you have used. With “Select contents” you take out reports or single chapters. The machine-readable state always contains the entire assessment, including what the reports leave out; keep this in mind before you pass it on. A checksum list names every file. “Verify evidence package” checks an existing package against that list: every file must be listed and unchanged, and additional, duplicate or invalidly named files are refused. The result shows the package hash. For a package without a signature, compare it with a value you received separately. Earlier versions of the application verify only packages with all six reports.
- **Annex IV report:** the report lists the items of Annex IV with their state and gaps. Gaps are marked, never filled in. It does not replace the technical documentation of the provider. The dialog marks formats that do not apply to the classification or role.
- **Field-mapped export:** a profile defines target columns, data types and field mapping. You create profiles in the editor, with a preview of the first rows, and exchange them as JSON files.
- **Status files and backup points:** you read status files of the EU AI Act Check and the GDPR Check back in under “Import and backup points”. Backup points of the GDPR Check are stored in the assessment, are created automatically before a reset and before every import, and do not replace a downloaded backup. The project file, full export, package, working file and full backup contain them; reports and status files do not.

![Exports and reports view: search and module filter on the left, cards for PDF reports, Word report and image exports with their content and download buttons on the right](images/riskfant-handbuch-exporte-en.jpg)

*Exports & reports. Each card states format, content and purpose of the export.*

<a id="speichern"></a>

## Saving, backing up, restoring

riskfant saves every change automatically in the browser; the header shows the storage status. This state is tied to the browser profile and device and is neither a portable file nor a named version. For everything you want to keep or pass on, you create a file. The functions for this are in the “Project” menu.

| Entry in the “Project” menu | Function |
|---|---|
| Save version … | Creates a named version with a change note, raises the version number, captures the state as the comparison baseline and also downloads a backup file of this version. Shortcut Ctrl+S. |
| Version history | Lists all saved versions with date and change note, newest first, and marks the comparison baseline. You load the state of an older version from its backup file. |
| New assessment … | Creates another assessment; the previous one stays in the portfolio. |
| Import project file … | Reads in a project file, after a check and preview, replacing the open assessment or as a new one. When it is replaced, a linked working file stays unchanged and its link is removed. |
| Open AI proposals | Opens assessment proposals from an AI tool for review, see [Adopting AI proposals](#ki-vorschlaege). |
| Set up and use the MCP server | Explains how an AI tool creates a proposal file with the riskfant MCP server, with entries and a sample request to copy. |
| Import full export (JSON) … | Brings a complete export back into the application. Files from a newer major version are rejected; the application asks before replacing anything. |
| Back up & restore … | Backs up all stored assessments and restores a checked file state as a new assessment. |
| Storage status & full backup … | Shows storage location, space used, the last export and the working file; downloads the full backup. |
| Export project file | Creates the project file of the open assessment. |
| Export assessment package … | Creates a transferable package with a selectable scope, openly readable or encrypted. |
| Data inventory & deletion | Shows the data of this application in this browser and deletes it after confirmation. |
| Delete automatically saved state … | Removes the open working state from the browser and replaces it with an empty assessment. A linked working file stays unchanged and its link is removed. |

### Project file

The project file in the format `.ai-risk-project.json` is your own backup and the way to another device. It contains your input and stable references; the application restores catalog texts on import. It contains a catalog you imported yourself and the assigned portfolio profile with its risk model in full. To restore an assessment on another device of your own: export the project file, transfer it to the other device, open the application there and choose “Import project file …”.

### Versions

Named versions capture a state together with a change note. Together with exports and documented rationales they form the traceable record of your decisions. Save a version when a stage of work is complete, for example after an approval.

### Full backup and restore

- **Full backup:** one file with all assessments stored in this browser, including their own catalogs and assigned portfolio profiles. Settings, file links and key files are not included. If the data exceeds about 50 MB, several files are created. Keep all of them; each contains some of the assessments and can be restored on its own. If an assessment cannot be restored from the backup, the message names it.
- **Restore:** in the “Back up & restore” dialog you choose a full backup, emergency backup, project file, assessment package or encrypted file. The check does not change any data. After the preview you confirm, and the state is created as a new assessment; existing assessments are kept.
- **Damaged assessment:** if the stored data of an assessment can no longer be read, riskfant opens another one at the start. The portfolio marks the assessment concerned as “not readable”; the emergency backup in the “Back up & restore” dialog contains its data unchanged.
- **Open forms:** input in a form under “Management” counts only once you record or save it. If some is still open, the browser asks before the page is closed or reloaded.
- **Backup reminder:** after changes, the application reminds you to create a backup file. The “Storage status & backup” dialog shows whether the browser protects the storage from being cleared.

### Working file and continuous saving

Under “Storage status & full backup …” you link a working file. With a linked file, the application writes the complete state into this file shortly after every change, including the comments and history of the measures. You can create an open working file or a new encrypted file. In the portfolio you open an existing working file under “Import”. This requires a browser that allows editing local files.

If you have continued with the same file on another device, riskfant takes over the newer state as soon as you open the assessment here again. If the browser asks for access, confirm “Renew access” first. If you changed something on both devices, riskfant does not write to the file until you decide: “Open the state of the file” creates an assessment of its own from that state, and your previous one stays in the portfolio under the same name, without a working file. “Overwrite file” replaces the state in the file with the state of this browser; whatever existed only in the file is lost.

riskfant does not merge two states, so do not edit the same file on two devices at the same time. Use version 1.1.0 or later on all devices: earlier versions do not compare the state of the file and overwrite it.

### Assessment package

The assessment package is meant for handover. The default is the complete assessment; for targeted handovers you deselect individual modules. Whatever a module needs comes along automatically. Comments, history and ticket references of the measures are included; clear “Include comments, history and ticket references” to leave them out. They are then also missing after importing the package again, and the import says so. The open JSON package is directly readable. The encrypted file protects the content; a separate key file is created with it, and without that key file it cannot be opened. Keep key files separately.

A package and a working file have at most 32 MB, so that they can be read back. Back up larger assessments with the full backup.

### Deleting data

“Data inventory & deletion” shows the data of this application in this browser. Deletion covers the listed entries including their local backup copies and cannot be undone. Downloaded files and working files on your drive are kept; you delete those yourself.

> A triggered download does not confirm that the file has been kept. Check your download folder. Storage in the browser does not protect the data from people who have access to this browser profile.

![Open Project menu with the groups working state, import, backup and data protection](images/riskfant-handbuch-projektmenue-en.jpg)

*“Project” menu. Working state, import, backup and data protection in one place.*

<a id="portfolio"></a>

## Portfolio and customization

The “Portfolio” under “Management” manages several assessments side by side. Each assessment is stored on its own; when you open another one, you see exactly its state.

- **Overview:** for each assessment the table shows the version, the state of the AI Risk Check with the highest residual risk, the classification under the EU AI Act, the state of the GDPR Check, measures and the date of the last change, as well as the state of the release with the next review. Quick filters show assessments with high risks, with a required DPIA, with overdue measures or with a review that is due.
- **Import:** “Import assessment package …”, “Open working file …” and “Project file as new assessment …”.
- **Menu per row:** open, rename, duplicate, export project file, export assessment package, save working file as, and delete.
- **Backup & storage:** opens backup, restore and storage status.

![Portfolio with two example assessments: version, state of the three modules, measures and date of the last change per row, with the state of the release for one of them](images/riskfant-portfolio-en.jpg)

*Portfolio. All assessments in this browser with their state per module.*

### Customization

With “Customization” you adapt the application to the requirements of your organization. A portfolio profile contains additional measures, assessment notes and a risk model.

- **Create a profile:** the guided dialog takes you through five steps: master data, risk model, notes, measures, and check and save. No knowledge of JSON is needed.
- **Import a profile:** a profile file is checked entirely locally for structure, size, texts in both languages, measures and permitted risk models. The check assesses technical usability, not professional suitability.
- **Assign a profile:** the assignment copies the active profile version as a fixed state into exactly one assessment. You choose the assessment, compare the current and the future state and confirm. There is no live link to the portfolio profile; later changes to the profile take effect only after a new assignment.
- **Use measures and notes:** the measures of the profile appear with the threats they are assigned to, below the catalog measures, and are taken over in the same way. The notes appear below the general explanation that you open with the information symbol while rating. You still rate the residual risk yourself.
- **Change or remove a profile:** the measures and notes of the previous profile are then no longer offered. Measures you have already taken over stay with their text, status, owner and due date, as measures of your own.
- **Without a profile:** the standard model applies, with protection need 0 to 3 and likelihood to occur and exploitability 0 to 4 each.

<a id="ki-vorschlaege"></a>

## Adopting AI proposals

An AI tool can draft assessment proposals from the code of your system and store them in a file ending in `.riskfant-proposals.json`. The application itself does not call any AI model and does not transfer any data.

1. **Open the file:** choose “Open AI proposals” in the “Project” menu. You can select the proposal file, drop it into the dialog or paste its content as text. All three ways go through the same check of size, format, checksum and identifiers before anything is opened.
2. **Decide where the proposals go:** “Create as a new assessment”, “Add to the open assessment” or “Replace the open assessment”. When adding, the dialog first shows which proposals are new and which concern an existing assessment. Existing assessments stay valid until you adopt the new proposal. Adding can be undone.
3. **Check each proposal:** for each threat you see the proposal with its justification and evidence. Evidence is a location in the repository, a document, a statement by a person or an assumption. Proposals that rest only on assumptions are marked.
4. **Decide:** you adopt, edit or discard each proposal. With “Adopt several” you select several proposals, read their justifications in one review and confirm the adoption explicitly. Only what you adopt counts as assessed. Values a proposal does not state are empty and open afterwards.

How the proposal file is created is explained by “Set up and use the MCP server” in the “Project” menu, with entries and a sample request to copy. Details are in the [documentation](https://github.com/gemujekt/riskfant/tree/main/docs) on the pages about the MCP server and the command line.

<a id="katalog"></a>

## Custom catalog, custom threats

By default, the threat catalog shipped with the application applies. The “Threat catalog” area in System info extends or replaces it.

- **Manage custom threats:** you add project-specific threats. A custom threat is marked “Custom” and is assessed like a catalog threat.
- **Import catalog:** you load your own structured catalog. It is stored permanently in the assessment. Evaluations of catalog threats start again, custom threats and measures are kept. The dialog first names changed numbers of custom threats, measures whose link is released and AI proposals whose threat the new catalog does not contain.
- **Export current catalog:** the export serves as a template for your own catalog and as a record of the version in use.

The portfolio marks assessments that are based on an older catalog version. Structure and sources of the catalog are explained in the [documentation](https://github.com/gemujekt/riskfant/tree/main/docs).

<a id="hilfe"></a>

## Help, search and keyboard shortcuts

- **Help & guide:** you open the built-in help with the question mark in the header. It contains getting started, workflow, saving and exporting, frequently asked questions, glossary and keyboard shortcuts, and it can be searched.
- **Search and jump:** the search in the header finds threats, questions, obligations, measures and areas and jumps straight to them. You also find an area by what you want to do there, for example “incident” or “new assessment”.
- **Language and appearance:** you switch language and color scheme in the header. Reports can be created in German or English regardless of the interface language.

The shortcuts work everywhere as long as no input field is active. On a Mac, Cmd replaces Ctrl.

| Keys | Effect |
|---|---|
| Ctrl + K | Search and jump |
| Ctrl + B | Hide and show the navigation; with the work area maximized, show header and navigation again |
| Ctrl + S | Save version |
| Alt + left arrow, Alt + right arrow | Previous or next view |
| Esc | Close a dialog or menu |
| ? | Open the overview of keyboard shortcuts |
| Up arrow, down arrow | Previous or next threat in the threat list |
| Space | Mark a threat for a joint decision |
| Enter | From the list to the assessment of the selected threat |
| 0 to 4, Delete, left arrow, right arrow | In rating scales: set level, clear, move focus |

![Built-in help and guide: the table of contents with search on the left, the sections on what riskfant does and on the layout of the interface on the right](images/riskfant-handbuch-hilfe-en.jpg)

*Help & guide. The built-in help with table of contents, search, glossary and keyboard shortcuts.*

<a id="datenschutz"></a>

## Data protection and data sovereignty

- **Local processing:** the entire application runs in your browser, with no server, login or telemetry. None of your input leaves your device.
- **Storage location:** the working state lives in the storage of your browser profile, separated by browser profile and by the origin of the application. Anyone with access to this browser profile can view the data.
- **Files:** exports, project files and backups contain your input. Pass them on only to authorized people; the encrypted assessment package is suited to confidential handovers.
- **Responsibility:** for personal data you enter yourself, your organization as the deploying entity is the controller, not the publisher of this software. Details are in the privacy notice under “Legal information”.
- **Deletion:** “Data inventory & deletion” in the “Project” menu removes the data of the application from the browser. You delete downloaded files yourself.

<a id="verantwortung"></a>

## Responsible use

- **Guidance:** riskfant is an aid for self-assessment. It is not legal or professional advice and does not make a binding conformity determination. The legal notices for each module are available in full under “Legal information”.
- **Professional review:** results follow fixed rules from your details. Review classifications, the DPIA screening and risk values professionally before you base decisions on them. Progress is not evidence of legal compliance.
- **Legal status:** the EU AI Act Check and the GDPR Check state the legal status they are based on. After changes in the law and after importing older states, the application requires a new review.
- **Record rationales:** document why a threat is not relevant, what an assessment is based on and which measure lowers a residual risk. Saved versions and exports make the state traceable.
- **Decide on residual risks:** high and critical residual risks require an explicit decision by those responsible: further measures or a documented risk acceptance.

### License and accompanying documents

The application is licensed under Apache 2.0, the content of the catalog under CC BY 4.0. The accompanying documents are part of the repository and of every release: [LICENSE](https://github.com/gemujekt/riskfant/blob/main/LICENSE), [LICENSE-CONTENT](https://github.com/gemujekt/riskfant/blob/main/LICENSE-CONTENT.md), [NOTICE](https://github.com/gemujekt/riskfant/blob/main/NOTICE), [TRADEMARKS](https://github.com/gemujekt/riskfant/blob/main/TRADEMARKS.md), [third-party licenses](https://github.com/gemujekt/riskfant/releases/latest), the component list [SBOM](https://github.com/gemujekt/riskfant/releases/latest), the vulnerability assessment [VEX](https://github.com/gemujekt/riskfant/releases/latest) and the [checksums](https://github.com/gemujekt/riskfant/releases/latest). In the application you find the same details under “Legal information”.
