/**
 * EU AI Act Obligations Catalog
 *
 * This module contains the comprehensive obligations for different roles and risk categories
 * under the EU AI Act. Obligations are organized by role, risk level, and topic.
 *
 * Each obligation includes:
 * - ID: Unique identifier
 * - Title: Human-readable name
 * - Article: Relevant EU AI Act article(s)
 * - appliesTo: Which roles are affected
 * - deadlineKey: Reference into the EU AI Act norm calendar
 * - summary: Brief overview
 * - requirements: Detailed list of specific requirements
 *
 * Source: EU AI Act (Regulation (EU) 2024/1689), as amended by
 * Regulation (EU) 2026/1744
 */

import {
  ANNEX_III_EXCEPTION_DEADLINE_KEY,
  ANNEX_III_EXCEPTION_START_NOTE_EN,
} from './annex-iii-exception-start.js';
import { applyAiActDeadlineCompatibilityFields } from './norm-calendar.js';
import { applyEuAiActControlIds } from './compliance-controls.js';

const RAW_OBLIGATIONS_CATALOG = {
  prohibited: {
    id: 'prohibited',
    title: 'Prohibited AI Practice - Stop Use / Redesign Required',
    article: 'Art. 5, Art. 99(3)',
    appliesTo: ['provider', 'deployer', 'distributor', 'importer', 'productManufacturer'],
    deadlineKey: 'prohibitedPracticesContextual',
    summary:
      'The AI system appears to fall under a prohibited practice. It cannot be placed on the market, put into service, or used in the EU in this form.',
    requirements: [
      {
        text: 'Stop placing the system on the market, putting it into service, or using it for the prohibited purpose',
        article: 'Art. 5',
      },
      {
        text: 'Escalate to legal/compliance ownership before any continued development, deployment, or customer use',
        article: 'Art. 5, Art. 99(3)',
      },
      {
        text: 'Redesign or remove the prohibited functionality before reassessing the system',
        article: 'Art. 5',
      },
      {
        text: 'Document the prohibition assessment and the remediation decision path',
        article: 'Art. 5, Art. 99(3)',
      },
    ],
  },
  aiLiteracy: {
    id: 'aiLiteracy',
    title: 'AI Literacy',
    article: 'Art. 4',
    appliesTo: ['provider', 'deployer'],
    deadlineKey: 'aiLiteracy',
    summary:
      "Article 4, as amended by Regulation (EU) 2026/1744, requires measures supporting the development of AI literacy for staff and other persons operating or using AI systems on the organisation's behalf; no specific individual literacy level has to be guaranteed.",
    requirements: [
      {
        text: 'Assess AI literacy needs of staff involved in AI system operation',
        article: 'Art. 4',
        legalLayer: 'current-law',
        supersededOnAmendmentEntryIntoForce: true,
      },
      {
        text: 'Provide AI-literacy measures proportionate to the organisation role, system risk, target-group technical knowledge, experience, education and training, use context and affected persons; select training and/or guidance as appropriate rather than treating a one-size-fits-all mandatory course as required',
        article: 'Art. 4; Commission AI Literacy Q&A',
        legalLayer: 'current-law',
        supersededOnAmendmentEntryIntoForce: true,
      },
      {
        text: 'Consider technical knowledge, experience, education and training of staff',
        article: 'Art. 4',
        legalLayer: 'current-law',
        supersededOnAmendmentEntryIntoForce: true,
      },
      {
        text: 'Consider the context in which the AI systems are to be used',
        article: 'Art. 4',
        legalLayer: 'current-law',
        supersededOnAmendmentEntryIntoForce: true,
      },
      {
        text: "Take measures to support the development of AI literacy for staff and other persons operating or using AI systems on the organisation's behalf; document that the amended rule does not require guaranteeing a specific level for each individual",
        article: 'Art. 4 (Digital Omnibus replacement)',
        legalLayer: 'in-force',
        bindingLevel: 'binding-amending-law',
      },
      {
        text: 'Document the selected AI-literacy measures, training and/or guidance in appropriate internal records; Article 4 does not require employee knowledge measurement or a specific certificate',
        article: 'Art. 4; Commission AI Literacy Q&A',
        legalLayer: 'current-law',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        supersededOnAmendmentEntryIntoForce: true,
      },
    ],
  },
  handover: {
    id: 'handover',
    title: 'Provider Obligations (via Modification)',
    article: 'Art. 25',
    appliesTo: ['deployer', 'distributor', 'importer'],
    deadlineKey: 'requiresLegalClassification',
    deadlineReview: {
      reason:
        'Art. 25 role handover depends on the resulting provider/high-risk context and the amended scope under Regulation (EU) 2026/1744.',
      reasonDe:
        'Art. 25-Rollenwechsel hängt vom resultierenden Anbieter-/Hochrisiko-Kontext und vom geänderten Anwendungsbereich nach Verordnung (EU) 2026/1744 ab.',
      owner: 'legal-product-review',
    },
    summary:
      'For high-risk AI systems, placing the system on the market under your own name/trademark, substantially modifying it, or changing its intended purpose so that it becomes high-risk can assign provider obligations to you. Article 25, as amended by Regulation (EU) 2026/1744, requires cooperation, necessary information, technical documentation, known limitations and failure modes, targeted validation access and written supplier agreements that also cover supplied AI models, subject to the free/open-source exclusion.',
    requirements: [
      {
        text: 'Confirm whether the Art. 25(1) handover condition applies to a high-risk AI system',
        article: 'Art. 25(1)',
      },
      {
        text: 'Where the handover applies, comply with all relevant provider obligations for the high-risk AI system',
        article: 'Art. 25(1), Art. 16',
      },
      {
        text: "Where provider handover applies, obtain the initial provider's close cooperation, necessary information, reasonably expected technical access and other assistance",
        article: 'Art. 25(2)',
      },
      {
        text: 'Obtain technical documentation sufficient to assess compliance with the provider obligations in Art. 16',
        article: 'Art. 25(2) (Digital Omnibus amendment)',
        legalLayer: 'in-force',
        bindingLevel: 'binding-amending-law',
      },
      {
        text: 'Record known limitations and failure modes communicated by the initial provider',
        article: 'Art. 25(2) (Digital Omnibus amendment)',
        legalLayer: 'in-force',
        bindingLevel: 'binding-amending-law',
      },
      {
        text: 'Secure targeted technical access for testing and validation where relevant',
        article: 'Art. 25(2) (Digital Omnibus amendment)',
        legalLayer: 'in-force',
        bindingLevel: 'binding-amending-law',
      },
      {
        text: 'Document whether the initial provider clearly specified that the system must not be changed into a high-risk AI system before applying the Art. 25(2) cooperation and documentation-handover exception',
        article: 'Art. 25(2)',
        legalLayer: 'current-law',
      },
      {
        text: 'For product manufacturers, verify whether Art. 25(3) makes the product manufacturer responsible as provider for the high-risk AI system',
        article: 'Art. 25(3)',
      },
      {
        text: 'Where a third party supplies an AI system, tools, services, components or processes used or integrated in a high-risk AI system, conclude a written agreement specifying necessary information, capabilities, technical access and assistance based on the generally acknowledged state of the art',
        article: 'Art. 25(4)',
        legalLayer: 'current-law',
      },
      {
        text: 'Include supplied AI models in the scope of the written agreement under Art. 25(4)',
        article: 'Art. 25(4) (Digital Omnibus amendment)',
        legalLayer: 'in-force',
        bindingLevel: 'binding-amending-law',
      },
      {
        text: 'Document whether the free/open-source exclusion applies; it does not cover general-purpose AI models',
        article: 'Art. 25(4)',
        legalLayer: 'current-law',
      },
    ],
  },
  providerHighRisk: {
    id: 'providerHighRisk',
    title: 'Provider Obligations — High-Risk AI System',
    article: 'Art. 16',
    appliesTo: ['provider'],
    deadlineKey: 'highRiskContextual',
    summary:
      'Comprehensive obligations for providers of high-risk AI systems covering the entire lifecycle.',
    sections: [
      {
        title: 'Risk Management System',
        article: 'Art. 9',
        requirements: [
          {
            text: 'Establish and maintain a risk management system throughout the AI system lifecycle',
            article: 'Art. 9(1)',
          },
          {
            text: 'Identify and analyse known and reasonably foreseeable risks',
            article: 'Art. 9(2)(a)',
          },
          {
            text: 'Estimate and evaluate risks from intended use and reasonably foreseeable misuse',
            article: 'Art. 9(2)(b)',
          },
          {
            text: 'Adopt risk management measures and evaluate residual risks',
            article: 'Art. 9(2)(c),(d)',
          },
          {
            text: 'Test the system to identify most appropriate risk management measures',
            article: 'Art. 9(6)',
          },
          {
            text: 'Consider whether, in view of its intended purpose, the system is likely to have an adverse impact on persons under the age of 18 or, as appropriate, on other vulnerable groups',
            article: 'Art. 9(9)',
          },
        ],
      },
      {
        title: 'Data and Data Governance',
        article: 'Art. 10',
        requirements: [
          {
            text: 'Use training, validation, and testing datasets subject to appropriate data governance',
            article: 'Art. 10(2)',
          },
          {
            text: 'Ensure datasets are relevant, sufficiently representative, and to the best extent possible free of errors and complete',
            article: 'Art. 10(3)',
          },
          {
            text: 'Consider characteristics specific to the geographical, contextual, behavioural or functional setting',
            article: 'Art. 10(4)',
          },
          {
            text: 'Use appropriate statistical measures to detect and address biases',
            article: 'Art. 10(2)(f), (g)',
          },
          {
            text: 'Document data provenance, collection methods, and preparation steps',
            article: 'Art. 10(2)(b)',
          },
        ],
      },
      {
        title: 'Technical Documentation',
        article: 'Art. 11',
        requirements: [
          {
            text: 'Draw up technical documentation before the system is placed on market',
            article: 'Art. 11(1)',
          },
          {
            text: 'Include general description of the AI system (intended purpose, provider, version)',
            article: 'Annex IV, 1',
          },
          {
            text: 'Describe elements of the system development process (design, architecture, algorithms)',
            article: 'Annex IV, 2',
          },
          {
            text: 'Provide information about monitoring, functioning, and control of the system',
            article: 'Annex IV, 3',
          },
          {
            text: 'Keep documentation up to date throughout the system lifecycle',
            article: 'Art. 11(1)',
          },
        ],
      },
      {
        title: 'Record-Keeping & Logging',
        article: 'Art. 12',
        requirements: [
          {
            text: 'Design system with automatic logging capability for traceability',
            article: 'Art. 12(1)',
          },
          {
            text: 'Ensure logging is proportionate to the intended purpose and risk level',
            article: 'Art. 12(2)',
          },
          {
            text: 'For Annex III point 1(a) remote biometric identification systems, log the period of each use, reference database for input-data checks, and input data',
            article: 'Art. 12(3)',
          },
          {
            text: 'Facilitate post-market monitoring and incident reporting',
            article: 'Art. 12(2)(b)',
          },
          {
            text: 'Retain provider-side automatically generated logs where they are under your control',
            article: 'Art. 19',
          },
        ],
      },
      {
        title: 'Transparency and Information to Deployers',
        article: 'Art. 13',
        requirements: [
          {
            text: 'Design system to be sufficiently transparent for deployers to understand output',
            article: 'Art. 13(1)',
          },
          {
            text: 'Provide instructions for use with concise, complete, correct, and clear information',
            article: 'Art. 13(2)',
          },
          {
            text: 'Specify intended purpose, level of accuracy, robustness, and cybersecurity',
            article: 'Art. 13(3)(b)',
          },
          {
            text: 'Describe any known or foreseeable circumstance that may impact performance',
            article: 'Art. 13(3)(b)(ii)',
          },
          {
            text: 'Include information about human oversight measures and interpretation of output',
            article: 'Art. 13(3)(d)',
          },
        ],
      },
      {
        title: 'Human Oversight',
        article: 'Art. 14',
        requirements: [
          {
            text: 'Design system to allow effective oversight by natural persons during use',
            article: 'Art. 14(1)',
          },
          {
            text: 'Enable individuals to properly understand system capabilities and limitations',
            article: 'Art. 14(4)(a)',
          },
          {
            text: 'Enable monitoring of system operation and detection of anomalies/dysfunctions',
            article: 'Art. 14(4)(a)',
          },
          {
            text: 'Enable individuals to remain aware of the tendency of automatically relying or over-relying on the system output (automation bias)',
            article: 'Art. 14(4)(b)',
          },
          {
            text: 'Enable individuals to correctly interpret the system output, taking into account the available interpretation tools and methods',
            article: 'Art. 14(4)(c)',
          },
          {
            text: 'Enable ability to decide not to use, override, or reverse system output',
            article: 'Art. 14(4)(d)',
          },
          {
            text: 'Enable ability to intervene or interrupt the system (stop button)',
            article: 'Art. 14(4)(e)',
          },
        ],
      },
      {
        title: 'Accuracy, Robustness and Cybersecurity',
        article: 'Art. 15',
        requirements: [
          {
            text: 'Achieve appropriate levels of accuracy, robustness, and cybersecurity',
            article: 'Art. 15(1)',
          },
          {
            text: 'Declare accuracy metrics in instructions for use',
            article: 'Art. 15(3)',
          },
          {
            text: 'Implement measures to address errors, faults, or inconsistencies',
            article: 'Art. 15(4)',
          },
          {
            text: 'Be resilient against attempts to alter use or performance by exploiting vulnerabilities',
            article: 'Art. 15(5)',
          },
          {
            text: 'Implement cybersecurity measures appropriate to the circumstances and risks',
            article: 'Art. 15(5)',
          },
        ],
      },
      {
        title: 'Provider Lifecycle Obligations',
        article: 'Art. 16-21',
        requirements: [
          {
            text: 'Ensure the high-risk AI system complies with the requirements in Articles 8 to 15',
            article: 'Art. 16(a)',
          },
          {
            text: 'Indicate the provider name, registered trade name or registered trade mark and contact address on the system or, where that is not possible, on its packaging or accompanying documentation',
            article: 'Art. 16(b)',
          },
          {
            text: 'Have a quality management system in place',
            article: 'Art. 16(c), Art. 17',
          },
          {
            text: 'Keep the technical documentation up to date and retain it for the required period',
            article: 'Art. 16(d), Art. 18',
          },
          {
            text: 'Keep automatically generated logs under your control for the required period',
            article: 'Art. 16(e), Art. 19',
          },
          {
            text: 'Take corrective action and inform relevant actors where the system is not in conformity',
            article: 'Art. 16(j), Art. 20',
          },
          {
            text: 'Demonstrate conformity and cooperate with competent authorities upon request',
            article: 'Art. 16(k), Art. 21',
          },
        ],
      },
      {
        title: 'Conformity, Declaration, CE Marking and Registration',
        article: 'Art. 43, Art. 47-49',
        requirements: [
          {
            text: 'Undergo the applicable conformity assessment before placing the system on the market or putting it into service',
            article: 'Art. 16(f), Art. 43',
          },
          {
            text: 'Draw up and keep the EU declaration of conformity',
            article: 'Art. 16(g), Art. 47',
          },
          {
            text: 'Affix CE marking where required',
            article: 'Art. 16(h), Art. 48',
          },
          {
            text: 'Register the high-risk AI system in the EU database where required before market placement or putting into service',
            article: 'Art. 16(i), Art. 49(1)',
          },
          {
            text: 'Ensure accessibility compliance in accordance with the applicable accessibility requirements',
            article: 'Art. 16(l)',
          },
        ],
      },
      {
        title: 'Post-Market Monitoring and Serious Incidents',
        article: 'Art. 72, Art. 73',
        requirements: [
          {
            text: 'Establish and document a post-market monitoring system proportionate to the nature and risks of the high-risk AI system',
            article: 'Art. 72',
          },
          {
            text: 'Report serious incidents to the relevant market surveillance authorities within the applicable timelines',
            article: 'Art. 73',
          },
        ],
      },
    ],
  },
  deployerHighRisk: {
    id: 'deployerHighRisk',
    title: 'Deployer Obligations — High-Risk AI System',
    article: 'Art. 26',
    appliesTo: ['deployer'],
    deadlineKey: 'highRiskContextual',
    summary:
      'Deployers of high-risk AI systems must ensure proper use, monitoring, and compliance.',
    requirements: [
      {
        text: 'Use the AI system in accordance with the instructions for use',
        article: 'Art. 26(1)',
      },
      {
        text: 'Assign human oversight to natural persons with competence, training, and authority',
        article: 'Art. 26(2)',
      },
      {
        text: 'Ensure input data is relevant and sufficiently representative',
        article: 'Art. 26(4)',
      },
      {
        text: 'Monitor operation and report any serious incidents to the provider/authorities',
        article: 'Art. 26(5)',
      },
      {
        text: 'Keep logs automatically generated by the system for at least 6 months',
        article: 'Art. 26(6)',
      },
      {
        text: 'Inform workers/representatives when using high-risk AI in workplace',
        article: 'Art. 26(7)',
      },
      {
        text: 'For public authorities and relevant deployers, verify EU database registration before using the high-risk AI system',
        article: 'Art. 26(8)',
      },
      {
        text: 'Conduct Data Protection Impact Assessment where required under GDPR',
        article: 'Art. 26(9)',
      },
      {
        text: 'For post remote biometric identification in law-enforcement contexts, obtain prior or prompt judicial/administrative authorisation where required',
        article: 'Art. 26(10)',
      },
      {
        text: 'Inform natural persons when an Annex III high-risk system is used to make or assist decisions concerning them',
        article: 'Art. 26(11)',
      },
      {
        text: 'Cooperate with competent authorities upon request',
        article: 'Art. 26(12)',
      },
    ],
  },
  distributorHighRisk: {
    id: 'distributorHighRisk',
    title: 'Distributor Obligations — High-Risk AI System',
    article: 'Art. 24',
    appliesTo: ['distributor'],
    deadlineKey: 'highRiskContextual',
    summary:
      'Distributors must verify conformity marking and documentation before making high-risk AI systems available.',
    requirements: [
      {
        text: 'Verify the CE marking and required documentation is provided',
        article: 'Art. 24(1)',
      },
      {
        text: 'Verify the provider and importer have complied with their obligations',
        article: 'Art. 24(1)',
      },
      {
        text: 'Do not make available a system you believe is not in conformity',
        article: 'Art. 24(2)',
      },
      {
        text: 'Inform the provider/importer and market surveillance authorities of non-conformities',
        article: 'Art. 24(4)',
      },
      {
        text: 'Cooperate with competent authorities upon request',
        article: 'Art. 24(5), Art. 24(6)',
      },
    ],
  },
  importerHighRisk: {
    id: 'importerHighRisk',
    title: 'Importer Obligations — High-Risk AI System',
    article: 'Art. 23',
    appliesTo: ['importer'],
    deadlineKey: 'highRiskContextual',
    summary:
      'Importers must ensure third-country providers have completed conformity assessment and documentation.',
    requirements: [
      {
        text: 'Verify the conformity assessment has been carried out by the provider',
        article: 'Art. 23(1)(a)',
      },
      {
        text: 'Verify the provider has drawn up technical documentation',
        article: 'Art. 23(1)(b)',
      },
      {
        text: 'Verify the system bears the required CE marking',
        article: 'Art. 23(1)(c)',
      },
      {
        text: 'Verify the provider has appointed an authorised representative',
        article: 'Art. 23(1)(d)',
      },
      {
        text: 'Indicate your name, registered trade name or trademark, and contact address on the system',
        article: 'Art. 23(3)',
      },
      {
        text: 'Ensure storage/transport conditions do not jeopardise compliance',
        article: 'Art. 23(4)',
      },
      {
        text: 'Keep for 10 years a copy of the certificate, instructions for use and EU declaration of conformity',
        article: 'Art. 23(5)',
      },
      {
        text: 'Ensure the technical documentation can be made available to competent authorities upon reasoned request',
        article: 'Art. 23(6)',
      },
    ],
  },
  initialProviderCooperation: {
    id: 'initialProviderCooperation',
    title: 'Cooperation of the Initial Provider after Modification by a Third Party',
    article: 'Art. 25(2)',
    appliesTo: ['provider'],
    deadlineKey: 'highRiskContextual',
    summary:
      'A third party that puts its name on a high-risk AI system, substantially modifies it or changes the intended purpose so that a system becomes high-risk is considered the provider of the modified system. As the initial provider you cooperate closely with it, unless you have clearly specified that your system is not to be changed into a high-risk AI system.',
    requirements: [
      {
        text: 'Record who modifies the system and which circumstance of Art. 25(1) applies',
        article: 'Art. 25(1)',
      },
      {
        text: 'Cooperate closely with the new provider and make available the necessary information, the reasonably expected technical access and other assistance',
        article: 'Art. 25(2)',
      },
      {
        text: 'Make available technical documentation sufficient to assess compliance with Article 16',
        article: 'Art. 25(2)(a)',
      },
      {
        text: 'Inform the new provider about known limitations and failure modes',
        article: 'Art. 25(2)(b)',
      },
      {
        text: 'Provide the new provider with targeted technical access, including for testing and validation',
        article: 'Art. 25(2)(c)',
      },
      {
        text: 'Document whether you have clearly specified that your AI system is not to be changed into a high-risk AI system; in that case the cooperation duty does not apply',
        article: 'Art. 25(2)',
      },
    ],
  },
  productManufacturer: {
    id: 'productManufacturer',
    title: 'Product Manufacturer Obligations',
    article: 'Recital 87, Art. 25',
    appliesTo: ['productManufacturer'],
    deadlineKey: 'requiresLegalClassification',
    deadlineReview: {
      reason:
        'Product-manufacturer obligations may be high-risk product-integrated obligations, non-high-risk product duties, or Art. 25 provider duties depending on the product and the binding Regulation (EU) 2026/1744 classification route.',
      reasonDe:
        'Pflichten von Produktherstellern können je nach Produkt und Klassifikationspfad der geltenden Verordnung (EU) 2026/1744 produktintegrierte Hochrisiko-Pflichten, sonstige Produktpflichten oder Anbieterpflichten nach Art. 25 sein.',
      owner: 'legal-product-review',
    },
    summary:
      'Product manufacturers integrating AI systems must ensure compliance with applicable product safety legislation.',
    requirements: [
      {
        text: 'Ensure the AI system integrated in the product complies with the AI Act',
        article: 'Recital 87',
      },
      {
        text: 'Comply with applicable product safety legislation and the AI Act where the product-integrated AI system falls under Art. 6 or Art. 25(3)',
        article: 'Art. 6, Art. 25(3), Annex I',
      },
      {
        text: 'Ensure the AI system does not compromise the safety of the overall product',
        article: 'Recital 47',
      },
      {
        text: 'Cooperate with market surveillance authorities upon request',
        article: 'Art. 25',
      },
    ],
  },
  authorisedRepresentative: {
    id: 'authorisedRepresentative',
    title: 'Authorised Representative Obligations: AI Systems',
    article: 'Art. 22',
    appliesTo: ['authorisedRepresentative'],
    deadlineKey: 'requiresLegalClassification',
    deadlineReview: {
      reason:
        "Art. 22 applies only if the represented provider's AI system is high-risk; the date follows from that classification.",
      reasonDe:
        'Art. 22 gilt nur, wenn das KI-System des vertretenen Anbieters hochriskant ist; der Termin folgt aus dieser Einstufung.',
      owner: 'legal-product-review',
    },
    summary:
      'If the represented AI system is high-risk, the authorised representative performs the tasks of its mandate under Art. 22 and keeps the required documents available to the authorities.',
    requirements: [
      {
        text: 'Verify that the provider has carried out the conformity assessment',
        article: 'Art. 22(3)(a)',
      },
      {
        text: 'Keep the technical documentation and declaration of conformity available',
        article: 'Art. 22(3)(b)',
      },
      {
        text: 'Cooperate with competent authorities and provide documentation upon request',
        article: 'Art. 22(3)(c), (d)',
      },
      {
        text: 'Where applicable, comply with the registration obligations in Article 49(1) or, where the provider registers itself, ensure that the information referred to in Annex VIII Section A point 3 is correct',
        article: 'Art. 22(3)(e)',
      },
      {
        text: 'Terminate the mandate if the provider acts contrary to its obligations',
        article: 'Art. 22(4)',
      },
      {
        text: 'On termination of the mandate, immediately inform the relevant market surveillance authority and, where applicable, the relevant notified body, stating the reasons',
        article: 'Art. 22(4)',
      },
    ],
  },
  authorisedRepresentativeGpai: {
    id: 'authorisedRepresentativeGpai',
    title: 'Authorised Representative Obligations: General-Purpose AI Models',
    article: 'Art. 54',
    appliesTo: ['authorisedRepresentative'],
    deadlineKey: 'gpaiObligations',
    summary:
      'Authorised representatives of providers of general-purpose AI models perform the tasks of their mandate under Art. 54 towards the AI Office and the competent authorities. The article does not apply to open-source models that meet the conditions of Art. 54(6) and present no systemic risk.',
    requirements: [
      {
        text: 'Perform the tasks specified in the written mandate and provide the AI Office with a copy of the mandate upon request, in an official language of the institutions of the Union',
        article: 'Art. 54(3)',
      },
      {
        text: 'Verify that the technical documentation specified in Annex XI has been drawn up and that the provider has fulfilled all obligations under Article 53 and, where applicable, Article 55',
        article: 'Art. 54(3)(a)',
      },
      {
        text: 'Keep a copy of the technical documentation specified in Annex XI at the disposal of the AI Office and national competent authorities for 10 years after the model has been placed on the market, together with the contact details of the provider',
        article: 'Art. 54(3)(b)',
      },
      {
        text: 'Upon a reasoned request, provide the AI Office with all information and documentation necessary to demonstrate compliance with Chapter V',
        article: 'Art. 54(3)(c)',
      },
      {
        text: 'Upon a reasoned request, cooperate with the AI Office and competent authorities in any action concerning the model, including when it is integrated into AI systems',
        article: 'Art. 54(3)(d)',
      },
      {
        text: 'Ensure that the mandate empowers you to be addressed by the AI Office or the competent authorities, in addition to or instead of the provider, on all compliance issues',
        article: 'Art. 54(4)',
      },
      {
        text: 'Terminate the mandate if you consider or have reason to consider that the provider is acting contrary to its obligations, and immediately inform the AI Office about the termination and the reasons',
        article: 'Art. 54(5)',
      },
    ],
  },
  gpaiProvider: {
    id: 'gpaiProvider',
    title: 'GPAI Model Provider Obligations',
    article: 'Art. 53',
    appliesTo: ['provider'],
    deadlineKey: 'gpaiObligations',
    summary:
      'Providers of general-purpose AI models must provide technical documentation, policies, and training summaries. Free/open-source non-systemic GPAI models may be exempt from Art. 53(1)(a)-(b) only if the Art. 53(2) conditions are met. Models placed on the market before 2 August 2025 must comply by 2 August 2027 (Art. 111(3)).',
    requirements: [
      {
        text: 'Draw up and keep up-to-date technical documentation of the model',
        article: 'Art. 53(1)(a)',
      },
      {
        text: 'Draw up and keep up-to-date documentation for downstream providers',
        article: 'Art. 53(1)(b)',
      },
      {
        text: 'Put in place a policy to comply with EU copyright law',
        article: 'Art. 53(1)(c)',
      },
      {
        text: 'Draw up and make publicly available a sufficiently detailed summary of training content',
        article: 'Art. 53(1)(d)',
      },
      {
        text: 'Complete the Commission training-content summary template with provider identity and contact details and authorised representative where applicable; model and version identifiers, dependencies and Union market-placement dates; and modalities, broad training-data size ranges, content types, latest collection dates, languages and other general characteristics',
        article: 'Art. 53(1)(d)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'gpaiProviderTrainingSummaryGeneralInformation',
          label: 'GPAI summary general information',
          placeholder:
            'Reference the public summary version and record provider/contact details, authorised representative where applicable, every covered model/version, dependencies, placement dates, modalities, broad size ranges, content types, collection dates, languages and other characteristics…',
        },
      },
      {
        text: 'Complete the training-data source inventory with the main datasets, including public, licensed and other private datasets; crawler identity, purpose, behaviour, collection period, comprehensive web-scraping and online-source narrative and the relevant scraped website domains; and user data, synthetic data, model-distillation sources and other data sources',
        article: 'Art. 53(1)(d)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'gpaiProviderTrainingSummaryDataSources',
          label: 'GPAI summary data-source inventory',
          placeholder:
            'Reference main public, licensed and private datasets; crawlers, purpose/behaviour, periods, content/source narrative and relevant domains; user data; synthetic/distillation models; and all other sources…',
        },
      },
      {
        text: 'Document the training-data processing measures used to identify and respect text and data mining (TDM) rights reservations and to avoid or remove illegal content under Union law',
        article: 'Art. 53(1)(d)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'gpaiProviderTrainingSummaryProcessing',
          label: 'GPAI summary data-processing measures',
          placeholder:
            'Reference measures and protocols for identifying and respecting TDM rights reservations and the measures used to avoid or remove illegal content from training data…',
        },
      },
      {
        text: 'Make the accurate, comprehensive and good-faith summary publicly available no later than Union market placement on the provider official website and all public distribution channels; retain summary versions and update links; update for additional training data at six-month intervals or sooner where materially significant; cover modified models and model versions; and, for models placed on the market before 2 August 2025, publish by 2 August 2027 and clearly justify unavailable information or disproportionate retrieval burden',
        article: 'Art. 53(1)(d)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'gpaiProviderTrainingSummaryPublicationLifecycle',
          label: 'GPAI summary publication and lifecycle evidence',
          placeholder:
            'Reference official-website and distribution-channel URLs, publication/placement dates, summary versions and previous-version links, six-month/material update decisions, modified-model links and any pre-2-August-2025 information-gap justification against the 2-August-2027 deadline…',
        },
      },
      {
        text: 'Cooperate with the AI Office and national competent authorities',
        article: 'Art. 53(3)',
      },
    ],
  },
  gpaiProviderOpenSourceNonSystemic: {
    id: 'gpaiProviderOpenSourceNonSystemic',
    title: 'Open-Source Non-Systemic GPAI Provider Obligations',
    article: 'Art. 53(2)-(4)',
    appliesTo: ['provider'],
    deadlineKey: 'gpaiObligations',
    summary:
      'Free/open-source GPAI models without systemic risk are exempt from the Art. 53(1)(a)-(b) documentation duties only where licence and model-parameter transparency conditions are met; copyright policy, training-content summary, and cooperation duties remain relevant. Models placed on the market before 2 August 2025 must comply by 2 August 2027 (Art. 111(3)).',
    requirements: [
      {
        text: 'Verify that the model is released under a free/open-source licence allowing access, usage, modification and distribution',
        article: 'Art. 53(2)',
      },
      {
        text: 'Verify that parameters, weights, architecture and model-usage information are publicly available before relying on the documentation exemption',
        article: 'Art. 53(2)',
      },
      {
        text: 'Put in place a policy to comply with EU copyright law',
        article: 'Art. 53(1)(c)',
      },
      {
        text: 'Draw up and make publicly available a sufficiently detailed summary of training content',
        article: 'Art. 53(1)(d)',
      },
      {
        text: 'Complete the Commission training-content summary template with provider identity and contact details and authorised representative where applicable; model and version identifiers, dependencies and Union market-placement dates; and modalities, broad training-data size ranges, content types, latest collection dates, languages and other general characteristics',
        article: 'Art. 53(1)(d)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'gpaiOpenSourceTrainingSummaryGeneralInformation',
          label: 'Open-source GPAI summary general information',
          placeholder:
            'Reference the public summary version and record provider/contact details, authorised representative where applicable, every covered model/version, dependencies, placement dates, modalities, broad size ranges, content types, collection dates, languages and other characteristics…',
        },
      },
      {
        text: 'Complete the training-data source inventory with the main datasets, including public, licensed and other private datasets; crawler identity, purpose, behaviour, collection period, comprehensive web-scraping and online-source narrative and the relevant scraped website domains; and user data, synthetic data, model-distillation sources and other data sources',
        article: 'Art. 53(1)(d)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'gpaiOpenSourceTrainingSummaryDataSources',
          label: 'Open-source GPAI summary data-source inventory',
          placeholder:
            'Reference main public, licensed and private datasets; crawlers, purpose/behaviour, periods, content/source narrative and relevant domains; user data; synthetic/distillation models; and all other sources…',
        },
      },
      {
        text: 'Document the training-data processing measures used to identify and respect text and data mining (TDM) rights reservations and to avoid or remove illegal content under Union law',
        article: 'Art. 53(1)(d)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'gpaiOpenSourceTrainingSummaryProcessing',
          label: 'Open-source GPAI summary data-processing measures',
          placeholder:
            'Reference measures and protocols for identifying and respecting TDM rights reservations and the measures used to avoid or remove illegal content from training data…',
        },
      },
      {
        text: 'Make the accurate, comprehensive and good-faith summary publicly available no later than Union market placement on the provider official website and all public distribution channels; retain summary versions and update links; update for additional training data at six-month intervals or sooner where materially significant; cover modified models and model versions; and, for models placed on the market before 2 August 2025, publish by 2 August 2027 and clearly justify unavailable information or disproportionate retrieval burden',
        article: 'Art. 53(1)(d)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'gpaiOpenSourceTrainingSummaryPublicationLifecycle',
          label: 'Open-source GPAI summary publication and lifecycle evidence',
          placeholder:
            'Reference official-website and distribution-channel URLs, publication/placement dates, summary versions and previous-version links, six-month/material update decisions, modified-model links and any pre-2-August-2025 information-gap justification against the 2-August-2027 deadline…',
        },
      },
      {
        text: 'Cooperate with the AI Office and national competent authorities',
        article: 'Art. 53(3)',
      },
      {
        text: 'Use approved codes of practice or other adequate means to demonstrate compliance where available',
        article: 'Art. 53(4), Art. 56',
      },
    ],
  },
  gpaiSystemicRisk: {
    id: 'gpaiSystemicRisk',
    title: 'GPAI Model with Systemic Risk — Additional Obligations',
    article: 'Art. 52(1), Art. 55',
    appliesTo: ['provider'],
    deadlineKey: 'gpaiObligations',
    summary:
      'Providers of GPAI models with systemic risk must notify the Commission, evaluate and test the model, and provide additional safeguards. Models placed on the market before 2 August 2025 must comply by 2 August 2027 (Art. 111(3)).',
    requirements: [
      {
        text: 'Notify the Commission without delay, and in any event within two weeks, once the model has high-impact capabilities under Art. 51(1)(a) or it becomes known that it will have them',
        article: 'Art. 52(1)',
      },
      {
        text: 'Perform model evaluation including adversarial testing',
        article: 'Art. 55(1)(a)',
      },
      {
        text: 'Assess and mitigate possible systemic risks',
        article: 'Art. 55(1)(b)',
      },
      {
        text: 'Track, document, and report serious incidents to the AI Office',
        article: 'Art. 55(1)(c)',
      },
      {
        text: 'Ensure an adequate level of cybersecurity protection',
        article: 'Art. 55(1)(d)',
      },
      {
        text: 'Use approved codes of practice or other adequate means to demonstrate compliance where available',
        article: 'Art. 55(2), Art. 56',
      },
    ],
  },
  specialCategoryBiasSafeguardsCurrent: {
    id: 'specialCategoryBiasSafeguardsCurrent',
    title: 'High-Risk Provider — Special-Category Data Safeguards',
    article: 'Art. 10(5)',
    appliesTo: ['provider', 'productManufacturer'],
    deadlineKey: 'highRiskContextual',
    legalLayer: 'current-law',
    bindingLevel: 'binding-current-law',
    supersededOnAmendmentEntryIntoForce: true,
    summary:
      'Regulation (EU) 2026/1744 relocated the former Art. 10(5) provider route to Art. 4a(1). These historical Art. 10(5) controls are retained only for traceable re-attestation and are superseded in the published in-force assessment.',
    requirements: [
      {
        text: 'Confirm that the organisation is the provider of a high-risk AI system and that processing is limited to bias detection and correction under Art. 10(2)(f) and (g)',
        article: 'Art. 10(5)',
      },
      {
        text: 'Demonstrate strict necessity and that bias detection and correction cannot be effectively fulfilled by processing other data, including synthetic or anonymised data',
        article: 'Art. 10(5)(a)',
      },
      {
        text: 'Apply technical re-use limitations and state-of-the-art security and privacy-preserving measures, including pseudonymisation',
        article: 'Art. 10(5)(b)',
      },
      {
        text: 'Implement strict access controls, access documentation and confidentiality obligations so only authorised persons can access the data',
        article: 'Art. 10(5)(c)',
      },
      {
        text: 'Prevent transmission, transfer or other access by third parties',
        article: 'Art. 10(5)(d)',
      },
      {
        text: 'Delete the data when the bias is corrected or the applicable retention period ends, whichever occurs first',
        article: 'Art. 10(5)(e)',
      },
      {
        text: 'Record why the processing was strictly necessary and why other data could not achieve the objective in the applicable record of processing activities',
        article: 'Art. 10(5)(f)',
      },
      {
        text: 'Retain the separate GDPR, EUDPR or LED legal-basis and compliance analysis; Art. 10(5) does not displace applicable Union data-protection law',
        article: 'Art. 10(5)',
      },
    ],
  },
  specialCategoryBiasSafeguards: {
    id: 'specialCategoryBiasSafeguards',
    title: 'Special-Category Data for Bias Detection and Correction — Safeguards',
    article: 'Art. 4a (Digital Omnibus)',
    appliesTo: ['provider', 'deployer'],
    deadlineKey: 'omnibusEntryIntoForce',
    legalLayer: 'in-force',
    bindingLevel: 'binding-amending-law',
    summary:
      'Article 4a, inserted by Regulation (EU) 2026/1744, creates a narrowly framed legal basis for exceptional processing of special categories of personal data for bias detection and correction. It does not itself create a duty for providers or deployers covered by Art. 4a(2) to conduct bias detection or correction.',
    requirements: [
      {
        text: 'Identify whether the organisation acts as provider of a high-risk AI system under Art. 4a(1), or as a provider/deployer covered by the optional Art. 4a(2) route',
        article: 'Art. 4a(1), Art. 4a(2)',
      },
      {
        text: 'Demonstrate that processing special-category data is strictly necessary for bias detection and correction and cannot be effectively achieved with other data, including synthetic or anonymised data',
        article: 'Art. 4a(1)(a), Art. 4a(2)',
      },
      {
        text: 'Apply technical re-use limitations and state-of-the-art security and privacy-preserving measures, including pseudonymisation',
        article: 'Art. 4a(1)(b)',
      },
      {
        text: 'Implement strict access controls, access documentation and confidentiality obligations so only authorised persons can access the data',
        article: 'Art. 4a(1)(c)',
      },
      {
        text: 'Prevent transmission, transfer or other access by third parties',
        article: 'Art. 4a(1)(d)',
      },
      {
        text: 'Delete the data when the bias is corrected or the applicable retention period ends, whichever occurs first',
        article: 'Art. 4a(1)(e)',
      },
      {
        text: 'Record in the applicable record of processing activities why the processing was strictly necessary and why other data could not achieve the objective',
        article: 'Art. 4a(1)(f)',
      },
      {
        text: 'For Art. 4a(2), document the likely health, safety, fundamental-rights or prohibited-discrimination impact and record that the provision creates no duty to conduct bias detection or correction',
        article: 'Art. 4a(2)',
      },
    ],
  },
  nciiCsamFutureProhibitionReview: {
    id: 'nciiCsamFutureProhibitionReview',
    title: 'NCII / CSAM Generation - Review of the Prohibitions',
    article: 'Art. 5(1)(ba), Art. 5(1)(bb), Art. 5(1a), Art. 5(1b)',
    appliesTo: ['provider', 'deployer', 'importer', 'distributor', 'productManufacturer'],
    deadlineKey: 'prohibitedNciiCsamTransition',
    legalLayer: 'in-force',
    bindingLevel: 'binding-amending-law',
    provisionApplicableFrom: '2026-12-02',
    summary:
      'Regulation (EU) 2026/1744 adds prohibitions concerning non-consensual intimate imagery (NCII) and child sexual abuse material (CSAM), applicable since 2 December 2026. Document which facts relating to placing on the market, putting into service or use trigger or rule out these prohibitions.',
    requirements: [
      {
        text: 'Separate facts on placing on the market or putting into service (intended purpose or reasonably foreseeable and reproducible outcome) from facts on use by the deployer (purposeful use for the prohibited generation or manipulation)',
        article: 'Art. 5(1a)',
      },
      {
        text: 'For NCII, document whether the identifiable person gave freely given, specific, informed, unambiguous and explicit consent for the generation or manipulation',
        article: 'Art. 5(1)(ba)',
      },
      {
        text: 'For CSAM, document the Directive 2011/93/EU material/performance classification and whether a national-law “without right” defence applies',
        article: 'Art. 5(1)(bb)',
      },
      {
        text: 'For providers, document intended purpose, design, training, architecture, capabilities and user-facing functionality relevant to foreseeable and reproducible misuse',
        article: 'Art. 5(1a)(a)',
      },
      {
        text: 'For providers, evidence reasonable and adequate technical safety measures and other safeguards that reliably prevent and correct observed or reported misuse',
        article: 'Art. 5(1a)(a)(ii)',
      },
      {
        text: 'For deployers, document whether the system is used for the purpose of generating or manipulating the relevant material or performance',
        article: 'Art. 5(1a)(b)',
      },
      {
        text: 'For NCII manipulation, assess the narrow Art. 5(1b) carve-out concerning changes that do not increase exposure or alter the nature of depicted sexual activity',
        article: 'Art. 5(1b)',
      },
      {
        text: 'Review the prohibition decision against the additional Art. 5 prohibitions that have applied since 2 December 2026',
        article: 'Art. 5(1)(ba), Art. 5(1)(bb), Art. 5(1a), Art. 5(1b), Art. 113 third para. (a)',
      },
    ],
  },
  sectoralEquivalenceReview: {
    id: 'sectoralEquivalenceReview',
    title: 'Annex I Section A — Sectoral Equivalence Review',
    article: 'Art. 2(13) (Digital Omnibus)',
    appliesTo: ['provider', 'deployer', 'importer', 'distributor', 'productManufacturer'],
    deadlineKey: 'omnibusEntryIntoForce',
    legalLayer: 'in-force',
    bindingLevel: 'binding-amending-law',
    summary:
      'Regulation (EU) 2026/1744 permits delegated acts to limit specific AI Act requirements for identified Annex I Section A systems where sectoral law provides equivalent or higher protection. No limitation or waiver may be assumed before the relevant delegated act identifies the system, duties, conditions and scope.',
    requirements: [
      {
        text: 'Identify the exact Annex I Section A product law and the AI system or product in scope',
        article: 'Art. 2(13)',
      },
      {
        text: 'Map the potentially overlapping AI Act duties in Articles 9 to 15 and 17 to 25 to the sectoral requirements',
        article: 'Art. 2(13)',
      },
      {
        text: 'Do not limit any AI Act duty unless a Commission delegated act expressly identifies the system, duty, conditions and scope',
        article: 'Art. 2(13), Art. 97',
      },
      {
        text: 'Evidence that the sectoral requirement provides equivalent or higher protection and that the limitation does not reduce overall AI Act protection',
        article: 'Art. 2(13)(a), Art. 2(13)(b)',
      },
    ],
  },
  craArticle15Presumption: {
    id: 'craArticle15Presumption',
    title: 'Cyber Resilience Act — Art. 15 Presumption of Conformity',
    article: 'Art. 42(3); Regulation (EU) 2024/2847, Art. 12(1)',
    appliesTo: ['provider', 'productManufacturer', 'importer', 'distributor'],
    deadlineKey: 'omnibusEntryIntoForce',
    legalLayer: 'in-force',
    bindingLevel: 'binding-amending-law',
    summary:
      'For high-risk AI systems within the Cyber Resilience Act, Regulation (EU) 2026/1744 provides that satisfaction of the CRA Art. 12(1) conditions creates a presumption only for the AI Act Art. 15 cybersecurity requirements covered by the CRA EU declaration of conformity.',
    requirements: [
      {
        text: 'Confirm that the assessed high-risk AI system falls within Regulation (EU) 2024/2847 (Cyber Resilience Act)',
        article: 'Art. 42(3)',
      },
      {
        text: 'Verify and retain evidence that the conditions in CRA Article 12(1) are fulfilled',
        article: 'Regulation (EU) 2024/2847, Art. 12(1)',
      },
      {
        text: 'Map the CRA EU declaration of conformity, or relevant parts, to the exact cybersecurity requirements in AI Act Article 15',
        article: 'Art. 42(3), Art. 15',
      },
      {
        text: 'Limit the presumption to covered Article 15 cybersecurity requirements; do not treat CRA conformity as a waiver of other AI Act duties',
        article: 'Art. 42(3)',
      },
    ],
  },
  smeProportionality: {
    id: 'smeProportionality',
    title: 'SME Proportionality and Support',
    article: 'Art. 3(14a), Art. 11(1), Art. 17(2), Art. 62, Art. 99(6)',
    appliesTo: ['provider', 'deployer', 'importer', 'distributor', 'productManufacturer'],
    deadlineKey: 'generalApplication',
    legalLayer: 'current-law',
    bindingLevel: 'binding-current-law',
    summary:
      'The current AI Act provides SME-focused simplified documentation, support, sandbox access, communication and penalty safeguards. SME status does not reduce substantive safety, fundamental-rights or other compliance requirements.',
    requirements: [
      {
        text: 'Document SME status against Recommendation 2003/361/EC and retain the supporting enterprise data',
        article: 'Art. 3(14a), Recommendation 2003/361/EC',
      },
      {
        text: 'Use the Commission simplified Annex IV technical-documentation form when available and applicable',
        article: 'Art. 11(1)',
      },
      {
        text: 'Record use of SME-targeted guidance, dedicated communication channels, training, sandbox access or reduced participation fees where relevant',
        article: 'Art. 62',
      },
      {
        text: 'Scale implementation of the quality management system proportionately to organisational size without reducing the required level of protection or compliance',
        article: 'Art. 17(2)',
      },
      {
        text: 'For penalty exposure, apply the SME ceiling rule and document the relevant percentage and fixed-amount comparison',
        article: 'Art. 99(6)',
      },
    ],
  },
  smcProportionality: {
    id: 'smcProportionality',
    title: 'Small Mid-Cap (SMC) Proportionality and Support',
    article: 'Art. 3(14b), Art. 11(1), Art. 17(2), Art. 57(3a), Art. 99(6a)',
    appliesTo: ['provider', 'deployer', 'importer', 'distributor', 'productManufacturer'],
    deadlineKey: 'omnibusEntryIntoForce',
    legalLayer: 'in-force',
    bindingLevel: 'binding-amending-law',
    summary:
      'Regulation (EU) 2026/1744 extends selected proportionality, simplified-documentation, support and penalty safeguards to small mid-cap enterprises (SMCs) as defined by Recommendation (EU) 2025/1099. The classification does not lower the required level of protection.',
    requirements: [
      {
        text: 'Document the SMC classification against Recommendation (EU) 2025/1099 and the relevant enterprise data',
        article: 'Art. 3(14b)',
      },
      {
        text: 'Use the Commission simplified Annex IV technical-documentation form when available and when the organisation elects that route',
        article: 'Art. 11(1)',
      },
      {
        text: 'Scale quality-management implementation proportionately to organisational size without reducing the required rigour or protection',
        article: 'Art. 17(2)',
      },
      {
        text: 'Record use of SMC-targeted support where relevant, such as simplified technical documentation, priority access to the Union-level AI regulatory sandbox and guidance',
        article: 'Art. 11(1), Art. 57(3a), Art. 57(9)(e), Art. 70(8), Art. 96(1)',
      },
      {
        text: 'For penalty exposure, record that the SMC rule applicable since 27 July 2026 uses the lower of the applicable percentage or fixed amount for Art. 99(4) and (5) fines',
        article: 'Art. 99(6a)',
      },
    ],
  },
  significantDesignChangeReview: {
    id: 'significantDesignChangeReview',
    title: 'Legacy High-Risk System — Significant Design Change Review',
    article: 'Art. 111(2) (Digital Omnibus)',
    appliesTo: ['provider', 'deployer', 'importer', 'distributor', 'productManufacturer'],
    deadlineKey: 'omnibusEntryIntoForce',
    legalLayer: 'in-force',
    bindingLevel: 'binding-amending-law',
    summary:
      'Regulation (EU) 2026/1744 clarifies the legacy-system transition by reference to the type and model first placed on the market or put into service before the applicable Chapter III date, with full compliance triggered by significant design changes from that date. Public-authority systems retain the 2 August 2030 backstop.',
    requirements: [
      {
        text: 'Record the type/model identifier and the date on which its first unit was placed on the market or put into service in the Union',
        article: 'Art. 111(2)',
      },
      {
        text: 'Freeze and retain a design baseline at the applicable Chapter III date',
        article: 'Art. 111(2)',
      },
      {
        text: 'Assess every post-baseline change for significance and document the design-change decision',
        article: 'Art. 111(2)',
      },
      {
        text: 'When a significant design change occurs, trigger full high-risk compliance including the applicable conformity-assessment route',
        article: 'Art. 111(2)',
      },
      {
        text: 'For high-risk systems intended for use by public authorities, retain the separate compliance backstop of 2 August 2030',
        article: 'Art. 111(2)',
      },
    ],
  },
  nationalAuthorityRouting: {
    id: 'nationalAuthorityRouting',
    title: 'National Competent-Authority Routing',
    article: 'Art. 70, Art. 74, Art. 77',
    appliesTo: [
      'provider',
      'deployer',
      'importer',
      'distributor',
      'productManufacturer',
      'authorisedRepresentative',
    ],
    deadlineKey: 'governanceAuthorities',
    legalLayer: 'current-law',
    bindingLevel: 'binding-current-law',
    summary:
      'Under the current AI Act, Member States designate competent authorities, market-surveillance responsibilities follow Article 74 (including sectoral product-law allocation), and listed fundamental-rights authorities obtain AI Act documentation through the market-surveillance authority under Article 77, which can request it from the provider or deployer and organises technical testing if that documentation is insufficient.',
    requirements: [
      {
        text: 'Identify the designated national notifying authority and market-surveillance authority for every relevant Member State',
        article: 'Art. 70',
      },
      {
        text: 'Determine the competent market-surveillance authority, including any sector-specific product-safety, financial-services or data-protection allocation that applies to the system and use case',
        article: 'Art. 74',
      },
      {
        text: 'Record the relevant fundamental-rights authority and a controlled process for answering documentation requests of the market-surveillance authority on its behalf and for technical testing organised by the market-surveillance authority',
        article: 'Art. 77(1), Art. 77(1a), Art. 77(3)',
      },
      {
        text: 'Maintain current routing contacts, escalation ownership and evidence of cooperation with the competent authorities',
        article: 'Art. 70, Art. 74, Art. 77',
      },
    ],
  },
  authorityRouting: {
    id: 'authorityRouting',
    title: 'Competent Authority and AI Office Routing',
    article: 'Art. 75, Art. 75a–75d, Art. 77 (Digital Omnibus)',
    appliesTo: [
      'provider',
      'deployer',
      'importer',
      'distributor',
      'productManufacturer',
      'authorisedRepresentative',
    ],
    deadlineKey: 'omnibusEntryIntoForce',
    legalLayer: 'in-force',
    bindingLevel: 'binding-amending-law',
    summary:
      'Regulation (EU) 2026/1744 expands and clarifies exclusive AI Office supervision for specified same-provider GPAI-based systems and VLOP/VLOSE systems, while preserving enumerated exclusions and national-authority routes.',
    requirements: [
      {
        text: 'Record whether the AI system is based on a GPAI model developed by the same provider or by providers in the same undertaking',
        article: 'Art. 75(1)(a)',
      },
      {
        text: 'Record whether the system constitutes or is integrated into a designated very large online platform or very large online search engine',
        article: 'Art. 75(1)(b)',
      },
      {
        text: 'Check the Annex I, Annex III point 2, specified law-enforcement/border/financial and administration-of-justice exclusions before routing to the AI Office',
        article: 'Art. 75(1)(a)(i)–(iv)',
      },
      {
        text: 'For deployers, verify whether the deployer is also the provider or forms part of the same undertaking before applying exclusive AI Office competence',
        article: 'Art. 75(1)',
      },
      {
        text: 'Route serious-incident reporting for an in-scope high-risk provider to the AI Office and retain the national market-surveillance hand-off',
        article: 'Art. 75(1a), Art. 73',
      },
      {
        text: 'Record the competent national market-surveillance and fundamental-rights authorities for cases outside exclusive AI Office competence',
        article: 'Art. 74, Art. 77',
      },
      {
        text: 'Maintain an investigation-response owner for information requests, inspections, commitments and corrective decisions under the AI Office enforcement procedure',
        article: 'Art. 75a–75d',
      },
    ],
  },
  annexISectionBLimited: {
    id: 'annexISectionBLimited',
    title: 'Annex I Section B — Limited AI Act Scope Review',
    article: 'Art. 2(2), Art. 6(1)',
    appliesTo: ['provider', 'deployer', 'importer', 'distributor', 'productManufacturer'],
    deadlineKey: 'requiresLegalClassification',
    summary:
      'For Article 6(1) high-risk AI systems related to Annex I Section B products, the AI Act applies only through the limited provisions listed in Art. 2(2); sector-specific product law remains decisive.',
    requirements: [
      {
        text: 'Confirm the applicable Annex I Section B sector law and the third-party conformity-assessment route',
        article: 'Art. 6(1)',
      },
      {
        text: 'Treat Chapter III high-risk obligations as legal-review dependent unless another high-risk path applies',
        article: 'Art. 2(2)',
      },
      {
        text: 'Document the product-law basis and the AI Act provisions that remain applicable',
        article: 'Art. 2(2), Art. 6(1)',
      },
    ],
  },
  transparencyNaturalPersons: {
    id: 'transparencyNaturalPersons',
    title: 'Transparency — Interaction with Natural Persons',
    article: 'Art. 50(1)',
    appliesTo: ['provider'],
    deadlineKey: 'transparencyRules',
    summary:
      'AI systems interacting with natural persons must disclose that the person is interacting with an AI system.',
    requirements: [
      {
        text: 'Unless the objective-obviousness or law-enforcement exception applies, inform natural persons that they are interacting with an AI system; otherwise cross-reference the documented exception basis',
        article: 'Art. 50(1)',
        evidence: {
          key: 'naturalPersonDisclosure',
          label: 'Interaction disclosure evidence',
          placeholder:
            'Reference the notice, UI location, first-interaction trigger and retained proof, or cross-reference the approved obviousness or law-enforcement exception analysis…',
        },
      },
      {
        text: 'Where the Article 50(1) information duty applies, provide the information in a clear and distinguishable manner; otherwise cross-reference the documented exception basis',
        article: 'Art. 50(5)',
        evidence: {
          key: 'naturalPersonClarityAccessibility',
          label: 'Clarity and accessibility evidence',
          placeholder:
            'Describe language, accessibility review and distinguishability testing, or cross-reference the approved obviousness or law-enforcement exception analysis…',
        },
      },
      {
        text: 'Where the Article 50(1) information duty applies, provide the information at the latest at the time of first interaction or exposure; otherwise cross-reference the documented exception basis',
        article: 'Art. 50(5)',
      },
      {
        text: 'Before relying on the law-enforcement exception, identify each particular deployment covered by the exception and document its specific legal authorisation, criminal-offence purpose, safeguards and that the system is not available to the public for reporting offences; retain the information duty for every other deployment or purpose',
        article: 'Art. 50(1)',
        evidence: {
          key: 'naturalPersonLawEnforcementException',
          label: 'Law-enforcement exception basis',
          placeholder:
            'Record the deployment/use inventory, specific authorisation, purpose limitation, safeguards, whether the system is available for the public to report a criminal offence, unaffected uses, owner and approval reference, or state “not applicable”…',
        },
      },
      {
        text: 'Document the final Commission Guidelines scope test: AI-system status; intended use and capability for a genuine bidirectional exchange, which can include a single prompt-and-response; whether the AI output itself reaches the natural person directly; and actual interaction with natural persons; exclude only genuinely mediated human-agent assistance, not a merely possible human intervention, and for mixed services identify direct AI outputs unless appropriately human-reviewed and sent by the main human interlocutor; record why background or machine-to-machine processing is excluded',
        article: 'Art. 50(1)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'naturalPersonInteractionScope',
          label: 'Direct-interaction scope analysis',
          placeholder:
            'Record the interaction design, one-turn or sustained exchange, human audience, direct AI-output path, mediated/human-review path, main interlocutor and any background/M2M exclusions…',
        },
      },
      {
        text: 'Where the Article 50(1) information duty applies, for an AI agent acting on behalf of another person disclose its artificial nature and the person represented during direct natural-person interactions; if the provider cannot reliably determine such interactions before market placement or putting into service, implement an architecture-level disclosure trigger for every situation reasonably likely to involve a natural person; disclose to the instructing person at key steps and at every new interaction; otherwise cross-reference the documented exception basis',
        article: 'Art. 50(1), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'naturalPersonAgentDisclosure',
          label: 'AI-agent representation disclosure',
          placeholder:
            'Reference the agent notice, represented person, architecture-level interaction trigger, instructing-person notices at every key step and every-new-interaction test evidence, or cross-reference the approved exception analysis…',
        },
      },
      {
        text: 'Where the Article 50(1) information duty applies, design and validate an in-context interaction disclosure that remains effective and consistent throughout the system lifecycle; do not rely only on terms and conditions, URLs, documentation, machine-readable metadata, ambiguous or general notices, or technical descriptions; adapt the disclosure for children and other vulnerable or foreseeable audiences, repeat it in riskier or sustained contexts, and trigger it when a person asks about or appears confused by the artificial origin of the interaction; otherwise cross-reference the documented exception basis',
        article: 'Art. 50(1), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'naturalPersonLifecycleDisclosure',
          label: 'Lifecycle and audience disclosure validation',
          placeholder:
            'Reference in-context UI/audio evidence, lifecycle ownership, vulnerable-audience and accessibility tests, reminder rules, nature/origin query handling and confusion-trigger tests, or cross-reference the approved exception analysis…',
        },
      },
      {
        text: 'Before relying on objective obviousness, assess and demonstrate that an average member of the intended and reasonably foreseeable audience would have almost no doubt about the artificial nature of the direct interaction, considering audience composition, AI literacy and vulnerable groups together with the interface, voice, embodiment, wording, circumstances and context of use',
        article: 'Art. 50(1)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'naturalPersonObviousnessException',
          label: 'Objective-obviousness exception evidence',
          placeholder:
            'Reference intended and foreseeable audiences, AI-literacy and vulnerable-group analysis, UI/voice/embodiment and contextual evidence, almost-no-doubt test results and legal approval, or state “not applicable”…',
        },
      },
    ],
  },
  transparencySyntheticContent: {
    id: 'transparencySyntheticContent',
    title: 'Transparency — Synthetic Content',
    article: 'Art. 50(2), Art. 50(5)',
    appliesTo: ['provider'],
    deadlineKey: 'transparencyMarkingContextual',
    summary:
      'Providers of AI systems, including GPAI-based systems, that generate or manipulate synthetic audio, image, video or text content must mark outputs in a machine-readable format unless a statutory exception applies. The final EU Code of Practice on marking and labelling is voluntary and, even after a Commission adequacy assessment, does not create a presumption of conformity.',
    requirements: [
      {
        text: 'Where no documented scope exclusion, statutory exception or applicable final-guidance treatment permits omission, mark AI-generated or manipulated output in a machine-readable format; otherwise cross-reference the recorded basis for omission',
        article: 'Art. 50(2)',
        evidence: {
          key: 'syntheticTechnicalMarking',
          label: 'Technical marking implementation',
          placeholder:
            'Describe the marking technology, insertion point, content scope, version and verification artifact, or cross-reference the approved scope exclusion, statutory exception or guidance-treatment analysis…',
        },
      },
      {
        text: 'Where the Article 50(2) marking and detection duty applies, verify that output is detectable as artificially generated or manipulated; otherwise cross-reference the recorded basis for omission',
        article: 'Art. 50(2)',
        evidence: {
          key: 'syntheticDetectability',
          label: 'Detectability test evidence',
          placeholder:
            'Reference detectors, test corpus, success criteria, results, false-positive/negative limits and date, or cross-reference the approved omission analysis…',
        },
      },
      {
        text: 'Where the Article 50(2) marking and detection duty applies, ensure technical solutions are effective, interoperable, robust and reliable; otherwise cross-reference the recorded basis for omission',
        article: 'Art. 50(2)',
        evidence: {
          key: 'syntheticRobustnessInteroperability',
          label: 'Effectiveness, interoperability and robustness evidence',
          placeholder:
            'Reference interoperability profiles, robustness tests, removal/resizing/transcoding tests and residual limits, or cross-reference the approved omission analysis…',
        },
      },
      {
        text: 'Where the Article 50(2) marking and detection duty applies, consider the characteristics and limitations of each covered content type; otherwise cross-reference the recorded basis for omission',
        article: 'Art. 50(2)',
        evidence: {
          key: 'syntheticContentTypeCoverage',
          label: 'Content-type coverage and limitations',
          placeholder:
            'Map audio, image, video and text support, unsupported formats and compensating measures, or cross-reference the approved omission analysis…',
        },
      },
      {
        text: 'Before omitting marking or detection, assess each output separately: standard editing must only assist preparation of existing content, create no new content and make no material change to substance, meaning, style or intent; a no-substantial-alteration conclusion requires a case-specific format, medium, style, meaning and intent analysis; a mixed-use system is exempt only for qualifying outputs; and law-enforcement reliance requires a particular-output inventory, specific Union or national authorisation to detect, prevent, investigate or prosecute criminal offences, purpose limitation and applicable safeguards, while every other output or purpose remains subject to the duty',
        article: 'Art. 50(2)',
        evidence: {
          key: 'syntheticMarkingException',
          label: 'Marking exception analysis',
          placeholder:
            'Record the output-by-output exception, editing or alteration facts, specific law-enforcement authorisation and safeguards where relevant, legal owner and approval reference, or state “not applicable”…',
        },
      },
      {
        text: 'If the AI system was placed on the market before 2 August 2026, comply with the Article 50(2) machine-readable marking duty by 2 December 2026 and document the first market-placement date',
        article: 'Art. 111(4), Art. 50(2)',
        legalLayer: 'in-force',
        bindingLevel: 'binding-amending-law',
        evidence: {
          key: 'syntheticLegacyPlacementDate',
          label: 'Legacy market-placement evidence',
          placeholder:
            'Reference the first market-placement evidence, type/model, date and the Article 111(4) decision…',
        },
      },
      {
        text: 'Record whether the provider follows or has signed Section 1 of the EU Transparency Code and retain the code version; 27 July 2026 at 18:00 CEST is only the optional cut-off for the initial signatory list and signing remains possible afterwards',
        article:
          'Art. 50(7), EU Code of Practice on marking and labelling, Section 1; Commission signing FAQ (17 July 2026)',
        controlType: 'voluntary-code-evidence',
        bindingLevel: 'voluntary-non-conclusive',
        completionRequired: false,
        codeSection: 'section-1-provider',
        displayMode: 'implementation-support-only',
        hiddenFromPublishedAssessment: true,
        evidence: {
          key: 'transparencyCodeSignature',
          label: 'Transparency Code status and signature',
          placeholder:
            'Record non-signatory/signatory status, signature date, code version, commitments used and any alternative approach…',
        },
      },
      {
        text: 'Where Article 50(5) information is required for an Article 50(2) output, provide the human-readable detection result clearly, distinguishably and accessibly at the moment an exposed person chooses to verify the output’s origin; otherwise cross-reference the recorded basis for omission',
        article: 'Art. 50(5)',
        // The Digital Omnibus grace for systems already on the market concerns the Art. 50(2)
        // machine-readable marking duty only. Art. 50(5) retains the statutory
        // 2 August 2026 application date even for a pre-existing system.
        provisionApplicableFrom: '2026-08-02',
        evidence: {
          key: 'syntheticDisclosureAccessibility',
          label: 'Detection-result timing and accessibility evidence',
          placeholder:
            'Reference the verification-access route, human-readable detection result, response timing, clarity/distinguishability and accessibility tests, or cross-reference the approved omission analysis…',
        },
      },
      {
        text: 'Inventory output families and document the final Commission Guidelines scope analysis, including mixed human and AI-generated or manipulated material; multimodal content; 3D audio, images and video; VR, AR and MR; digital twins; and human-perceivable content outputs of AI agents, marking both audio and video components where applicable; separately assess simple data processing, mere reproduction or arrangement, unaltered observations or transmissions, non-perceptible content, short sequences of numbers, symbols or letters, source code, exclusively machine-to-machine output, non-final closed-loop output, point clouds or 3D meshes, and non-perceptible agent actions',
        article: 'Art. 50(2)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'syntheticOutputScopeInventory',
          label: 'Synthetic-output scope inventory',
          placeholder:
            'List all positive and excluded output families, modalities and mixed content, human exposure, final/non-final status, 3D/immersive/digital-twin and agent paths, audio/video components, M2M paths and the documented scope conclusion for each…',
        },
      },
      {
        text: 'Before relying on the narrow B2B or industrial no-marking treatment described in the final Commission Guidelines, evidence cumulatively that the output is strictly technical; is intended to be perceived and processed only by a limited predefined number of natural persons acting professionally within the organisations of the provider and deployer; is neither intended to be shared outside the company nor usable by external persons; and is protected against reasonably foreseeable misuse by appropriate safeguards',
        article: 'Art. 50(2)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'syntheticB2bIndustrialTreatment',
          label: 'B2B/industrial treatment analysis',
          placeholder:
            'Record technical purpose, predefined internal professional recipients, no-external-sharing/no-external-use design, misuse safeguards and approval…',
        },
      },
      {
        text: 'For real-time output, document that the content is ephemeral and consumed immediately without being recorded, stored or disseminated further; also document why marking is not technically feasible and how exposed persons are informed that the content is AI-generated or manipulated through an in-experience or session-level disclosure before relying on the treatment described in the final Commission Guidelines',
        article: 'Art. 50(2), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'syntheticEphemeralOutputTreatment',
          label: 'Ephemeral-output treatment analysis',
          placeholder:
            'Describe immediate consumption, controls preventing recording/storage/further dissemination, marking feasibility, the AI-generated/manipulated-content notice, timing and retained test evidence…',
        },
      },
      {
        text: 'When relying on the absence of retroactive marking for an Article 50(2) output generated or manipulated before 2 August 2026, retain reliable contemporaneous evidence of the generation or manipulation date and the affected output inventory separately from the system market-placement date',
        article: 'Art. 50(2), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'syntheticPreApplicationOutputDate',
          label: 'Pre-application output-date evidence',
          placeholder:
            'Reference reliable contemporaneous generation/manipulation date evidence, the affected output inventory, system market-placement date and the non-retroactivity decision…',
        },
      },
      {
        text: 'Where the Article 50(2) or (5) duty applies and the provider does not adhere to Transparency Code Section 1, document a gap analysis against the relevant Code measures and the alternative adequate means used to demonstrate compliance; otherwise cross-reference the recorded non-applicability basis',
        article: 'Art. 50(2), Art. 50(5), Art. 50(7)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'syntheticNonSignatoryAlternativeMeans',
          label: 'Provider non-signatory alternative means',
          placeholder:
            'Reference the Section 1 gap analysis, alternative controls, validation results, accountable owner and review date, or cross-reference the approved non-applicability analysis…',
        },
      },
      {
        text: 'Where the Article 50(2) marking and detection duty applies, provide for every marking solution a corresponding detection route that is available to persons potentially exposed to the content and produces human-readable generated-or-manipulated results; validate any upstream or third-party marking and detection dependency while retaining provider responsibility; otherwise cross-reference the recorded basis for omission',
        article: 'Art. 50(2), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'syntheticDetectionAvailability',
          label: 'Detection availability and dependency evidence',
          placeholder:
            'Reference the exposed-person detection route, human-readable result examples, availability/interoperability tests, upstream or third-party validation, contractual controls and accountable provider owner…',
        },
      },
      {
        text: 'Where the Article 50(2) marking and detection duty applies, document that the combined solution is objectively technically feasible for each covered modality independently of the individual provider’s resources or capabilities, assess content-specific limitations and implementation costs separately and proportionately, align with the generally acknowledged state of the art and relevant standards, and review and adapt the solution in a timely and proportionate manner as technology evolves; otherwise cross-reference the recorded basis for omission',
        article: 'Art. 50(2)',
        evidence: {
          key: 'syntheticTechnicalFeasibilityStateOfArt',
          label: 'Technical feasibility and state-of-the-art evidence',
          placeholder:
            'Reference modality-specific objective feasibility and technical constraints, a separate implementation-cost/proportionality assessment, acknowledged standards and state of the art, review cadence, decisions and adaptation records, or cross-reference the approved omission analysis…',
        },
      },
      {
        text: 'Before using less robust metadata marking for a generative AI system embedded in a controlled physical product, evidence that outputs are generated in a technically controlled and closed, mainly instructive environment with inherently lower deception or manipulation risk, and that effective product controls prevent capture, export and external dissemination',
        article: 'Art. 50(2)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'syntheticControlledPhysicalProductTreatment',
          label: 'Controlled physical-product marking treatment',
          placeholder:
            'Identify the embedded product and instructive output, lower-risk rationale, closed-environment architecture, capture/export/dissemination prevention tests, residual risk and approval…',
        },
      },
      {
        text: 'Where Article 50(5) information is required for an Article 50(2) output, ensure that persons potentially exposed can access the detection solution for each output and receive a clear, distinguishable and human-readable generated-or-manipulated result at the moment they choose to verify its origin; otherwise cross-reference the recorded basis for omission',
        article: 'Art. 50(2), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'syntheticDetectionResultAccess',
          label: 'Synthetic-output detection-result access',
          placeholder:
            'Map every output and exposure channel to the detection-access route, verification-request timing, human-readable result, clarity/accessibility tests and availability evidence, or cross-reference the approved omission analysis…',
        },
      },
      {
        text: 'Where Article 50(2) marking or detection processes personal data, comply with the applicable EU data-protection regime and implement privacy by design and by default, data minimisation, security and confidentiality; do not process the identity of the content creator for marking or detection, and delete other personal data once the detection purpose has been fulfilled unless applicable law provides a valid basis for further retention',
        article:
          'Art. 50(2); GDPR; Regulation (EU) 2018/1725 (EUDPR); Law Enforcement Directive (LED), as applicable',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'syntheticMarkingDetectionDataProtection',
          label: 'Marking and detection data-protection evidence',
          placeholder:
            'Reference the applicable data-protection regime, processing inventory and legal basis, privacy-by-design/default measures, minimisation, security/confidentiality tests, creator-identity exclusion and purpose-completion deletion or lawful-retention rules…',
        },
      },
    ],
  },
  transparencyEmotionBiometric: {
    id: 'transparencyEmotionBiometric',
    title: 'Transparency — Emotion Recognition & Biometric Categorisation',
    article: 'Art. 50(3)',
    appliesTo: ['deployer'],
    deadlineKey: 'transparencyRules',
    summary:
      'Deployers of emotion recognition or biometric categorisation systems must inform persons exposed to them.',
    requirements: [
      {
        text: 'Unless the Article 50(3) law-enforcement exception applies, inform natural persons exposed to the system about its operation; otherwise cross-reference the documented exception basis',
        article: 'Art. 50(3)',
        evidence: {
          key: 'emotionBiometricNotice',
          label: 'Exposure notice evidence',
          placeholder:
            'Reference the notice, placement, timing, languages and accessibility verification, or cross-reference the approved law-enforcement exception analysis…',
        },
      },
      {
        text: 'Process personal data in accordance with the GDPR, Regulation (EU) 2018/1725 (EUDPR) and the Law Enforcement Directive (LED), as applicable; document that the Article 50(3) notice neither renders the use lawful nor justifies prohibited, invasive or discriminatory use, and that any additional data-protection information duties remain unaffected',
        article: 'Art. 50(3)',
        evidence: {
          key: 'emotionBiometricDataProtection',
          label: 'Data-protection compliance evidence',
          placeholder:
            'Reference the applicable GDPR, EUDPR or LED regime, legal basis, DPIA or equivalent assessment, safeguards, additional information notices and the separate lawfulness/prohibition review…',
        },
      },
      {
        text: 'Where the Article 50(3) notice duty applies, provide the information at the latest at the time of first exposure; otherwise cross-reference the documented exception basis',
        article: 'Art. 50(3)',
      },
      {
        text: 'Where the Article 50(3) notice duty applies, ensure the notice covers every exposed natural person, including children, whether exposure occurs in real time or through ex-post operation; otherwise cross-reference the documented law-enforcement exception basis',
        article: 'Art. 50(3)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'emotionBiometricExposureCoverage',
          label: 'Emotion/biometric exposure coverage',
          placeholder:
            'Map exposed groups, including children where relevant, and both real-time and ex-post operation to the notice controls, or cross-reference the approved law-enforcement exception analysis…',
        },
      },
      {
        text: 'Before relying on the law-enforcement exception, identify each particular deployment covered and document that Union or national law governing law-enforcement powers permits that emotion-recognition or biometric-categorisation use to detect, prevent or investigate criminal offences without informing exposed persons, that appropriate safeguards protect third-party rights and freedoms, and that the use complies with Union law; retain the notice duty for every other deployment or purpose',
        article: 'Art. 50(3)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'emotionBiometricLawEnforcementException',
          label: 'Emotion/biometric law-enforcement exception',
          placeholder:
            'Reference the deployment/use inventory, legal rules permitting use without notice, offence purpose and limitation, safeguards, unaffected uses, Union-law assessment, owner and legal approval, or state “not applicable”…',
        },
      },
      {
        text: 'Where the Article 50(3) notice duty applies, provide the notice in a clear and distinguishable manner and an accessible format, adapted to the deployment place, exposed audience, exposure duration and communication relationship, and position it so that every exposed natural person can identify it no later than first exposure; otherwise cross-reference the documented exception basis',
        article: 'Art. 50(3), Art. 50(5)',
        evidence: {
          key: 'emotionBiometricClarityAccessibility',
          label: 'Emotion/biometric clarity and accessibility evidence',
          placeholder:
            'Reference notice copy and placement for each exposure path, audience and accessibility review, language coverage, timing and observed-exposure tests…',
        },
      },
      {
        text: 'Document the Article 50(3) scope test: emotion recognition includes identifying or inferring emotions or intentions from biometric data; biometric categorisation includes assigning persons to categories from biometric data unless it is ancillary to another commercial service and strictly necessary for objective technical reasons',
        article: 'Art. 3(39), Art. 3(40), Art. 50(3)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'emotionBiometricScopeAssessment',
          label: 'Emotion/biometric scope assessment',
          placeholder:
            'Record biometric inputs, emotion/intention inference or assigned categories, purpose, and whether the categorisation is merely ancillary to another commercial service and strictly necessary for objective technical reasons…',
        },
      },
    ],
  },
  transparencyDeepfake: {
    id: 'transparencyDeepfake',
    title: 'Transparency — Deep Fakes',
    article: 'Art. 3(60), Art. 50(4), Art. 50(5)',
    appliesTo: ['deployer'],
    deadlineKey: 'transparencyRules',
    summary:
      'Deployers must disclose AI-generated or manipulated image, audio or video content that resembles existing persons, objects, places, entities or events and falsely appears authentic or truthful, subject to the limited Art. 50(4) exceptions. Section 2 of the final EU Transparency Code provides voluntary, non-conclusive implementation support.',
    requirements: [
      {
        text: 'Unless the Article 50(4) law-enforcement exception applies, disclose that the deepfake content has been artificially generated or manipulated; otherwise cross-reference the documented exception basis',
        article: 'Art. 50(4)',
        evidence: {
          key: 'deepfakeDisclosure',
          label: 'Deepfake disclosure evidence',
          placeholder:
            'Reference label copy, content location, timing, channels and sample artifacts, or cross-reference the approved law-enforcement exception analysis…',
        },
      },
      {
        text: 'Where the Article 50(4) deepfake disclosure duty applies, provide the disclosure clearly and distinguishably, in an accessible format, no later than the first interaction or exposure; otherwise cross-reference the documented law-enforcement exception basis',
        article: 'Art. 50(5)',
        evidence: {
          key: 'deepfakeDisclosureAccessibility',
          label: 'Deepfake disclosure timing and accessibility',
          placeholder:
            'Reference disclosure timing, placement, accessibility review, screenshots and test results, or cross-reference the approved law-enforcement exception analysis…',
        },
      },
      {
        text: 'Where the law-enforcement exception does not apply, for evidently artistic, creative, satirical, fictional or analogous works or programmes document the appropriate disclosure method that does not hamper display or enjoyment; otherwise cross-reference the documented exception basis',
        article: 'Art. 50(4), Art. 50(5)',
        evidence: {
          key: 'deepfakeArtisticDisclosure',
          label: 'Artistic-work disclosure basis',
          placeholder:
            'Record work/programme category, disclosure method, proportionality rationale and approval, or cross-reference the approved law-enforcement exception or state “not applicable”…',
        },
      },
      {
        text: 'Before relying on the law-enforcement exception, identify each particular deepfake output and deployment covered and document the specific Union or national legal authorisation to use it to detect, prevent, investigate or prosecute criminal offences, the purpose limitation, applicable safeguards and Union-law compliance; retain the disclosure duty for every other output or purpose',
        article: 'Art. 50(4)',
        evidence: {
          key: 'deepfakeLawEnforcementException',
          label: 'Deepfake law-enforcement exception basis',
          placeholder:
            'Record the output/deployment inventory, specific authorising law, offence-detection/prevention/investigation/prosecution purpose and limitation, necessity, safeguards, unaffected outputs, Union-law assessment and legal approval, or state “not applicable”…',
        },
      },
      {
        text: 'Record whether the deployer follows or has signed Section 2 of the EU Transparency Code and retain the code version; 27 July 2026 at 18:00 CEST is only the optional cut-off for the initial signatory list and signing remains possible afterwards',
        article:
          'Art. 50(7), EU Code of Practice on marking and labelling, Section 2; Commission signing FAQ (17 July 2026)',
        controlType: 'voluntary-code-evidence',
        bindingLevel: 'voluntary-non-conclusive',
        completionRequired: false,
        codeSection: 'section-2-deployer',
        displayMode: 'implementation-support-only',
        hiddenFromPublishedAssessment: true,
        evidence: {
          key: 'deepfakeTransparencyCodeSignature',
          label: 'Deployer Transparency Code status and signature',
          placeholder:
            'Record non-signatory/signatory status, signature date, Section 2 code version, commitments used and any alternative approach…',
        },
      },
      {
        text: 'For the deployer commitments in Code Section 2, document whether the applicable EU transparency icons are used and, if not, which clear alternative disclosure is implemented',
        article: 'Art. 50(5), EU Code of Practice on marking and labelling, Section 2',
        controlType: 'voluntary-code-evidence',
        bindingLevel: 'voluntary-non-conclusive',
        completionRequired: false,
        codeSection: 'section-2-deployer',
        evidence: {
          key: 'deepfakeEuTransparencyIcons',
          label: 'Deepfake EU transparency icon decision',
          placeholder:
            'Reference icon assets, placement and accessibility tests, or document the alternative disclosure and rationale…',
        },
      },
      {
        text: 'Document the four cumulative deepfake criteria: (i) appreciable resemblance established through objective comparison, of (ii) an existing, plausibly existing or plausibly formerly existing (iii) person, object, place, entity or event and (iv) a false appearance to a person of authenticity or truthfulness; assess the content objectively as a whole without requiring intent to deceive, taking intended and foreseeable deployment, presentation environment, audience and expectations into account',
        article: 'Art. 3(60), Art. 50(4)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'deepfakeScopeAssessment',
          label: 'Deepfake scope assessment',
          placeholder:
            'Record the simulated existing/plausibly existing/plausibly formerly existing subject, objective comparison and appreciable-similarity analysis, whole-content authenticity/truthfulness assessment, deployment/presentation context and audience expectations…',
        },
      },
      {
        text: 'Where the Article 50(4) deepfake disclosure duty applies, make the disclosure directly perceivable to natural persons, for example visibly or audibly, and do not rely solely on the provider’s machine-readable marking; otherwise cross-reference the documented law-enforcement exception basis',
        article: 'Art. 50(4), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'deepfakeHumanPerceivableDisclosure',
          label: 'Human-perceivable deepfake disclosure',
          placeholder:
            'Reference visible/audible labels, exposure-channel tests and proof that disclosure does not depend on a technical reader…',
        },
      },
      {
        text: 'Where the Article 50(4) or (5) deepfake duty applies and the deployer does not adhere to Transparency Code Section 2, document a gap analysis against the relevant Code measures and the alternative adequate means used for disclosure; otherwise cross-reference the recorded non-applicability basis',
        article: 'Art. 50(4), Art. 50(5), Art. 50(7)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'deepfakeNonSignatoryAlternativeMeans',
          label: 'Deepfake non-signatory alternative means',
          placeholder:
            'Reference the Section 2 gap analysis, alternative disclosure controls, validation evidence, owner and review date, or cross-reference the approved non-applicability analysis…',
        },
      },
      {
        text: 'When relying on the absence of retroactive labelling for a deepfake generated or manipulated before 2 August 2026, retain reliable contemporaneous evidence of the generation or manipulation date and the affected-content inventory; do not infer the content date from the system market-placement date',
        article: 'Art. 50(4), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'deepfakePreApplicationContentDate',
          label: 'Pre-application deepfake-date evidence',
          placeholder:
            'Reference reliable contemporaneous generation/manipulation date evidence, the affected deepfake inventory, system market-placement date and the non-retroactivity decision…',
        },
      },
      {
        text: 'Before using the attenuated disclosure path for an evidently artistic, creative, satirical, fictional or analogous work or programme, document the strict audience-and-context assessment, exclude ambiguous or predominantly informative content, apply the informative character where content is mixed, and protect the rights and freedoms of third parties while preserving an effective disclosure',
        article: 'Art. 50(4), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'deepfakeArtisticAttenuationAssessment',
          label: 'Artistic attenuated-disclosure assessment',
          placeholder:
            'Reference category, format/style, presentation context, audience expectations, informative/commercial character, mixed-content decision, disclosure design and third-party rights safeguards…',
        },
      },
      {
        text: 'Where the Article 50(4) deepfake disclosure duty applies, validate the disclosure for each output and every natural person at their first reasonably likely exposure; where persons may miss the beginning of content, provide the disclosure again at later perceivable moments where possible; otherwise cross-reference the documented law-enforcement exception basis',
        article: 'Art. 50(4), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'deepfakeFirstExposureCoverage',
          label: 'Deepfake first-exposure coverage',
          placeholder:
            'Map every output and exposure channel, initial and later-entry audience paths, disclosure timing, repeat points and test evidence for persons joining after the beginning…',
        },
      },
      {
        text: 'For every deepfake output, independently of the disclosure method, document the applicable legal safeguards: a data-protection legal basis and information for data subjects where identifiable living persons are represented; intellectual-property, trade-mark, copyright and related-rights compliance; and personality, image and voice rights; do not treat a label or Article 50 compliance as legalising harmful or otherwise unlawful content, including misleading advertising, child sexual abuse material or non-consensual intimate imagery',
        article:
          'Art. 3(60), Art. 50(4), Art. 50(5); applicable EU data-protection, intellectual-property and other law',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'deepfakeLegalSafeguards',
          label: 'Deepfake legal-safeguards evidence',
          placeholder:
            'Reference the data-protection legal basis and data-subject information, IP/trade-mark/copyright/related-rights review, personality/image/voice-rights clearance, harmful-content assessment and accountable legal approval…',
        },
      },
    ],
  },
  transparencyPublicInterestText: {
    id: 'transparencyPublicInterestText',
    title: 'Transparency — AI-Generated Public Interest Text',
    article: 'Art. 50(4)',
    appliesTo: ['deployer'],
    deadlineKey: 'transparencyRules',
    summary:
      'Deployers that publish AI-generated or manipulated text to inform the public on matters of public interest must disclose that the text was artificially generated or manipulated, unless the statutory editorial-control exception applies. Section 2 of the final EU Transparency Code provides voluntary, non-conclusive implementation support.',
    requirements: [
      {
        text: 'Unless the Article 50(4) editorial or law-enforcement exception applies, label AI-generated or manipulated text published to inform the public on matters of public interest; otherwise cross-reference the documented exception basis',
        article: 'Art. 50(4)',
        evidence: {
          key: 'publicInterestTextDisclosure',
          label: 'Public-interest text disclosure evidence',
          placeholder:
            'Reference label copy, publication channel, timing and sample artifacts, or cross-reference the approved editorial or law-enforcement exception analysis…',
        },
      },
      {
        text: 'Where the Article 50(4) public-interest text disclosure duty applies, provide the disclosure clearly and distinguishably, in an accessible format, no later than the first interaction or exposure; otherwise cross-reference the documented editorial or law-enforcement exception basis',
        article: 'Art. 50(5)',
        evidence: {
          key: 'publicInterestDisclosureAccessibility',
          label: 'Public-interest disclosure timing and accessibility',
          placeholder:
            'Reference disclosure timing, placement, accessibility review, screenshots and test results, or cross-reference the approved editorial or law-enforcement exception analysis…',
        },
      },
      {
        text: 'Before relying on the exception, evidence human review or editorial control and that a natural or legal person holds editorial responsibility for publication',
        article: 'Art. 50(4)',
        evidence: {
          key: 'editorialControlException',
          label: 'Editorial-control exception evidence',
          placeholder:
            'Identify reviewer/editor, review record, editorially responsible person/entity, publication control and approval…',
        },
      },
      {
        text: 'Record whether the deployer follows or has signed Section 2 of the EU Transparency Code and retain the code version; 27 July 2026 at 18:00 CEST is only the optional cut-off for the initial signatory list and signing remains possible afterwards',
        article:
          'Art. 50(7), EU Code of Practice on marking and labelling, Section 2; Commission signing FAQ (17 July 2026)',
        controlType: 'voluntary-code-evidence',
        bindingLevel: 'voluntary-non-conclusive',
        completionRequired: false,
        codeSection: 'section-2-deployer',
        displayMode: 'implementation-support-only',
        hiddenFromPublishedAssessment: true,
        evidence: {
          key: 'publicInterestTransparencyCodeSignature',
          label: 'Deployer Transparency Code status and signature',
          placeholder:
            'Record non-signatory/signatory status, signature date, Section 2 code version, commitments used and any alternative approach…',
        },
      },
      {
        text: 'For the deployer commitments in Code Section 2, document whether the applicable EU transparency icons are used and, if not, which clear alternative disclosure is implemented',
        article: 'Art. 50(5), EU Code of Practice on marking and labelling, Section 2',
        controlType: 'voluntary-code-evidence',
        bindingLevel: 'voluntary-non-conclusive',
        completionRequired: false,
        codeSection: 'section-2-deployer',
        evidence: {
          key: 'publicInterestEuTransparencyIcons',
          label: 'Public-interest text EU transparency icon decision',
          placeholder:
            'Reference icon assets, placement and accessibility tests, or document the alternative disclosure and rationale…',
        },
      },
      {
        text: 'Document before applying the Art. 50(4) labelling path that the text is accessible to an indeterminate, fairly large number of unrelated potential readers, is published to materially communicate knowledge, opinions or facts, and concerns a matter of public interest; exclude short text that does not materially communicate them, organisation-internal text and access restricted to specific individuals in a closed private group',
        article: 'Art. 50(4)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'publicInterestTextScopeAssessment',
          label: 'Public-interest text scope assessment',
          placeholder:
            'Record channel, indeterminate/unrelated readership and scale, material knowledge/opinion/fact purpose, short-text and closed-group exclusions, public-interest subject and assessment owner…',
        },
      },
      {
        text: 'When relying on the editorial exception, for human review evidence deliberate substantive examination by a natural person with relevant knowledge and professional judgement, including fact-checking for accuracy; for editorial control, evidence that a responsible editorial entity exercised actual authority to approve, alter or reject the substance, including fact-checking and source-trustworthiness review; exclude superficial, formal or automated checks and confirm that no substantive AI intervention followed before publication; otherwise record that the editorial exception is not relied upon',
        article: 'Art. 50(4)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'editorialControlSubstantiveReview',
          label: 'Substantive editorial-review evidence',
          placeholder:
            'Reference the chosen review path, human competence or editorial authority, accuracy/source checks, approval record, final content hash and any post-review AI changes, or record that the exception is not relied upon…',
        },
      },
      {
        text: 'Where the Article 50(4) or (5) public-interest text duty applies and the deployer does not adhere to Transparency Code Section 2, document a gap analysis against the relevant Code measures and the alternative adequate means used for disclosure; otherwise cross-reference the recorded non-applicability basis',
        article: 'Art. 50(4), Art. 50(5), Art. 50(7)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'publicInterestNonSignatoryAlternativeMeans',
          label: 'Public-interest non-signatory alternative means',
          placeholder:
            'Reference the Section 2 gap analysis, alternative disclosure controls, editorial governance, owner and review date, or cross-reference the approved non-applicability analysis…',
        },
      },
      {
        text: 'When relying on the absence of retroactive labelling for public-interest text, retain reliable evidence that both AI generation or manipulation and publication occurred before 2 August 2026; text published on or after that date remains subject to the disclosure duty',
        article: 'Art. 50(4), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'publicInterestPreApplicationContentDates',
          label: 'Pre-application public-interest text dates',
          placeholder:
            'Reference reliable generation/manipulation and publication date evidence, the affected text inventory and the non-retroactivity decision…',
        },
      },
      {
        text: 'Where the Article 50(4) public-interest text disclosure duty applies, make the disclosure clear and directly perceivable to natural persons, for example visibly or audibly, without requiring a specific technical tool or dedicated user action; otherwise cross-reference the documented editorial or law-enforcement exception basis',
        article: 'Art. 50(4), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'publicInterestHumanPerceivableDisclosure',
          label: 'Human-perceivable public-interest disclosure',
          placeholder:
            'Reference visible/audible disclosure, exposure-channel tests and proof that no technical tool or dedicated user action is required…',
        },
      },
      {
        text: 'Before relying on the law-enforcement exception, identify each particular public-interest text output and deployment covered and document the specific Union or national legal authorisation to use AI to generate or manipulate it for detecting, preventing, investigating or prosecuting criminal offences, together with the purpose limitation, applicable safeguards and Union-law compliance; retain the disclosure duty for every other output or purpose',
        article: 'Art. 50(4)',
        evidence: {
          key: 'publicInterestLawEnforcementException',
          label: 'Public-interest text law-enforcement exception',
          placeholder:
            'Record the output/deployment inventory, specific authorising law, offence-detection/prevention/investigation/prosecution purpose and limitation, necessity, safeguards, unaffected outputs, Union-law assessment and legal approval, or state “not applicable”…',
        },
      },
      {
        text: 'For the editorial-responsibility condition, identify the natural or legal person holding ultimate legal responsibility for publication and make the identity and contact details of that person, or of the responsible function, publicly available in an easily findable location',
        article: 'Art. 50(4)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'editorialResponsibilityAccountability',
          label: 'Editorial responsibility and public accountability',
          placeholder:
            'Reference the ultimately responsible natural/legal person, responsibility record, public identity and contact details (or responsible-function identity and contact details), publication location and findability test…',
        },
      },
      {
        text: 'Where the Article 50(4) public-interest text disclosure duty applies, validate the disclosure for each output and every natural person at their first reasonably likely exposure; where persons may miss the beginning of the publication or presentation, provide the disclosure again at later perceivable moments where possible; otherwise cross-reference the documented editorial or law-enforcement exception basis',
        article: 'Art. 50(4), Art. 50(5)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'publicInterestFirstExposureCoverage',
          label: 'Public-interest first-exposure coverage',
          placeholder:
            'Map every text output and exposure channel, initial and later-entry reader paths, disclosure timing, repeat points and test evidence for persons joining after publication begins…',
        },
      },
      {
        text: 'When generating, manipulating or publishing public-interest text, document safeguards for the rights and freedoms of third parties, including applicable data-protection, intellectual-property and personality rights; neither disclosure nor an Article 50(4) exception justifies infringement',
        article: 'Art. 50(4)',
        controlType: 'official-guidance-evidence',
        bindingLevel: 'informational-official',
        evidence: {
          key: 'publicInterestThirdPartyRightsSafeguards',
          label: 'Public-interest third-party rights safeguards',
          placeholder:
            'Reference affected third-party rights, data-protection/IP/personality-rights review, licences or permissions, safeguards, residual issues, accountable owner and approval…',
        },
      },
    ],
  },
  fundamentalRightsImpactAssessment: {
    id: 'fundamentalRightsImpactAssessment',
    title: 'Fundamental Rights Impact Assessment (FRIA)',
    article: 'Art. 27',
    appliesTo: ['deployer'],
    // Art. 27 covers systems under Art. 6(2) only: Art. 113(c)(i), also beside an Annex I basis.
    deadlineKey: 'highRiskCertainAreasPoliticalAgreement',
    summary:
      'Public bodies, private entities providing public services, and deployers of eligible Annex III point 5(b)/(c) high-risk AI systems must assess fundamental-rights impacts before deployment.',
    requirements: [
      {
        text: "Describe the deployer's processes in which the system will be used",
        article: 'Art. 27(1)(a)',
      },
      {
        text: 'Describe the period and frequency of intended use',
        article: 'Art. 27(1)(b)',
      },
      {
        text: 'Identify categories of natural persons and groups likely to be affected',
        article: 'Art. 27(1)(c)',
      },
      {
        text: 'Describe specific risks of harm to identified groups',
        article: 'Art. 27(1)(d)',
      },
      {
        text: 'Describe human oversight measures and grievance redress mechanisms',
        article: 'Art. 27(1)(e)',
      },
      {
        text: 'Describe measures to be taken if risks materialise and the internal governance arrangements for those measures',
        article: 'Art. 27(1)(f)',
      },
      {
        text: 'Notify the market surveillance authority of the FRIA results',
        article: 'Art. 27(3)',
      },
    ],
  },
  annexIIIExceptionDueDiligence: {
    id: 'annexIIIExceptionDueDiligence',
    title: 'Annex III Exception — Deployer/Supply-Chain Due Diligence',
    article: 'Art. 6(3), Art. 6(4)',
    appliesTo: ['deployer', 'importer', 'distributor'],
    deadlineKey: 'noStatutoryDeadline',
    bindingLevel: 'voluntary-non-conclusive',
    summary:
      'Where a non-provider relies on the Article 6(3) exception, retain evidence and confirm that the provider has documented the formal assessment required by Art. 6(4). Documentation and registration are obligations of the provider (Art. 6(4), Art. 49(2)). These items are a recommended due diligence check.',
    requirements: [
      {
        text: 'Record why the Annex III system does not pose a significant risk and does not perform profiling of natural persons',
        article: 'Art. 6(3)',
      },
      {
        text: 'Obtain or reference provider evidence for the Art. 6(4) assessment where available',
        article: 'Art. 6(4)',
      },
      {
        text: 'Monitor authority reclassification risk and update the assessment if the intended purpose changes',
        article: 'Art. 80',
      },
    ],
  },
  notifyNCA: {
    id: 'notifyNCA',
    title: 'Annex III Exception — Registration & Documentation',
    article: 'Art. 6(4), Art. 49(2)',
    appliesTo: ['provider'],
    deadlineKey: ANNEX_III_EXCEPTION_DEADLINE_KEY,
    summary: `Document the Art. 6(3) exception assessment, register the system in the EU database under Art. 49(2), and provide the assessment to national competent authorities upon request. ${ANNEX_III_EXCEPTION_START_NOTE_EN}`,
    requirements: [
      {
        text: 'Register the AI system in the EU database before market placement',
        article: 'Art. 49(2)',
      },
      {
        text: 'Document the assessment that the Art. 6(3) exception applies',
        article: 'Art. 6(4)',
      },
      {
        text: 'Provide documentation to the National Competent Authority upon request',
        article: 'Art. 6(4)',
      },
    ],
  },
};

export const OBLIGATIONS_CATALOG = applyEuAiActControlIds(
  applyAiActDeadlineCompatibilityFields(RAW_OBLIGATIONS_CATALOG),
);

/**
 * Immutable canonical requirement prose used only for semantic source routing.
 * Runtime locale switching mutates `requirement.text` for display purposes; a
 * legal-source fingerprint must never change merely because the UI language
 * changed.
 */
export const EU_AI_ACT_REQUIREMENT_EN_BY_CONTROL_ID = Object.freeze(
  Object.fromEntries(
    Object.values(OBLIGATIONS_CATALOG).flatMap((obligation) => [
      ...(obligation.requirements || []).map((requirement) => [
        requirement.controlId,
        requirement.text || '',
      ]),
      ...(obligation.sections || []).flatMap((section) =>
        (section.requirements || []).map((requirement) => [
          requirement.controlId,
          requirement.text || '',
        ]),
      ),
    ]),
  ),
);
