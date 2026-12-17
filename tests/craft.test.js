// Paper and craft styles: torn paper, scrapbook, kraft, notebook, chalkboard, paper cut, risograph, watercolour.
// Each brings its own background, in the editor and in pictures made from a slide.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { OUT, serve, launch, watchErrors, wizardReady, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });
const CRAFTS = ['torn', 'scrapbook', 'kraft', 'notebook', 'chalk', 'papercut', 'riso', 'watercolor'];

test('a paper and craft style from the wizard, the drawer and as a picture', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await wizardReady(p);
  // the wizard offers them in their own group; a deck in Scrapbook uses the scrapbook page on every slide
  assert.deepEqual(await p.$$eval('#wiz [data-wtheme]', a => a.map(x => x.dataset.wtheme)).then(a => CRAFTS.filter(k => a.includes(k))), CRAFTS);
  await p.click('#wiz [data-wkind="sermon"]'); await p.click('#wiz [data-wtheme="scrapbook"]');
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(500);
  await p.fill('#wiz [data-bref]', 'Psalm 23:1-3'); await p.waitForTimeout(400);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(600);
  const d = await deck(p);
  assert.ok(d.slides.length > 3);
  assert.ok(d.slides.every(s => s.bg.theme === 'scrapbook' && s.bg.scene === 'scrapbook'), 'every slide on the scrapbook page');
  assert.equal(await p.locator('#stage .slide.craft').count() > 0, true, 'paper finish on the slide');

  // the drawer: picking a style brings its background; picking an ordinary theme leaves the paper behind
  await p.click('#ctx [data-act="tab-bg"]').catch(async () => { await p.keyboard.press('Escape'); await p.click('#ctx [data-act="tab-bg"]'); });
  await p.waitForSelector('#drawer [data-theme="torn"]');
  assert.ok((await p.textContent('#drawer')).includes('Paper and craft'));
  for (const k of CRAFTS) {
    await p.click(`#drawer [data-theme="${k}"]`); await p.waitForTimeout(250);
    const s = (await deck(p)).slides[0];
    assert.deepEqual([s.bg.theme, s.bg.scene], [k, k]);
    // the same slide as a picture for social media
    await p.click('#exp'); await p.click('#xGfx'); await p.waitForTimeout(400);
    await p.click('#gfxm [data-gfmt="wd"]'); await p.waitForTimeout(900);
    const png = await p.evaluate(() => gfxc.toDataURL('image/png'));
    fs.writeFileSync(path.join(OUT, `craft-${k}.png`), Buffer.from(png.split(',')[1], 'base64'));
    const [w, h, spread] = await p.evaluate(() => { const g = gfxc.getContext('2d'), a = g.getImageData(0, 0, gfxc.width, gfxc.height).data; const seen = new Set(); for (let i = 0; i < a.length; i += 4 * 997) seen.add(a[i] >> 4 << 8 | a[i + 1] >> 4 << 4 | a[i + 2] >> 4); return [gfxc.width, gfxc.height, seen.size]; });
    assert.deepEqual([w, h], [1920, 1080]); assert.ok(spread > 12, `${k}: the picture has its art (${spread} colours)`);
    await p.click('#gfxm [data-gclose]');
  }
  await p.click('#drawer [data-theme="grace"]'); await p.waitForTimeout(250);
  assert.notEqual((await deck(p)).slides[0].bg.scene, 'grace');
  assert.ok(!['torn', 'scrapbook'].includes((await deck(p)).slides[0].bg.scene), 'an ordinary theme leaves the paper behind');
  assert.deepEqual(errs, []);
  await c.close();
});
