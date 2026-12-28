/**
 * @file core/start-guard.js
 * @module core/start-guard
 *
 * An assessment that keeps the application from starting must not lock the others. The start notes the
 * assessment it is about to open and removes the note once the interface is on screen. A tab that
 * crashes or freezes on the way, or a start that ends with an error, leaves the note behind. After
 * START_ATTEMPTS_MAX aborted starts in a row with the same assessment the next start leaves it closed and
 * shows the portfolio, where it can be opened again.
 *
 * The note holds the id of the assessment and the number of aborted starts, no content. Without
 * localStorage the application starts unguarded.
 */
import { START_ATTEMPT_KEY } from './storage-key-policy.js';

export const START_ATTEMPTS_MAX = 2;
// Leaving the page early is no abort. Whoever leaves later has waited in vain for the interface.
const LEFT_EARLY_MS = 10_000;

function read() {
  try {
    const note = JSON.parse(globalThis.localStorage.getItem(START_ATTEMPT_KEY));
    return typeof note?.id === 'string' && Number.isSafeInteger(note.count) ? note : null;
  } catch {
    return null;
  }
}

function write(note) {
  try {
    if (note) globalThis.localStorage.setItem(START_ATTEMPT_KEY, JSON.stringify(note));
    else globalThis.localStorage.removeItem(START_ATTEMPT_KEY);
  } catch {
    /* unguarded */
  }
}

// The start of this page while it runs: the note it found and when it began.
let running = null;

function leave() {
  if (running && Date.now() - running.since < LEFT_EARLY_MS) write(running.found);
  startFailed();
}

/** The start is about to open this assessment. */
export function noteStartAttempt(id) {
  if (!running) {
    running = { found: read(), since: Date.now() };
    globalThis.addEventListener?.('pagehide', leave);
  }
  const { found } = running;
  write({ id, count: found?.id === id ? found.count + 1 : 1 });
}

/** The start ended with an error: its note stays and counts. */
export function startFailed() {
  running = null;
  globalThis.removeEventListener?.('pagehide', leave);
}

/** The interface is on screen with this assessment; without one, a closed one keeps its note. */
export function startCompleted(id) {
  startFailed();
  if (id) write(null);
}

/** The next start is a first attempt again: an assessment was opened by hand or deleted. */
export function forgetStartAttempts() {
  write(null);
}

/** Id of the assessment whose starts were aborted too often, else null. */
export function heldBackAssessment() {
  const note = read();
  return note && note.count >= START_ATTEMPTS_MAX ? note.id : null;
}
