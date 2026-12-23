/**
 * @file ports/index.ts
 *
 * Port interfaces for the headless domain core. The core depends on these
 * interfaces ONLY — never on concrete implementations. Adapters (the SPA, the
 * backend) supply the implementations. This keeps the core DOM-free,
 * global-free and deterministically testable.
 *
 * - I18nPort: translates an i18n KEY to a localized string. Pure computation in
 *   the core returns keys (e.g. `labelKey`/`nameKey`); resolution happens in the
 *   adapter via this port.
 * - ContentPackPort: supplies the active, versioned content packs (regulatory
 *   facts, threat catalog, controls, risk-model descriptor).
 * - ClockPort: supplies the current time so deadline/timestamp logic is
 *   reproducible in tests. The default adapter is the system clock.
 */

/** Supported UI languages. */
export type Lang = 'de' | 'en';

/**
 * Translates an i18n key to a localized string. Implementations resolve keys
 * against the active language dictionary; the core never holds dictionaries.
 */
export interface I18nPort {
  t(key: string, lang?: Lang): string;
}

/** Kinds of content packs the core understands. */
export type ContentPackKind =
  | 'eu-ai-act'
  | 'gdpr'
  | 'threat-catalog'
  | 'controls'
  | 'risk-model';

/**
 * A versioned, validatable data bundle injectable into the core. The `data`
 * payload is validated against the kind-specific schema by the adapter that
 * builds the pack.
 */
export interface ContentPack {
  /** Stable pack identifier, e.g. "riskfant.eu-ai-act.2024-1689". */
  packId: string;
  /** Which regulatory/content domain this pack carries. */
  kind: ContentPackKind;
  /** Schema version (references contracts / catalog.schema.json). */
  schemaVersion: string;
  /** Content version (the regulatory state). */
  version: string;
  /** Validated, kind-specific payload. */
  data: unknown;
}

/** Supplies the active content pack for a given kind. */
export interface ContentPackPort {
  get(kind: ContentPackKind): ContentPack;
}

/** Supplies the current time. Default adapter = system clock. */
export interface ClockPort {
  now(): Date;
}

/**
 * Default clock: the system wall-clock (`new Date()`); tests can pass a frozen
 * clock instead.
 */
export const systemClock: ClockPort = {
  now(): Date {
    return new Date();
  },
};
