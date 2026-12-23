/**
 * @file export/export-policy.js
 * @module export/export-policy
 *
 * Shared helpers of the export policy. Reports are made to be shared: they apply the public
 * projection (no internal identifiers, no internal sheets). Files the application reads back carry
 * the complete state.
 */

const INTERNAL_VALUE_RE =
  /(^|[\\/])src[\\/]|node_modules|\.m?js(#|$|[\\/])|[\\/][^\\/]+\.(js|mjs|ts|json)(#|$)/i;

export function looksInternalExportValue(value) {
  const text = String(value ?? '').trim();
  return Boolean(text && INTERNAL_VALUE_RE.test(text));
}

export function firstPublicValue(source, keys = []) {
  for (const key of keys) {
    const parts = String(key || '')
      .split('.')
      .filter(Boolean);
    let cursor = source;
    for (const part of parts) {
      cursor = cursor && typeof cursor === 'object' ? cursor[part] : undefined;
    }
    if (cursor !== undefined && cursor !== null && String(cursor).trim() !== '') {
      return looksInternalExportValue(cursor) ? '' : cursor;
    }
  }
  return '';
}

export function publicCatalogDisplayName(catalog, lang = 'de') {
  const name = firstPublicValue(catalog, [
    'displayName',
    'title',
    'label',
    'name',
    'meta.displayName',
    'meta.title',
    'meta.name',
  ]);
  if (name) return Array.isArray(name) ? name.join(', ') : String(name).trim();

  const id = firstPublicValue(catalog, ['catalogId', 'id', 'meta.catalogId']);
  if (!id || String(id).trim() === 'riskfant.default') {
    // Neutral name: no internal id and no product name in the visible label.
    return lang === 'en' ? 'Standard threat catalog' : 'Standard-Bedrohungskatalog';
  }
  return lang === 'en' ? 'Custom threat catalog' : 'Eigener Bedrohungskatalog';
}

export function publicJsonExportLabel(kind, lang = 'de') {
  const labels = {
    combined: {
      de: 'Gesamtexport erstellt: vollständiger Stand mit Kommentaren und Verlauf der Maßnahmen',
      en: 'Full export created: complete state with the comments and history of the measures',
    },
    catalog: {
      de: 'Katalog JSON exportiert (Katalog-Übergabe, nicht als Ergebnisbericht)',
      en: 'Catalog JSON exported (catalog handover, not a results report)',
    },
    aiact: {
      de: 'EU AI Act State JSON exportiert (Reimport, vollständiger Arbeitsstand)',
      en: 'EU AI Act state JSON exported (reimport, full working state)',
    },
    gdpr: {
      de: 'DSGVO State JSON exportiert (Reimport, vollständiger Arbeitsstand)',
      en: 'GDPR state JSON exported (reimport, full working state)',
    },
  };
  return labels[kind]?.[lang === 'en' ? 'en' : 'de'] || labels.combined.de;
}
