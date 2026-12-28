# riskfant: EU AI Act Check and GDPR Check

[Back to the overview](../README.md) | [Functions in detail](FEATURES.md) | [The risk model](RISK-MODEL.md) | [Frequent questions](FAQ.md)

riskfant contains two modules that deal with regulation: the EU AI Act Check, a guided question tree that leads to a classification, to your roles and to a work list of obligations, and the GDPR Check, a questionnaire in ten sections with a screening for a data protection impact assessment (DPIA). This page describes both as they are implemented in version 1.1.0: which questions are asked in which order, which results exist and how they come about. All legal references on this page are quoted from the application; nothing is added from other sources.

> [!IMPORTANT]
> Both modules are decision support for your own assessment. They are not legal advice, they do not make a binding regulatory classification, and they are not a conformity assessment. Answered questions, checked requirements and planned measures are not evidence of legal compliance. Have classifications and the DPIA screening reviewed by qualified people before you base decisions on them.

## Contents

1. [What both modules have in common](#what-both-modules-have-in-common)
2. [EU AI Act Check: overview](#eu-ai-act-check-overview)
3. [The question tree](#the-question-tree)
4. [Results of the classification](#results-of-the-classification)
5. [Roles](#roles)
6. [Obligation groups](#obligation-groups)
7. [Timeline and legal status](#timeline-and-legal-status)
8. [GDPR Check: overview](#gdpr-check-overview)
9. [The ten sections](#the-ten-sections)
10. [How the DPIA verdict comes about](#how-the-dpia-verdict-comes-about)
11. [Results of the GDPR Check](#results-of-the-gdpr-check)
12. [Where the two regulations overlap](#where-the-two-regulations-overlap)
13. [Reading results responsibly](#reading-results-responsibly)
14. [Related](#related)

## What both modules have in common

- **Fixed rules.** Every result follows from your answers by rules that are part of the source code. The application does not call an AI model, and no data leaves your browser.
- **Article references.** Each question and each obligation names the provision it rests on.
- **Stated legal status.** Each module shows the legal status on which its questions and obligations are based. After changes in the law and after importing an older state, the application asks for a new review before you rely on the result.
- **One system.** Both modules use the system description from System info. It is read-only inside the modules.
- **Measures and exports.** Open points can become measures in the measures register, and each module has its own reports. See [FEATURES.md](FEATURES.md).

## EU AI Act Check: overview

The EU AI Act Check works on Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744. It has two views.

| View | Content | Result |
|---|---|---|
| Classification | The guided question tree. Only the questions that apply after your previous answers are asked. | Risk class, roles and obligation groups |
| Result & obligations | The obligations that follow from the classification, as a work list with article references, evidence and deadlines | State of the requirements |

<img src="media/riskfant-eu-ai-act-en.webp" alt="Animated: the question tree of the EU AI Act Check is answered question by question, the provisional classification changes, and the result page lists the obligation groups" width="920">

While you answer, a panel next to the question shows the provisional classification, the order of the risk classes, the roles collected so far, the obligation groups so far and the path of your answers. The classification stays marked as provisional until the question tree is complete, because open questions can still change it.

## The question tree

The tree has five phases. The names are those of the interface.

| Phase | What it establishes |
|---|---|
| AI system check | Whether the assessed object is an AI system under Art. 3(1) |
| Entity type | The role of your organization and further facts about the organization |
| High-Risk | Whether the system is a high-risk AI system under Art. 6 in conjunction with Annex I or Annex III |
| Scope | Whether the regulation applies territorially (Art. 2) |
| Obligations and exceptions | General-purpose AI models, exclusions, prohibited practices under Art. 5, transparency obligations under Art. 50 and the fundamental rights impact assessment under Art. 27 |

```mermaid
flowchart TD
  A0[AI system under Art. 3 1?] -->|no| OUT[Out of scope]
  A0 -->|yes or unclear| E1[Entity type]
  E1 -->|authorized representative| E1A[Mandate for a system or a model?]
  E1A --> AR[Authorized representative obligations]
  E1 --> E4[Organization and regulatory facts]
  E4 -->|product manufacturer| E3[Product integrates an AI system?]
  E4 -->|other roles| E2[Modifications under Art. 25?]
  E3 -->|no criterion met, no additional role| OUT
  E3 -->|no criterion met, additional role| E2
  E3 --> HRP[Annex I product route]
  E2 -->|modification| E2A[Who modifies?]
  E2A --> HR
  E2 --> HR[Annex I, Sections B and A]
  HR --> HR4[Annex III areas]
  HRP --> HR4
  HR4 -->|area selected| HR5[Art. 6 3 exception?]
  HR4 --> S1[Territorial scope]
  HR5 --> S1
  S1 -->|none| OUT
  S1 -->|general-purpose AI model| R1[Systemic risk?]
  S1 --> R2[Exclusions under Art. 2]
  R1 --> R2
  R2 -->|military, third-country law enforcement, research| EXC[Excluded]
  R2 --> R2A[Special-category data for bias detection]
  R2A --> R3[Prohibited practices under Art. 5]
  R3 -->|practice selected| PRO[Prohibited AI practice]
  R3 --> R4[Functions with transparency obligations, Art. 50]
  R4 --> R5[Trigger for a FRIA, Art. 27]
  R5 --> RES[Classification by precedence]
  R4 --> RES
```

The diagram shows the main path. The table lists every question with the identifier used in the source and in the exported decision path.

| ID | Question, shortened | Provisions named by the tool | Where the answer leads |
|---|---|---|---|
| A0 | Is the assessed object an AI system? Answers: yes, unclear, no | Art. 3(1) | "No" ends the tree as out of scope. "Unclear" continues conservatively and records a note. |
| E1 | What kind of entity is your organization? Provider, deployer, distributor, importer, product manufacturer, authorized representative | | Authorized representative leads to E1A. |
| E1A | Authorized representatives only: is the provider of an AI system or of a general-purpose AI model represented? | Art. 3(5), Art. 22, Art. 54 | AI system: obligation group under Art. 22. Model: E1B. Not yet determined: both groups are shown. |
| E1B | Does the open-source exception apply to the represented model? | Art. 54(6) | If it applies, no obligations under Art. 54. Otherwise the group under Art. 54, in application since 2 August 2025. |
| E4 | Facts about the organization: additional provider or deployer role, SME, small mid-cap, Cyber Resilience Act evidence, legacy type and model, significant design change, authority routes | Art. 111(2), Art. 42(3) | Adds roles and context obligations. High-risk-only facts take effect only if the final class is high risk. A legacy type and model without a significant design change brings in the transition rule, see [Timeline and legal status](#timeline-and-legal-status). |
| E2 | Modifications: other name or trademark, changed intended purpose, substantial modification | Art. 25 | A modification leads to E2A. |
| E2A | Who makes the modification: your organization, a third party, not yet determined | Art. 25(1), Art. 25(2), Art. 43(4) | Your organization: possible change of role, provider obligations follow only if the system is high risk under Annex III or Annex I, Section A. If you are already the provider, your role does not change; a substantial modification requires a new conformity assessment. Third party: that party is considered the provider; an initial provider gets the cooperation duties of Art. 25(2). |
| E3 | Product manufacturers only: is the AI system placed on the market or put into service with the product under your name or trademark? | | "None" ends the tree as out of scope unless an additional provider or deployer role is recorded; the assessment then continues for that role. |
| HR1 | Categories of Annex I, Section B | Art. 6(1), Art. 2(2) | Selection is recorded with a note on the limited scope under Art. 2(2). |
| HR2 | Categories of Annex I, Section A | Art. 6(1) | With a selection in HR1 or HR2, the product questions follow. |
| HR2R | Relationship to the regulated product: the product itself, a possible safety component, mere integration, not yet determined | | Mere integration continues with Annex III. |
| HR7 | Is preventing or mitigating health, safety or property risks an intended purpose of the AI component? | | Asked for possible safety components |
| HR8 | Would failure or malfunction endanger health and safety of persons or property? | | Twice "no" means no safety component; the tree continues with Annex III. |
| HR3 | Why is a third-party conformity assessment required under the product law? | Art. 6(1), Art. 6(1c) | Required for health or safety risks: high risk. Not required or undetermined: no high-risk conclusion from this route. |
| HR6 | Product manufacturers only: Annex I categories of a product with an AI component | | Sections A and B. Leads to HR7 or, without a category, to Annex III (HR4). |
| HR4 | Areas of Annex III, for example biometrics, critical infrastructure, education, employment, essential services, law enforcement, migration, justice | Annex III | A selection leads to HR5. |
| HR5 | Does the exception of Art. 6(3) apply? | Art. 6(3), Art. 6(4) | High risk unless an exception ground is selected together with "no significant risk", "no profiling" and a documented assessment. |
| S1 | Territorial scope facts for providers, deployers and the supply chain | Art. 2 | "None" ends the tree as out of scope. Placing a general-purpose AI model on the market leads to R1. |
| R1 | Does the model have high-impact capabilities, or has the Commission decided so? | Art. 51 | Marks a general-purpose AI model with systemic risk. |
| R2 | Exclusions: military, third-country authorities, research and development, free and open-source licences, personal use | Art. 2, Art. 2(6), Art. 2(10), Art. 2(12), Art. 53(2) | Military, third-country law enforcement and research end the tree as excluded. Open source and personal use are recorded and evaluated at the end. |
| R2A to R2D | Special categories of personal data for bias detection and correction: use, role and scope, necessity, safeguards | Art. 4a | Adds the safeguards group. The notes state when the processing permission is not established. |
| R3 | Prohibited practices, for example manipulation, exploiting vulnerabilities, social scoring, emotion recognition at work or in education, real-time remote biometric identification in public spaces | Art. 5 | A selected practice ends the tree with the class "Prohibited AI practice". |
| R3A to R3D | Generation of non-consensual intimate imagery or child sexual abuse material: material, actor and trigger, safeguards, exclusions | Art. 5(1)(ba), Art. 5(1)(bb) | Applicable since 2 December 2026. If the conditions are met, the result is "Prohibited AI practice". |
| R4 | Functions with transparency obligations: deep fakes, public-interest text, emotion recognition, biometric categorisation, direct interaction with natural persons, synthetic content | Art. 50 | Each function adds its transparency group and can add a provider or deployer role. |
| R4B to R4D | Interaction with natural persons: is it obvious, is the law-enforcement exception documented, is the obviousness evidenced? | Art. 50(1) | Unclear or undocumented answers keep the information duty. |
| R4A | Was the system placed on the market before 2 August 2026? | | Asked for synthetic content; used for the deadline of that group |
| R5 | Which trigger for a fundamental rights impact assessment applies? | Art. 27, Annex III 5(b), Annex III 5(c) | Asked for deployers of high-risk systems. A use under Annex III 5(b) or 5(c) that is named only here assigns the group as well; a note asks you to complete the answer in HR4. |

Working with the tree:

- **Help per question.** "Legal context & definitions" explains the terms, and each answer names its article.
- **"Not sure, flag it".** Flags a question for a follow-up. It is a note only and has no effect on the classification.
- **Changing answers.** Select an answer under "Path so far" or a phase at the top. Your later answers are kept, in the assessment and in its project file, and applied again as far as the tree still asks the question and still offers the answer. After a change of the primary role, answers that name the former role are preselected and apply once you confirm them.
- **Role from System info.** The entity type is preselected from the role in the system profile. You can change it.
- **Imported classification.** After importing an older state, earlier answers are preselected but apply only once you confirm them.
- **Added questions.** If a saved assessment does not answer a question the tree now asks, it is shown as incomplete at that question. Your other answers are kept and applied again after "Next".
- **Changed rules.** If a new version draws another result from the same answers, the check names the obligation groups that are added or removed and any change of the class. You confirm the changed result once. Answers and ticks stay as they are.
- **Open answers.** Answers such as "Not yet determined" or "Unclear" make the result provisional. The check, the portfolio and the reports say how many answers are open.

## Results of the classification

When the tree ends, the classification is determined in a fixed order of precedence. The first matching row wins.

<img src="media/riskfant-view-eu-ai-act-result-en.webp" alt="Result and obligations of the EU AI Act Check: the classification with roles, the obligation groups and the compliance tracker" width="920">

| Order | Result in the interface | Reference shown by the tool | When it results |
|---|---|---|---|
| 1 | Out of scope | Art. 2 EU AI Act | Not an AI system, no territorial scope fact, or a product manufacturer without a qualifying product |
| 2 | Excluded | Art. 2 EU AI Act | An exclusion applies: military, third-country law enforcement, research, personal use without a separate provider role, or free and open source without any other trigger. The obligations of a product manufacturer without a high-risk system are no such trigger |
| 3 | Authorized representative obligations | Art. 22 / Art. 54 EU AI Act | The entity type is authorized representative |
| 4 | Prohibited AI practice | Art. 5 EU AI Act | A prohibited practice was selected |
| 5 | High-risk AI system | Art. 6 EU AI Act | The Annex I route or the Annex III route established high risk |
| 6 | Limited risk / transparency duties | Art. 50 EU AI Act | At least one function with transparency obligations applies |
| 7 | Product manufacturer obligations | Recital 87 / Art. 25 EU AI Act | Product manufacturer obligations apply without a high-risk conclusion |
| 8 | General-purpose AI model, with or without systemic risk | Art. 53, with systemic risk Art. 51 / Art. 55 EU AI Act | A general-purpose AI model is placed on the market and no class of an AI system applies |
| 9 | Minimal risk | EU AI Act | None of the above |

What the results mean in the tool:

- **Out of scope and excluded** produce no obligation groups. The result page says so.
- **Prohibited AI practice** replaces all other groups by the group for prohibited practices. Only AI literacy and the obligations for a general-purpose AI model are kept beside it, because Chapter V binds the provider of the model irrespective of the AI system.
- **High-risk AI system** assigns obligation groups by role, see below. A high-risk result that rests only on Annex I, Section B gets a note that Art. 2(2) limits the applicable provisions, that the requirements come through the sectoral legislation and that Chapter III obligations do not apply directly. Art. 2(2) does not name Art. 4 and Art. 50 either; the groups for AI literacy and transparency are shown as "applicability open" and do not count as applicable now.
- **Limited risk / transparency duties** carries the transparency groups of the selected functions.
- **General-purpose AI model** is a result of its own. The risk classes describe AI systems; the obligations of a model provider follow from Art. 53 and, with systemic risk, Art. 52(1) and 55.
- **Minimal risk** can still carry groups such as AI literacy.

> [!NOTE]
> The application states it itself: the label "limited risk" is not a separate statutory risk class. What counts is the specific classification and the obligations that follow from it.

Where a class of an AI system applies as well, a general-purpose AI model and systemic risk (Art. 51) are shown next to that class. The same goes for properties such as SME or small mid-cap status and transition rules. They are not classes of their own.

## Roles

The tool distinguishes six entity types in the first role question: provider, deployer, distributor, importer, product manufacturer and authorized representative. Roles are collected cumulatively, and the result names the source of each role.

| Source of a role | How it arises |
|---|---|
| Role question | Your answer to the entity type. This is the primary role. |
| Additional role from later questions | You record an additional provider or deployer role in the organization facts, a territorial scope fact belongs to a provider or deployer, or a transparency function is a provider function or a deployer function. |
| Art. 25 change of role | You recorded a modification, and the system is classified as high risk. The modifying party then gets provider obligations; this does not apply where high risk rests only on Annex I, Section B (Art. 2(2)). While the classification is open, this is shown as provisional. |
| Product manufacturer as provider | A product manufacturer with a high-risk AI safety component of an Annex I, Section A product is treated as provider under Art. 25(3). The same applies if it places an Annex III high-risk system on the market or puts it into service under its own name (Art. 3(3), Art. 25(1)(a)). |

Personal, non-professional use is recorded for the deployer role only (Art. 2(10)). If a separate provider role exists, the provider questions continue.

## Obligation groups

"Result & obligations" lists the obligation groups with their requirements. You check off requirements, add evidence and keep track of deadlines. The compliance tracker shows progress per requirement area and leads to the measures register.

| Obligation group | Reference in the tool | Assigned when |
|---|---|---|
| Prohibited AI practice, stop use or redesign | Art. 5, Art. 99(3) | Class "Prohibited AI practice" |
| AI literacy | Art. 4 | A provider or deployer role exists, whichever question established it. Personal use by a deployer is excepted |
| Provider obligations, high-risk AI system | Art. 16 | High risk with a provider or product manufacturer role |
| Provider obligations via modification | Art. 25 | High risk with a modification by your organization that is not already the provider, not where it rests only on Annex I, Section B |
| Cooperation of the initial provider after modification by a third party | Art. 25(2) | Provider whose system a third party modifies: high risk, or a changed intended purpose |
| Deployer obligations, high-risk AI system | Art. 26 | High risk with a deployer role, not for personal use |
| Importer obligations, high-risk AI system | Art. 23 | High risk with the importer role |
| Distributor obligations, high-risk AI system | Art. 24 | High risk with the distributor role |
| Product manufacturer obligations | Recital 87, Art. 25 | Product manufacturer without a high-risk conclusion from the product route |
| Authorized representative obligations: AI systems | Art. 22 | Authorized representative of the provider of an AI system |
| Authorized representative obligations: general-purpose AI models | Art. 54 | Authorized representative of the provider of a model, unless the open-source exception applies |
| Fundamental rights impact assessment (FRIA) | Art. 27 | Deployer of a high-risk system under Annex III with a trigger under Art. 27 |
| Annex III exception: registration and documentation | Art. 6(4), Art. 49(2) | Provider relying on the exception of Art. 6(3). The start date is shown as open: Art. 113 does not settle whether the registration obligation has applied since 2 August 2026 or applies only from 2 December 2027. |
| Annex III exception: due diligence | Art. 6(3), Art. 6(4) | Deployer of a system for which the exception is claimed. Voluntary, no statutory deadline, not counted as a later obligation |
| Annex I, Section B: limited scope review | Art. 2(2), Art. 6(1) | High risk through Annex I, Section B |
| Annex I, Section A: sectoral equivalence review | Art. 2(13) | High risk through Annex I, Section A |
| GPAI model provider obligations | Art. 53 | A general-purpose AI model is placed on the market |
| GPAI model with systemic risk, additional obligations | Art. 52(1), Art. 55 | Systemic risk under Art. 51 |
| Open-source GPAI provider obligations without systemic risk | Art. 53(2) to (4) | Open-source model without systemic risk, replaces the full provider group |
| Transparency: interaction with natural persons | Art. 50(1) | Provider function "interacting directly with natural persons" |
| Transparency: synthetic content | Art. 50(2), Art. 50(5) | Provider function "synthetic content" |
| Transparency: emotion recognition and biometric categorisation | Art. 50(3) | Deployer function |
| Transparency: deep fakes | Art. 3(60), Art. 50(4), Art. 50(5) | Deployer function |
| Transparency: AI-generated public interest text | Art. 50(4) | Deployer function |
| Special-category data for bias detection and correction, safeguards | Art. 4a | Special categories are used for bias detection, or this is undetermined |
| Review of the prohibitions on intimate imagery and child sexual abuse material | Art. 5(1)(ba), Art. 5(1)(bb), Art. 5(1a), Art. 5(1b) | The corresponding option was selected among the prohibited practices |
| SME and small mid-cap proportionality and support | Art. 11(1), Art. 62, Art. 99(6); Art. 3(14b), Art. 17(2), Art. 57(3a), Art. 99(6a) | The organization fact was selected |
| Cyber Resilience Act, presumption of conformity for Art. 15 | Art. 42(3); Regulation (EU) 2024/2847, Art. 12(1) | High risk and the fact was selected |
| Legacy high-risk system, significant design change review | Art. 111(2) | High risk and the fact was selected |
| Authority routing | Art. 70, Art. 74, Art. 75, Art. 75a to 75d, Art. 77 | An authority route was selected |

The titles in this table are shortened; the interface shows the full titles.

Two exports build on the result. The Annex IV report lists the items of the technical documentation under Annex IV with their state and gaps, in OSCAL format or as a deployer dossier under Art. 26. Gaps are marked, never filled in, and the report does not replace the technical documentation of the provider. The classification report as PDF contains the risk class, the decision path and the obligations. See "Exports and reports" in the [user manual](../manual/USER-MANUAL.md#exporte).

## Timeline and legal status

Not every obligation applies at the same time. The work list therefore assigns each requirement to a layer, and filters separate them.

| Layer in the interface | Meaning |
|---|---|
| Applicable now | Requirements that apply under the legal status the tool is based on |
| Applicable later | Requirements that do not apply yet under the timeline of the regulation. They are shown as preparation. |
| Voluntary | Requirements that are not mandatory |
| Superseded | Requirements replaced by an amendment |

The deadlines come from a calendar in the source. Each entry carries its date and its legal basis, for example:

| Topic | Date in the tool | Basis as stated in the source |
|---|---|---|
| Prohibited practices, AI literacy | 2 February 2025 | Regulation (EU) 2024/1689, Article 113, third paragraph, point (a) |
| Obligations for general-purpose AI models | 2 August 2025 | Regulation (EU) 2024/1689, Article 113, third paragraph, point (b) |
| Transparency rules, general application | 2 August 2026 | Regulation (EU) 2024/1689, Article 113, second paragraph |
| Entry into force of the amending regulation | 27 July 2026 | Regulation (EU) 2026/1744, Article 4 |
| Prohibition concerning intimate imagery and child sexual abuse material | 2 December 2026 | Regulation (EU) 2026/1744 |
| High-risk obligations for systems under Art. 6(2) and Annex III | 2 December 2027 | Article 113, third paragraph, point (c) of Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744 |
| High-risk obligations for systems under Art. 6(1) and Annex I | 2 August 2028 | Same provision |
| High-risk obligations for a system under Annex III that is also covered by Annex I | Section A: both dates, with a request for legal review. Section B only: 2 December 2027, because the obligations of Chapter III apply through Annex III alone. | Same provision; Article 2(2) of Regulation (EU) 2024/1689 |
| The same obligations for a legacy type and model without a significant design change | No date: only after a significant design change. For systems intended to be used by public authorities, 2 August 2030 is stated beside it. If the system falls under both annexes, the earlier date decides whether it is a legacy system, and the tool asks for legal review of that point. | Article 111(2) of Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744 |
| AI literacy and transparency rules for a system that is high-risk only under Annex I, Section B | No date: applicability open | Article 2(2) of Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744 |

Where the role or the high-risk route is not complete, the tool shows "Classification required" instead of a date.

The tool does not ask whether an AI system is a component of a large-scale IT system listed in Annex X. Art. 111(1) sets a date of its own for these systems, and the transition rule of Art. 111(2) does not cover them.

Below the title of the module you find "Legal status and provenance": the basis, the operative legal layer, publication and entry into force, the date on which the sources were verified, and the legal sources evaluated. The verification date is information: results, confirmations and deadlines do not depend on how long ago it was. A confirmation of a requirement asks for renewal only when the version or the content of the requirement changes. The legal layer is determined automatically and decides which answer options, conditions and deadlines apply. The same information appears in the appendix "Legal sources" of the PDF report.

## GDPR Check: overview

The GDPR Check assesses the processing of personal data under Regulation (EU) 2016/679. It has two views.

| View | Content | Result |
|---|---|---|
| Assessment | Questions in ten sections | Progress and live verdict |
| Result & report | Result of the GDPR and DPIA assessment | DPIA screening, checkpoints and completion |

For most questions you choose Yes, No or "Not applicable"; some offer a selection. "Explanation" explains the question, "What if?" shows the effect of a different answer, and the comment records your rationale. Follow-up questions appear only when an earlier answer makes them relevant. Progress is based on the answered visible questions. Open questions are not included in the result, except that the DPIA result is "Review open" while the obligation depends on one of them; a completion with open questions is marked accordingly.

## The ten sections

| Section | What is asked | Provisions named by the questions |
|---|---|---|
| Scope of application | Whether personal data are processed, territorial scope, the household exemption, the industry, public or private sector and the supervisory jurisdiction | Art. 2, Art. 3, Art. 4(1), Art. 35(4) |
| Role determination | Who determines purposes and means, processor and joint controller arrangements, processors engaged, data protection officer | Art. 4, Art. 26, Art. 28, Art. 37 to 39 |
| Data categories & sensitivity | Special categories, data on criminal convictions and offences, vulnerable data subjects, large scale, the AI view on training, input and output data | Art. 9(1), Art. 10, Art. 5(1)(c) |
| Legal bases | Legal basis of the processing, of the training phase and of the reuse of outputs, secondary use and compatibility, legitimate interests, the exception for special categories, consent, purpose | Art. 6(1), Art. 6(3), Art. 6(4), Art. 7, Art. 9(2), Art. 5(1)(b) |
| Data subject rights | Information, access, rectification, erasure, restriction, notification, portability, objection, automated individual decisions and their safeguards | Art. 13 to 22 |
| Technical and organizational measures | Privacy by design and by default, security, resilience, data minimisation and accuracy of training data, effectiveness reviews | Art. 25, Art. 32, Art. 5(1)(c) and (d) |
| Processing agreements & transfers | Data processing agreements and their minimum clauses, third-country transfers, transfer instrument, transfer assessment, supplementary measures | Art. 28, Art. 44 to 49 |
| DPIA obligation & threshold assessment | The nine WP 248 criteria, the must-list under Art. 35(4), monitoring of public areas, prior consultation, minimum contents and review of the DPIA | Art. 35, Art. 36 |
| Breach notification | Process for notifying the supervisory authority and data subjects, minimum content, internal documentation | Art. 33, Art. 34 |
| Accountability & documentation | Record of processing activities, retention and deletion periods, documented responsibilities, regular review | Art. 30, Art. 5(2), Art. 24(1) |

Three questions of the first section decide whether the regulation applies at all. If no personal data are processed, if the territorial scope is not given, or if the household exemption applies, the module reports that the GDPR is not applicable. No further question is asked then, no obligation is listed, and the assessment can be completed. Answers given before are kept and count again once the GDPR applies.

**Plausibility notes.** If answers in different sections contradict each other, for example "no special categories" next to biometric data in the must-list, a note at the section links to the questions. The same applies if an answer does not fit the system profile. The notes also appear in the report. They change neither an answer nor the result.

## How the DPIA verdict comes about

The screening follows Art. 35 GDPR and the WP 248 criteria endorsed by the European Data Protection Board. The evaluation is hierarchical: a stronger finding is never hidden by a weaker one.

```mermaid
flowchart TD
  S{GDPR applicable?} -->|no| NA[Not applicable]
  S -->|yes| H{Case of Art. 35 3 met?}
  H -->|yes| REQ[DPIA required]
  H -->|no| M{Entry of the must-list under Art. 35 4 met?}
  M -->|yes| REQ
  M -->|no| HR{High residual risk stated?}
  HR -->|yes| REQ
  HR -->|no| W{Two or more WP 248 criteria?}
  W -->|yes| PRE[DPIA presumed required]
  W -->|no| SC{Weighted score at or above the product thresholds, or special categories?}
  SC -->|yes| REC[DPIA recommended]
  SC -->|no| F{All facts of the review stated?}
  F -->|no| REVIEW
  F -->|yes| RV{Must-list fully reviewed for the competent authority?}
  RV -->|no| REVIEW[Review required]
  RV -->|yes| NEG[No DPIA indicated by the screening]
```

**Cases of Art. 35(3).** The tool checks three combinations: evaluation or scoring on which decisions with legal or similarly significant effects are based, whether the decision is automated or taken by a person (Art. 35(3)(a), WP251 rev.01 chapter VI; without an answer to that question the result is "review required"); special categories under Art. 9 or data under Art. 10 on a large scale (Art. 35(3)(b)); and systematic monitoring of publicly accessible areas on a large scale (Art. 35(3)(c); the question on public areas asks for the large scale itself). A high residual risk stated after the DPIA leads to "DPIA required" as well, because Art. 35(1) and Art. 36(1) apply without a listed case.

**Open facts.** A negative result needs an answer to every question it rests on: the data categories, vulnerable data subjects, the scale, automated decisions, the nine criteria and their follow-up questions, and the industry if a criterion is met. While one of them is missing, the result is "review required", with the number of missing answers, instead of a negative one. Stronger results, "DPIA recommended" included, are stated regardless. Beside a recommended DPIA, a recommendation of high priority asks for the missing answers, because they can still establish the obligation; the advice to carry out the DPIA or to justify not doing so, which says that no mandatory trigger was found, appears only once they are given.

**Must-list under Art. 35(4).** The built-in list is the must-list of the German Data Protection Conference, version 1.1 of 17 October 2018, with one question per entry. The questions are asked for private bodies in Germany. For public bodies and for supervisory jurisdictions outside Germany the tool does not decide: it asks for a manual review of the list of the competent authority and reports "review required" instead of a negative result. A missing answer is not treated as a negative answer.

**WP 248 criteria.** The nine criteria are asked directly. Some are also derived from answers in other sections, for example special categories, vulnerable data subjects, large scale and automated decisions. Two or more criteria lead to "DPIA presumed required". The tool treats this as a strong presumption in the sense of WP 248, not as a statutory trigger, and asks you to document the final decision under Art. 35(1).

**Weighted score.** For a single criterion the tool uses an internal weighted score.

| Criterion | Weight |
|---|---|
| C1 Evaluation or scoring | 2 |
| C2 Automated decision-making with legal or similarly significant effect | 3 |
| C3 Systematic monitoring | 2 |
| C4 Sensitive data or data of a highly personal nature | 2 |
| C5 Data processing on a large scale | 1 |
| C6 Matching or combining datasets | 1 |
| C7 Data concerning vulnerable data subjects | 2 |
| C8 Innovative use or new technological or organisational solutions | 1 |
| C9 Processing that prevents data subjects from exercising a right or using a service | 2 |

The selected industry can add to individual weights. A DPIA is recommended from a score of 3 and strongly recommended from 4.

> [!NOTE]
> The weights and thresholds are a product heuristic for prioritisation. They are not statutory values, and the reports say so. The GDPR Check does not replace a formal DPIA by the controller.

When a DPIA is indicated, further questions appear: whether a high residual risk remains after the DPIA (Art. 36), whether the DPIA has the minimum contents of Art. 35(7)(a) to (d), and whether a review process exists (Art. 35(11)).

**Recommended DPIA.** If the screening only recommends a DPIA, the recommendations ask you to carry it out or to record why you do not.

**Data protection officer.** If none is appointed, the check points out a possible duty under Art. 37(1). For private bodies in Germany it also applies Section 38(1), second sentence, of the German Federal Data Protection Act (BDSG): processing subject to a DPIA requires the appointment regardless of the number of employees. While a DPIA is only presumed, the tool asks you to review the duty. The norm calendar in the source switches this national rule in one place.

## Results of the GDPR Check

During the assessment, the column on the right shows the live verdict in four tabs: "Verdict", "Checkpoints", "Evidence" and "Overlap".

<img src="media/riskfant-view-gdpr-result-en.webp" alt="Result and report of the GDPR Check: the privacy risk, the verdict on the DPIA obligation with its reasoning and the completion notice" width="920">

| Element | Content |
|---|---|
| DPIA obligation | Whether a DPIA may be required, with the reasoning, the provision and the review status of the must-list under Art. 35(4). The verdicts are "DPIA required", "DPIA presumed required" and "DPIA recommended"; otherwise the result states that the regulation is not applicable, that a review is required, or that the screening indicates no DPIA. |
| Risk traffic light | A summary of the processing risk. A required or presumed DPIA always results in the level high, and so does a missing legal basis under Art. 6. An answer that states an unmet obligation results in at least the level medium. A missing balancing of interests under Art. 6(1)(f) results in the level high, because the legal basis is then unproven. While the DPIA review is open, an otherwise low level reads "Not evaluated", with the reason next to it; for public bodies and other jurisdictions the list of the competent authority has to be checked outside the application. |
| Checkpoints | Topics that need attention, derived from individual answers, each with a recommended action. Examples: "Special categories (Art. 9)", "Automated decision (Art. 22)", "Third-country transfer", "Art. 6(4): compatibility test missing", "Privacy by default open". |
| Progress per section | How completely each section is answered. Completion, risk level and score are three different scales. |
| Records of processing activities | The details relevant for Art. 30 |
| Obligations by role | The state of the obligations for your role. Whether the DPIA obligation applies follows the verdict. For a processor, duties that only the controller has count neither for the traffic light nor for checkpoints and recommendations; risks of the data count for every role. A processor that determines purposes and means itself is considered a controller for that processing (Art. 28(10)) and needs a separate assessment for it. |
| Completion | You complete the assessment in "Result & report". If legal sources change later, the view asks you to review the completion and to confirm it again where appropriate. If a newer version draws another traffic light level from the same answers, the note names both levels and asks you to confirm the completion. |

Checkpoints show which data protection topics need attention. They do not replace a legal evaluation. "From open checkpoints" in the measures register proposes measures for open points.

The menu "More" creates a backup point, shows existing backups, confirms the completion again or starts a new GDPR assessment. Backup points are stored in the assessment and do not replace a downloaded backup.

## Where the two regulations overlap

The "Overlap" tab shows four areas that are covered by both regulations but regulated separately. Where both apply, one shared record of evidence can support both sides.

| Area | EU AI Act | GDPR |
|---|---|---|
| Human oversight | Art. 14 | Art. 22 |
| Transparency and information | Art. 26(11) | Art. 13, Art. 14, Art. 15 |
| Traceability and record-keeping | Art. 11, Art. 12, Art. 26(6) | Art. 30 |
| Security and robustness | Art. 15(5) | Art. 32 |

Which areas concern both regulations for your system becomes clear only after the EU AI Act classification is complete. Until then the tab says that the classification is open.

## Reading results responsibly

1. **Treat the classification as a reasoned proposal.** It follows from your answers. A wrong answer about the intended purpose or the role produces a wrong class with the same confidence as a right one.
2. **Resolve "unclear" and "not yet determined".** The tool continues conservatively and records notes, but an open fact stays open until someone decides it.
3. **Read the notes on the result page.** They state conditions, for example when an exception must be documented or when a sector-specific review is required.
4. **Check the legal status.** The modules state the status they are based on. Law, guidance and timelines change; after a change, review the classification and the completion again.
5. **Keep evidence outside the tool.** riskfant stores references to evidence and your notes, not the documents themselves.
6. **Do not read progress as compliance.** A fully checked work list shows that you have worked through it. Whether the requirements are met is a professional and legal judgement.

riskfant is guidance for self-assessment. It is not legal or professional advice and does not make a binding conformity determination. The legal notices for each module are available in full in the application under "Legal information".

## Related

- [FEATURES.md](FEATURES.md): all functions of the application in detail
- [RISK-MODEL.md](RISK-MODEL.md): how threats are rated in the AI Risk Check
- [CATALOGUE.md](CATALOGUE.md): the threat catalogue and its legal applicability notes
- [GLOSSARY.md](GLOSSARY.md): terms such as deployer, provider and DPIA
- [FAQ.md](FAQ.md): frequent questions
- [User manual: EU AI Act Check](../manual/USER-MANUAL.md#eu-ki-vo) and [GDPR Check](../manual/USER-MANUAL.md#dsgvo)
