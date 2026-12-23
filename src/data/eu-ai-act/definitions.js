/**
 * EU AI Act Legal Definitions
 *
 * This module contains the official legal definitions of key terms from the EU AI Act,
 * including articles and concise definitions for each role in the AI supply chain.
 *
 * Source: EU AI Act (Regulation (EU) 2024/1689)
 */

export const CA = {
  provider: {
    term: 'Provider',
    article: 'Art. 3(3)',
    definition:
      'A natural or legal person, public authority, agency or other body that develops an AI system or a general-purpose AI model, or that has an AI system or a general-purpose AI model developed and places it on the market or puts the AI system into service under its own name or trademark, whether for payment or free of charge.',
    shortDef:
      'Develops or commissions an AI system and places it on the market under their own name.',
  },
  deployer: {
    term: 'Deployer',
    article: 'Art. 3(4)',
    definition:
      'A natural or legal person, public authority, agency or other body using an AI system under its authority except where the AI system is used in the course of a personal non-professional activity.',
    shortDef: 'Uses an AI system under their authority (excluding personal non-professional use).',
  },
  distributor: {
    term: 'Distributor',
    article: 'Art. 3(7)',
    definition:
      'A natural or legal person in the supply chain, other than the provider or the importer, that makes an AI system available on the Union market.',
    shortDef: 'Makes AI systems available on the EU market (not as provider or importer).',
  },
  importer: {
    term: 'Importer',
    article: 'Art. 3(6)',
    definition:
      'A natural or legal person located or established in the Union that places on the market an AI system that bears the name or trademark of a natural or legal person established in a third country.',
    shortDef: "EU-based entity placing on market an AI system bearing a non-EU entity's name.",
  },
  productManufacturer: {
    term: 'Product Manufacturer',
    article: 'Recital 87',
    definition:
      'A natural or legal person that places on the market or puts into service an AI system together with their product, under their own name or trademark.',
    shortDef: 'Integrates an AI system into their product under their own name.',
  },
  authorisedRepresentative: {
    term: 'Authorised Representative',
    article: 'Art. 3(5)',
    definition:
      'A natural or legal person located or established in the Union who has received and accepted a written mandate from a provider of an AI system or a general-purpose AI model to, respectively, carry out and perform, on behalf of that provider, the obligations and procedures established by this Regulation.',
    shortDef: 'EU-based entity mandated to fulfill AI Act obligations on behalf of a provider.',
  },
  safetyComponent: {
    term: 'Safety Component',
    article: 'Art. 3(14)',
    definition:
      'A component of a product or of an AI system which fulfils a safety function for that product or AI system, or the failure or malfunctioning of which endangers the health and safety of persons or property; a component fulfils a safety function where its intended purpose is to prevent or mitigate risks to health and safety of persons or property.',
    shortDef:
      'A component intended to prevent or mitigate health/safety/property risks, or whose failure or malfunction creates such danger.',
    bindingLevel: 'binding-amending-law',
  },
  sme: {
    term: 'Micro, Small and Medium-Sized Enterprise (SME)',
    article: 'Art. 3(14a)',
    definition:
      'A micro, small or medium-sized enterprise as defined in Article 2 of the Annex to Recommendation 2003/361/EC.',
    shortDef: 'Enterprise meeting the EU SME headcount, financial and relationship criteria.',
    bindingLevel: 'binding-amending-law',
  },
  smc: {
    term: 'Small Mid-Cap Enterprise (SMC)',
    article: 'Art. 3(14b)',
    definition:
      'A small mid-cap enterprise as defined in point (2) of the Annex to Recommendation (EU) 2025/1099.',
    shortDef: 'Enterprise meeting the EU small mid-cap definition.',
    bindingLevel: 'binding-amending-law',
  },
  substantialModification: {
    term: 'Substantial Modification',
    article: 'Art. 3(23)',
    definition:
      'A change to an AI system after its placing on the market or putting into service which is not foreseen or planned in the initial conformity assessment carried out by the provider and as a result of which the compliance of the AI system with the requirements set out in this Regulation is affected or the intended purpose for which the AI system has been assessed is modified.',
    shortDef: 'An unplanned change that affects compliance or intended purpose.',
  },
  gpai: {
    term: 'General-Purpose AI Model (GPAI)',
    article: 'Art. 3(63)',
    definition:
      'An AI model, including where such an AI model is trained with a large amount of data using self-supervision at scale, that displays significant generality and is capable of competently performing a wide range of distinct tasks regardless of the way the model is placed on the market and that can be integrated into a variety of downstream systems or applications.',
    shortDef:
      'A broadly capable AI model that can perform many tasks and be integrated into various systems.',
  },
  systemicRisk: {
    term: 'Systemic Risk',
    article: 'Art. 3(65)',
    definition:
      'A risk that is specific to the high-impact capabilities of general-purpose AI models, having a significant effect on the Union market due to their reach, or due to actual or reasonably foreseeable negative effects on public health, safety, public security, fundamental rights, or the society as a whole, that can be propagated at scale across the value chain.',
    shortDef:
      'Significant risk from high-impact GPAI models that can propagate across the value chain.',
  },
  profiling: {
    term: 'Profiling',
    article: 'Art. 3(52) AI Act',
    definition:
      "Any form of automated processing of personal data consisting of the use of personal data to evaluate certain personal aspects relating to a natural person, in particular to analyse or predict aspects concerning that natural person's performance at work, economic situation, health, personal preferences, interests, reliability, behaviour, location or movements. The AI Act defines profiling by reference to Art. 4(4) GDPR.",
    shortDef: 'Automated processing of personal data to evaluate aspects of a natural person.',
  },
};
