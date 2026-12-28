// Threat chains: selection by click, keyboard and address, measured lines at every width, on paper and
// after a change of language, chains without neighbours, own catalogue, own threats and the exports.
import fs from 'node:fs';
import {
  docOf, download, examplePath, expect, expectCleanLayout, go, importProject, layoutProblems, openApp, openExample, reload, say, test,
} from './helpers.mjs';

const ROUTE = 'risiko/wirkungsketten';
const center = (page) => page.locator('.wk-center');
const hash = (page) => page.evaluate(() => location.hash);
const keysOf = (page, side) => page.locator(`.wk-card.wk-${side}`).evaluateAll((els) => els.map((e) => e.dataset.key));
const toggle = (page) => page.locator('.wk-tools input[type=checkbox]');
const set = (page, key, value) => page.evaluate(([k, v]) => window.__rkfShell.ctx.store.set(k, v), [key, value]);
const catalog = () => JSON.parse(fs.readFileSync(new URL('../../src/data/threats/catalog.json', import.meta.url), 'utf8'));

/** Measures every line on screen: arrows on the middle of their target, no slanted line, no gap, none above a card. */
const lineProblems = (page) =>
  page.evaluate(() => {
    const out = [];
    const box = (e) => {
      const r = e.getBoundingClientRect();
      return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height, y: r.top + r.height / 2 };
    };
    const near = (a, b, what) => Math.abs(a - b) <= 0.75 || out.push(`${what}: ${a.toFixed(2)} instead of ${b.toFixed(2)}`);
    const cards = [...document.querySelectorAll('.wk-card')];
    const middle = document.querySelector('.wk-center');
    const m = box(middle);
    for (const side of ['before', 'after']) {
      const own = [...document.querySelectorAll(`.wk-card.wk-${side}`)];
      const wires = [...document.querySelectorAll(`.wk-wire-${side}`)];
      if (own.length !== wires.length) out.push(`${side}: ${own.length} cards, ${wires.length} wires`);
      const tips = document.querySelectorAll(`.wk-wire-${side} .tip`);
      if (tips.length !== (side === 'after' ? own.length : Math.min(1, own.length))) out.push(`${side}: ${tips.length} arrows`);
      wires.forEach((wire, i) => {
        const card = box(own[i]);
        const tip = wire.querySelector('.tip');
        const target = side === 'after' ? card : m;
        if (tip) {
          near(box(tip).y, target.y, `${side} ${i} arrow height`);
          near(box(tip).r, target.l, `${side} ${i} arrow end`);
        }
        const leaves = wire.querySelector('.in');
        if (leaves) {
          const source = side === 'after' ? m : card;
          near(box(leaves).y, source.y, `${side} ${i} start height`);
          near(box(leaves).l, source.r, `${side} ${i} start`);
        }
        for (const part of wire.querySelectorAll('i:not(.tip)')) {
          const p = box(part);
          if (Math.min(p.w, p.h) > 2.5) out.push(`${side} ${i}: slanted or thick line ${p.w} x ${p.h}`);
          for (const c of cards.map(box))
            if (Math.min(p.r, c.r) - Math.max(p.l, c.l) > 1 && Math.min(p.b, c.b) - Math.max(p.t, c.t) > 1) out.push(`${side} ${i}: line crosses a card`);
        }
      });
      if (own.length > 1) {
        const parts = [...document.querySelectorAll(`.wk-wire-${side} :is(.up, .down)`)].map(box).sort((a, b) => a.t - b.t);
        near(parts[0].t + 1, m.y, `${side} shared line, top`);
        near(Math.max(...parts.map((p) => p.b)) - 1, box(own.at(-1)).y, `${side} shared line, bottom`);
        parts.slice(1).forEach((p, i) => p.t - parts[i].b > 0.75 && out.push(`${side}: gap of ${p.t - parts[i].b} px`));
      }
    }
    return [...new Set(out)].slice(0, 10);
  });
