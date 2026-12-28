/**
 * Single source of truth mapping the literal (English) EU AI Act status-note
 * and high-risk-basis strings produced by `src/data/eu-ai-act/questions.js`
 * to their i18n keys.
 *
 * Every renderer that localizes `state.statusNotes` / `model.highRiskBasis`
 * (Step 5 UI, PDF, XLSX/DOCX) must import these maps rather than
 * keep a local copy — a hand-copied duplicate silently drifts out of sync
 * whenever `questions.js` wording changes, and the untranslated English
 * literal then leaks into German exports instead of the resolved key.
 */

export const STATUS_NOTE_KEYS = Object.freeze({
  'Potential Art. 25 provider-handover facts recorded. Provider obligations apply only if the high-risk Art. 25 conditions are met.':
    'euAiAct.note.potentialProviderHandover',
  'Art. 25 provider handover confirmed for a high-risk AI system; provider obligations are assigned to the modifying party.':
    'euAiAct.note.becomeProvider',
  'Potential Art. 25 modification facts were recorded, but provider handover was not applied because no high-risk Art. 25 condition was established in this assessment.':
    'euAiAct.note.providerHandoverNotApplied',
  'Your product does not meet the criteria for AI Act obligations as a Product Manufacturer.':
    'euAiAct.note.productManufacturerOutOfScope',
  'Annex I, Section B selected: Art. 6(1) still requires third-party conformity assessment; Art. 2(2) limits the applicable AI Act provisions for Section B product contexts.':
    'euAiAct.note.annexISectionBSelected',
  'Annex I product/safety-component path selected, but no third-party conformity assessment was confirmed. Art. 6(1) high-risk classification is not triggered by this path; keep sector-law evidence for review.':
    'euAiAct.note.annexIProductNoThirdParty',
  'Art. 6(3) exception applies: Annex III system without significant risk and without profiling of natural persons. Providers must document this assessment before placing the system on the market or putting it into service and provide it to authorities upon request. Market surveillance authorities (Art. 80) may retroactively reclassify.':
    'euAiAct.note.annexIIIException',
  'As a Product Manufacturer with a high-risk AI safety component, you are considered a Provider under Art. 25.':
    'euAiAct.note.productManufacturerProvider',
  'As a Product Manufacturer placing an Annex III high-risk AI system on the market or putting it into service under your own name or trademark, you are considered its Provider under Art. 3(3) and Art. 25(1)(a).':
    'euAiAct.note.manufacturerAnnexIIIProvider',
  'The exception of Art. 54(6) applies to the represented open-source model: the obligation under Art. 54 does not apply. If a mandate exists nevertheless, its content determines the tasks.':
    'euAiAct.note.authorisedRepresentativeOpenSource',
  'Who modifies the system is still open. Until then, the modification is attributed to your organisation.':
    'euAiAct.note.modifyingPartyOpen',
  'Your role as provider does not change when you modify your own system. A substantial modification requires a new conformity assessment (Art. 43(4)).':
    'euAiAct.note.ownProviderModification',
  'A third party puts its name on the system, substantially modifies it or changes its intended purpose. Under Art. 25(1) and (2), it is considered the provider of that specific system, and you no longer are. You cooperate with it, unless you have clearly specified that your system is not to be changed into a high-risk AI system. Your obligations for the system you continue to offer unmodified remain.':
    'euAiAct.note.initialProviderCooperation',
  'A third party modifies the system. Under Art. 25(1) it is considered the provider of the modified high-risk system. Clarify who fulfils the provider obligations.':
    'euAiAct.note.thirdPartyProvider',
  'The EU AI Act does not apply to your situation (Art. 2).': 'euAiAct.note.outOfScope',
  'GPAI systemic-risk question was reached without a GPAI provider scope. Art. 53/55 provider obligations were not assigned.':
    'euAiAct.note.gpaiSystemicRiskWithoutScope',
  'Your GPAI model has systemic risk classification under Art. 51.':
    'euAiAct.note.gpaiSystemicRisk',
  'Your system is excluded from the EU AI Act (Art. 2).': 'euAiAct.note.excluded',
  'The assessed object is not an AI system under Art. 3(1); the EU AI Act classification flow is not applicable.':
    'euAiAct.note.notAiSystem',
  'AI-system status under Art. 3(1) is unclear. Continue conservatively and obtain a documented legal/technical classification.':
    'euAiAct.note.aiSystemUnclear',
  'Research exclusion applies (Art. 2(6)) for AI systems and models specifically developed and put into service for the sole purpose of scientific research and development. Reassess before market placement or real-world testing.':
    'euAiAct.note.researchExclusion',
  'The open-source exclusion under Art. 2(12) does not apply because the system falls under Art. 5.':
    'euAiAct.note.openSourceNotForProhibited',
  'The open-source exclusion under Art. 2(12) does not apply because the system is a high-risk AI system.':
    'euAiAct.note.openSourceNotForHighRisk',
  'The open-source exclusion under Art. 2(12) does not apply because the system falls under Art. 50.':
    'euAiAct.note.openSourceNotForTransparency',
  'Open-source GPAI partial exemption may apply under Art. 53(2): Art. 53(1)(a)-(b) documentation duties are exempt only if the licence and model-parameter transparency conditions are met and the model is not systemic-risk.':
    'euAiAct.note.gpaiOpenSourcePartial',
  'Open-source GPAI status does not remove obligations for GPAI models with systemic risk under Art. 53(2).':
    'euAiAct.note.gpaiOpenSourceSystemic',
  'Free and open-source AI system exclusion applies under Art. 2(12) because no high-risk, prohibited-practice or Art. 50 transparency trigger was identified.':
    'euAiAct.note.openSourceTerminalExclusion',
  'WARNING: Your system may be performing prohibited practices under Art. 5. These uses are banned in the EU.':
    'euAiAct.note.prohibitedWarning',
  'Art. 50(1) law-enforcement exception not fully determined or documented; the information duty is applied conservatively.':
    'euAiAct.note.art50LawEnforcementUnknown',
  'Art. 50(1) obviousness exception claimed with concrete UI/context evidence; preserve the evidence and obtain legal review before reliance.':
    'euAiAct.note.art50ObviousnessException',
  'Art. 50(1) obviousness evidence is missing or unclear; assess the separate law-enforcement exception before finalising the information duty.':
    'euAiAct.note.art50ObviousnessEvidenceMissing',
  'Emotion or intention recognition based on biometric data was identified at the Art. 50 review. The earlier Annex III classification is reconciled fail-closed as high-risk.':
    'euAiAct.note.art50EmotionRecognitionHighRisk',
  'Biometric categorisation was identified at the Art. 50 review. It is not automatically high-risk in every context; reconcile the specific Annex III point 1 scope and document the result.':
    'euAiAct.note.art50BiometricCategorisationReview',
  'Personal non-professional use is recorded only for the deployer role under Art. 2(10). Separate provider obligations remain in scope and the provider transparency route continues.':
    'euAiAct.note.personalUseDeployerProviderContinues',
  'Personal non-professional use is recorded for the deployer role under Art. 2(10). Final exclusion is deferred until the cumulative Art. 50 function review confirms whether a separate provider role exists.':
    'euAiAct.note.personalUseDeferredArt50Review',
  'Conflicting risk scopes were selected for the same role in the special-category bias review. Resolve the system scope before relying on Art. 4a.':
    'euAiAct.note.biasReviewConflictingRiskScopes',
  'Accidental conduct or use for another lawful purpose does not establish the purposeful deployer-use trigger; preserve evidence and assess every separately selected provider or deployer trigger.':
    'euAiAct.note.nciiAccidentalSeparateRoles',
  'Personal non-professional use exclusion applies under Art. 2(10). No separate provider role was established by the cumulative Art. 50 function review.':
    'euAiAct.note.personalUseNoProviderAfterArt50',
  'A separate provider role was first established during the Art. 50 function review. The provider-specific bias-data and prohibited-content checks are completed before the recorded Art. 50 functions are finalised.':
    'euAiAct.note.art50ProviderRoleEstablished',
  'Art. 50(1) law-enforcement exception claimed only for inventoried particular deployments/uses with documented statutory conditions and safeguards. The transparencyNaturalPersons evidence group remains assigned so the exception boundary is reviewable.':
    'euAiAct.note.art50LawEnforcementInventoriedException',
  'Art. 50(1) law-enforcement exception is limited to some inventoried deployments/uses. The information duty remains applicable to all other direct interactions.':
    'euAiAct.note.art50LawEnforcementPartialDeployments',
  'R5 answered, but FRIA is not applicable because Art. 27 requires a deployer of an eligible Annex III high-risk AI system and excludes Annex III point 2-only cases.':
    'euAiAct.note.friaNotApplicable',
  'R5 answered: FRIA is not applicable because none of the Art. 27(1) triggers applies. The deployer is neither a body governed by public law nor a private entity providing public services, and the system is not used for Annex III 5(b) creditworthiness or 5(c) life and health insurance assessment.':
    'euAiAct.note.friaNoTrigger',
  'Art. 27 FRIA applies to Annex III 5(b)/5(c) creditworthiness or insurance risk assessment by operation of law for every deployer of such a system, regardless of the R5 self-declaration.':
    'euAiAct.note.friaAppliesByLaw',
  'The question on the fundamental rights impact assessment names a use under Annex III 5(b) or 5(c) that the Annex III answer does not contain. The assessment under Art. 27 is therefore assigned. Complete the answer on Annex III.':
    'euAiAct.note.friaAnnexIIIAreaMissing',
  'The question on the fundamental rights impact assessment names a use under Annex III 5(b) or 5(c) that the Annex III answer does not contain. The assessment under Art. 27 is therefore assigned. Complete the answer on Annex III. This can also change the start of the deployer obligations under Art. 26: 2 December 2027 instead of 2 August 2028.':
    'euAiAct.note.friaAnnexIIIAreaMissingStart',
  'Annex I, Section B high-risk path detected: Art. 2(2) limits the AI Act provisions that apply. Sector-specific legal review remains required before treating Chapter III obligations as applicable.':
    'euAiAct.note.annexISectionBLimited',
  'Art. 6(1c): a third-party assessment triggered solely by non-health/safety risks does not establish the Art. 6(1)(b) condition.':
    'euAiAct.note.nonHealthThirdPartyFutureReview',
  'The product-law reason for third-party conformity assessment is unresolved; no Art. 6(1) high-risk conclusion is asserted until evidence is recorded.':
    'euAiAct.note.thirdPartyReasonUnresolved',
  'Special-category data use for bias detection is unresolved; do not rely on Art. 4a until scope, strict necessity and every safeguard are evidenced.':
    'euAiAct.note.art4aUseUnresolved',
  'The system is high-risk only under Annex I, Section B. According to the wording of Art. 2(2), Art. 4a does not apply to it. Do not rely on Art. 4a for processing special categories of personal data; assess the processing under data protection law.':
    'euAiAct.note.art4aSectionB',
  'Art. 4a role/scope is not established; the exceptional processing permission must not be relied on without another valid legal basis and documented review.':
    'euAiAct.note.art4aScopeUnresolved',
  'Art. 4a safeguards are incomplete or not evidenced. The exceptional special-category processing permission is not established; Art. 4a creates no duty to perform this processing.':
    'euAiAct.note.art4aSafeguardsIncomplete',
  'All captured Art. 4a safeguards are evidenced; this records the current amended-law assessment and does not replace the applicable GDPR/EUDPR/LED analysis or create a duty to process special-category data.':
    'euAiAct.note.art4aSafeguardsComplete',
  'The retained Art. 10(5) legacy evidence is incomplete. The high-risk provider must not rely on the exceptional processing route until every applicable Art. 4a condition is met.':
    'euAiAct.note.art10SafeguardsIncomplete',
  'The retained Art. 10(5) legacy safeguards are evidenced; retain the applicable GDPR/EUDPR/LED analysis and re-attest the facts against the current Art. 4a(1) conditions.':
    'euAiAct.note.art10SafeguardsComplete',
  'Reasonable and adequate safeguards are recorded for the provider foreseeable/reproducible-outcome limb; preserve effectiveness and circumvention evidence.':
    'euAiAct.note.nciiProviderSafeguards',
  'The conditions of Art. 5(1)(ba) or (bb) are met; the practice has been prohibited since 2 December 2026.':
    'euAiAct.note.nciiCsamProhibited',
  'The Regulation (EU) 2026/1744 Art. 5(1)(ba)/(bb) conditions appear met, but the prohibition is not yet applicable before 2 December 2026; retain the result as a mandatory readiness and legal-review gate.':
    'euAiAct.note.nciiCsamFutureReview',
});

export const HIGH_RISK_BASIS_KEYS = Object.freeze({
  'Annex I, Section A (third-party conformity assessment required)':
    'euAiAct.basis.annexISectionAThirdParty',
  'Annex III (significant risk, profiling, or Art. 6(3) exception not fully documented)':
    'euAiAct.basis.annexIIINotFullyDocumented',
  'Product with AI safety component (Annex I, Section A; third-party conformity assessment required)':
    'euAiAct.basis.productSafetyComponent',
  'Product with AI safety component (Annex I, Section B; third-party conformity assessment required)':
    'euAiAct.basis.productSafetyComponentSectionB',
  'Annex I, Section B (third-party conformity assessment required; Art. 2(2) limited scope)':
    'euAiAct.basis.annexISectionB',
  'Annex III point 1(c) emotion/intention recognition identified during the Art. 50 function reconciliation':
    'euAiAct.basis.art50EmotionRecognitionAnnexIII',
});
