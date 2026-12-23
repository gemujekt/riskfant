/**
 * Skeleton of a system description for a profile. Recommended threats are
 * listed as commented blocks; nothing is pre-assessed, so the first run shows
 * honestly what is still open.
 */
import { pick, recommend } from './catalog.js';

const q = (s) => JSON.stringify(String(s));

export function systemTemplate(
  idx,
  { id, name, profile = {}, lang = 'en' } = {},
) {
  const rec = recommend(idx, profile);
  const de = lang !== 'en';
  id ??= de ? 'mein-ki-system' : 'my-ai-system';
  name ??= de ? 'Mein KI-System' : 'My AI system';
  const out = [];
  out.push(
    `# riskfant system description, format 1. Schema: ${idx.data.catalog.id} ${idx.data.catalog.version}`,
  );
  out.push(
    de
      ? '# Werte: likelihood 0-4, exploitability 0-4, protectionNeed 0-3; Wert = Summe, Stufen: bis 5 niedrig, bis 8 mittel, bis 10 hoch, 11 kritisch.'
      : '# Values: likelihood 0-4, exploitability 0-4, protectionNeed 0-3; score = sum, bands: up to 5 low, up to 8 medium, up to 10 high, 11 critical.',
  );
  out.push(
    de
      ? '# inherent: Risiko ohne Maßnahmen. residual: Risiko mit den tatsächlich umgesetzten Maßnahmen, geplante zählen erst nach der Umsetzung.'
      : '# inherent: risk without mitigations. residual: risk with the mitigations actually in place, planned ones count once implemented.',
  );
  out.push('riskfant: 1');
  out.push('system:');
  out.push(`  id: ${q(id)}`);
  out.push(`  name: ${q(name)}`);
  out.push(`  language: ${de ? 'de' : 'en'}`);
  out.push('profile:');
  for (const axis of ['arch', 'purpose', 'users', 'roles', 'phase']) {
    out.push(`  ${axis}: [${rec.profile[axis].join(', ')}]`);
  }
  out.push(
    de
      ? '# Systemweiter Schutzbedarf, je Bedrohung überschreibbar.'
      : '# System-wide protection need, can be overridden per threat.',
  );
  out.push('protectionNeed: 2');
  out.push('policy:');
  out.push('  failOn: high');
  out.push('  unassessed: fail');
  out.push('threats: {}');
  if (rec.levels.recommended.length) {
    out.push(
      de
        ? `# ${rec.levels.recommended.length} empfohlene Bedrohungen. Zum Bewerten den Block einkommentieren und "threats: {}" durch "threats:" ersetzen.`
        : `# ${rec.levels.recommended.length} recommended threats. To assess, uncomment a block and replace "threats: {}" with "threats:".`,
    );
  }
  for (const tid of rec.levels.recommended) {
    const t = idx.threats.get(tid);
    const reasons = rec.details[tid].reasons
      .filter((r) => r.level === 'recommended')
      .map((r) => `${r.axis}.${r.option}`);
    out.push(`#  ${tid}:   # ${pick(t.name, lang)} (${reasons.join(', ')})`);
    out.push('#    inherent: { likelihood: 0, exploitability: 0 }');
    out.push('#    residual: { likelihood: 0, exploitability: 0 }');
    out.push('#    mitigations:');
    for (const m of t.mitigations.filter((x) => x.status === 'active')) {
      out.push(`#      ${m.id}: open   # ${pick(m.label, lang).slice(0, 90)}`);
    }
  }
  return `${out.join('\n')}\n`;
}
