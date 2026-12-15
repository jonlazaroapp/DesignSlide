// Seasons and occasions: Christmas, Lent, giving, love and baptism colours with their own backgrounds.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { OUT, serve, launch, localPptx, watchErrors, wizardReady, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

const SEASONS = { christmas: 'nativity', noel: 'pines', evergreen: 'pines', lent: 'thorns', ashes: 'thorns', money: 'coins', treasure: 'coins', love: 'hearts', valentine: 'hearts', baptism: 'river', jordan: 'river' };

async function draft(p, ref, theme) {
  await wizardReady(p);
  await p.click('#wiz [data-wkind="sermon"]');
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(500);
  await p.fill('#wiz [data-bref]', ref); await p.waitForTimeout(400);
  if (theme) await p.click(`#wiz [data-wtheme="${theme}"]`);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(500);
}

test('a season brings its colours and background, and each one renders and exports', async () => {
  const c = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true }); await localPptx(c);
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url);
  await wizardReady(p);
  assert.deepEqual(await p.$$eval('#wiz [data-wtheme]', b => b.map(x => x.dataset.wtheme).filter(k => k !== 'auto').slice(-11)), Object.keys(SEASONS), 'a row of seasons in the dialog');
  await draft(p, 'Luke 2:8-14', 'christmas');
  let d = await deck(p);
  assert.ok(d.slides.every(s => s.bg.theme === 'christmas'));
  assert.equal(d.slides[0].bg.scene, 'nativity', 'the title slide gets the Star of Bethlehem');

  // every season in the Background tab, under its own heading
  await p.click('#bar button[data-tab="bg"]');
  assert.ok(await p.locator('#drawer h4', { hasText: 'Seasons and occasions' }).count());
  for (const [t, sc] of Object.entries(SEASONS)) {
    await p.click(`#drawer [data-theme="${t}"]`); await p.click(`#drawer [data-scene="${sc}"]`); await p.waitForTimeout(150);
    assert.equal(await p.locator(`#stage .layer`).count() > 2, true, `${sc} draws its layers`);
  }
  await p.locator('#stage').screenshot({ path: path.join(OUT, 'season-jordan.png') });
  // the pictures survive a PowerPoint export
  await p.click('#exp');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#xPptx')]);
  assert.match(dl.suggestedFilename(), /\.pptx$/);
  assert.deepEqual(errs, []);
  await c.close();
});

test('Match the passage picks a season from the words', async () => {
  const c = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url);
  await draft(p, 'Matthew 3:13-17');
  const d = await deck(p);
  assert.equal(d.slides[0].bg.theme, 'baptism'); assert.equal(d.slides[0].bg.scene, 'river');
  assert.deepEqual(errs, []);
  await c.close();
});

test('every background has grain, a gradient and soft focus, and it can be turned off per slide', async () => {
  const c = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url);
  await draft(p, 'Psalm 23:1-6', 'paper');
  assert.equal(await p.locator('#stage .slide.fx.lite .grad').count(), 1, 'gradient');
  assert.equal(await p.locator('#stage .slide .grain').count(), 1, 'grain');
  assert.equal(await p.locator('#stage .slide .vign').count(), 1, 'vignette');
  assert.notEqual(await p.evaluate(() => getComputedStyle(document.querySelector('#stage .layer:not(.blur):not(.blur2) .inner')).filter), 'none', 'soft focus');
  assert.ok(await p.locator('#fthumbs .slide.fx').count() > 3, 'thumbnails too');
  await p.click('#bar button[data-tab="bg"]'); await p.click('#drawer [data-bgfx]'); await p.waitForTimeout(300);
  assert.equal(await p.locator('#stage .slide .grain').count(), 0);
  assert.equal((await deck(p)).slides[0].bg.plain, true);
  await p.reload(); await p.waitForSelector('#home:not([hidden])'); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  assert.equal((await deck(p)).slides[0].bg.plain, true, 'kept');
  assert.equal((await deck(p)).slides[1].bg.plain, undefined, 'other slides keep it');
  assert.deepEqual(errs, []);
  await c.close();
});
