/**
 * Node ids of the legal references in the GDPR graph: stable form, and linear run time for a
 * reference with a long run of hyphens.
 *
 * Pure Node (node:test), no jsdom. Runs against the built core (dist).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDsgvoGraphModel, getGdprData, installGdprData } from '../dist/gdpr/index.js';

function articleIds(article) {
  const before = getGdprData();
  installGdprData({
    ...before,
    SEC_META: { scope: { title: 'Scope' } },
    SECTIONS: [{ key: 'scope', questions: [{ id: 'q1', text: 'Question', article }] }],
  });
  try {
    return buildDsgvoGraphModel({ clock: () => new Date(0) })
      .nodes.map((node) => node.id)
      .filter((id) => id.startsWith('article:'));
  } finally {
    installGdprData(before);
  }
}

test('a legal reference becomes one id without hyphens at its ends', () => {
  assert.deepEqual(articleIds('Art. 35 Abs. 3 lit. b, § 26 BDSG, --Art. 5--, ---'), [
    'article:art.-35-abs.-3-lit.-b',
    'article:26-bdsg',
    'article:art.-5',
    'article:',
  ]);
});

test('a long run of hyphens is read in linear time', () => {
  const article = `a${'-'.repeat(20_000)}b`;
  let best = Infinity;
  for (let i = 0; i < 3; i += 1) {
    const start = performance.now();
    articleIds(article);
    best = Math.min(best, performance.now() - start);
  }
  assert.ok(best < 100, `${Math.round(best)} ms`);
});
