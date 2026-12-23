/**
 * @file ambient.d.ts — minimal isomorphic ambient globals for the core.
 *
 * The core tsconfig intentionally excludes the DOM lib (and does not pull in
 * @types/node) so the isomorphism gate's negative-compile check keeps passing:
 * touching a DOM global must fail to compile. `console`, however, IS a genuinely
 * isomorphic host global - present in both Node and every browser runtime - and
 * the flowchart engine logs diagnostics through it.
 *
 * We therefore declare ONLY the console methods the core uses. This is the
 * standard pattern for an isomorphic library that emits diagnostics without
 * depending on a host-specific @types package. No DOM surface is exposed.
 */

declare const console: {
  warn(...data: unknown[]): void;
  error(...data: unknown[]): void;
  log(...data: unknown[]): void;
};
