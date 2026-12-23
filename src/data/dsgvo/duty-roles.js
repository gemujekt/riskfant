/**
 * @file Whose duty is it: the roles of every obligation block and the obligation behind every gap.
 * @module src/data/dsgvo/duty-roles
 *
 * The one assignment of GDPR duties to roles. The obligations catalogue takes `appliesTo` from
 * here, and the evaluation leaves out a gap whose obligation does not apply to the stated role, so
 * the risk level, checkpoints and recommendations never demand from a processor what the obligations
 * status assigns to the controller. Facts about the data (special categories, large scale, third
 * country) are no duties: they are not listed here and count for every role.
 *
 * Joint controllers are controllers. An open role leaves nothing out. A processor that determines
 * purposes and means itself is a controller for that processing (Art. 28(10)); the interface says so
 * and asks for a separate assessment.
 */

/** Roles under Art. 4(7)/(8) and Art. 26. */
export const GDPR_ROLE = Object.freeze({
  controller: 'controller',
  processor: 'processor',
  joint: 'joint',
});

const ALL_ROLES = Object.freeze([GDPR_ROLE.controller, GDPR_ROLE.processor, GDPR_ROLE.joint]);
const CONTROLLERS = Object.freeze([GDPR_ROLE.controller, GDPR_ROLE.joint]);
const JOINT = Object.freeze([GDPR_ROLE.joint]);
const PROCESSOR = Object.freeze([GDPR_ROLE.processor]);

/** Obligation block id to the roles it applies to (`appliesTo` of the obligations catalogue). */
export const GDPR_BLOCK_ROLES = Object.freeze({
  lawfulness: CONTROLLERS,
  specialCategories: CONTROLLERS,
  transparency: CONTROLLERS,
  dataSubjectRights: CONTROLLERS,
  automatedDecisions: CONTROLLERS,
  privacyByDesign: CONTROLLERS,
  security: ALL_ROLES,
  processorGovernance: CONTROLLERS,
  jointControllerArrangement: JOINT,
  transfers: ALL_ROLES,
  ropaController: CONTROLLERS,
  dpia: CONTROLLERS,
  breachNotification: CONTROLLERS,
  dpo: ALL_ROLES,
  accountability: CONTROLLERS,
  processorInstructions: PROCESSOR,
  subProcessors: PROCESSOR,
  ropaProcessor: PROCESSOR,
  processorAssistance: PROCESSOR,
  processorBreachSupport: PROCESSOR,
});

/** Impact flag of a gap to the obligation blocks it leaves unmet. */
export const GDPR_GAP_DUTIES = Object.freeze({
  'art6-no-basis': ['lawfulness'],
  'art6-3-basis-gap': ['lawfulness'],
  trainingLegalBasisGap: ['lawfulness'],
  'output-legal-basis-gap': ['lawfulness'],
  art64CompatibilityGap: ['lawfulness'],
  liAssessmentGap: ['lawfulness'],
  'training-balancing-gap': ['lawfulness'],
  'balancing-test-gap': ['lawfulness'],
  'consent-quality-gap': ['lawfulness'],
  'purpose-limitation-gap': ['lawfulness'],
  'data-quality-gap': ['lawfulness'],
  'retention-deletion-gap': ['lawfulness'],
  'art9-no-exception': ['specialCategories'],
  'art9-exception-unvalidated': ['specialCategories'],
  'art9-category-unclear': ['specialCategories'],
  'art10-no-basis': ['specialCategories'],
  'art10-basis-unclear': ['specialCategories'],
  'information-obligations-gap': ['transparency'],
  'information-obligations-detail-gap': ['transparency'],
  'data-subject-rights-gap': ['dataSubjectRights'],
  'rights-19-20-gap': ['dataSubjectRights'],
  'right-to-object-gap': ['dataSubjectRights'],
  art22ScoreThirdParty: ['automatedDecisions'],
  'art22-no-exception': ['automatedDecisions'],
  'art22-safeguards-missing': ['automatedDecisions'],
  'art22-special-category-invalid': ['automatedDecisions'],
  'privacy-by-design-gap': ['privacyByDesign'],
  'privacy-default-gap': ['privacyByDesign'],
  'security-measures-gap': ['security'],
  'tom-32-resilience-gap': ['security'],
  'tom-effectiveness-gap': ['security'],
  'joint-controller-arrangement-missing': ['jointControllerArrangement'],
  'processor-contract-gap': ['processorGovernance', 'subProcessors'],
  'avv-minimum-clauses-missing': ['processorGovernance', 'subProcessors'],
  'processor-role-gap': ['processorInstructions'],
  'transfer-no-instrument': ['transfers'],
  'transfer-art49-invalid': ['transfers'],
  'transfer-assessment-missing': ['transfers'],
  'transfer-supplementary-measures-missing': ['transfers'],
  'dsfa-content-description-gap': ['dpia'],
  'dsfa-content-necessity-gap': ['dpia'],
  'dsfa-content-risk-gap': ['dpia'],
  'dsfa-content-measures-gap': ['dpia'],
  'dsfa-reevaluation-gap': ['dpia'],
  'art36-prior-consultation-required': ['dpia'],
  'dpo-appointment-duty-review': ['dpo'],
  // Art. 33(1) and 34 address the controller; a processor notifies the controller (Art. 33(2)).
  'breach-process-gap': ['breachNotification'],
  'breach-content-gap': ['breachNotification', 'processorBreachSupport'],
  'breach-data-subject-notification-gap': ['breachNotification'],
  'breach-documentation-gap': ['breachNotification'],
  'processing-record-gap': ['ropaController', 'ropaProcessor'],
  'accountability-gap': ['accountability'],
  'regular-review-gap': ['accountability'],
});

const statedRole = (answers) => {
  const role = answers?.['rolle-1'];
  return Object.hasOwn(GDPR_ROLE, role ?? '') ? role : '';
};

/** Does one of the obligation blocks apply to the stated role? True while the role is open. */
export function dutyAppliesToRole(duties, answers) {
  const role = statedRole(answers);
  return !role || !duties || duties.some((id) => GDPR_BLOCK_ROLES[id].includes(role));
}

/** Does this impact flag count for the stated role? Facts about the data always do. */
export const flagAppliesToRole = (flag, answers) =>
  dutyAppliesToRole(Object.hasOwn(GDPR_GAP_DUTIES, flag) ? GDPR_GAP_DUTIES[flag] : null, answers);
