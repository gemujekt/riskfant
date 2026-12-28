// Own threats of the open assessment: create, change and remove them, with their number, their entry in
// the assessment, the decision on their residual risk and the catalog version history. Every step returns
// its undo. No DOM.
import { store } from '../../lib/store.js';
import { revertOversight, writeOversight } from '../../lib/oversight.js';
import { recordStep, revertAdded, revertEntries, revertItems } from '../../lib/undo.js';
import { moveDecisions } from '../../../oversight/decisions.js';
import { OVERSIGHT_KEY } from '../../../oversight/state.js';
import { addCatalogVersion } from './catalog-versions.js';
import * as M from './model.js';

const FIRST_NUMBER = 101;
// The threat, its rating, its decision and the history entry belong together: they go back together or
// stay.
const recordThreatStep = () =>
  recordStep(
    {
      customThreats: revertItems,
      assessments: revertEntries,
      [OVERSIGHT_KEY]: revertOversight,
      catalogVersions: revertAdded,
    },
    { whole: true },
  );

// Measures and reports name an own threat by its number, so a number is given once: the counter only
// grows, also when a threat is removed or its creation is undone.
const counter = () => Number(store.get('customIdCounter', 0)) || 0;
const useNumber = (number) =>
  store.set('customIdCounter', Math.max(counter(), number + 1), { silent: true });
export function nextCustomNumber() {
  // Numbers of merged catalogue threats stay reserved: their stored details keep their meaning.
  const used = new Set([...M.allThreats(), ...M.retiredThreats()].map((x) => Number(x.number)));
  let number = Math.max(FIRST_NUMBER, counter());
  while (used.has(number)) number += 1;
  return number;
}

/** Add an own threat that carries its number (nextCustomNumber). */
export function createCustomThreat(threat) {
  const done = recordThreatStep();
  useNumber(threat.number);
  store.update('customThreats', (list) => [...(list || []), threat]);
  addCatalogVersion({ type: 'added', name: threat.name });
  M.setEntry(threat.number, () => M.TH.blankEntry());
  return done();
}

/** Replace an own threat; `note` is the text of the history entry. */
export function changeCustomThreat(threat, note) {
  const done = recordThreatStep();
  store.update('customThreats', (list) =>
    list.map((x) => (Number(x.id) === threat.number ? threat : x)),
  );
  addCatalogVersion({ type: 'manual', name: threat.name, note });
  return done();
}

export function removeCustomThreat(th) {
  const done = recordThreatStep();
  useNumber(th.number);
  store.update('customThreats', (list) => (list || []).filter((x) => Number(x.id) !== th.number));
  store.update('assessments', (a) => {
    a = a || {};
    delete a[String(th.number)];
    return a;
  });
  // The decision on the threat ends with it and stays readable in the history.
  writeOversight((block) =>
    moveDecisions(block, (key) => (key === th.key ? null : key), { now: new Date().toISOString() }),
  );
  addCatalogVersion({ type: 'removed', name: th.name });
  return done();
}
