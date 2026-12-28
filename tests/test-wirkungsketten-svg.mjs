#!/usr/bin/env node
// Picture of a threat chain (modules/wirkungsketten/chain-svg.js): arrows end on the middle of a card,
// lines run only sideways and downwards, texts stay inside their card, foreign text stays text.
// Run: node tests/test-wirkungsketten-svg.mjs
import assert from 'node:assert/strict';
import { chainSvg, pngScale, wireRows } from '../src/ui-v2/modules/wirkungsketten/chain-svg.js';
import { textWidth } from '../src/ui-v2/lib/svg-export.js';
import { registerVerbatimSource } from '../src/core/verbatim-text.js';

const ok = (name) => console.log('  ok', name);
const card = (n, strength = 2, over = {}) => ({
  pill: { cls: ['low', 'medium', 'high', 'critical'][n % 4], text: 'Restrisiko Mittel (8)' },
  title: `#${n} Bösartige oder gekaperte Agenten-Erweiterungen (MCP-Server, Skills, Plugins)`,
  text: 'Manipulierte Werkzeugbeschreibungen wirken als versteckte Anweisungen an das Modell. '.repeat(1 + (n % 3)).trim(),
  strength,
  strengthText: 'Zusammenhang mittel',
  ...over,
});
const view = (before, after, over = {}) => ({
  title: 'Wirkungskette',
  subtitle: 'Autonomer Rechnungs-Agent, v1.5',
  heads: ['Wird begünstigt durch', 'Ausgewählte Bedrohung', 'Begünstigt'],
  center: card(10, 0, { strengthText: '' }),
  before,
  after,
  empty: ['Keine relevante Bedrohung begünstigt diese.', 'Begünstigt keine weitere relevante Bedrohung.'],
  note: '',
  ...over,
});
// Attributes of a tag as { name: value }: the parts between the quotes alternate between name and value.
const attrs = (tag) => {
  const parts = tag.split('"');
  const names = parts.filter((_, i) => i % 2 === 0).slice(0, -1);
  return Object.fromEntries(names.map((name, i) => [name.slice(name.lastIndexOf(' ') + 1, -1), parts[2 * i + 1]]));
};
function read(svg) {
  const all = (name) => [...svg.matchAll(new RegExp(`<${name} [^<>]*>`, 'g'))].map((m) => attrs(m[0]));
  return {
    doc: attrs(svg.match(/<svg [^<>]*>/)[0]),
    cards: all('rect').filter((r) => r.rx === '14').map((r) => ({ x: Number(r.x), y: Number(r.y), w: Number(r.width), h: Number(r.height) })),
    paths: all('path').map((p) => p.d),
    tips: all('polygon').map((p) => p.points.split(' ').map((q) => q.split(',').map(Number))),
    texts: [...svg.matchAll(/<text ([^<>]*)>([^<]*)<\/text>/g)].map((m) => ({ ...attrs(`<t ${m[1]}>`), value: m[2] })),
  };
}

