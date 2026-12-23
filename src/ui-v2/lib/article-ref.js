// Article references in the active language through the shared localizer (data/dsgvo/article-ref-i18n.js),
// which also translates the connecting words for English. Muss-Liste citations use the wording of the shared data.
import { localizeDsgvoArticleRef } from '../../data/dsgvo/article-ref-i18n.js';
import { resolveMussListeCitation } from '../../data/dsgvo/muss-liste-i18n.js';
import { lang } from './lang.js';

export function articleRef(value) {
  return localizeDsgvoArticleRef(String(value || ''), lang());
}

/** Citation of a DSFA banner model: the Muss-Liste wording when an entry matched, else the article. */
export function dsfaCitation(model) {
  if (!model) return '';
  if (model.mussListe)
    return resolveMussListeCitation(model.mussListe, lang()) || articleRef(model.citation);
  return articleRef(model.citation);
}