async function expectLines(page, name) {
  expect(await lineProblems(page), `lines ${name}`).toEqual([]);
}

test('the chain of the example, its lines and its layout @dark', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', ROUTE);
  await expect(page.locator('main h1')).toHaveText(say(info, 'Wirkungsketten', 'Threat chains'));
  // The first starting point with threats on both sides stands in the middle.
  await expect(center(page)).toHaveAttribute('data-key', '10');
  expect(await keysOf(page, 'before')).toEqual(['37', '43']);
  expect(await keysOf(page, 'after')).toEqual(['36', '20', '17', '52', '16', '18', '46']);
  const first = page.locator('.wk-card[data-key="37"]');
  await expect(first).toContainText(say(info, 'Restrisiko Hoch (9)', 'Residual risk High (9)'));
  await expect(first).toContainText(say(info, 'Zusammenhang stark', 'Strong link'));
  await expect(first).toContainText(say(info, 'Vergiftete Dokumente in der Wissensbasis sind ein Träger indirekter Prompt Injection.', 'Poisoned documents in the knowledge base are a carrier of indirect prompt injection.'));
  // Without a reload the lines follow every width.
  for (const width of [1100, 1280, 1440, 1920, 1163]) {
    await page.setViewportSize({ width, height: 900 });
    await expectLines(page, `at ${width} px`);
  }
  await expectCleanLayout(page);
  await toggle(page).check();
  await expect(page.locator('.wk-card.wk-out').first()).toBeVisible();
  await expectLines(page, 'with threats that are not relevant');
  await expectCleanLayout(page);
});

test('selection by click, keyboard, list, table and browser history', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', ROUTE);
  // Anywhere on the card, not only on the name.
  await page.locator('.wk-card[data-key="20"]').click({ position: { x: 6, y: 6 } });
  await expect(center(page)).toHaveAttribute('data-key', '20');
  await expect(center(page)).toBeFocused();
  expect(await hash(page)).toBe(`#/${ROUTE}?t=20`);
  expect(await keysOf(page, 'before')).toContain('10');
  // Keyboard: from the middle on to the next card, Enter selects.
  await page.locator('.wk-card.wk-after .wk-name').first().focus();
  const next = await page.locator('.wk-card.wk-after').first().getAttribute('data-key');
  await page.keyboard.press('Enter');
  await expect(center(page)).toHaveAttribute('data-key', next);
  await expect(center(page)).toBeFocused();
  await page.goBack();
  await expect(center(page)).toHaveAttribute('data-key', '20');
  await page.goBack();
  await expect(page.locator('.wk-card[data-key="37"]')).toBeVisible();
  // List: the focus stays in the field.
  const list = page.getByLabel(say(info, 'Bedrohung auswählen', 'Select a threat'));
  await list.focus();
  await list.selectOption('17');
  await expect(center(page)).toHaveAttribute('data-key', '17');
  await expect(list).toBeFocused();
  await expect(list).toHaveValue('17');
  // Table: the selected row is marked, the view starts at the top.
  await page.locator('.wk-table tr[data-key="36"] .linkbtn').click();
  await expect(center(page)).toHaveAttribute('data-key', '36');
  await expect(center(page)).toBeInViewport();
  await expect(page.locator('.wk-table tr[aria-current="true"]')).toHaveAttribute('data-key', '36');
  // The same threat once more: nothing breaks, the middle is in view again.
  await page.locator('.wk-table tr[data-key="36"] .linkbtn').click();
  await expect(center(page)).toBeFocused();
  await expect(center(page)).toBeInViewport();
});

