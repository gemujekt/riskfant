# riskfant: functions in detail

[Back to the overview](../README.md) | [Getting started](GETTING-STARTED.md) | [User manual](../manual/USER-MANUAL.md) | [Risk model](RISK-MODEL.md) | [Glossary](GLOSSARY.md) | [Frequent questions](FAQ.md)

This page describes every area of riskfant 1.1.0: what it is for, how you work with it, what you see and what you get out of it. It also explains the reasoning behind each area, so that readers who are new to AI risk assessment can follow why a step exists. The [user manual](../manual/USER-MANUAL.md) is the reference for every view; [Getting started](GETTING-STARTED.md) walks through a first assessment.

> [!NOTE]
> riskfant is guidance for self-assessment. It is not legal advice and does not make a binding conformity determination. Answered questions and planned measures are not evidence of legal compliance.

## Contents

- [The idea in one minute](#the-idea-in-one-minute)
- [Interface and navigation](#interface-and-navigation)
- [Assessments and the workflow](#assessments-and-the-workflow)
- [System info and system profile](#system-info-and-system-profile)
- [Threat catalogue and recommendation](#threat-catalogue-and-recommendation)
- [Assessing threats](#assessing-threats)
- [Measures at the threat and residual risk](#measures-at-the-threat-and-residual-risk)
- [Results: key figures and risk matrices](#results-key-figures-and-risk-matrices)
- [Threat chains](#threat-chains)
- [Comparison against a baseline](#comparison-against-a-baseline)
- [EU AI Act Check](#eu-ai-act-check)
- [GDPR Check](#gdpr-check)
- [Measures register](#measures-register)
- [Decision and release](#decision-and-release)
- [Review after changes](#review-after-changes)
- [Exports and reports](#exports-and-reports)
- [Saving, versions, project files and import](#saving-versions-project-files-and-import)
- [Portfolio](#portfolio)
- [Customization: your own risk model, measures and notes](#customization-your-own-risk-model-measures-and-notes)
- [Your own catalogue and custom threats](#your-own-catalogue-and-custom-threats)
- [AI proposals](#ai-proposals)
- [Languages, appearance and accessibility](#languages-appearance-and-accessibility)
- [Search, help and keyboard shortcuts](#search-help-and-keyboard-shortcuts)
- [Data protection and responsible use](#data-protection-and-responsible-use)
- [Developer tools](#developer-tools)
- [Related](#related)

## The idea in one minute

Anyone who is responsible for an AI system has to answer three questions: what can go wrong, which rules apply, and what has been done about it. riskfant structures the answers in three modules that share one description of the system.

| Module | Question it answers | Result |
|---|---|---|
| AI Risk Check | Which AI-specific threats apply to this system, and how high is the risk before and after measures? | Inherent risk and residual risk per threat |
| EU AI Act Check | How is the system classified under Regulation (EU) 2024/1689, and which obligations follow? | Risk class, roles and a work list of obligations with article references |
| GDPR Check | Is personal data processed lawfully, and may a data protection impact assessment be required? | Progress, checkpoints and a DPIA screening under Art. 35 GDPR |

Around these modules sit the measures register, the decision and release, the review after changes, the exports and the portfolio. You can work on the modules individually or together.

What riskfant does not do is just as important. It does not test your system technically; it structures your details, decisions and rationales. It has no shared editing and no central storage; you pass states on as files. Storage in the browser does not replace a backup file outside the browser.

## Interface and navigation

The interface consists of the navigation on the left, the header at the top and the work area.

<img src="media/riskfant-view-overview-en.webp" alt="System overview of an example assessment that is released with conditions: the next step at the top, one card each for the AI Risk Check, the EU AI Act Check and the GDPR Check, and below them the cards Decide, Prove and Keep current" width="920">

**Navigation.** The "System profile" group contains "System overview" and "System info". One group per module follows: "AI Risk Check", "EU AI Act Check" and "GDPR Check". The "Management" group contains "Decision & release", "Measures register", "Review", "Exports & reports" and "Portfolio". The entries for the work steps show their state (completed, in progress, review needed or open). "System overview", "Threat chains", "Exports & reports" and "Portfolio" have no state of their own and carry a symbol, and so does "Review" while nothing is due. A short note tells you, for example, how many threats are decided.

**Next step.** Under "Next step", the "System overview" names the one most urgent step across all areas, from missing required details through open decisions, checks that are not completed and the release to missing evidence and open obligations. The report comes last. One click takes you to the right place. The state of the release and three cards, "Decide", "Prove" and "Keep current", show how far an assessment is on its way to the release.

**Header.** The header holds the functions that are needed everywhere: the button that hides the navigation, the name and version of the open assessment (a click opens System info), "Search and jump" (Ctrl+K), the storage status with the time of the last automatic save, "Measures" with the number of open measures, the "Project" menu with working state, import, backup and data protection, the switches for language and light or dark colour scheme, "Legal information", "Help & guide" and "Maximize work area". Ctrl+B hides and shows the navigation; with the work area maximized, Ctrl+B or the button at the bottom left shows header and navigation again.

## Assessments and the workflow

An assessment is the evaluation of exactly one AI system. On the first start and for a new assessment without a name of its own, a start view asks how you would like to begin: with the profile of your own system, with one of two fictional, fully assessed examples, or with an existing file. riskfant recognizes the kind of file by its content and shows what it contains before anything is adopted.

<img src="media/riskfant-view-start-en.webp" alt="Start view: fill in the system profile or open an existing file on the left, the two fictional examples on the right, and below them the five steps describe, assess, treat, decide and review" width="920">

Every assessment follows the same order: complete System info, work through the views of the modules from top to bottom, manage the measures, decide on residual risks and the release, export. You can switch between views at any time in the navigation or with Alt and the arrow keys; in most views of the three checks, buttons lead on as well.

| View | What you do | What you get |
|---|---|---|
| System info | Record name, ownership, certifications and the system profile | The recommendation per threat and the context of every report |
| Threats | Decide relevance, rate and plan measures per threat | Inherent risk and residual risk per threat |
| Results | Read key figures, matrices and the list by residual risk | The overall picture and the decisions that are due |
| Threat chains | See which relevant threats enable others, with strength and reason | Starting points for further measures and the chain as SVG or PNG |
| Comparison | Set the current state against a comparison baseline | The change per threat and a comparison report |
| Classification | Answer the question tree on the EU AI Act | Risk class, roles and obligation groups |
| Result & obligations | Check off requirements and add evidence | The state of the requirements |
| Assessment (GDPR Check) | Answer the questions in ten sections | Progress and a live verdict |
| Result & report (GDPR Check) | Review and complete the assessment | DPIA screening, checkpoints and completion |
| Decision & release | Decide on high and critical residual risks and on the use of the system | Decisions with a date and the release note |
| Measures register | Manage measures and record evidence of effectiveness | Proven effectiveness of the measures |
| Review | Report a change and check the points it affects | A checked state after a change, dates |

Further assessments are created with "New assessment …" in the "Project" menu or with the "New assessment" button in the "Portfolio". The previous assessment stays unchanged in the portfolio.

## System info and system profile

<img src="media/riskfant-system-profile-en.webp" alt="Animated: from the start view to System info, where name, owner and the five questions of the system profile are filled in; the threats view then shows the resulting recommendation" width="920">

**What it is for.** System info is the shared basis of all modules. You describe the system once, and every module and every report uses this description. This avoids three slightly different descriptions of the same system in three documents.

**Required details.** Five details are required: name, system type, phase, user group and responsibility. The top of the view shows how many of them are recorded. You enter "System / project name", "Owner / responsible person" and a short description by hand. System type, user group and deployment phase are not typed in; they follow from the system profile and appear that way in reports, exports and the portfolio.

**Optional details.** You can add an internal application reference and a reference in your governance, risk and compliance tool. Under certifications you can select ISO/IEC 27001, ISO/IEC 42001, ISO/IEC 27701:2025 and ISA/IEC 62443. The entry appears in the reports of all three modules.

> [!TIP]
> Activate a certification only if certificate, scope, issuer, accreditation and validity have been checked. A report that names a certificate is read as a statement of fact.

**The five questions of the system profile.** Each question allows several answers.

| Question | Section | Examples of options |
|---|---|---|
| How is the AI system technically built? | Architecture | "Classic ML model", "LLM application", "Knowledge-based assistant (RAG)", "AI agent with tools", "Multi-agent system" |
| What is the system used for? | Purpose and function | "Direct interaction with people", "Decisions or assessments about people", "Emotion recognition" |
| Who uses the system, and who is affected by it? | Users and affected persons | "Employees", "Customers and registered public", "Minors", "Persons subject to decisions" |
| Which role does your organisation have under the AI Act? | Role of the organisation | "Provider", "Deployer", "Importer", "Distributor", "Product manufacturer", "General-purpose AI model provider" |
| Which deployment phase is the system in right now? | Deployment phase | "Planning", "Development", "Pilot", "Production" |

**What you see.** The info icon next to an option explains what is meant, gives examples and exclusions and shows what the choice does to the recommendation. "Your profile" sums up the answers; "Edit" takes you back to a question, and the reset button clears the profile. Next to the questions, "Effect on the selection" shows how many threats are recommended, optional or not relevant by the profile. A note states for how many threats the chosen user groups increase the possible severity.

**Why users and affected persons are asked together.** Users operate the system. Affected persons do not use it themselves, but their rights or data are involved, for example applicants whose documents a screening system reads. Both groups influence which threats matter and how severe the consequences can be.

**The deployment phase is context, not a filter.** It describes the current stage of use and goes into exports and reports, but it does not change the recommendation. The phase of a threat in the catalogue is something else: it describes where a threat arises.

## Threat catalogue and recommendation

**What the catalogue is.** By default, the threat catalogue shipped with the application applies. Each threat has a description, the impact, an example, measures and references to frameworks and sources such as OWASP, NIST, MITRE ATLAS, BSI and the EU AI Act. The catalogue also covers threats specific to agents. The "Threat catalog" area in System info names the active catalogue with its date and the number of custom threats.

<img src="media/riskfant-view-threats-en.webp" alt="Threats view: the selection by system profile with recommended and optional threats, the work queue, the filters, the list with inherent and residual risk and the work area of the first threat" width="920">

**How threats are organised.** Three attributes structure the catalogue, and all three are available as filters.

| Attribute | Meaning | Values |
|---|---|---|
| Phase | Where the threat arises | Supply chain, development, production |
| Risk type | Whether the weakness is mainly technical or organisational | Technical, organisational |
| Risk group | Subject area, independent of the phase | For example supply chain and provenance, prompt attacks, privacy and data leakage, agentic and autonomous AI |

**How the recommendation works.** The answers of the system profile sort every threat into one of three levels.

| Level | Meaning |
|---|---|
| Recommended | Typical for your profile. Assess these first. |
| Optional | Possible, but not typical for the selected architecture. |
| Not relevant | Usually not relevant for the selected architecture. The threat stays in the list and can be assessed like any other. |

The architecture decides which threats are possible at all. With several architectures, the stronger level applies per threat. Purpose, user groups and role can raise a threat to recommended even when the architecture rates it differently. In the "Description" tab, each threat states the reason for its recommendation from your profile.

**Why nothing is hidden.** A recommendation is a priority, not a decision. All threats stay in the assessment, in the counts and in the exports, and you decide on each one. Without a system profile, the list shows all threats without a recommendation.

## Assessing threats

<img src="media/riskfant-threat-assessment-en.webp" alt="Animated: a measure is adopted and implemented, then the residual risk of a threat is rated lower" width="920">

**What it is for.** In the "Threats" view you decide for each threat in the catalogue whether it is relevant to your system, and you rate the relevant ones. The result is a documented position on every threat, not only on the ones that seemed obvious.

**What you see.** The list is on the left, the work area of the selected threat on the right. The top shows what share has been decided. Each threat has one of four states: "Not decided yet", "Not relevant", "Relevant, rating open" or "Relevant, fully rated".

### Working with the list

- **Threat selection by system profile.** The area above the list shows how many threats are recommended, optional or not relevant. "Show" limits the list to "Recommended" or "Recommended and optional". This only changes the view.
- **Work queue.** One row states per phase how many threats are decided.
- **Search and filters.** You filter by phase, type, status, risk group, inherent risk, residual risk, source, framework and measures. You sort by number, name, residual risk, inherent risk or "Open first".
- **Joint decision.** Mark several threats with the checkboxes or "Select all" and decide them in one step, for example all threats of one risk group as not relevant with the same rationale. The protection need can also be set for a selection.
- **Risk levels and catalogue.** "Risk levels" shows the levels of the active risk model, "Catalog" the catalogue in use and custom threats.

### The five tabs of a threat

| Tab | Content |
|---|---|
| Decision | An assessment note separates the threat from related threats. Below it you answer "Is this threat relevant to the system?" with Yes or No. With No, you record why the threat does not apply. |
| Assessment | Protection need plus likelihood to occur and exploitability, separately for the inherent risk and the residual risk, with the position in the matrix and an optional risk rationale. |
| Measures | Recommended measures from the catalogue and measures of your own. |
| Description | Description, impact and an example, plus risk type, risk group, phase, the reason for the recommendation and relations to other threats. |
| References | Mapping to frameworks and sources, each with source and review status. |

Rating and measures are unlocked only after the answer "Yes". A threat marked as not relevant skips the rating fields, but its rationale is part of the record.

### The three factors

In the standard model, a rating consists of three factors.

| Factor | Scale | What you judge |
|---|---|---|
| Likelihood to occur | 0 (not occurred) to 4 (very high) | How likely the threat is to occur for this system. Consider exposure, the capability of threat actors, known incidents and existing conditions. |
| Exploitability | 0 (not exploitable) to 4 (very high) | How easily the threat can become effective when an attack is attempted: preconditions, skills, access, technical complexity and existing barriers. |
| Protection need | 0 (low, public) to 3 (critical, strictly confidential) | What is at stake. It applies to inherent risk and residual risk together. |

```text
risk value = likelihood to occur + exploitability + protection need
```

The risk value is mapped to a risk level: low (0 to 5), medium (6 to 8), high (9 to 10) and critical (11).

**Why two ratings.** The inherent risk is the risk without measures. The residual risk is the risk with the measures actually implemented. The difference shows what your measures achieve, and it shows a reviewer that the low value at the end has a reason. A value counts as assessed only once all factors are chosen; until then the threat has no risk value, and key figures, matrices and exports state the assessment status.

**Practical order.** Rate the inherent risk first, then the residual risk. "Adopt inherent risk as residual risk" sets both to the same values while no measure is effective yet. If the residual risk ends up above the inherent risk, the application points this out, because measures usually lower a risk.

More on the calculation, a worked example and the matrices: [the risk model](RISK-MODEL.md).

## Measures at the threat and residual risk

**What it is for.** A lower residual risk needs a reason. The "Measures" tab of a threat is where that reason is recorded.

**How it works.**

1. Open the "Measures" tab of a relevant threat.
2. Plan recommended measures from the catalogue for the threat, one by one or all at once, and add measures of your own.
3. Put a planned measure into the Measures register with "Create as measure". There it gets a status, an owner and a due date.
4. Return to the "Assessment" tab and rate the residual risk with the measures that are actually in place.

Linked measures appear at the threat with status and owner, so you see on one screen whether the lower rating rests on something that is implemented or only planned.

**What the application checks.** If the residual risk is below the inherent risk, an implemented, linked measure should carry the reduction. If the measure is in the register, its status there counts. A measure whose last check found no effect carries no reduction. If the reduction rests on planned or ineffective measures only, the application points this out. The results view counts reductions without supporting measures separately. The application does not block such a rating; it makes it visible.

> [!TIP]
> Rate the residual risk with implemented measures only. A planned measure is an intention; the register shows when it becomes effective.

## Results: key figures and risk matrices

**What it is for.** The "Results" view sums up the assessment across all relevant threats. It does not change any value; it shows where decisions are needed.

<img src="media/riskfant-view-results-en.webp" alt="Results view: the decision notice, the key figures for relevant threats by residual risk level and the matrices for inherent and residual risk" width="920">

**What you see.**

- **Decision notice.** If residual risks are high or critical, a notice at the top states how many of them still need a decision and leads to "Decision & release".
- **Key figures.** The number of relevant threats, the distribution across the risk levels for inherent risk and residual risk, the mean before and after, and reductions without supporting measures. Key figures and matrices appear with the first rating; while ratings are missing, a note says how many and leads to them.
- **Risk matrices.** One matrix each for inherent risk and residual risk.
- **List.** All relevant threats, assessed ones first, sorted by residual risk, with the change and the status in the register. "Open" leads to the threat.
- **Export.** The exports of the AI Risk Check are available at the end of the view.

**How to read a matrix.** Rows are the likelihood to occur, columns the exploitability. The large number in a cell is the number of threats there, with their risk value or its range below. The colour shows the highest risk level in the cell, including protection need. The protection need is part of the risk value but not an axis of the matrix, so the colour of a cell depends on the threats that sit in it. Clicking a cell limits the list to its threats.

**What the result is.** A picture of the whole system that management can read in a minute, and a short list of residual risks that need an explicit decision by those responsible.

## Threat chains

<img src="media/riskfant-threat-chains-en.webp" alt="Animated: the chain of a selected threat with the threats that enable it and the threats it enables; a click on a card moves another threat to the center, then the table of starting points for further measures appears" width="920">

**What it is for.** Some threats enable others. A poisoned knowledge base, for example, can carry hidden instructions into an AI system. The "Threat chains" view shows the links that the threat catalogue names between the relevant threats of the assessment. It does not change any value.

**What you see.**

- **Chain.** The selected threat in the middle, the threats that enable it on the left and the threats it enables on the right, each with its residual risk, the strength of the link and the reason.
- **Strength.** A link is strong, medium or weak. This is a judgement of the threat catalogue. Weak links are drawn as dashed lines and do not count for starting points and threats enabled indirectly.
- **Measures and indirect links.** The existing measures of the selected threat and the threats it enables indirectly, that is via one or more other threats, each with its path.
- **Starting points for further measures.** A table that ranks threats that enable others, first by residual risk level, then by the number of threats enabled directly, then of those enabled indirectly.

**What the result is.** The points where one further measure can counter several threats, to be checked in each case. The chain is available as SVG or PNG for presentations, and the reports of the AI Risk Check contain the links and starting points as a chapter.

## Comparison against a baseline

<img src="media/riskfant-comparison-en.webp" alt="Animated: the comparison lists the threats whose residual risk improved since the baseline" width="920">

**What it is for.** An assessment is not finished once. Systems change, measures are implemented, new threats are added. The "Comparison" view sets the current state against a comparison baseline and shows what changed, so that a re-assessment does not have to be read line by line.

**Setting a baseline.** There is exactly one baseline, saved in the assessment. You have three ways to set it:

1. **Save a version.** When you save a version, its state is captured as the comparison baseline. You can clear the option in the dialog, and the dialog says when this replaces an existing baseline.
2. **Capture the current state** as the baseline in the "Comparison" view.
3. **Load a file.** An earlier project file or a full export serves as the baseline. The file must use the same risk model.

**What you see.** Tiles count deteriorated, improved, unchanged, new and removed threats, status changes and threats whose rating changed while the residual risk stayed the same. The tabs above the table filter accordingly. For each threat, the table shows whether the residual risk has improved, deteriorated or stayed unchanged. Buttons at the top of the view replace the baseline or remove it.

**What the result is.** A comparison report as a PDF in German or English, with contents you can select, or as an Excel workbook.

**Limits.** Without a baseline, the navigation shows "No baseline loaded". "No comparison value" appears for threats that are not rated in one of the two states. Older states are loaded from a file, because only one baseline is kept in the assessment.

## EU AI Act Check

<img src="media/riskfant-eu-ai-act-en.webp" alt="Animated: the question tree is answered and the provisional classification develops with every answer" width="920">

**What it is for.** The EU AI Act attaches obligations to the classification of a system and to the role of the organisation. The check leads you to both in a traceable way: every answer names the article it rests on, and the path you took is part of the report. Below the title you find the legal status on which questions and obligations are based.

### Classification

You answer a question tree in the phases "AI system check", "Entity type", "High-Risk", "Scope" and "Obligations and exceptions". Only the questions that apply after your previous answers are asked.

| What is checked | Basis |
|---|---|
| Role, for example provider, deployer, importer or distributor | Entity type |
| Prohibited practices | Art. 5 |
| High-risk AI system | Art. 6 in conjunction with Annex I or Annex III |
| Transparency obligations | Art. 50 |
| Whether the system is out of scope | Scope |

- **Help per question.** "Legal context & definitions" explains the terms.
- **Unsure?** "Not sure, flag it" records an open question so you can keep working.
- **Live result.** After each answer, the right side shows the provisional classification, the order of the risk classes, the roles and the obligation groups so far. You see what an answer does before you move on.
- **Open answers.** If an answer leaves something open because it is not yet determined, unclear or not evidenced, the result stays provisional. The check, the portfolio and the reports point this out, and "Clarify open answers" leads to the first open answer.
- **Changing answers.** Click an answer under "Path so far" or a phase at the top. Your other answers are kept and taken over again as far as the questions still apply.
- **Changed rules.** If the same answers lead to another result in a newer version, the check names the obligation groups that are added or removed and any change of the class. You confirm this once with "Confirm changed result"; answers and ticks are kept.

### Result & obligations

- **Result.** Risk class, roles and how far the requirements applicable now are met.
- **Work list.** The obligations are grouped by obligation group with article references. You check off requirements, add evidence and keep track of deadlines. Filters separate open and done requirements as well as those applicable now, applicable later, voluntary and superseded.
- **Preparation.** Obligations that do not apply yet under the timeline of the regulation are shown as preparation.
- **Legacy systems.** If a first unit of the high-risk system was placed on the market or put into service before the date of application and no significant design change is recorded, the obligations concerned name the transition rule of Art. 111(2) instead of a date.
- **Compliance tracker.** The column on the right shows progress per requirement area and leads to the Measures register.

> [!NOTE]
> The label "limited risk" is not a separate statutory risk class. What counts is the specific classification and the obligations that follow from it. If a system falls under a prohibited practice, obligations do not replace the prohibition.

**Limits.** The classification follows fixed rules from your answers. Have it reviewed by legal experts before you rely on it. After importing an older state, the application requires you to review and reconfirm the classification. Details on the legal content: [REGULATION.md](REGULATION.md).

## GDPR Check

**What it is for.** AI systems often process personal data, and the GDPR applies in addition to the EU AI Act. The check assesses the processing under Regulation (EU) 2016/679 and includes a screening of whether a data protection impact assessment (DPIA) may be required. The evaluation follows fixed rules; each question names its article.

<img src="media/riskfant-view-gdpr-assessment-en.webp" alt="Assessment view of the GDPR Check: the ten sections with progress, one question with its article reference and the live verdict on the DPIA obligation" width="920">

### Assessment

The questions are organised in ten sections: scope of application, role determination, data categories and sensitivity, legal bases, data subject rights, technical and organizational measures, processing and transfers, DPIA obligation and threshold assessment, notification obligations, and accountability and documentation. The column on the left shows progress per section.

- **Answers.** For each question you choose Yes, No or "Not applicable". "Explanation" explains the question, "What if?" shows the effect of a different answer, and the comment records your rationale.
- **Filters.** Above the list you limit the view to open questions, questions with an effect or questions with a comment.
- **Live verdict.** The column on the right shows progress, the DPIA obligation and the open points in the tabs "Verdict", "Checkpoints", "Evidence" and "Overlap".
- **Plausibility notes.** If answers in different sections contradict each other, a note at the section links to the questions. The same applies if an answer does not fit the system profile. The notes also appear in the report. They change neither an answer nor the result.
- **More.** The menu creates a backup point, shows existing backups, confirms the completion again or starts a new GDPR assessment.

### Result & report

- **DPIA obligation.** The field at the top states whether a DPIA may be required, with the reasoning and the review status of the must-list under Art. 35(4).
- **Completion.** This is where you complete the assessment. If legal sources change later, the view points this out and asks you to review the completion and confirm it again where appropriate. The same applies if a newer version draws another traffic light level from the same answers; the note then names both levels.
- **Expandable sections.** DPIA reasoning with the WP 248 criteria and the traffic light, progress per section, data protection checkpoints with recommendations, records of processing activities under Art. 30 and the state of obligations by role.

**Limits.** Progress is based on the answered visible questions and is not evidence of legal compliance. Open questions are not included in the result, with one exception: while the DPIA obligation depends on one of them, the result is "Review open" and the traffic light shows "Not evaluated". A completion with open questions is marked accordingly. The DPIA screening follows Art. 35 GDPR and the WP 248 criteria endorsed by the European Data Protection Board; the numerical weighting is a product heuristic. The GDPR Check does not replace a formal DPIA by the controller. Details: [REGULATION.md](REGULATION.md).

## Measures register

<img src="media/riskfant-measures-register-en.webp" alt="Animated: a measure is set to implemented, a check of its effectiveness is recorded, and the key figures of the register follow" width="920">

**What it is for.** An assessment produces work: measures against threats, obligations to fulfil, open data protection points. The "Measures register" under "Management" lists all measures of the assessment in one place, whether they come from the AI Risk Check, the EU AI Act Check or the GDPR Check or were created in the register. One list means one owner, one due date and one status per measure, even when it serves several modules.

**Creating measures.**

- "Create measure" records a measure of your own.
- "From open checkpoints" proposes measures for open points of the modules.
- Catalogue measures are planned at the threat and put into the register with "Create as measure".

**Status.** A measure is planned, in progress, implemented, verified effective, deferred, rejected or risk accepted. The tiles at the top count open, implemented and overdue measures. Measures are not deleted; "Rejected" keeps the decision traceable.

**Details per measure.** Description, responsible person, due date, priority, origin, system and a unique number. "Edit" opens the measure, and the history records changes. Measures can be linked to threats, obligations and checkpoints of the modules.

**Evidence of effectiveness.** For every implemented measure, the register holds who checked it, when and how, with which result, where the evidence is kept and how long it is valid. An effective result sets the measure to "Verified effective", an ineffective one opens it again and points to the residual risks that rely on it. If you select a file, riskfant stores its name and SHA-256 checksum, so that you can check later whether it is unchanged. The file itself stays with you.

<img src="media/riskfant-view-evidence-en.webp" alt="Form for the evidence of a measure: result of the check, type of check, validity, who checked it, date and location of the evidence, with the list of measures on the left" width="920">

**Finding measures.** Filters for status, origin, system and evidence, a search and "Overdue". The order "Largest reduction first" shows which checks matter most. Overdue measures are highlighted.

**What the result is.** A work list for the people who implement, and a CSV export for the tools they use. The export follows the filters you have set and states the latest evidence for each measure. The preset status "Active" leaves out measures that are verified effective, rejected or accepted as a risk; "All" exports the whole register. Column headers, status and dates are written in the interface language, like every other CSV export.

> [!TIP]
> The reports of a module show the measures that are linked to a threat, an obligation or a checkpoint of that module. Measures without any link appear in the reports of the AI Risk Check (PDF, Word, Excel, CSV) in a section of their own.

## Decision and release

<img src="media/riskfant-decision-release-en.webp" alt="Animated: a high residual risk is accepted by name, with a reason and an end date; the release tab lists the conditions, the system is released with a condition, and the release note appears" width="920">

**What it is for.** A high or critical residual risk needs a decision by a person who is responsible for it. "Decision & release" under "Management" records these decisions and the release of the system.

**Deciding on residual risks.** Each open residual risk is shown with the basis of the decision: risk values, measures with the state of their evidence, enabled threats and the justification of the rating. There are three options: accept the risk, plan a further measure or restrict the use. Every decision names a person and a date, twelve months ahead at most. It ends with that date, when the risk value or the risk model changes, or when the chosen further measure is given up. One decision can be recorded for several residual risks at once, and earlier decisions stay in the history.

**Releasing the system.** The "Release" tab lists the conditions and leads to each open one. Once all of them are met, the system can be released.

- **Always required:** the required details of System info, a decision and rating for every threat, a decision on every high and critical residual risk, a completed EU AI Act Check and a completed GDPR Check. A residual risk that rests on an ineffective measure and a running review block the release.
- **Release with conditions while they are open:** implemented measures for lowered residual risks, evidence of their effectiveness, obligations of the EU AI Act that already apply, open evidence or an open DPIA review in the GDPR Check, and gaps of high priority it names.

Refusing is always possible, and the only choice for a system classified as a prohibited practice. New effective evidence leaves a release valid. If the system profile, a rating, a decision or a legal check changes, or a check turns out weaker, the notice names the areas that changed and the release is due for renewal.

**What the result is.** A release note as HTML or text that states who decided what, when and on which basis. It is not a signature. Decisions, evidence, release and reviews are part of the project file. They are also in the state of the evidence package. As soon as any of this is recorded, the PDF, Word and Excel reports of the AI Risk Check contain chapters on it. The reports of the EU AI Act Check and the GDPR Check state the status of the release.

## Review after changes

<img src="media/riskfant-review-en.webp" alt="Animated: a new data source is reported, the affected points appear with a reason each, the review starts and the first points are ticked off" width="920">

**What it is for.** An assessment is valid for the system as it was assessed. Under "Review" you report what has changed: model, tool, data source, architecture, user group, purpose, incident or threat catalogue. If only the date of the next review has come, you start the regular review.

**How you work with it.** Based on fixed rules, riskfant names the ratings, justifications, evidence and legal points that need another look, with a reason for each point. You take out what is not affected, check every other point at its place and complete the review. Risk values never change on their own. No release is possible while a review is running, and affected evidence is due for renewal. A further change, for example an incident, can be reported while a review is running; its points are added. A review that was not needed is discarded with a reason.

**What the result is.** A checked state after the change, the history of earlier reviews and the dates the release depends on.

## Exports and reports

<img src="media/riskfant-exports-en.webp" alt="Animated: the exports view with its cards, filtered to one check, then the selection of contents for a PDF report, where three chapters are taken out" width="920">

**What it is for.** Different readers need different documents. Under "Exports & reports", the formats are organised by audience: reports for management and business units; review, audit and evidence; handover to other tools; backup and continued work; import and backup points.

**How it works.** On the left you search the formats and limit the view to one module. Each card states what the file contains and tells you when nothing has been recorded in the module yet. The current state is saved before every export.

| Area | Export | Format | Use |
|---|---|---|---|
| **AI Risk Check** | PDF report | PDF | Risk assessment with matrices, assessed threats and measures; where available decisions, evidence, threat chains, release and reviews |
| | Comparison report | PDF, XLSX | Changes against the comparison baseline |
| | Excel workbook | XLSX | All threats with assessment, measures and framework references; where available decisions, evidence, threat chains, release and reviews on sheets of their own |
| | CSV export | CSV | Risk assessment per threat, the register of measures and the decisions on residual risks |
| | Risk matrix as an image | SVG, PNG | Both matrices side by side, for example for slides |
| | Threat chain as an image | SVG, PNG | Chain of the threat chosen last with residual risk, strength and reason |
| **EU AI Act Check** | PDF report | PDF | Classification report with risk class, decision path and obligations |
| | Excel workbook | XLSX | Classification, obligations and state per requirement |
| | Status file | JSON | Re-importable state with answers, decision path and completed obligation items |
| | Decision path as an image | SVG, PNG | Every answered step with question and answer |
| **GDPR Check** | PDF report | PDF | GDPR screening with DPIA assessment and linked measures |
| | Excel workbook | XLSX | All questions with answer, article and comment, DPIA result, recommendations, details for the record of processing activities and obligations by role |
| | CSV export | CSV | Questionnaire, recommendations, DPIA verdict and obligations by role |
| | Status file | JSON | Re-importable state of the GDPR assessment |
| **Across modules** | Release note | HTML, TXT | Decision on the use of the system with the decisions on high and critical residual risks |
| | Word report | DOCX | Editable version of the reports; contents, output and report language can be chosen |
| | Evidence package | ZIP | Reports of the checks that were used, machine-readable state, checksum list and provenance details |
| | Annex IV report | JSON, OSCAL | State of the technical documentation under Annex IV, in OSCAL format or as a deployer dossier under Art. 26 |
| | Field-mapped export | CSV, JSON | Assessment of the EU AI Act Check in a target format you define |
| | Measures register | CSV | Measures according to the filters in the register, with the latest evidence |
| | Full export | JSON | Complete, re-importable state of all modules with the entire measures register, including comments, history and ticket references |
| | Project file | JSON | Backup outside the browser and moving to another device |

**Contents of the reports.** A report reflects what the assessment contains. What you have not used, for example decisions, evidence or the release, is not mentioned. Ratings that are still open are named where a result would otherwise be misunderstood.

- **Complete report.** The download buttons always create the report with everything available.
- **Selection.** "Select contents" shows the chapters that exist in this assessment, and you take out what should not be in the report. The button is on the PDF reports including the comparison report, on the Excel workbooks of the three checks and on the evidence package. The Word report always starts with this selection. For PDF and Word you also choose the language here.
- **Always included.** Cover, table of contents and document information. After a selection, the row "Chapters included" in the document information states what the report contains.
- **No selection.** Project file, full export and full backup are always complete.

The [user manual](../manual/USER-MANUAL.md#exporte) lists the chapters of each check.

**Notes on individual exports.**

- **Word report.** You choose the contents for each check you have used, the report language and, with several checks, whether one combined document or one document per module is created. The document has a cover page, numbered chapters and a table of contents that can be updated. It suits cases where a reviewer expects comments directly in the document.
- **Evidence package.** The ZIP archive contains the PDF report and the Excel report of every check you have used, and a checksum list for every file. All reports in it are based on the same frozen state. With "Select contents" you take out reports or single chapters. The machine-readable state always contains the entire assessment, including what the reports leave out; keep this in mind before you pass the package on. "Verify evidence package" checks an existing package against its list: every file must be listed and unchanged, and additional, duplicate or unsafe file names are refused. The result shows the package hash. An unsigned package proves its origin only if you compare this hash with a value you received separately. Earlier versions of the application verify only packages with all six reports.
- **Annex IV report.** The report lists the items of Annex IV with their state and gaps. Gaps are marked, never filled in. The report does not replace the technical documentation of the provider.
- **Field-mapped export.** A profile defines target columns, data types and field mapping. You create profiles in the editor, with a preview of the first rows, and exchange them as JSON files. No vendor-specific templates are shipped.
- **Status files and backup points.** Status files of the EU AI Act Check and the GDPR Check are read back in under "Import and backup points". Backup points of the GDPR Check are stored in the assessment, are created automatically before a reset and before every import, and do not replace a downloaded backup. The project file, full export, package, working file and full backup contain them; reports and status files do not.

**Limits.** Exports contain your input, including system description, responsible persons, assessments and decisions. Pass them on to authorized people only. A PDF alone cannot be imported again; keep a project file for that.

## Saving, versions, project files and import

**What it is for.** riskfant saves every change automatically in the browser, and the header shows the storage status. This state is tied to the browser profile and the device. It is neither a portable file nor a named version. For everything you want to keep or pass on, you create a file. The functions are in the "Project" menu.

| What you want | Function | What happens |
|---|---|---|
| Record a milestone | "Save version …" (Ctrl+S) | Creates a named version with a change note, raises the version number, captures the state as the comparison baseline and downloads a backup file of this version. |
| See earlier milestones | "Version history" | Lists all saved versions with date and change note, newest first, and marks the comparison baseline. The state of an older version is loaded from its backup file. |
| Back up one assessment or move it to another device | "Export project file" | Creates the project file of the open assessment in the format `.ai-risk-project.json`. |
| Read a project file | "Import project file …" | After a check and a preview, the file replaces the open assessment or is added as a new one. |
| Hand over to someone else | "Export assessment package …" | A package with a selectable scope, openly readable or encrypted. |
| Save continuously into a file | "Storage status & full backup …" | Links a working file that the application updates shortly after every change. |
| Back up everything | "Storage status & full backup …" or "Back up & restore …" | One file with all assessments stored in this browser, several files above about 50 MB. |
| Bring a full export back | "Import full export (JSON) …" | Files from a newer major version are rejected; the application asks before replacing anything. |
| See and delete stored data | "Data inventory & deletion" | Shows the data of this application in this browser and deletes it after confirmation. |

**Project file.** It contains your input and stable references; the application restores catalogue texts on import. It contains an imported catalogue of your own and the assigned portfolio profile with its risk model in full. The measures register travels with it, including status, owners and links.

**Versions.** A named version captures a state together with a change note. Together with exports and documented rationales, versions form the traceable record of your decisions. Save a version when a stage of work is complete, for example after an approval.

**Working file.** With a linked file, the application writes the complete state into this file shortly after every change, including the comments and history of the measures. You can create an open working file or a new encrypted file. This requires a browser that allows editing local files.

**One working file on several devices.** Before riskfant writes to the file, it compares the state in the file with the state it last matched. If the file was continued on another device and nothing was changed here, riskfant takes over the newer state. If both were changed, it writes nothing until you decide: "Open the state of the file" creates an assessment of its own from that state and keeps yours, "Overwrite file" replaces the state in the file. riskfant does not merge two states, so do not edit the same file on two devices at the same time. Versions before 1.1.0 overwrite the file without this comparison; use 1.1.0 or later on all devices.

**Assessment package.** The default is the complete assessment; for targeted handovers you deselect individual modules, and whatever a module needs comes along automatically. Comments, history and ticket references of the measures are included unless you clear "Include comments, history and ticket references"; the import then says that they are missing. The open JSON package is directly readable. The encrypted file protects the content; a separate key file is created with it, and without that key file the content cannot be opened. The name of the assessment, the scope and the time of the export stay readable in the file.

**Restore.** In the "Back up & restore" dialog you choose a full backup, emergency backup, project file, assessment package or encrypted file. The check does not change any data. After the preview you confirm, and the state is created as a new assessment; existing assessments are kept.

**Limits.**

- A triggered download does not confirm that the file has been kept. Check your download folder.
- Input in a form under "Management" counts only once you record or save it. If some is still open, the browser asks before the page is closed or reloaded.
- The full backup does not include settings, file links and key files. Keep key files separately.
- If the data exceeds about 50 MB, the full backup consists of several files. Keep all of them; each contains some of the assessments and can be restored on its own. An assessment that cannot be restored from the backup is named.
- An assessment package and a working file have at most 32 MB, so that they can be read back. A larger assessment is refused before anything is written; back it up with the full backup.
- Deletion cannot be undone. Downloaded files and working files on your drive are kept; you delete those yourself.
- The two online copies and a downloaded file do not share their storage, because the browser separates data by the origin of the application. A project file carries a state across.

## Portfolio

**What it is for.** Most organisations assess more than one system. The "Portfolio" under "Management" manages several assessments side by side. Each assessment is stored on its own; when you open another one, you see exactly its state.

<img src="media/riskfant-view-portfolio-en.webp" alt="Portfolio: two assessments side by side with the state of each check, the highest residual risk, the measures and, for one of them, the release with its next review" width="920">

**What you see.** For each assessment the table shows the version, the state of the AI Risk Check with the highest residual risk, the classification under the EU AI Act, the state of the GDPR Check, the measures, the date of the last change and the state of the release with the next review. Quick filters show assessments with high risks, with a required DPIA, with overdue measures or with a review that is due. An assessment whose stored data is damaged is marked "not readable"; it does not keep the others from opening.

**What you can do.**

- **Import.** "Import assessment package …", "Open working file …" and "Project file as new assessment …".
- **Menu per row.** Open, rename, duplicate, export project file, export assessment package, save working file as, and delete.
- **Backup & storage.** Opens backup, restore and storage status.

The portfolio also marks assessments that are based on an older catalogue version.

## Customization: your own risk model, measures and notes

**What it is for.** Organisations often have their own risk method and their own standard measures. With "Customization" in the portfolio you adapt riskfant to them. A portfolio profile contains additional measures, assessment notes and a risk model.

**How it works.**

1. **Create a profile.** A guided dialog takes you through five steps: master data, risk model, notes, measures, and check and save. No knowledge of JSON is needed.
2. **Or import a profile.** A profile file is checked entirely locally for structure, size, texts in both languages, measures and permitted risk models.
3. **Assign the profile.** You choose the assessment, compare the current and the future state and confirm.

**What to know.** The assignment copies the active profile version as a fixed state into exactly one assessment. There is no live link; later changes to the profile take effect only after a new assignment. This keeps an existing assessment stable when the profile evolves.

**Where measures and notes appear.** The measures of the profile appear with the threats they are assigned to, below the recommended measures of the catalogue, and are taken over in the same way, one by one or all at once. They carry the origin "Portfolio profile" in the assessment, the Excel file and the CSV file. The notes appear below the general help of the factor while you rate. Measures from a profile do not change a risk value on their own; you still rate the residual risk yourself.

**Changing or removing a profile.** The measures and notes of the previous profile are no longer offered. Measures you have already taken over stay in the assessment and in the measures register with their text, status, owner and due date, as measures of your own.

**Other risk models.** Through a profile, an assessment can use a different approved risk model, for example with the factors likelihood and impact. Each threat shows which factors apply when you assess it. Changing the model after the assessment has begun is prevented, so that values stay comparable. Without a profile, the standard model applies.

**Limits.** The import check assesses technical usability, not whether the profile is suitable for your organisation.

## Your own catalogue and custom threats

**What it is for.** The shipped catalogue covers general AI threats. Your system may have threats that are specific to your domain, or your organisation may maintain a catalogue of its own. The "Threat catalog" area in System info extends or replaces the shipped catalogue.

| Function | What it does |
|---|---|
| Manage custom threats | Adds project-specific threats. A custom threat is marked "Custom" and is assessed like a catalogue threat. |
| Import catalog | Loads your own structured catalogue, with your own names, descriptions and measures in one or two languages. It is stored permanently in the assessment. |
| Export current catalog | Exports the catalogue in use with all texts in German and English, as a template for your own catalogue and as a record of the version in use. |

**Limits.** Custom threats have no verified references and no recommendation from the system profile; they always stay visible in the list. Structure and sources of the catalogue: [CATALOGUE.md](CATALOGUE.md).

## AI proposals

**What it is for.** The first pass through a threat catalogue takes time, and much of the evidence sits in the code of the system or in its documents. An AI tool that knows your repository or your documents can draft assessment proposals and store them in a file ending in `.riskfant-proposals.json`. riskfant then puts every proposal in front of a person. The application itself does not call any AI model and does not transfer any data.

**How it works.**

1. Choose "Open AI proposals" in the "Project" menu. Choose the proposal file, drop it into the dialog or paste its content as text; all three ways run the same check. The application checks the size, the format, the checksum and every identifier against its catalogue and shows the content of the file: system, tool, creation date, catalogue and the number of proposals.
2. Decide where the proposals go: "Create as a new assessment", "Add to the open assessment" or "Replace the open assessment". Before a replacement, the open assessment is saved as a project file. Before adding, the dialog states how many proposals are new, how many replace an open proposal and how many concern an existing assessment. Existing assessments stay valid, the new proposal stands next to them until you adopt or discard it, and adding can be undone.
3. If the file proposes a system profile, confirm it first with "Adopt profile" or "Edit profile". Until then no proposal can be adopted or discarded.
4. For each threat, read the proposal with its justification, the proposed values, the mitigations and the evidence. Evidence shows its kind: repository location, document, statement of a person or assumption. Assumptions are marked, and a proposal that rests on assumptions only carries a notice.
5. Decide with "Adopt", "Adopt and edit" or "Discard".
6. Use "Adopt several" for uniform decisions: select proposals, with a preselection by kind and confidence, read the justifications in a review and confirm explicitly. Proposals that would replace an existing assessment are listed apart and need a second confirmation. The whole action can be undone.

**What you see.** A banner in the threat list shows the number of open proposals and leads to the next open one. The system overview names open proposals as well. A decided threat keeps its origin visible: adopted unchanged, adopted and changed, or discarded. Proposals adopted together are marked as such and can be filtered in the list. A discarded proposal can be shown again.

**What the result is.** Only what you adopt counts as assessed. While a proposal is open, the threat stays unassessed. If you already decided a threat by hand, the application asks before the proposal replaces your values.

**Limits.**

- Proposals fit the standard risk model only.
- A different catalogue version in the file leads to a notice to check the proposals with particular care. Adding to the open assessment requires the same catalogue version; if the system id or the system profile differs, the application asks for an explicit confirmation.
- A file with texts that contain characters that are not visible, for example control characters, zero-width characters or characters that turn the reading direction, is rejected. Combined emojis contain such characters too.
- A file whose checksum does not match is rejected. The checksum detects damage and later changes; it does not prove who wrote the file.
- An incomplete proposal can be adopted, but the assessment stays open until you add the missing values.

How a proposal file is created: [AUTOMATION.md](AUTOMATION.md). In the application, the dialog "Set up and use the MCP server" in the "Project" menu explains the steps, with setup entries and a sample task to copy. It also opens in the dialog "Open AI proposals" under "How is this file created?".

## Languages, appearance and accessibility

- **Two languages.** The interface switches between German and English in the header. Your input stays unchanged. Reports can be created in German or English regardless of the interface language, so a German-speaking team can hand an English report to an auditor.
- **Light and dark.** The colour scheme switches in the header.
- **Keyboard.** The threat list, the rating scales, the search and the change between views have keyboard shortcuts, see the table below. A "Skip to content" link leads past header and navigation.
- **Reduced motion.** If the operating system asks for reduced motion, the interface switches its transitions and animations off.
- **Screen size.** Use a current browser on a desktop or laptop computer.

## Search, help and keyboard shortcuts

**Search and jump.** The search in the header finds threats, questions, obligations, measures and areas and jumps straight to them. An area is also found by what you want to do there, for example "incident" or "PDF".

**Help & guide.** The question mark in the header opens the built-in help. It contains getting started, workflow, saving and exporting, frequent questions, a glossary and the keyboard shortcuts, and it can be searched.

**Keyboard shortcuts.** The shortcuts work everywhere as long as no input field is active. On a Mac, Cmd replaces Ctrl.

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

## Data protection and responsible use

- **Local processing.** The entire application runs in your browser, with no server, login or telemetry. None of your input leaves your device.
- **Storage location.** The working state lives in the storage of your browser profile, separated by browser profile and by the origin of the application. Anyone with access to this browser profile can view the data.
- **Responsibility.** For personal data you enter yourself, your organization as the deploying entity is the controller, not the publisher of this software.
- **Expert review.** Results follow fixed rules from your details. Have classifications, the DPIA screening and risk values reviewed by the responsible experts before you base decisions on them.
- **Record rationales.** Document why a threat is not relevant, what an assessment is based on and which measure lowers a residual risk.
- **Decide on residual risks.** High and critical residual risks require an explicit decision by those responsible: further measures or a documented risk acceptance.

How the application is built and secured: [ARCHITECTURE.md](ARCHITECTURE.md).

## Developer tools

<img src="media/riskfant-cli-en.webp" alt="Animated terminal: the version of riskfant, then riskfant recommend and riskfant assess with the result of a system description" width="920">

The folder [`open-core/`](../open-core/README.md) brings the same catalogue and the same scoring to the place where the system is built.

- **`riskfant assess`** checks a `riskfant.yaml` next to your code and fails the build when a residual risk reaches your threshold. It writes reports as JSON, Markdown and SARIF.
- **The GitHub Action** in this repository runs that check in your workflow.
- **`riskfant mcp`** is a read-only MCP server. An assistant can search the catalogue, recommend threats for a system profile, read the mitigations of several threats in one call, check a system description and prepare a proposal file.
- **The catalogue as data** is versioned JSON with a JSON Schema, stable identifiers and licence and provenance on every entry.

Details: [AUTOMATION.md](AUTOMATION.md).

## Related

- [Getting started](GETTING-STARTED.md): a guided first assessment
- [The risk model](RISK-MODEL.md): factors, levels, matrices and a worked example
- [EU AI Act and GDPR](REGULATION.md): what the two legal checks cover and where their limits are
- [The threat catalogue](CATALOGUE.md): structure, sources and your own catalogue
- [Automation](AUTOMATION.md): command line, GitHub Action and MCP server
- [Architecture and security](ARCHITECTURE.md)
- [Frequent questions](FAQ.md)
- [Glossary](GLOSSARY.md)
- [User manual](../manual/USER-MANUAL.md)
