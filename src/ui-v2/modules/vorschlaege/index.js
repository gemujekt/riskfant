// Assessment proposals. This module reaches a bundle only when the theme switches the feature on
// (brands/riskfant/themes/riskfant/theme.config.js, features.aiProposals):
// scripts/vite-plugins/ui-theme.mjs then imports it at the project menu, the workbench, the threat
// detail, the overview of the risk check and the project file import.
import './style.css';
import { registerTranslations } from '../../../core/i18n.js';
import { typesetMessages } from '../../../i18n/ui-v2/typography.js';
import { AI_PROPOSALS_MESSAGES } from '../../../i18n/ui-v2-vorschlaege.js';
import { t } from '../../lib/rkf.js';
import * as M from '../risiko/model.js';
import { looksLikeProposalFile, SUPPORTED_RISK_MODEL } from './file.js';
// Registers the catalogue a stored proposal block is checked against.
import './context.js';

registerTranslations('de', typesetMessages(AI_PROPOSALS_MESSAGES.de));
registerTranslations('en', typesetMessages(AI_PROPOSALS_MESSAGES.en));

export { aiProposalsImportDialog } from './import-dialog.js';
import { aiProposalsImportDialog as openProposalsDialog } from './import-dialog.js';
import { aiMcpGuideDialog as guideDialog } from './guide-dialog.js';

/** Guide for setting up and using the MCP server, with the way on to opening a proposal file. */
export const aiMcpGuide = () =>
  guideDialog({ openProposals: aiProposalsAvailable() ? () => openProposalsDialog() : null });
export { aiBanner, aiDetailSection, aiOverviewLine } from './view.js';

/** Project file import: a proposal file chosen there gets a pointer to the right entry. */
export const aiProjectFileHint = (file) =>
  looksLikeProposalFile(file?.name) ? t('v2.ai.projectHint') : null;

/**
 * Whether a proposal file can be opened: files fit the standard risk model only. With another model the
 * menu entry stays and says so.
 */
export const aiProposalsAvailable = () =>
  M.model()?.id === SUPPORTED_RISK_MODEL;
