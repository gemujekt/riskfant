// Threat chains: export of the shown chain as SVG or PNG.
import { store } from '../../lib/store.js';
import { t } from '../../lib/rkf.js';
import { lang } from '../../lib/lang.js';
import { fmtDate } from '../../lib/dom.js';
import { displayAssessmentName } from '../../lib/assessment-name.js';
import { download, releaseFileName, runReal } from '../../lib/app-state-bridge.js';
import { toast } from '../../shell/services.js';
import { chainSvg, pngScale } from './chain-svg.js';
import { cardTexts, emptyColumn, nameOf, residualPill, text } from './texts.js';

/** The shown chain as a standalone SVG in the interface language. */
export function chainPicture(state, chain) {
  const selected = state.threats.get(chain.threat.key);
  const cards = (rows) =>
    rows.map((row) => {
      const card = cardTexts(state, row);
      return {
        pill: residualPill(card.threat),
        title: nameOf(card.threat),
        text: card.reason,
        strength: card.strength,
        strengthText: card.strengthText,
        out: card.threat.relevant !== true,
      };
    });
  const view = { before: cards(chain.before), after: cards(chain.after) };
  const out = [...view.before, ...view.after].some((card) => card.out);
  const name = displayAssessmentName(store.get('project.name') || store.get('system.name') || '');
  return chainSvg(
    {
      title: text('exp.title', { threat: nameOf(selected) }),
      subtitle: [name, store.get('versioning.current', ''), fmtDate(new Date())]
        .filter(Boolean)
        .join(', '),
      heads: ['before', 'selected', 'after'].map((key) => text(key)),
      center: { pill: residualPill(selected), title: nameOf(selected), text: selected.summary },
      ...view,
      empty: ['before', 'after'].map((side) => emptyColumn(selected, side, chain.hidden)),
      note: text(out ? 'exp.noteAll' : 'exp.note'),
    },
    { locale: lang() },
  );
}

/** Draws an SVG document on a canvas: { blob, scale }. */
function rasterize(svg) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = pngScale(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(img.width * scale);
      canvas.height = Math.floor(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => (blob ? resolve({ blob, scale }) : reject(new Error(t('export.diagram.error')))),
        'image/png',
      );
    };
    img.onerror = () => reject(new Error(t('export.diagram.error')));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/** Downloads the shown chain, format 'svg' or 'png'. */
export const exportChain = (format, state, chain) =>
  runReal(async () => {
    const svg = chainPicture(state, chain);
    const file = releaseFileName(text('exp.file', { no: chain.threat.number }), format);
    if (format === 'svg') {
      download(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), file);
      toast(t('v2.wirkungsketten.exp.doneSvg'), { kind: 'success' });
      return;
    }
    const { blob, scale } = await rasterize(svg);
    download(blob, file);
    toast(
      t(scale < 1 ? 'v2.wirkungsketten.exp.doneSmall' : 'v2.wirkungsketten.exp.donePng'),
      { kind: 'success' },
    );
  });