{
  assert.deepEqual(wireRows([]), []);
  assert.deepEqual(wireRows([3, 2, 1].map((strength) => ({ strength }))), [
    { own: 'strong', through: 'strong', below: 'medium' },
    { own: 'medium', through: 'medium', below: 'weak' },
    { own: 'weak', through: 'weak', below: null },
  ]);
  // A strong relation further down keeps the shared line strong up to its row; one without a strength
  // counts as medium.
  assert.deepEqual(wireRows([{ strength: 0 }, { strength: 3 }]), [
    { own: 'medium', through: 'strong', below: 'strong' },
    { own: 'strong', through: 'strong', below: null },
  ]);
  // Weak relations are drawn as dashed lines, threats that are not relevant with a dashed border.
  const svg = chainSvg(view([], [card(1, 3), card(2, 1, { out: true })]), { locale: 'en' });
  assert.equal(svg.match(/<path [^<>]*stroke-dasharray/g).length, 2);
  assert.equal(svg.match(/<rect [^<>]*stroke-dasharray/g).length, 1);
  assert.ok(!/dasharray/.test(chainSvg(view([], [card(1, 3), card(2)]), { locale: 'en' })));
  ok('style of the lines per row');
}
{
  // The name of an own threat keeps its characters, also where a line of the card ends inside it.
  const name = 'Outage of the provider – the service is unavailable for several hours · all regions';
  const remove = registerVerbatimSource(() => [{ name }]);
  for (const locale of ['de', 'en']) {
    const r = read(chainSvg(view([], [], { center: card(10, 0, { title: `#101 ${name}`, text: 'Product text – with a dash' }) }), { locale }));
    const text = r.texts.map((x) => x.value).join(' ');
    assert.ok(text.includes(`#101 ${name}`), text);
    assert.ok(!text.includes('Product text –'), text);
  }
  remove();
  ok('input of the user stays as entered');
}
for (const [b, a] of [[2, 5], [10, 1], [1, 1], [0, 3], [3, 0], [0, 0], [60, 40]]) {
  const make = (n) => Array.from({ length: n }, (_, i) => card(i + 11, 3 - (i % 3)));
  const svg = chainSvg(view(make(b), make(a)), { locale: 'de' });
  const r = read(svg);
  const height = Number(r.doc.height);
  assert.equal(r.cards.length, 1 + b + a);
  for (const c of r.cards) assert.ok(c.x >= 0 && c.x + c.w <= Number(r.doc.width) && c.y >= 0 && c.y + c.h <= height);
  assert.equal(r.tips.length, a + (b ? 1 : 0), 'one arrow per target');
  for (const [tip, up, down] of r.tips) {
    const target = r.cards.find((c) => Math.abs(c.x - 0.5 - tip[0]) < 0.01 && Math.abs(c.y + c.h / 2 - tip[1]) < 0.01);
    assert.ok(target, `arrow at ${tip} ends on the middle of the left edge of a card`);
    assert.equal(up[0], down[0]);
    assert.equal((up[1] + down[1]) / 2, tip[1]);
  }
  for (const d of r.paths) assert.match(d, /^M[\d.]+ [\d.]+(?:[HV][\d.]+)+$/, 'sideways and downwards only');
  for (const x of r.texts.filter((q) => !q['text-anchor'])) {
    const box = r.cards.find((c) => Number(x.x) > c.x && Number(x.x) < c.x + c.w && Number(x.y) > c.y && Number(x.y) < c.y + c.h);
    if (box) assert.ok(Number(x.x) + textWidth(x.value, Number(x['font-size']), Number(x['font-weight'] || 400)) <= box.x + box.w - 8, x.value);
    assert.ok(Number(x.y) < height);
  }
}
ok('arrows, lines and texts for chains of any size');
{
  const evil = '<img src=x onerror=alert(1)> & "quotes"';
  const svg = chainSvg(view([card(1, 3, { title: evil, text: evil })], [], { subtitle: evil }), { locale: 'en' });
  assert.ok(!svg.includes('<img'));
  assert.ok(svg.includes('&lt;img'));
  assert.ok(!/<(script|style|foreignObject|image)|style=|href=/.test(svg));
  const long = chainSvg(view([card(1, 3, { title: 'W'.repeat(200) })], []), { locale: 'de' });
  for (const x of read(long).texts) assert.ok(textWidth(x.value, Number(x['font-size']), Number(x['font-weight'] || 400)) < 400, 'a word without a break is divided');
  ok('text of the user stays text and inside the card');
}
{
  assert.equal(pngScale(1300, 900), 2);
  for (const [w, h] of [[1300, 9000], [1300, 30000], [1300, 60000]]) {
    const s = pngScale(w, h);
    assert.ok(w * s <= 16384 && h * s <= 16384 && w * s * h * s <= 100e6, `${w} x ${h} at ${s}`);
    assert.ok(s > 0);
  }
  ok('the picture stays within the size browsers can draw');
}
console.log('test-wirkungsketten-svg: all checks passed');
