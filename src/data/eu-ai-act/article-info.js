/**
 * @file data/eu-ai-act/article-info.js
 * @module data/eu-ai-act/article-info
 *
 * Article-info catalog for the EU AI Act wizard.
 *
 * Keeping this data here gives the UI one stable source for article chips and
 * tooltips.
 */

import { CA } from './definitions.js';
import { TRANSLATIONS_DE } from './translations-de.js';

const STATIC_ARTICLE_INFO = {
  'Art. 2': {
    title: 'Art. 2 - Scope',
    text: 'The AI Act applies to providers placing AI systems on the EU market, deployers using AI systems in the EU, and certain third-country providers or deployers when the output is used in the EU. It also defines key exclusions.',
  },
  'Art. 2(1)(a)': {
    title: 'Art. 2(1)(a) - Territorial Scope',
    text: 'The Regulation applies to providers placing AI systems or GPAI models on the Union market or putting them into service in the Union, regardless of whether the provider is established inside or outside the EU.',
  },
  'Art. 2(1)(b)': {
    title: 'Art. 2(1)(b) - EU Deployers',
    text: 'The Regulation applies to deployers of AI systems that have their place of establishment or are located within the Union.',
  },
  'Art. 2(1)(c)': {
    title: 'Art. 2(1)(c) - Output Used in the EU',
    text: 'The Regulation applies to providers and deployers not established in the EU if the output produced by the AI system is used in the Union.',
  },
  'Art. 2(1)(d)': {
    title: 'Art. 2(1)(d) - Importers and Distributors',
    text: 'The Regulation applies to importers and distributors of AI systems.',
  },
  'Art. 2(1)(e)': {
    title: 'Art. 2(1)(e) - Product Manufacturers',
    text: 'The Regulation applies to product manufacturers placing on the market or putting into service an AI system together with their product and under their own name or trademark.',
  },
  'Art. 2(3)': {
    title: 'Art. 2(3) - Military and National Security Exclusion',
    text: 'The Regulation does not apply to AI systems developed or used exclusively for military, defence, national security, or intelligence purposes.',
  },
  'Art. 2(4)': {
    title: 'Art. 2(4) - Third-Country Public Authorities',
    text: 'Public authorities in third countries and international organisations are outside the scope where they use AI systems in the framework of international cooperation or agreements for law enforcement and judicial cooperation with the Union or Member States. This applies only if the third country or the international organisation provides adequate safeguards for the protection of fundamental rights and freedoms of individuals.',
  },
  'Art. 2(6)': {
    title: 'Art. 2(6) - Scientific Research and Development',
    text: 'The Regulation does not apply to AI systems or AI models, including their output, that are specifically developed and put into service for the sole purpose of scientific research and development. Art. 2(8) separately excludes research, testing and development activity before a system or model is placed on the market or put into service; testing in real-world conditions is not covered by that exclusion.',
  },
  'Art. 2(10)': {
    title: 'Art. 2(10) - Personal Use',
    text: 'Natural persons using AI systems in a purely personal, non-professional activity are outside the scope of the Regulation.',
  },
  'Art. 2(12)': {
    title: 'Art. 2(12) - Open Source',
    text: 'Free and open-source AI components are generally excluded unless they are placed on the market or put into service as high-risk systems, prohibited systems, or systems subject to transparency obligations.',
  },
  'Art. 3(1)': {
    title: 'Art. 3(1) - AI System',
    text: 'An AI system is a machine-based system designed to operate with varying levels of autonomy that may exhibit adaptiveness after deployment and infer how to generate outputs such as predictions, content, recommendations or decisions that can influence environments.',
  },
  'Art. 3(52)': {
    title: 'Art. 3(52) - Profiling',
    text: 'The AI Act uses the GDPR definition of profiling. Profiling of natural persons prevents reliance on the Article 6(3) Annex III non-high-risk exception.',
  },
  'Art. 3(60)': {
    title: 'Art. 3(60) - Deep Fake',
    text: 'A deep fake is AI-generated or manipulated image, audio or video content resembling existing persons, objects, places, entities or events and falsely appearing authentic or truthful.',
  },
  'Art. 5': {
    title: 'Art. 5 - Prohibited AI Practices',
    text: 'Article 5 lists AI practices that are prohibited, including harmful manipulation, exploitation of vulnerabilities, certain social scoring, selected biometric practices, and specific uses of real-time remote biometric identification.',
  },
  'Art. 5(1)(a)': {
    title: 'Art. 5(1)(a) - Subliminal or Manipulative Techniques',
    text: 'Prohibits AI systems that deploy subliminal, purposefully manipulative or deceptive techniques with the objective, or the effect, of materially distorting behaviour in a manner that causes, or is reasonably likely to cause, significant harm. An intention to cause harm is not required.',
  },
  'Art. 5(1)(b)': {
    title: 'Art. 5(1)(b) - Exploitation of Vulnerabilities',
    text: 'Prohibits AI systems that exploit vulnerabilities due to age, disability or a specific social or economic situation with the objective, or the effect, of materially distorting behaviour in a manner that causes, or is reasonably likely to cause, significant harm. An intention to cause harm is not required.',
  },
  'Art. 5(1)(c)': {
    title: 'Art. 5(1)(c) - Social Scoring',
    text: 'Prohibits social scoring of natural persons where detrimental or unfavourable treatment is unjustified, disproportionate, or occurs in unrelated social contexts; the prohibition is not limited to public authorities.',
  },
  'Art. 5(1)(d)': {
    title: 'Art. 5(1)(d) - Predictive Policing',
    text: 'Prohibits risk assessments of natural persons to predict criminal offences when based solely on profiling or personality traits and characteristics.',
  },
  'Art. 5(1)(e)': {
    title: 'Art. 5(1)(e) - Facial Recognition Scraping',
    text: 'Prohibits AI systems that create or expand facial recognition databases through untargeted scraping of facial images from the internet or CCTV footage.',
  },
  'Art. 5(1)(f)': {
    title: 'Art. 5(1)(f) - Emotion Recognition',
    text: 'Prohibits emotion-recognition systems in workplaces and educational institutions, except where the use is intended for medical or safety reasons.',
  },
  'Art. 5(1)(g)': {
    title: 'Art. 5(1)(g) - Sensitive Biometric Categorisation',
    text: 'Prohibits biometric categorisation systems used to deduce or infer sensitive characteristics such as race, political opinions, trade union membership, religious or philosophical beliefs, sex life, or sexual orientation.',
  },
  'Art. 5(1)(h)': {
    title: 'Art. 5(1)(h) - Real-Time Remote Biometric Identification',
    text: 'Prohibits real-time remote biometric identification in publicly accessible spaces for law enforcement, subject only to narrow exceptions and safeguards.',
  },
  'Art. 6': {
    title: 'Art. 6 - High-Risk AI Systems',
    text: 'Article 6 defines when AI systems are high-risk, including safety components of regulated products and systems listed in Annex III, subject to the Article 6(3) exception.',
  },
  'Art. 6(1)': {
    title: 'Art. 6(1) - Product Safety Component',
    text: 'An AI system is high-risk when it is intended to be used as a safety component of a product covered by Annex I legislation and that product requires third-party conformity assessment.',
  },
  'Art. 6(3)': {
    title: 'Art. 6(3) - Exception to Annex III Classification',
    text: 'An Annex III AI system is not high-risk if it does not pose a significant risk of harm to health, safety, or fundamental rights, including by not materially influencing decision-making outcomes. The exception does not apply when the system performs profiling of natural persons.',
  },
  'Art. 6(3)(a)': {
    title: 'Art. 6(3)(a) - Narrow Procedural Task',
    text: 'One possible basis for the Annex III exception is that the AI system is intended to perform a narrow procedural task and does not materially influence the regulated decision outcome.',
  },
  'Art. 6(3)(b)': {
    title: 'Art. 6(3)(b) - Improving Human Output',
    text: 'One possible basis for the Annex III exception is that the AI system is intended to improve the result of a previously completed human activity.',
  },
  'Art. 6(3)(c)': {
    title: 'Art. 6(3)(c) - Pattern or Deviation Detection',
    text: 'One possible basis for the Annex III exception is that the AI system detects decision-making patterns or deviations and is not meant to replace or influence the previously completed human assessment without proper human review.',
  },
  'Art. 6(3)(d)': {
    title: 'Art. 6(3)(d) - Preparatory Task',
    text: 'One possible basis for the Annex III exception is that the AI system performs a preparatory task for an assessment relevant to Annex III use cases.',
  },
  'Art. 6(4)': {
    title: 'Art. 6(4) - Documented Provider Assessment',
    text: 'A provider relying on the Article 6(3) exception must document the assessment before placing the system on the market or putting it into service, register the system under Article 49(2), and provide the assessment to national competent authorities upon request.',
  },
  'Art. 10(5)': {
    title: 'Art. 10(5) - Special-Category Data for Bias Detection and Correction',
    text: 'Regulation (EU) 2026/1744 deleted Article 10(5). The rule on processing special categories of personal data for bias detection and correction is now in Article 4a.',
    bindingLevel: 'current-law',
  },
  'Art. 25': {
    title: 'Art. 25 - Provider Responsibilities for Downstream Changes',
    text: 'For high-risk AI systems, distributors, importers, deployers, or other third parties can be treated as providers when they place the system on the market under their own name or trademark, substantially modify a high-risk system that remains high-risk, or change the intended purpose of a non-high-risk system so that it becomes high-risk.',
  },
  'Art. 25(1)(a)': {
    title: 'Art. 25(1)(a) - Own Name or Trademark',
    text: 'A person other than the original provider becomes a provider if they place an already marketed or put-into-service high-risk AI system on the market or put it into service under their own name or trademark.',
  },
  'Art. 25(1)(b)': {
    title: 'Art. 25(1)(b) - Substantial Modification',
    text: 'A person becomes a provider if they make a substantial modification to a high-risk AI system already placed on the market or put into service in such a way that it remains a high-risk AI system.',
  },
  'Art. 25(1)(c)': {
    title: 'Art. 25(1)(c) - Intended-Purpose Modification',
    text: 'A person becomes a provider if they modify the intended purpose of an AI system that was not classified as high-risk and the changed intended purpose makes it high-risk.',
  },
  'Art. 27': {
    title: 'Art. 27 - Fundamental Rights Impact Assessment',
    text: 'Certain deployers of high-risk AI systems must carry out a fundamental rights impact assessment before putting the system into service and notify the relevant authority where required.',
  },
  'Art. 27(1)': {
    title: 'Art. 27(1) - FRIA Trigger and Content',
    text: 'FRIA applies before deployment to public-law bodies, private entities providing public services, and deployers of high-risk AI systems referred to in Annex III points 5(b) and 5(c), subject to the Annex III point 2 exception.',
  },
  'Art. 27(3)': {
    title: 'Art. 27(3) - FRIA Notification',
    text: 'After performing the FRIA, the deployer must notify the market surveillance authority of the results by submitting the filled-out template, unless an Article 46(1) exemption applies.',
  },
  'Art. 40': {
    title: 'Art. 40 - Harmonised Standards and Presumption of Conformity',
    text: 'High-risk AI systems or general-purpose AI models which are in conformity with harmonised standards published in the Official Journal are presumed to comply with the requirements or obligations covered by those standards.',
  },
  'Art. 41': {
    title: 'Art. 41 - Common Specifications',
    text: 'The Commission may adopt common specifications for the Section 2 requirements or the GPAI obligations where harmonised standards are missing or insufficient; systems in conformity with them are presumed to comply with the covered requirements.',
  },
  'Art. 43': {
    title: 'Art. 43 - Conformity Assessment',
    text: 'High-risk AI systems must undergo a conformity assessment before being placed on the market or put into service. Depending on the system, this may be internal or require a notified body.',
  },
  'Art. 43(1)': {
    title: 'Art. 43(1) - Conformity Assessment for Annex III Point 1 (Biometrics)',
    text: 'For Annex III point 1 high-risk AI systems, a provider that has applied harmonised standards or common specifications in full may choose between internal control (Annex VI) and the notified-body procedure (Annex VII); otherwise the Annex VII procedure with a notified body is mandatory.',
  },
  'Art. 43(2)': {
    title: 'Art. 43(2) - Internal Control for Annex III Points 2 to 8',
    text: 'For high-risk AI systems referred to in points 2 to 8 of Annex III, providers follow the conformity assessment procedure based on internal control as set out in Annex VI, which does not provide for the involvement of a notified body.',
  },
  'Art. 43(3)': {
    title: 'Art. 43(3) - Integration into the Sectoral Conformity Assessment (Annex I, Section A)',
    text: 'For high-risk AI systems covered by the Union harmonisation legislation listed in Annex I, Section A, the provider follows the conformity assessment procedure required under those legal acts; the AI Act requirements are part of that assessment and the sectoral notified body may control them. A sector-law opt-out from third-party assessment may only be used where harmonised standards or common specifications covering the AI Act requirements have also been applied.',
  },
  'Art. 49': {
    title: 'Art. 49 - EU Database Registration',
    text: 'Providers and some deployers of high-risk AI systems must register relevant systems or uses in the EU database before placing them on the market or putting them into service.',
  },
  'Art. 49(2)': {
    title: 'Art. 49(2) - Registration for Article 6(3) Exception',
    text: 'Providers who consider an Annex III AI system non-high-risk under Article 6(3) are subject to the EU database registration obligation set out in Article 49(2).',
  },
  'Art. 50': {
    title: 'Art. 50 - Transparency Obligations',
    text: 'Article 50 imposes transparency requirements for direct interaction with AI, synthetic content, emotion recognition, biometric categorisation, deep fakes, and certain public-interest text.',
  },
  'Art. 50(1)': {
    title: 'Art. 50(1) - Chatbot Disclosure',
    text: 'Providers of AI systems intended to interact directly with natural persons must ensure users are informed that they are interacting with an AI system unless this is obvious. A separate narrow exception covers systems authorised by law for detecting, preventing, investigating or prosecuting criminal offences, subject to appropriate safeguards; that exception does not apply to systems available to the public for reporting offences.',
  },
  'Art. 50(2)': {
    title: 'Art. 50(2) - Synthetic Content Marking',
    text: 'Providers of systems that generate synthetic audio, image, video, or text content must ensure outputs are marked in a machine-readable format and detectable as artificial or manipulated.',
  },
  'Art. 50(3)': {
    title: 'Art. 50(3) - Emotion and Biometric Disclosure',
    text: 'Deployers using emotion-recognition or biometric-categorisation systems must inform exposed natural persons of the operation of the system and process personal data under applicable law.',
  },
  'Art. 50(4)': {
    title: 'Art. 50(4) - Deep Fake and Public-Interest Text Labelling',
    text: 'Deployers generating or manipulating deep-fake image, audio, or video content, or certain public-interest text, must disclose that the content has been artificially generated or manipulated.',
  },
  'Art. 50(5)': {
    title: 'Art. 50(5) - Transparency Timing and Accessibility',
    text: 'Transparency information under Article 50(1) to (4) must be provided clearly, distinguishably and accessibly at the latest at the time of first interaction or exposure.',
  },
  'Art. 51': {
    title: 'Art. 51 - GPAI Models with Systemic Risk',
    text: 'A general-purpose AI model is classified as having systemic risk when it has high-impact capabilities or when the Commission decides so based on Annex XIII criteria.',
  },
  'Art. 51(1)': {
    title: 'Art. 51(1) - Commission Decision',
    text: 'A GPAI model may be classified as having systemic risk by Commission decision, based on criteria such as capabilities, reach, and expected impact.',
  },
  'Art. 51(2)': {
    title: 'Art. 51(2) - Compute Threshold',
    text: 'A GPAI model is presumed to have systemic risk if the cumulative compute used for training exceeds the Article 51(2) threshold.',
  },
  'Art. 52(1)': {
    title: 'Art. 52(1) - Notification to the Commission',
    text: 'Where a general-purpose AI model has high-impact capabilities under Article 51(1)(a), the provider notifies the Commission without delay and in any event within two weeks after that requirement is met or it becomes known that it will be met.',
  },
  'Art. 53': {
    title: 'Art. 53 - GPAI Model Obligations',
    text: 'Providers of general-purpose AI models must maintain technical documentation, provide information to downstream providers, adopt a copyright policy, and publish a summary of training content.',
  },
  'Art. 53(2)': {
    title: 'Art. 53(2) - Open-Source GPAI Exemption Limits',
    text: 'Certain GPAI obligations do not apply to providers of open-source GPAI models unless the model is placed on the market with systemic risk or the listed exemption conditions are not met.',
  },
  'Art. 55': {
    title: 'Art. 55 - Systemic-Risk GPAI Obligations',
    text: 'Providers of GPAI models with systemic risk must perform evaluations, assess and mitigate systemic risks, report serious incidents, and ensure appropriate cybersecurity protection.',
  },
  'Art. 56': {
    title: 'Art. 56 - Codes of Practice',
    text: 'Article 56 sets out codes of practice intended to contribute to proper application of GPAI obligations until harmonised standards or common specifications are available.',
  },
  'Annex III, 1': {
    title: 'Annex III, 1 - Biometrics',
    text: 'High-risk systems, in so far as their use is permitted, are remote biometric identification systems, systems for biometric categorisation according to sensitive or protected attributes, and emotion recognition systems. Systems for biometric verification are not included where their sole purpose is to confirm that a person is who he or she claims to be.',
  },
  'Annex III, 2': {
    title: 'Annex III, 2 - Critical Infrastructure',
    text: 'High-risk systems include AI used as safety components in the management or operation of critical digital infrastructure, road traffic, water, gas, heating, or electricity.',
  },
  'Annex III, 3': {
    title: 'Annex III, 3 - Education and Vocational Training',
    text: 'High-risk systems include AI used to determine access, admission, assignment, evaluation, learning outcomes, or prohibited behaviour monitoring in education and vocational training.',
  },
  'Annex III, 4': {
    title: 'Annex III, 4 - Employment and Worker Management',
    text: 'High-risk systems include AI used for recruitment and selection, including targeted job advertisements, for decisions affecting terms of work-related relationships, promotion or termination, for allocating tasks based on individual behaviour or personal traits or characteristics, and for monitoring and evaluating the performance and behaviour of workers.',
  },
  'Annex III, 5': {
    title: 'Annex III, 5 - Essential Services',
    text: 'High-risk systems include AI used for creditworthiness, risk assessment and pricing in life and health insurance, emergency calls and dispatch, emergency healthcare patient triage, and eligibility for essential public assistance benefits and services.',
  },
  'Annex III, 5(a)': {
    title: 'Annex III, 5(a) - Essential Public Assistance Benefits and Services',
    text: 'High-risk systems include AI used by or on behalf of public authorities to evaluate eligibility for essential public assistance benefits and services, including granting, reducing, revoking or reclaiming them.',
  },
  'Annex III, 5(b)': {
    title: 'Annex III, 5(b) - Creditworthiness and Credit Scores',
    text: 'High-risk systems include AI used to evaluate the creditworthiness of natural persons or establish their credit score, with the listed fraud-detection exception.',
  },
  'Annex III, 5(c)': {
    title: 'Annex III, 5(c) - Life and Health Insurance',
    text: 'High-risk systems include AI used for risk assessment and pricing in relation to natural persons in the case of life and health insurance.',
  },
  'Annex III, 5(d)': {
    title: 'Annex III, 5(d) - Emergency First Response',
    text: 'High-risk systems include AI used to evaluate and classify emergency calls by natural persons, to dispatch emergency first response services such as police, firefighters and medical aid or to establish their priority, and emergency healthcare patient triage systems.',
  },
  'Annex III, 6': {
    title: 'Annex III, 6 - Law Enforcement',
    text: 'High-risk systems, in so far as their use is permitted, are AI systems used by or on behalf of law enforcement authorities, or by Union institutions, bodies, offices or agencies in support of them, to assess the risk of a person becoming a victim of criminal offences, as polygraphs or similar tools, to evaluate the reliability of evidence, to assess the risk of a person offending or re-offending or personality traits or past criminal behaviour, and for profiling in the detection, investigation or prosecution of criminal offences.',
  },
  'Annex III, 7': {
    title: 'Annex III, 7 - Migration, Asylum, and Border Control',
    text: 'High-risk, in so far as the use is permitted. By or on behalf of competent public authorities: polygraphs and similar tools (a), assessment of risks posed by persons who intend to enter or have entered (b), assistance in examining applications for asylum, visa or residence permits (c), and detecting, recognising or identifying natural persons (d). The verification of travel documents is excluded from point (d).',
  },
  'Annex III, 8': {
    title: 'Annex III, 8 - Justice and Democratic Processes',
    text: 'High-risk systems include AI assisting judicial authorities, or alternative dispute resolution, in researching and interpreting facts and the law and in applying the law, and AI intended to influence the outcome of an election or referendum or voting behaviour. Not included are systems to whose output people are not directly exposed, such as tools to organise, optimise or structure political campaigns from an administrative or logistical point of view.',
  },
  'Annex XIII': {
    title: 'Annex XIII - Systemic-Risk Criteria',
    text: 'Annex XIII lists criteria for identifying GPAI models with systemic risk, including model capabilities, reach, autonomy, number of users, and other factors established by the Commission.',
  },
  'Recital 47': {
    title: 'Recital 47 - AI Systems as Safety Components of Products',
    text: 'Safety risks that a product as a whole may generate due to its digital components, including AI systems, should be duly prevented and mitigated.',
  },
  'Recital 87': {
    title: 'Recital 87 - Product Manufacturer Context',
    text: 'Where a high-risk AI system is a safety component of a product under Union harmonisation legislation based on the New Legislative Framework and is not placed on the market or put into service independently of that product, the product manufacturer should comply with the obligations of the provider and ensure that the embedded AI system meets the requirements.',
  },
  'Art. 4a': {
    title: 'Art. 4a - Special-Category Data for Bias Detection (In Force)',
    text: 'Regulation (EU) 2026/1744 inserts an exceptional, strictly necessary permission to process special categories of personal data for bias detection and correction, subject to cumulative safeguards. The provision creates no duty to perform that processing.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 4a(1)': {
    title: 'Art. 4a(1) - High-Risk Provider Conditions (In Force)',
    text: 'High-risk providers may exceptionally process special-category data only where strictly necessary and other data cannot work effectively, with reuse limits, state-of-the-art security/privacy, strict documented access, no third-party access, earliest deletion and processing-record rationale.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 4a(2)': {
    title: 'Art. 4a(2) - Extended Provider/Deployer Scope (In Force)',
    text: 'Regulation (EU) 2026/1744 extends the exceptional route to providers and deployers of other systems/models and deployers of high-risk systems where likely biases affect health/safety, fundamental rights or prohibited discrimination. It expressly creates no bias-detection duty.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 5(1)(ba)': {
    title: 'Art. 5(1)(ba) - Non-Consensual Intimate Material (In Force)',
    text: 'Regulation (EU) 2026/1744 prohibits specified placing on the market, putting into service or purposeful use of AI systems generating or manipulating realistic intimate or sexually explicit material of an identifiable person without freely given, specific, informed, unambiguous and explicit consent, subject to Articles 5(1a) and 5(1b). The provision has applied since 2 December 2026.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 5(1)(bb)': {
    title: 'Art. 5(1)(bb) - Child Sexual Abuse Material (In Force)',
    text: 'Regulation (EU) 2026/1744 prohibits specified placing on the market, putting into service or purposeful use of AI systems generating or manipulating the material or performance referenced from Directive 2011/93/EU, except where a “without right” defence applies under national law. The provision has applied since 2 December 2026.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 5(1a)': {
    title: 'Art. 5(1a) - Conditions of the Prohibitions (In Force)',
    text: 'Placing on the market and putting into service are prohibited only if the generation or manipulation is the intended purpose of the system, or if it is reasonably foreseeable and reproducible without significant technical modification and reasonable and adequate safeguards to reliably prevent it and to correct misuse are absent. Use is prohibited only if the deployer uses the system for that purpose.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 5(1b)': {
    title: 'Art. 5(1b) - Limited NCII Manipulation Rule (In Force)',
    text: 'For point (ba), manipulation that neither increases exposure of depicted intimate parts nor alters the nature of depicted sexually explicit activities does not constitute manipulation.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 6(1a)': {
    title: 'Art. 6(1a) - Non-Safety Functions (In Force)',
    text: 'Systems used solely for non-safety user assistance, performance optimisation, service efficiency, automation, convenience or non-safety quality control do not qualify as safety components under Regulation (EU) 2026/1744.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 6(1b)': {
    title: 'Art. 6(1b) - Failure/Malfunction Override (In Force)',
    text: 'Despite Article 6(1a), an AI system whose failure or malfunction would endanger health and safety qualifies as a safety component under Regulation (EU) 2026/1744.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 6(1c)': {
    title: 'Art. 6(1c) - Non-Health/Safety Third-Party Reason (In Force)',
    text: 'A third-party conformity assessment required solely for risks other than health and safety does not satisfy Article 6(1)(b) under Regulation (EU) 2026/1744.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 42(3)': {
    title: 'Art. 42(3) - CRA Cybersecurity Presumption (In Force)',
    text: 'Where a high-risk AI system is within Regulation (EU) 2024/2847 and its Article 12(1) conditions are fulfilled, Regulation (EU) 2026/1744 deems the system compliant with overlapping AI Act Article 15 cybersecurity requirements.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 70': {
    title: 'Art. 70 - National Competent Authorities',
    text: 'Member States designate national competent authorities, including at least one market-surveillance authority and at least one notifying authority, and define their responsibilities.',
  },
  'Art. 74': {
    title: 'Art. 74 - Market Surveillance and Control',
    text: 'Article 74 allocates market-surveillance responsibility, including sector-specific routes for Annex I products, financial institutions, selected Annex III systems and Union bodies, and grants the competent authorities investigation and access powers.',
  },
  'Art. 75': {
    title: 'Art. 75 - AI Office Supervision (In Force)',
    text: 'Regulation (EU) 2026/1744 refines exclusive AI Office supervision for specified systems based on general-purpose AI models and certain systems integrated in designated very large online platforms or search engines. The exact statutory route must be verified from system facts.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 77': {
    title: 'Art. 77 - Powers of Fundamental-Rights Authorities',
    text: 'Listed national authorities or bodies protecting fundamental rights request and access AI Act documentation from the market-surveillance authority when necessary for their mandate. That authority obtains missing documentation from the provider or deployer and organises technical testing on request if the documentation is insufficient.',
  },
  'Art. 77 (Digital Omnibus)': {
    title: 'Art. 77 - Fundamental-Rights Authorities (In Force)',
    text: 'Regulation (EU) 2026/1744 further clarifies access to information through the competent market-surveillance authority and mutual cooperation with public authorities or bodies protecting fundamental rights, without limiting their other legal powers.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 111(2)': {
    title: 'Art. 111(2) - Legacy High-Risk Type/Model and Design Change (In Force)',
    text: 'Under Regulation (EU) 2026/1744, the legacy rule attaches to a high-risk type and model first placed on the market or put into service before the applicable Chapter III date while the design remains unchanged. A significant design change triggers full applicable high-risk compliance.',
    bindingLevel: 'binding-amending-law',
  },
  'Art. 111(4)': {
    title: 'Art. 111(4) - Article 50(2) Legacy Market-Placement Grace Period (In Force)',
    text: 'Providers of AI systems, including general-purpose AI systems, generating synthetic audio, image, video or text content and placed on the market before 2 August 2026 must comply with Article 50(2) by 2 December 2026. Putting into service alone does not establish this grace period.',
    bindingLevel: 'binding-amending-law',
  },
  'Recommendation 2003/361/EC': {
    title: 'Recommendation 2003/361/EC - SME Definition',
    text: 'The Recommendation defines micro, small and medium-sized enterprises using staff headcount and financial thresholds, including enterprise-relationship rules.',
  },
  'Recommendation (EU) 2025/1099': {
    title: 'Recommendation (EU) 2025/1099 - Small Mid-Cap Definition',
    text: 'The Recommendation defines small mid-cap enterprises. Regulation (EU) 2026/1744 uses that definition for specified proportionality, support and penalty provisions.',
    bindingLevel: 'binding-amending-law',
  },
  'Reg. (EU) 2024/2847': {
    title: 'Reg. (EU) 2024/2847 - Cyber Resilience Act',
    text: 'The Cyber Resilience Act establishes horizontal cybersecurity requirements for products with digital elements. Its Article 12(1) coordinates overlapping high-risk AI cybersecurity compliance where the stated conditions are met.',
  },
};

const DEFINITION_ARTICLE_INFO = Object.fromEntries(
  Object.values(CA)
    .filter((item) => item && item.article && item.definition)
    .map((item) => [
      item.article,
      {
        title: `${item.article} - ${item.term}`,
        text: item.definition,
      },
    ]),
);

const ANNEX_I_PRODUCT_LAW_ARTICLE_INFO = {
  'Reg. (EC) 300/2008': {
    title: 'Reg. (EC) 300/2008 - Civil Aviation Security',
    text: 'Annex I lists this civil aviation security regulation as sector legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Reg. (EU) 168/2013': {
    title: 'Reg. (EU) 168/2013 - Two- or Three-Wheel Vehicles and Quadricycles',
    text: 'Annex I lists this vehicle approval regulation as sector legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Reg. (EU) 167/2013': {
    title: 'Reg. (EU) 167/2013 - Agricultural and Forestry Vehicles',
    text: 'Annex I lists this vehicle approval regulation as sector legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Dir. 2014/90/EU': {
    title: 'Dir. 2014/90/EU - Marine Equipment',
    text: 'Annex I lists this marine equipment directive as sector legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Dir. (EU) 2016/797': {
    title: 'Dir. (EU) 2016/797 - Rail Interoperability',
    text: 'Annex I lists this rail interoperability directive as sector legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Reg. (EU) 2018/858': {
    title: 'Reg. (EU) 2018/858 - Motor Vehicles and Trailers',
    text: 'Annex I lists this motor vehicle approval regulation as sector legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Reg. (EU) 2018/1139': {
    title: 'Reg. (EU) 2018/1139 - Civil Aviation Safety',
    text: 'Annex I Section B lists this regulation only in so far as it concerns unmanned aircraft and their engines, propellers, parts and equipment to control them remotely. Within that limit it is relevant to the high-risk classification under Article 6(1).',
  },
  'Reg. (EU) 2023/1230': {
    title: 'Reg. (EU) 2023/1230 - Machinery',
    text: 'Annex I lists the Machinery Regulation as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Dir. 2009/48/EC': {
    title: 'Dir. 2009/48/EC - Toy Safety',
    text: 'Annex I lists the Toy Safety Directive as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Dir. 2013/53/EU': {
    title: 'Dir. 2013/53/EU - Recreational Craft',
    text: 'Annex I lists the Recreational Craft Directive as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Dir. 2014/33/EU': {
    title: 'Dir. 2014/33/EU - Lifts',
    text: 'Annex I lists the Lifts Directive as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Dir. 2014/34/EU': {
    title: 'Dir. 2014/34/EU - ATEX Equipment',
    text: 'Annex I lists the ATEX Directive as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Dir. 2014/53/EU': {
    title: 'Dir. 2014/53/EU - Radio Equipment',
    text: 'Annex I lists the Radio Equipment Directive as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Dir. 2014/68/EU': {
    title: 'Dir. 2014/68/EU - Pressure Equipment',
    text: 'Annex I lists the Pressure Equipment Directive as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Reg. (EU) 2016/424': {
    title: 'Reg. (EU) 2016/424 - Cableway Installations',
    text: 'Annex I lists this cableway installations regulation as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Reg. (EU) 2016/425': {
    title: 'Reg. (EU) 2016/425 - Personal Protective Equipment',
    text: 'Annex I lists the PPE Regulation as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Reg. (EU) 2016/426': {
    title: 'Reg. (EU) 2016/426 - Gas Appliances',
    text: 'Annex I lists this gas appliances regulation as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Reg. (EU) 2017/745': {
    title: 'Reg. (EU) 2017/745 - Medical Devices',
    text: 'Annex I lists the Medical Devices Regulation as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
  'Reg. (EU) 2017/746': {
    title: 'Reg. (EU) 2017/746 - In Vitro Diagnostic Medical Devices',
    text: 'Annex I lists the In Vitro Diagnostic Medical Devices Regulation as harmonisation legislation relevant to Article 6(1) high-risk product/safety-component classification.',
  },
};

export const AI_ACT_ARTICLE_INFO = {
  ...STATIC_ARTICLE_INFO,
  ...ANNEX_I_PRODUCT_LAW_ARTICLE_INFO,
  ...DEFINITION_ARTICLE_INFO,
};

const ARTICLE_INFO_LOCALES = {
  de: TRANSLATIONS_DE.articleInfo || {},
};

function splitCompoundRef(ref) {
  return String(ref || '')
    .split(/(?:\s*;\s*|\s*,\s*)(?=(?:Art\.|Annex\b|Recital\b|Reg\.|Dir\.|Recommendation\b))/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function normalizeLanguage(lang) {
  return lang === 'de' ? 'de' : 'en';
}

function localizedArticleInfo(key, lang) {
  const base = AI_ACT_ARTICLE_INFO[key];
  if (!base) return null;

  const locale = ARTICLE_INFO_LOCALES[normalizeLanguage(lang)] || null;
  const localized = locale && locale[key] ? locale[key] : null;
  return localized ? { ...base, ...localized } : base;
}

/**
 * Resolve an EU AI Act article reference to displayable tooltip content.
 *
 * Compound references such as "Art. 3(23), Art. 25(1)(c)" are resolved by
 * composing the known individual entries. Unknown references return null so
 * the UI can keep non-clickable regulatory chips quiet.
 *
 * @param {string} ref
 * @param {string} [lang='en']
 * @returns {{title:string,text:string,sections?:Array<{title:string,text:string}>}|null}
 */
export function getAiActArticleInfo(ref, lang = 'en') {
  const key = String(ref || '').trim();
  if (!key) return null;

  const exact = localizedArticleInfo(key, lang);
  if (exact) {
    return exact;
  }

  const parts = splitCompoundRef(key);
  if (parts.length <= 1) return null;

  const sections = parts.map((part) => localizedArticleInfo(part, lang)).filter(Boolean);

  if (!sections.length) return null;

  const language = normalizeLanguage(lang);
  const compoundTitle =
    language === 'de' ? `${key} - Rechtlicher Kontext` : `${key} - Legal context`;

  return {
    title: compoundTitle,
    text: sections.map((item) => `${item.title}: ${item.text}`).join('\n\n'),
    sections,
  };
}

export function hasAiActArticleInfo(ref) {
  return getAiActArticleInfo(ref, 'en') !== null;
}
