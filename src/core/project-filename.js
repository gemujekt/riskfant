import { getCurrentLanguage } from './i18n.js';

/**
 * File extension of the portable project file. The file is written as
 * `<name>.ai-risk-project.json`. Browsers append copy suffixes before the
 * final `.json`, for example `Assessment.ai-risk-project (1).json`; those
 * copies remain valid.
 */

export const PROJECT_FILE_EXTENSION = 'ai-risk-project.json';
/** Value of an <input type=file accept> for the project file (extension, JSON MIME types). */
export const PROJECT_FILE_ACCEPT = [
  `.${PROJECT_FILE_EXTENSION}`,
  'application/vnd.riskfant.project+json',
  'application/json',
].join(',');

const NAME_RE = /\.ai-risk-project(?: \(\d+\))?\.json$/i;

/**
 * Return whether a selected file has a project-file name and a JSON MIME type.
 */
export function fileLooksLikeRkfProject(file) {
  const name = String(file?.name || '').trim();
  const type = String(file?.type || '').toLowerCase();
  const jsonMime =
    type === '' ||
    type === 'application/json' ||
    type === 'application/vnd.riskfant.project+json' ||
    type.endsWith('+json');
  return NAME_RE.test(name) && jsonMime;
}

// Encrypted vault and working file of the portfolio: same rule as the project file,
// written without the internal abbreviation; the `riskfant-*` extensions are read as well.
export const VAULT_FILE_EXTENSION = 'ai-risk-vault.json';
export const WORKING_FILE_EXTENSION = 'ai-risk-assessment.json';
const VAULT_NAME_RE = /\.(?:ai-risk-vault|riskfant-vault)(?: \(\d+\))?\.json$/i;
const WORKING_NAME_RE = /\.(?:ai-risk-assessment|riskfant-assessment|ai-risk-vault|riskfant-vault)\.json$/i;

/** Whether a file name is an encrypted vault (either extension, browser copies included). */
export function fileNameLooksLikeVault(name) {
  return VAULT_NAME_RE.test(String(name || '').trim());
}

/** File name without the working-file or vault extension (for the assessment name). */
export function stripWorkingFileExtension(name) {
  return String(name || '')
    .replace(WORKING_NAME_RE, '')
    .replace(/\.json$/i, '');
}

// Name stem of the working file, its encrypted vault and the private key in the interface language,
// written with hyphens like every other file-name label. Reading recognizes working files and
// vaults by their extension, so files with any other name stay importable.
const WORKING_FILE_WORDS = Object.freeze({
  de: Object.freeze({ file: 'Arbeitsdatei', key: 'Arbeitsdatei-Privater-Schluessel' }),
  en: Object.freeze({ file: 'Working-File', key: 'Working-File-Private-Key' }),
});

function workingFileLanguage(lang) {
  let raw = String(lang || '')
    .slice(0, 2)
    .toLowerCase();
  if (!raw) {
    try {
      raw = String(getCurrentLanguage() || '')
        .slice(0, 2)
        .toLowerCase();
    } catch {
      raw = '';
    }
  }
  return raw === 'en' ? 'en' : 'de';
}

/**
 * File name of a working file ('file'), its vault ('vault') or its private key ('key').
 * @param {string} slug  file-name-safe project name
 * @param {'file'|'vault'|'key'} kind
 * @param {string} [lang] 'de' | 'en'; default: interface language
 */
export function workingFileName(slug, kind = 'file', lang) {
  const words = WORKING_FILE_WORDS[workingFileLanguage(lang)];
  const stem = kind === 'key' ? words.key : words.file;
  const ext =
    kind === 'key' ? 'json' : kind === 'vault' ? VAULT_FILE_EXTENSION : WORKING_FILE_EXTENSION;
  return `riskfant_${stem}_${slug}.${ext}`;
}
