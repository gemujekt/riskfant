// Names of threats in records of the past. After a change of the catalogue the same number can stand for
// another threat, so a record keeps the name it was made with.
import { tFor } from './rkf.js';
import * as M from '../modules/risiko/model.js';

const NAME_MAX = 200;
export const recordedText = (name) => String(name || '').trim().slice(0, NAME_MAX);

/** True while the threat with this key is the one the recorded name stands for, in either language. */
export function isRecordedThreat(key, name) {
  const th = M.threatOrMerged(key);
  if (!th) return false;
  const known = [th.name, ...['de', 'en'].map((l) => (th.raw.nameKey ? tFor(th.raw.nameKey, l) : ''))];
  return th.custom || known.map(recordedText).includes(recordedText(name));
}
