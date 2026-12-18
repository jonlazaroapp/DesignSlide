// Storybook styles: a dark room lit by one shaft of warm light, with gold lettering. Each brings its own background.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { OUT, serve, launch, watchErrors, wizardReady, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });
const STORY = ['lamplight', 'twilight', 'ember', 'moonlit'];

test('a storybook style from the wizard, the drawer and as a picture', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await wizardReady(p);
  assert.ok((await p.textContent('#wiz')).includes('Storybook'));
  assert.deepEqual(await p.$$eval('#wiz [data-wtheme]', a => a.map(x => x.dataset.wtheme)).then(a => STORY.filter(k => a.includes(k))), STORY);
  await p.click('#wiz [data-wtheme="lamplight"]');
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(500);
  await p.fill('#wiz [data-bref]', 'Luke 7:44-48'); await p.waitForTimeout(400);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(600);
  const d = await deck(p);
  assert.ok(d.slides.every(s => s.bg.theme === 'lamplight' && s.bg.scene === 'lamplight'), 'every slide in the lit room');
  assert.equal(await p.locator('#stage .slide.fx').count() > 0, true, 'grain and vignette stay on');
  await p.locator('#cv').screenshot({ path: path.join(OUT, 'story-slide-0.png') });
  for (const i of [3, 5]) { await p.click(`#fthumbs [data-i="${i}"]`); await p.waitForTimeout(300); await p.locator('#cv').screenshot({ path: path.join(OUT, `story-slide-${i}.png`) }); }
  await p.click('#fthumbs [data-i="0"]'); await p.waitForTimeout(300);

  await p.click('#ctx [data-act="tab-bg"]').catch(async () => { await p.keyboard.press('Escape'); await p.click('#ctx [data-act="tab-bg"]'); });
  await p.waitForSelector('#drawer [data-theme="moonlit"]');
  assert.ok((await p.textContent('#drawer')).includes('Storybook'));
  for (const k of STORY) {
    await p.click(`#drawer [data-theme="${k}"]`); await p.waitForTimeout(250);
    const s = (await deck(p)).slides[0];
    assert.deepEqual([s.bg.theme, s.bg.scene], [k, k]);
    await p.click('#exp'); await p.click('#xGfx'); await p.waitForTimeout(400);
    await p.click('#gfxm [data-gfmt="wd"]'); await p.waitForTimeout(900);
    const png = await p.evaluate(() => gfxc.toDataURL('image/png'));
    fs.writeFileSync(path.join(OUT, `story-${k}.png`), Buffer.from(png.split(',')[1], 'base64'));
    const spread = await p.evaluate(() => { const g = gfxc.getContext('2d'), a = g.getImageData(0, 0, gfxc.width, gfxc.height).data; const seen = new Set(); for (let i = 0; i < a.length; i += 4 * 997) seen.add(a[i] >> 4 << 8 | a[i + 1] >> 4 << 4 | a[i + 2] >> 4); return seen.size; });
    assert.ok(spread > 12, `${k}: the picture has its art (${spread} colours)`);
    await p.click('#gfxm [data-gclose]');
  }
  await p.click('#drawer [data-theme="grace"]'); await p.waitForTimeout(250);
  assert.ok(!STORY.includes((await deck(p)).slides[0].bg.scene), 'an ordinary theme leaves the room behind');
  assert.deepEqual(errs, []);
  await c.close();
});
