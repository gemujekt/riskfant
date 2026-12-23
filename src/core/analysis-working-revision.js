// Narrow lazy entry point for storage status and backups. Importing the entire
// adapter namespace retains unrelated exports in the bundle.
export { getAnalysisWorkingRevision } from './analysis-state-adapter.js';