test('every control is reached with the tab key and shows its focus', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', `${ROUTE}?t=10`);
  await page.locator('main h1').focus();
  const seen = [];
  for (let i = 0; i < 16; i += 1) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate(() => {
      const e = document.activeElement;
      const ring = getComputedStyle(e, e.matches('.wk-card > .wk-name') ? '::after' : undefined);
      return { id: e.dataset.fk || e.textContent, ring: ring.outlineStyle !== 'none' && parseFloat(ring.outlineWidth) > 0 };
    });
    seen.push(at.id);
    expect(at.ring, `focus ring on ${at.id}`).toBe(true);
  }
  expect(seen.slice(0, 9)).toEqual(['wk-back', 'wk-next', 'wk-svg', 'wk-png', 'wk-select', 'wk-all', 'wk-before-37', 'wk-before-43', 'wk-open']);
});

test('the chain reads as lists without the picture', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', `${ROUTE}?t=10`);
  const before = page.getByRole('list', { name: say(info, 'Wird begünstigt durch', 'Enabled by') });
  const after = page.getByRole('list', { name: say(info, 'Begünstigt', 'Enables'), exact: true });
  await expect(before.getByRole('listitem')).toHaveCount(2);
  await expect(after.getByRole('listitem')).toHaveCount(7);
  const middle = page.getByRole('group', { name: say(info, /^Ausgewählte Bedrohung #10 /, /^Selected threat #10 /) });
  await expect(middle).toHaveAccessibleDescription(say(info, 'Begünstigt durch 2 Bedrohungen. Begünstigt 7 Bedrohungen.', 'Enabled by 2 threats. Enables 7 threats.'));
  await expect(before.getByRole('button', { name: /^#37 / })).toHaveAccessibleDescription(say(info, /^Vergiftete Dokumente/, /^Poisoned documents/));
  expect(await page.locator('.wk-wire').evaluateAll((els) => els.every((e) => e.getAttribute('aria-hidden') === 'true'))).toBe(true);
});

test('address, reload and an unknown threat', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', `${ROUTE}?t=36`);
  await expect(center(page)).toHaveAttribute('data-key', '36');
  const before = await docOf(page);
  const after = await reload(page);
  expect(await hash(page)).toBe(`#/${ROUTE}?t=36`);
  await expect(center(page)).toHaveAttribute('data-key', '36');
  expect(after.assessments, 'looking at chains changes no rating').toEqual(before.assessments);
  expect(after.oversight).toBeUndefined();
  // Coming back through the navigation keeps the selection.
  await go(page, 'uebersicht');
  await go(page, ROUTE);
  await expect(center(page)).toHaveAttribute('data-key', '36');
  await go(page, `${ROUTE}?t=4711`);
  await expect(page.locator('main [role=status]')).toContainText(say(info, 'die es in diesem Assessment nicht gibt', 'does not exist in this assessment'));
  await expect(center(page)).toBeVisible();
  await expectCleanLayout(page, [1100, 1440]);
});

test('lines stay right after a change of language and on paper', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', `${ROUTE}?t=17`);
  await page.getByRole('button', { name: say(info, 'Sprache', 'Language') }).click();
  await page.getByRole('menuitem', { name: say(info, /English/, /Deutsch/) }).or(page.getByRole('menuitemradio', { name: say(info, /English/, /Deutsch/) })).click();
  await expect(page.locator('main h1')).toHaveText(say(info, 'Threat chains', 'Wirkungsketten'), { timeout: 30_000 });
  await expect(center(page)).toHaveAttribute('data-key', '17');
  await expectLines(page, 'in the other language');
  expect(await layoutProblems(page)).toEqual([]);
  await page.emulateMedia({ media: 'print' });
  for (const [width, height] of [[718, 1000], [1040, 700]]) {
    await page.setViewportSize({ width, height });
    await expectLines(page, `on paper, ${width} px`);
    // Lines are borders: browsers print them without the option for background graphics.
    expect(await page.locator('.wk-wire .tip').first().evaluate((e) => parseFloat(getComputedStyle(e).borderLeftWidth))).toBe(9);
    await expect(page.locator('.wk-tools')).toBeHidden();
  }
  expect((await page.pdf({ format: 'A4' })).length).toBeGreaterThan(10_000);
});

test('threats without neighbours, not relevant and undecided ones', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', `${ROUTE}?t=13`);
  await expect(center(page)).toHaveAttribute('data-key', '13');
  await expect(page.locator('.wk-none')).toHaveCount(2);
  await expect(page.locator('.wk-wire')).toHaveCount(0);
  // The catalogue names no link at all: showing further threats is not offered as a way to one, and there
  // is no picture and no indirect effect to look at.
  const none = say(
    info,
    ['Nach dem Katalog wird diese Bedrohung durch keine andere begünstigt.', 'Nach dem Katalog begünstigt diese Bedrohung keine andere.'],
    ['According to the catalog, no other threat enables this one.', 'According to the catalog, this one enables no other threat.'],
  );
  await expect(page.locator('.wk-none')).toHaveText(none);
  await expect(page.locator('.wk-export')).toHaveCount(0);
  await expect(page.locator('#wk-further')).toHaveCount(0);
  await toggle(page).focus();
  await page.keyboard.press('Space');
  await expect(toggle(page)).toBeChecked();
  await expect(page.locator('.wk-none')).toHaveText(none);
  await expect(toggle(page)).toBeFocused();
  await expectCleanLayout(page, [1100, 1920]);
  // A neighbour that is not relevant appears only with the switch, marked as such.
  const other = (await docOf(page)).assessments;
  await go(page, `${ROUTE}?t=10`);
  const out = page.locator('.wk-card.wk-out');
  const n = await out.count();
  expect(n).toBeGreaterThan(0);
  await expect(out.first()).toContainText(say(info, 'Nicht relevant', 'Not relevant'));
  const key = await out.first().getAttribute('data-key');
  await toggle(page).uncheck();
  await expect(out).toHaveCount(0);
  await expect(page.locator('.wk-tools .check')).toContainText(`(${n})`);
  // It can be selected all the same and then says that it is not relevant.
  await go(page, `${ROUTE}?t=${key}`);
  await expect(center(page)).toContainText(say(info, 'Nicht relevant', 'Not relevant'));
  expect((await docOf(page)).assessments).toEqual(other);
});

test('a single relevant threat shows what is hidden and what comes next @dark', async ({ page }, info) => {
  await openApp(page);
  await set(page, 'assessments', { 13: { relevant: true } });
  await go(page, ROUTE);
  await expect(center(page)).toHaveAttribute('data-key', '13');
  await expect(center(page)).toContainText(say(info, 'Restrisiko nicht bewertet', 'Residual risk not assessed'));
  await expect(page.locator('#wk-select'), 'one entry is no choice').toHaveCount(0);
  const points = page.locator('section[aria-labelledby="wk-leverage"]');
  await expect(points).toContainText(say(info, 'Bisher ist eine Bedrohung als relevant entschieden.', 'One threat has been decided as relevant so far.'));
  await expect(points).toContainText(say(info, '78 Bedrohungen sind noch nicht entschieden.', '78 threats are not yet decided.'));
  await expectCleanLayout(page);
  await points.getByRole('button', { name: say(info, 'Bedrohungen bewerten', 'Assess threats') }).click();
  expect(await hash(page)).toBe('#/risiko/bedrohungen');
  // Links to threats that are not relevant are hidden, and the empty column leads to them.
  await set(page, 'assessments', { 10: { relevant: true } });
  await go(page, `${ROUTE}?t=10`);
  await page.locator('[data-none="after"]').getByRole('button', { name: say(info, '9 ausgeblendete Bedrohungen zeigen', 'Show 9 hidden threats') }).click();
  await expect(toggle(page)).toBeChecked();
  await expect(page.locator('.wk-card.wk-after')).toHaveCount(9);
  await expect(page.locator('.wk-card.wk-after .wk-name').first()).toBeFocused();
  await expect(page.locator('#wk-select option')).toHaveCount(catalog().threats.length);
  await expectLines(page, 'of hidden threats');
});

test('weak links are shown and named, but not counted', async ({ page }, info) => {
  await openApp(page);
  await set(page, 'assessments', { 6: { relevant: true }, 20: { relevant: true } });
  await go(page, `${ROUTE}?t=6`);
  await expect(page.locator('.wk-card.wk-after')).toContainText(say(info, 'Zusammenhang schwach', 'Weak link'));
  await expect(page.locator('.wk-wire .weak:not(.tip)').first()).toHaveCSS('border-top-style', 'dashed');
  await expectLines(page, 'of a weak link');
  await expect(page.locator('.wk-note')).toContainText(say(info, 'Einschätzung des Bedrohungskatalogs', 'judgment of the threat catalog'));
  await expect(page.locator('.wk-table')).toHaveCount(0);
  await expect(page.locator('section[aria-labelledby="wk-leverage"]')).toContainText(say(info, 'nur schwache Zusammenhänge', 'only weak links'));
  // The other places name the strength as well.
  await go(page, 'risiko/bedrohungen?t=6');
  await page.locator('[data-relations] summary').click();
  await expect(page.locator('[data-relations] li').filter({ hasText: '#20 ' })).toContainText(say(info, 'Begünstigt, Zusammenhang schwach', 'Enables, Weak link'));
});

test('another assessment starts with its own chain', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', ROUTE);
  await page.locator('.wk-card[data-key="20"]').click();
  await toggle(page).check();
  await importProject(page, info, examplePath(info, 'kundenportal'));
  await go(page, ROUTE);
  const other = (await docOf(page)).assessments;
  const key = await center(page).getAttribute('data-key');
  expect(Object.entries(other).some(([id, e]) => Number(id.replace(/\D/g, '')) === Number(key) && e.relevant === true)).toBe(true);
  await expect(toggle(page)).not.toBeChecked();
  await expect(page.locator('.wk-table tr[aria-current="true"]')).toHaveAttribute('data-key', key);
  await expectLines(page, 'of the other assessment');
});

test('an empty assessment explains itself', async ({ page }, info) => {
  await openApp(page, ROUTE);
  const empty = page.locator('[data-empty="empty"]');
  await expect(empty).toContainText(say(info, 'Noch keine relevante Bedrohung', 'No relevant threat yet'));
  await expect(page.locator('.wk-export')).toHaveCount(0);
  await expectCleanLayout(page);
  await go(page, `${ROUTE}?t=10`);
  await expect(center(page)).toContainText(say(info, 'Relevanz offen', 'Relevance open'));
  await toggle(page).check();
  await expect(page.locator('.wk-card.wk-after')).toHaveCount(9);
  await expectLines(page, 'of undecided threats');
  await expectCleanLayout(page, [1100, 1440]);
  await page.locator('.wk-center .linkbtn').click();
  expect(await hash(page)).toBe('#/risiko/bedrohungen?t=10');
  await openApp(page);
});

test('the empty state leads to the threats', async ({ page }, info) => {
  await openApp(page, ROUTE);
  await page.getByRole('button', { name: say(info, 'Bedrohungen bewerten', 'Assess threats') }).click();
  expect(await hash(page)).toBe('#/risiko/bedrohungen');
});

test('own catalogue: without relations and with other threats under known identifiers', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', ROUTE);
  const plain = catalog();
  for (const th of plain.threats) delete th.relations;
  await set(page, 'threatCatalog', plain);
  const empty = page.locator('[data-empty="noRelations"]');
  await expect(empty).toContainText(say(info, 'Dieser Katalog enthält keine Wirkungsketten', 'This catalog contains no threat chains'));
  await expect(page.locator('.wk-table')).toHaveCount(0);
  await expectCleanLayout(page);
  await reload(page);
  await expect(empty).toBeVisible();
  // Reasons belong to the shipped threats, never to another threat with the same identifier.
  const other = catalog();
  const changed = other.threats.find((th) => th.id === 'T-037');
  delete changed.nameKey;
  changed.name = 'Eigene Bedrohung im Katalog';
  await set(page, 'threatCatalog', other);
  await go(page, `${ROUTE}?t=10`);
  await expect(page.locator('.wk-card[data-key="37"]')).toContainText(say(info, 'Der Katalog nennt zu diesem Zusammenhang keine Begründung.', 'The catalog gives no reason for this link.'));
  await expect(page.locator('.wk-card[data-key="43"]')).toContainText(say(info, 'Manipulierte Werkzeugbeschreibungen', 'Manipulated tool descriptions'));
  await expectLines(page, 'of an own catalogue');
  await go(page, 'risiko/bedrohungen?t=10');
  await page.locator('[data-relations] summary').click();
  await expect(page.locator('[data-relations] li').filter({ hasText: '#37 ' })).toBeVisible();
  await expect(page.locator('[data-relations]')).not.toContainText(say(info, 'Vergiftete Dokumente', 'Poisoned documents'));
});

