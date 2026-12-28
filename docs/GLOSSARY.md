# riskfant: glossary

[Back to the overview](../README.md) | [Functions in detail](FEATURES.md) | [Getting started](GETTING-STARTED.md) | [Risk model](RISK-MODEL.md) | [User manual](../manual/USER-MANUAL.md)

This glossary defines the terms used in riskfant 1.1.0 and in these documents, in the sense in which the application uses them. Terms from the EU AI Act and the GDPR are summarised for orientation; the legal texts are authoritative, and riskfant does not give legal advice. Each entry links to the document that explains the term in context. The application has a glossary of its own under "Help & guide".

## Contents

[A](#a) | [B](#b) | [C](#c) | [D](#d) | [E](#e) | [F](#f) | [G](#g) | [H](#h) | [I](#i) | [K](#k) | [L](#l) | [M](#m) | [N](#n) | [O](#o) | [P](#p) | [R](#r) | [S](#s) | [T](#t) | [V](#v) | [W](#w)

## A

**AI literacy.** Obligation of providers and deployers under Art. 4 of the EU AI Act, as amended by Regulation (EU) 2026/1744, to take measures that support the development of AI literacy of the people dealing with the operation and use of AI systems on their behalf. No specific level of literacy of an individual has to be guaranteed. See [REGULATION.md](REGULATION.md).

**AI proposals.** Assessment proposals that an AI tool drafts outside the application, one per threat, with a justification and evidence: a repository location, a document, a statement of a person or an assumption. In the application you adopt, edit or discard each proposal; only what you adopt counts as assessed. The application itself calls no AI model. See [FEATURES.md](FEATURES.md#ai-proposals) and [AUTOMATION.md](AUTOMATION.md).

**AI Risk Check.** The module that assesses the AI-specific threats of the catalogue, each with inherent risk and residual risk. Its views are "Threats", "Results", "Threat chains" and "Comparison". See [FEATURES.md](FEATURES.md#assessing-threats).

**Annex I and Annex III (EU AI Act).** Annexes for the classification as a high-risk AI system. Annex I refers to regulated product areas and Union harmonisation legislation; Annex III lists sensitive areas such as biometrics, education, employment and critical infrastructure. See [REGULATION.md](REGULATION.md).

**Annex IV report.** Export that lists the items of the technical documentation under Annex IV of the EU AI Act with their state and gaps, in OSCAL format or as a deployer dossier under Art. 26. Gaps are marked, never filled in. It does not replace the technical documentation of the provider. See [FEATURES.md](FEATURES.md#exports-and-reports).

**Assessment.** The evaluation of exactly one AI system in riskfant, with its system profile, the state of the three modules, its measures and its versions. Also the name of two things inside an assessment: the "Assessment" tab of a threat, where the risk is rated, and the "Assessment" view of the GDPR Check. See [FEATURES.md](FEATURES.md#assessments-and-the-workflow).

**Assessment note.** Text in the "Decision" tab of a threat that separates the threat from related threats. Notes from a portfolio profile are separate: they appear below the general help of a factor while you rate. See [FEATURES.md](FEATURES.md#assessing-threats).

**Assessment package.** Transferable file of one assessment for a handover, with a selectable scope of modules and with or without the comments, history and ticket references of the measures, openly readable or encrypted with a separate key file. See [FEATURES.md](FEATURES.md#saving-versions-project-files-and-import).

**Audit trail.** Traceable record of decisions, versions, findings and approvals. In riskfant it is created mainly through saved versions, decisions, release notes, exports and documented rationales. See [FEATURES.md](FEATURES.md#saving-versions-project-files-and-import).

## B

**Backup point.** State of the GDPR Check that is kept in the browser. Backup points are created automatically before a reset and before every import, and by hand in the "More" menu. They do not replace a downloaded backup. See [FEATURES.md](FEATURES.md#gdpr-check).

**Baseline.** See *Comparison baseline*.

## C

**Catalogue.** See *Threat catalogue*.

**Certifications.** Optional details in System info: ISO/IEC 27001, ISO/IEC 42001, ISO/IEC 27701:2025 and ISA/IEC 62443. A selected entry appears in the reports of all three modules. See [FEATURES.md](FEATURES.md#system-info-and-system-profile).

**Checkpoint.** A point that a module marks as open or in need of action, for example a data protection checkpoint with a recommendation in the GDPR Check. Measures can be linked to checkpoints, and "From open checkpoints" in the measures register proposes measures for them. See [FEATURES.md](FEATURES.md#measures-register).

**Classification (EU AI Act).** Result of the guided question tree of the EU AI Act Check: risk class, roles and obligation groups. It is provisional while questions are open or an answer leaves something undetermined, and it follows fixed rules from your answers. See [FEATURES.md](FEATURES.md#eu-ai-act-check) and [REGULATION.md](REGULATION.md).

**Comparison baseline.** Earlier state of an assessment that the "Comparison" view sets against the current state. Its source is a saved version, the captured current state, an earlier project file or a full export. There is exactly one baseline per assessment. See [FEATURES.md](FEATURES.md#comparison-against-a-baseline).

**Compliance tracker.** Column in "Result & obligations" of the EU AI Act Check that shows progress per requirement area and leads to the measures register. Progress is not evidence of legal compliance. See [FEATURES.md](FEATURES.md#eu-ai-act-check).

**Condition of a release.** Requirement of the "Release" tab. Some are always required, others allow a release with conditions while they are open. See [FEATURES.md](FEATURES.md#decision-and-release).

**Control.** Organizational or technical safeguard through which a measure is implemented, reviewed and evidenced on a lasting basis.

**Controller and processor (GDPR).** The controller determines the purposes and means of the processing of personal data. The processor processes personal data on behalf of the controller. See [REGULATION.md](REGULATION.md).

**Custom threat.** Project-specific threat that you add to an assessment. It is marked "Custom" and is assessed like a catalogue threat. See [FEATURES.md](FEATURES.md#your-own-catalogue-and-custom-threats) and [CATALOGUE.md](CATALOGUE.md).

**Customization.** Function in the portfolio that adapts riskfant to the requirements of an organisation through portfolio profiles. See *Portfolio profile*.

## D

**Data protection impact assessment (DPIA).** Assessment of the impact of processing operations on the protection of personal data under Art. 35 GDPR. The GDPR Check supports the screening of whether a DPIA may be required; it does not replace a formal DPIA by the controller. See [REGULATION.md](REGULATION.md).

**Decision on a residual risk.** Named, time-limited decision on a high or critical residual risk: accept the risk, plan a further measure or restrict the use. See [FEATURES.md](FEATURES.md#decision-and-release).

**Decision path.** The sequence of answered questions that led to a classification in the EU AI Act Check, shown under "Path so far". It is part of the PDF report and can be exported as an image. See [FEATURES.md](FEATURES.md#eu-ai-act-check).

**Deployer (EU AI Act).** Whoever uses an AI system under its authority, except for purely personal use outside an occupational activity (Art. 3(4)). A deployer is not the same as a provider. See [REGULATION.md](REGULATION.md).

**Deployment phase.** Fifth question of the system profile: the current stage of use of the system, with the options "Planning", "Development", "Pilot" and "Production". It goes into exports and reports but does not filter threats. Not to be confused with the *phase* of a threat. See [FEATURES.md](FEATURES.md#system-info-and-system-profile).

**Difference.** Change to a threat between the comparison baseline and the current state, for example a reduced or increased risk, a status change or a newly added threat. See [FEATURES.md](FEATURES.md#comparison-against-a-baseline).

**Distributor (EU AI Act).** Whoever makes an AI system available on the Union market without being provider or importer. One of the role options in the system profile and in the classification. See [REGULATION.md](REGULATION.md).

**DPIA screening.** The part of the GDPR Check that states whether a DPIA may be required, with its reasoning. It follows Art. 35 GDPR and the WP 248 criteria; the numerical weighting is a product heuristic. Possible results include "Required (Art. 35(3))", "Mandatory (must-list)", "Presumed required", "Recommended", "Review open" and "No mandatory trigger". See [FEATURES.md](FEATURES.md#gdpr-check).

## E

**EU AI Act.** Regulation (EU) 2024/1689. The EU AI Act Check states the legal status its questions and obligations are based on. See [REGULATION.md](REGULATION.md).

**EU AI Act Check.** The module that classifies a system under the EU AI Act with a guided question tree and derives the obligations with article references. Its views are "Classification" and "Result & obligations". See [FEATURES.md](FEATURES.md#eu-ai-act-check).

**Evidence of effectiveness.** Recorded check of an implemented measure: who checked it, when and how, with which result, where the evidence is kept and how long it is valid. See [FEATURES.md](FEATURES.md#measures-register).

**Evidence package.** Verifiable ZIP archive with the reports of the checks that were used, the machine-readable state of the assessment, a checksum list for every file and provenance details. "Verify evidence package" checks an existing package against its list. See [FEATURES.md](FEATURES.md#exports-and-reports).

**Exploitability.** Risk factor of the standard model on a scale from 0 (not exploitable) to 4 (very high). It describes how easily a threat can become effective when an attack is attempted. It is set separately for the inherent risk and the residual risk. See [RISK-MODEL.md](RISK-MODEL.md).

## F

**Field-mapped export.** Export of the EU AI Act Check assessment into a target format you define, as a CSV or JSON file. A mapping profile defines target columns, data types and field mapping. See [FEATURES.md](FEATURES.md#exports-and-reports).

**Finding.** Specific result in the assessment, such as a relevant threat, a critical residual risk or an open measure.

**Full backup.** One file with all assessments stored in this browser, or several files if the data exceeds about 50 MB. Settings, file links and key files are not included. See [FEATURES.md](FEATURES.md#saving-versions-project-files-and-import).

**Full export.** Complete, machine-readable JSON export of one assessment with all modules and the entire measures register, which "Import full export (JSON) …" brings back into the application. See [FEATURES.md](FEATURES.md#exports-and-reports).

## G

**GDPR.** General Data Protection Regulation, Regulation (EU) 2016/679, on the protection of natural persons with regard to the processing of personal data. See [REGULATION.md](REGULATION.md).

**GDPR Check.** The module that assesses the processing of personal data in ten sections, including the DPIA screening. Its views are "Assessment" and "Result & report". See [FEATURES.md](FEATURES.md#gdpr-check).

**General-purpose AI model.** Type of model for whose providers the EU AI Act contains specific obligations. "General-purpose AI model provider" is one of the role options in the system profile. See [REGULATION.md](REGULATION.md).

**Governance, risk and compliance (GRC).** Umbrella term for the processes and tools of corporate governance, risk management and compliance. System info has an optional field for a reference in the GRC tool.

## H

**High-risk AI system.** AI system under Art. 6 in conjunction with Annex I or Annex III of the EU AI Act. High-risk AI systems are subject to particularly strict requirements. One of the risk classes of the classification. See [REGULATION.md](REGULATION.md).

## I

**Importer (EU AI Act).** Whoever is established in the Union and places on the market an AI system that bears the name of a provider from a third country. One of the role options in the system profile and in the classification. See [REGULATION.md](REGULATION.md).

**Inherent risk.** Risk of a threat without measures. It is rated first and is the reference for every reduction. See [RISK-MODEL.md](RISK-MODEL.md).

## K

**Key file.** Separate file that is created together with an encrypted assessment package or an encrypted working file. Without the key file the encrypted file cannot be opened. Key files are not part of the full backup. See [FEATURES.md](FEATURES.md#saving-versions-project-files-and-import).

## L

**Legal status.** The state of the law on which the questions and obligations of a legal check are based. The EU AI Act Check and the GDPR Check state it; after changes in the law and after importing older states, the application requires a new review. See [REGULATION.md](REGULATION.md).

**Likelihood to occur.** Risk factor of the standard model on a scale from 0 (not occurred) to 4 (very high). It describes how likely the threat is to occur for the system. It is set separately for the inherent risk and the residual risk. See [RISK-MODEL.md](RISK-MODEL.md).

**Limited risk.** Label for systems with transparency duties under Art. 50 of the EU AI Act, shown in the application as "Limited risk / transparency duties". It is not a separate statutory risk class; what counts is the specific classification and the obligations that follow from it. See [REGULATION.md](REGULATION.md).

**Live verdict.** Column in the "Assessment" view of the GDPR Check that shows progress, the DPIA obligation and the open points while you answer, in the tabs "Verdict", "Checkpoints", "Evidence" and "Overlap". See [FEATURES.md](FEATURES.md#gdpr-check).

## M

**Measure (mitigation).** Safeguard that reduces a risk. A measure can be technical, organizational, procedural or contractual. In riskfant a measure comes from the catalogue, from a portfolio profile or from you, and has a status, a responsible person and a due date. See [FEATURES.md](FEATURES.md#measures-at-the-threat-and-residual-risk).

**Measures register.** List of all measures of an assessment in one place, with status, owners, due dates and links to threats, obligations and checkpoints. See [FEATURES.md](FEATURES.md#measures-register).

**Minimal risk.** Result of the classification under the EU AI Act when none of the other results applies. See [REGULATION.md](REGULATION.md).

**Mitigation.** See *Measure*.

**MITRE ATLAS.** Catalogue of adversarial tactics against machine learning systems maintained by MITRE. One of the bases of the threat catalogue. See [CATALOGUE.md](CATALOGUE.md).

**Module.** One of the three checks of riskfant: the AI Risk Check, the EU AI Act Check and the GDPR Check. All modules build on the shared system profile. See [FEATURES.md](FEATURES.md#the-idea-in-one-minute).

**Must-list.** List under Art. 35(4) GDPR of processing operations for which a DPIA is required. The "Result & report" view of the GDPR Check shows the review status of the must-list. See [REGULATION.md](REGULATION.md).

## N

**NIST AI RMF.** Voluntary US framework for managing AI risks (NIST AI Risk Management Framework). One of the bases for mapping the threats to frameworks. See [CATALOGUE.md](CATALOGUE.md).

## O

**Obligation and obligation group.** An obligation is a requirement that follows from the classification under the EU AI Act, with an article reference. Obligations are grouped by obligation group and form the work list in "Result & obligations". See [FEATURES.md](FEATURES.md#eu-ai-act-check).

**Out of scope.** Result of the classification when the system does not fall within the scope of the EU AI Act (Art. 2). No obligation groups follow from it. See [REGULATION.md](REGULATION.md).

**OWASP Top 10 for LLM applications and for agentic applications.** OWASP lists of key vulnerabilities in applications built on large language models and in agentic AI applications. Basis for most of the mappings in the threat catalogue. See [CATALOGUE.md](CATALOGUE.md).

## P

**Phase (of a threat).** Where a threat arises: in the supply chain, in development or in production. It applies regardless of the *deployment phase* in the system profile. See [CATALOGUE.md](CATALOGUE.md).

**Plausibility note.** Note that points out contradictory details, for example answers in different sections of the GDPR Check or a residual risk rating that no measure supports. It changes neither an answer nor a result. See [FEATURES.md](FEATURES.md#gdpr-check) and [RISK-MODEL.md](RISK-MODEL.md).

**Portfolio.** View that manages several assessments side by side. Each assessment is stored on its own. See [FEATURES.md](FEATURES.md#portfolio).

**Portfolio profile.** Set of additional measures, assessment notes and a risk model with which an organisation adapts riskfant. Assigning a profile copies its active version as a fixed state into exactly one assessment; there is no live link. See [FEATURES.md](FEATURES.md#customization-your-own-risk-model-measures-and-notes).

**Preparation.** Mark for obligations that do not apply yet under the timeline of the EU AI Act but that you can already prepare for. See [FEATURES.md](FEATURES.md#eu-ai-act-check).

**Product manufacturer.** Whoever places a product with an AI safety component on the market under its own name. One of the role options in the system profile. See [REGULATION.md](REGULATION.md).

**Progress (GDPR Check).** Share of the answered visible questions. The figure is not evidence of legal compliance. See [FEATURES.md](FEATURES.md#gdpr-check).

**Prohibited practices (Art. 5 EU AI Act).** AI practices that Art. 5 prohibits. If a system falls under them, obligations do not replace the prohibition. Shown in the classification as "Prohibited AI practice". See [REGULATION.md](REGULATION.md).

**Project file.** File in the format `.ai-risk-project.json` for your own backup and for moving to another device. It contains your input and stable references; the application restores catalogue texts on import. See [FEATURES.md](FEATURES.md#saving-versions-project-files-and-import).

**Proposal file.** File ending in `.riskfant-proposals.json` that contains AI proposals. It carries a checksum that detects damage and later changes. See *AI proposals* and [AUTOMATION.md](AUTOMATION.md).

**Protection need.** Risk factor of the standard model on a scale from 0 (low, public) to 3 (critical, strictly confidential). It describes what is at stake and applies to the inherent risk and the residual risk together. See [RISK-MODEL.md](RISK-MODEL.md).

**Provider (EU AI Act).** Whoever develops an AI system or a general-purpose AI model, or has it developed, and places it on the market or puts it into service under its own name or trademark (Art. 3(3)). See [REGULATION.md](REGULATION.md).

## R

**Recommendation.** Priority that the system profile assigns to each threat: "Recommended", "Optional" or "Not relevant". It only sets priorities; all threats stay in the assessment, in the counts and in the exports. See [FEATURES.md](FEATURES.md#threat-catalogue-and-recommendation).

**Records of processing activities.** Records under Art. 30 GDPR. "Result & report" of the GDPR Check has an expandable section for them. See [REGULATION.md](REGULATION.md).

**Release and release note.** The release is the decision on the use of the system: released, released with conditions or not released. The release note records it with person, date and basis; it is not a signature. See [FEATURES.md](FEATURES.md#decision-and-release).

**Relevance.** Your decision in the "Decision" tab on whether a threat applies to the system. Rating and measures are unlocked only after "Yes"; with "No" you record why the threat does not apply. See [FEATURES.md](FEATURES.md#assessing-threats).

**Residual risk.** Remaining risk of a threat with the measures actually implemented. Planned measures count only once they are implemented. If it is below the inherent risk, an implemented, linked measure should carry the reduction. If it rests on planned measures only, the application points this out. See [RISK-MODEL.md](RISK-MODEL.md).

**Review.** Targeted check after a change to the system or on the planned date. See [FEATURES.md](FEATURES.md#review-after-changes).

**Risk acceptance.** Documented decision by those responsible to bear a residual risk without further measures. "Risk accepted" is also one of the statuses of a measure. High and critical residual risks require either further measures or a documented risk acceptance. See [FEATURES.md](FEATURES.md#results-key-figures-and-risk-matrices).

**Risk class (EU AI Act).** Result of the classification, shown for example as "Prohibited AI practice", "High-risk AI system", "Limited risk / transparency duties" or "Minimal risk". The live result shows the order in which the classes take precedence. See [FEATURES.md](FEATURES.md#eu-ai-act-check) and [REGULATION.md](REGULATION.md).

**Risk factors.** Variables from which the active risk model derives the risk value. In the standard model these are protection need, likelihood to occur and exploitability; other models use other factors, such as likelihood and impact. See [RISK-MODEL.md](RISK-MODEL.md).

**Risk group.** Subject group of the threat catalogue, for example supply chain and provenance, prompt attacks or agentic and autonomous AI, independent of the phases. Used to filter and work on related threats together. See [CATALOGUE.md](CATALOGUE.md).

**Risk level.** Place of a risk value on the scale low, medium, high and critical. In the standard model: low 0 to 5, medium 6 to 8, high 9 to 10, critical 11. See [RISK-MODEL.md](RISK-MODEL.md).

**Risk matrix.** Diagram in the "Results" view with likelihood to occur in the rows and exploitability in the columns, one for the inherent risk and one for the residual risk. The colour of a cell shows the highest risk level in it, including protection need. See [RISK-MODEL.md](RISK-MODEL.md).

**Risk model.** The rule by which risk factors are combined into a risk value and mapped to risk levels. The standard model adds likelihood to occur, exploitability and protection need. Through a portfolio profile, an assessment can use a different approved model; changing the model after the assessment has begun is prevented. See [RISK-MODEL.md](RISK-MODEL.md).

**Risk type.** Attribute of a threat that states whether its weakness is mainly technical or organisational. See [CATALOGUE.md](CATALOGUE.md).

**Risk value.** The value that the active risk model calculates from the risk factors. In the standard model: likelihood to occur plus exploitability plus protection need, from 0 to 11. See [RISK-MODEL.md](RISK-MODEL.md).

## S

**Status (measure).** State of a measure in the register: planned, in progress, implemented, verified effective, deferred, rejected or risk accepted. See [FEATURES.md](FEATURES.md#measures-register).

**Status (threat).** State of a threat in the list: "Not decided yet", "Not relevant", "Relevant, rating open" or "Relevant, fully rated". See [FEATURES.md](FEATURES.md#assessing-threats).

**Status file.** Re-importable JSON state of the EU AI Act Check or the GDPR Check. See [FEATURES.md](FEATURES.md#exports-and-reports).

**Storage in the browser.** The working state is stored automatically in the storage of your browser profile, separated by browser profile and by the origin of the application. It does not replace a backup file outside the browser. See [ARCHITECTURE.md](ARCHITECTURE.md).

**System info.** View with name, ownership, certifications, the threat catalogue and the system profile. Shared basis of all modules. See [FEATURES.md](FEATURES.md#system-info-and-system-profile).

**System overview.** View that shows the state of all modules at a glance and names the next step. See [FEATURES.md](FEATURES.md#interface-and-navigation).

**System profile.** Five questions about a system: architecture, purpose and function, users and affected persons, role of the organisation and deployment phase. The answers determine which threats are recommended. Also the name of the navigation group with "System overview" and "System info". See [FEATURES.md](FEATURES.md#system-info-and-system-profile).

## T

**Threat.** Possible attack scenario or risk event that is assessed in the assessment. Each threat in the catalogue has a description, an impact, an example, measures and references. See [CATALOGUE.md](CATALOGUE.md).

**Threat chain.** Links between relevant threats in which one enables the next, as named by the catalogue. The strength of a link (strong, medium or weak) is a judgement of the catalogue. A threat enables another one indirectly if the link runs via one or more other threats. See [FEATURES.md](FEATURES.md#threat-chains).

**Threat catalogue.** The collection of threats that the AI Risk Check works through. By default, the catalogue shipped with the application applies; you can extend it with custom threats or import your own. It is also available as versioned JSON in `open-core/`. See [CATALOGUE.md](CATALOGUE.md).

**Transition rule (Art. 111(2) EU AI Act).** Rule for high-risk AI systems of which a first unit was placed on the market or put into service before the date of application: the obligations concerned apply only after a significant design change. The EU AI Act Check names this rule instead of a date. See [REGULATION.md](REGULATION.md).

**Transparency obligations (Art. 50 EU AI Act).** Obligations that the question tree of the EU AI Act Check checks alongside prohibited practices and high-risk AI systems. See [REGULATION.md](REGULATION.md).

## V

**Version.** Named state of an assessment with a change note, created with "Save version …". Saving a version raises the version number, captures the state as the comparison baseline and downloads a backup file. The version of an assessment (for example v2.0) and the version of the application (1.1.0) refer to different things. See [FEATURES.md](FEATURES.md#saving-versions-project-files-and-import).

## W

**Working file.** File on your drive that is linked to an assessment. With a linked file, the application writes the complete state into it shortly after every change, including the comments and history of the measures. It can be openly readable or encrypted and requires a browser that allows editing local files. If the file was continued on another device, riskfant takes over the newer state or asks which one to keep. See [FEATURES.md](FEATURES.md#saving-versions-project-files-and-import).

**WP 248.** Guidelines of the former Article 29 Working Party on data protection impact assessments, endorsed by the European Data Protection Board. The DPIA screening of the GDPR Check follows their criteria. See [REGULATION.md](REGULATION.md).

## Related

- [Functions in detail](FEATURES.md)
- [Getting started](GETTING-STARTED.md)
- [The risk model](RISK-MODEL.md)
- [EU AI Act and GDPR](REGULATION.md)
- [The threat catalogue](CATALOGUE.md)
- [Automation](AUTOMATION.md)
- [Architecture and security](ARCHITECTURE.md)
- [Frequent questions](FAQ.md)
- [User manual](../manual/USER-MANUAL.md)
