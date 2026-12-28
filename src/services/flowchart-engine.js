/**
 * @file EU AI Act Flowchart Engine - SPA bridge
 * @module src/services/flowchart-engine
 * @description
 * BRIDGE. The stateless EU AI Act classification-wizard engine
 * (Step 5: question navigation, obligation accumulation, normative risk
 * classification) lives in the headless, isomorphic domain core
 * (@riskfant/domain-core/eu-ai-act). This file is the SPA ADAPTER: it owns the `rc`
 * question tree PHYSICALLY (it stays under src/data/eu-ai-act/) and INSTALLS it
 * into the core once at load via installAiActQuestions, then re-exports the full
 * engine surface.
 *
 * The classification precedence (Art. 2 scope, Art. 5 prohibited, Annex I/III
 * high-risk, Art. 50 transparency, Art. 25 provider handover, open-source
 * exclusion) and the audited Section-B limiter logic (sectionBOnlyHighRisk) are
 * documented in the core module.
 *
 * Do NOT add logic here. Fix the core, rebuild, compare.
 *
 * @example
 * const state = createClassificationState();
 * const next  = processAnswer(state, 'E1', 'provider');
 * const pct   = getProgress(next).percentage;
 */

import { rc } from '../data/eu-ai-act/questions.js';
import { installAiActQuestions } from '@riskfant/domain-core/eu-ai-act';

// Install the `rc` question tree into the core once (content pack datum); the
// core never imports SPA data.
installAiActQuestions(rc);

export {
  createClassificationState,
  resetState,
  processAnswer,
  finalizeClassification,
  getAiActRiskClass,
  gpaiModelClass,
  hasArt25ProviderHandover,
  goBack,
  getQuestion,
  getQuestionCount,
  getProgress,
  getSectionProgress,
  isComplete,
  getObligations,
  isHighRisk,
  getHighRiskBasis,
  getStatusNotes,
  openFacts,
  getAnswer,
  exportAnswers,
  importAnswers,
  validateState,
} from '@riskfant/domain-core/eu-ai-act';