test('an own threat has no relations and its name stays text', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', ROUTE);
  const name = '<img src=x onerror="window.hit=1"> Eigene Bedrohung mit einem langen Namen';
  await set(page, 'customThreats', [{ id: 901, number: 901, name, desc: 'x', phase: 'production', type: 'tech' }]);
  await go(page, `${ROUTE}?t=901`);
  await expect(center(page)).toContainText(name);
  await expect(page.locator('.wk-none').first()).toHaveText(say(info, 'Zu eigenen Bedrohungen nennt der Katalog keine Zusammenhänge.', 'The catalog names no links for your own threats.'));
  await expect(page.locator('.wk-export'), 'no picture without a link').toHaveCount(0);
  expect(await page.evaluate(() => window.hit)).toBeUndefined();
  await expectCleanLayout(page, [1100, 1440]);
});

test('starting points, measures and further steps of a threat', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', `${ROUTE}?t=37`);
  const rows = page.locator('.wk-table tbody tr:visible');
  await expect(rows).toHaveCount(8);
  await page.emulateMedia({ media: 'print' });
  expect(await rows.count(), 'on paper the list is complete').toBeGreaterThan(8);
  await page.emulateMedia({ media: null });
  const more = page.locator('[data-fk="wk-more"]');
  await expect(more).toHaveAttribute('aria-expanded', 'false');
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(more).toBeFocused();
  const all = await rows.evaluateAll((els) => els.map((e) => [...e.cells].map((c) => c.innerText.trim())));
  expect(all.length).toBeGreaterThan(8);
  expect(all.map((r) => Number(r[0]))).toEqual(all.map((_, i) => i + 1));
  // Within a level of the residual risk the threats enabled directly decide.
  const level = (text) => text.split(' ')[0];
  all.slice(1).forEach((r, i) => level(r[2]) === level(all[i][2]) && expect(Number(r[3])).toBeLessThanOrEqual(Number(all[i][3])));
  // The numbers of the table are the cards and the further steps of the chain.
  const row = page.locator('.wk-table tr[data-key="37"]');
  const [direct, indirect] = await Promise.all([3, 4].map((i) => row.locator('td').nth(i).innerText()));
  expect(await page.locator('.wk-card.wk-after:not([data-strength="1"])').count()).toBe(Number(direct));
  expect(await page.locator('section[aria-labelledby="wk-further"] li').count()).toBe(Number(indirect));
  // Every threat in between is named, first the one the selected threat enables itself.
  const shown = await keysOf(page, 'after');
  for (const way of await page.locator('section[aria-labelledby="wk-further"] li .faint').allInnerTexts()) {
    expect(way).toMatch(say(info, /^über #\d+(, #\d+)*$/, /^via #\d+(, #\d+)*$/));
    expect(shown).toContain(way.match(/#(\d+)/)[1]);
  }
  await expectCleanLayout(page);
  // Measures of the register: the link opens the measure there.
  await expect(row.locator('td').last()).toHaveText(say(info, '1 umgesetzt', '1 implemented'));
  await page.locator('section[aria-labelledby="wk-measures"] .linkbtn').first().click();
  expect(await hash(page)).toMatch(/^#\/massnahmen\?m=/);
  await set(page, 'measures.items', []);
  await go(page, `${ROUTE}?t=37`);
  await expect(row.locator('td').last()).toHaveText(say(info, 'Keine', 'None'));
  await page.getByRole('button', { name: say(info, 'Maßnahme an der Bedrohung planen', 'Plan a measure for this threat') }).click();
  expect(await hash(page)).toBe('#/risiko/bedrohungen?t=37');
});

test('the view follows a changed rating and another risk model', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', `${ROUTE}?t=10`);
  expect(await keysOf(page, 'before')).toContain('43');
  const entries = (await docOf(page)).assessments;
  const id = Object.hasOwn(entries, 'T-043') ? 'T-043' : '43';
  await set(page, `assessments.${id}`, { ...entries[id], relevant: false });
  await expect(page.locator('.wk-card[data-key="43"]')).toHaveCount(0);
  await expectLines(page, 'after a changed rating');
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    store.ui('risiko.cfg', () => ({})).modelId = 'iso-3x3';
    store.set('project.owner', 'x');
  });
  await expect(center(page)).toHaveAttribute('data-key', '10');
  await expectLines(page, 'with another risk model');
  await expectCleanLayout(page, [1100, 1440]);
});

test('export of the shown chain as SVG and PNG', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', `${ROUTE}?t=10`);
  const button = (format) => page.getByRole('button', { name: say(info, `${format} herunterladen`, `Download ${format}`) });
  const svg = await download(page, () => button('SVG').click());
  expect(svg.name).toMatch(say(info, /^riskfant_.*KI-Risiko-Check-Wirkungskette-10_.*\.svg$/, /^riskfant_.*AI-Risk-Check-Threat-Chain-10_.*\.svg$/));
  await expect(page.locator('.toasts')).toContainText(say(info, 'Wirkungskette als SVG exportiert.', 'Threat chain exported as SVG.'));
  expect(svg.text).toContain(say(info, 'Autonomer Rechnungs-', 'Autonomous Invoicing'));
  expect(svg.text.match(/<polygon/g)).toHaveLength(8);
  expect(svg.text).toContain(say(info, 'Gezeigt sind nur Zusammenhänge mit relevanten Bedrohungen.', 'Only links to relevant threats are shown.'));
  expect(svg.text).not.toMatch(/style=|<style|<script|href=/);
  const valid = await page.evaluate((x) => !new DOMParser().parseFromString(x, 'image/svg+xml').querySelector('parsererror'), svg.text);
  expect(valid).toBe(true);
  const [, width, height] = svg.text.match(/width="(\d+)" height="(\d+)"/).map(Number);
  const png = await download(page, () => button('PNG').click());
  expect(png.name).toMatch(/\.png$/);
  expect(png.bytes.subarray(1, 4).toString()).toBe('PNG');
  expect([png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20)]).toEqual([width * 2, height * 2]);
  // The longest chain of the catalogue with every neighbour.
  await go(page, `${ROUTE}?t=17`);
  await toggle(page).check();
  const large = await download(page, () => button('PNG').click());
  expect(large.bytes.readUInt32BE(16)).toBe(width * 2);
});

test('every threat of the catalogue is drawn cleanly', async ({ page }, info) => {
  test.setTimeout(180_000);
  await openExample(page, info, 'kundenportal', ROUTE);
  await toggle(page).check();
  await page.setViewportSize({ width: 1100, height: 900 });
  const all = await page.locator('#wk-select option').evaluateAll((els) => els.map((e) => e.value));
  expect(all.length).toBe(catalog().threats.length);
  for (const key of all) {
    await go(page, `${ROUTE}?t=${key}`);
    await expect(center(page)).toHaveAttribute('data-key', key);
    await expectLines(page, `of #${key}`);
    expect(await layoutProblems(page), `layout of #${key}`).toEqual([]);
  }
});
