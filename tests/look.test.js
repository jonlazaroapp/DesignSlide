// Brand (light and dark) and every slide template. Screenshots go to tests/out/ for a visual check.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { OUT, serve, launch, watchErrors, wizardReady, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

for (const scheme of ['light', 'dark']) {
  test(`brand in ${scheme} mode`, async () => {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: scheme });
    const errs = []; const p = await c.newPage(); watchErrors(p, errs);
    await p.goto(srv.url); await wizardReady(p);
    assert.ok(await p.$('link[rel=icon]'), 'favicon');
    await p.screenshot({ path: path.join(OUT, `brand-${scheme}-wizard.png`) });
    await p.click('.swb[data-wtheme="grace"]'); await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(500);
    await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(800);
    assert.equal((await deck(p)).slides[0].bg.theme, 'grace', 'Bold Grace theme applied');
    await p.screenshot({ path: path.join(OUT, `brand-${scheme}.png`) });
    assert.deepEqual(errs, []);
    await c.close();
  });
}

test('every template adds a slide without errors, in a dark and a light theme', async () => {
  const errs = [];
  for (const th of ['grace', 'paper']) {
    const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await c.newPage(); watchErrors(p, errs);
    await p.goto(srv.url); await p.waitForTimeout(800); await p.keyboard.press('Escape');
    await p.click('#bar button[data-tab="bg"]'); await p.click(`[data-theme="${th}"]`); await p.waitForTimeout(200);
    await p.click('#bar button[data-tab="tpl"]'); await p.waitForTimeout(300);
    const groups = await p.$$eval('#drawer h4', hs => hs.map(h => { let n = h.nextElementSibling; while (n && !n.classList.contains('g2') && n.tagName !== 'H4') n = n.nextElementSibling; return [h.textContent, n?.classList.contains('g2') ? [...n.querySelectorAll('[data-tpl]')].map(b => b.dataset.tpl) : []]; }).filter(g => g[1].length));
    const names = groups.map(g => g[0]);
    assert.deepEqual(names, ['For church', 'Creative styles', 'General']);
    for (const [g, ids] of groups) {
      for (const i of ids) {
        const before = (await deck(p)).slides.length;
        await p.click(`[data-tpl="${i}"]`); await p.waitForTimeout(200);
        assert.equal((await deck(p)).slides.length, before + 1, `template ${g} #${i} adds a slide`);
        await p.locator('#cv').screenshot({ path: path.join(OUT, `template-${th}-${String(i).padStart(2, '0')}.png`) });
      }
    }
    // no visible "sermon" wording on any slide
    const words = (await deck(p)).slides.flatMap(s => s.els.map(e => e.text || '')).join(' ');
    assert.doesNotMatch(words, /sermon/i);
    await c.close();
  }
  assert.deepEqual(errs, []);
});
