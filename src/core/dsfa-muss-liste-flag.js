/**
 * @file core/dsfa-muss-liste-flag.js
 * Runtime gate for the Art. 35(4) DSFA Muss-Liste engine.
 *
 * DEFAULT: ON. The mandatory-list detection is active out of the box because it
 * closes a legally relevant gap. It can be disabled for rollback by setting
 * the global `__RKF_DSFA_MUSS_LISTE__` to `false` (e.g. via build define or at
 * runtime before scoring), without code changes.
 */

export function isDsfaMussListeEnabled() {
  // Build-time define (Vite) takes precedence when present.
  if (typeof __RKF_DSFA_MUSS_LISTE__ !== 'undefined') {
    return __RKF_DSFA_MUSS_LISTE__ !== false;
  }
  // Runtime override (explicit opt-out only).
  if (typeof globalThis !== 'undefined' && globalThis.__RKF_DSFA_MUSS_LISTE__ === false) {
    return false;
  }
  return true;
}
