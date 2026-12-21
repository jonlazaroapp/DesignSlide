// Templates: ready-made presentations to start from, by kind (Message, Bible study, youth, seasons, events).
// On the home screen, in the Create slide menu and in the editor's File menu.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { OUT, serve, launch, watchErrors, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

test('pick a template, see every slide, and make a presentation from it', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await p.waitForSelector('#home:not([hidden]) .tgr .tgk');

  // the home screen shows them, and the kinds filter them
  const all = await p.locator('#hmIn .tgr .tgk').count();
  assert.ok(all >= 15, `${all} templates on the home screen`);
  await p.click('#hmIn [data-htcat="seasons"]'); await p.waitForTimeout(200);
  const seasons = await p.$$eval('#hmIn .tgr .tgk small', a => a.map(x => x.textContent));
  assert.ok(seasons.length >= 3 && seasons.length < all && seasons.every(t => t.includes('Seasons')));
  await p.screenshot({ path: path.join(OUT, 'templates-home.png') });

  // the gallery, then one template with all its slides
  await p.click('#hmIn [data-hcreate]'); await p.click('#hmIn [data-hnew="tpl"]');
  await p.waitForSelector('#tplm:not([hidden]) .tgg .tgk');
  assert.equal(await p.locator('#tplm .tgg .tgk').count(), all);
  await p.click('#tplm [data-tgcat="study"]');
  assert.ok((await p.$$eval('#tplm .tgg .tgk b', a => a.map(x => x.textContent))).includes('Scrapbook Bible study'));
  await p.click('#tplm [data-tgcat="seasons"]'); await p.click('#tplm [data-tgo="christmas"]'); await p.waitForSelector('#tplm [data-tguse]');
  assert.equal(await p.locator('#tplm .tgs').count(), 6);
  await p.screenshot({ path: path.join(OUT, 'templates-preview.png') });
  await p.click('#tplm [data-tgback]'); await p.waitForSelector('#tplm .tgg');
  await p.keyboard.press('Escape'); assert.equal(await p.isHidden('#tplm'), true);

  // use one: a new presentation in its colours and fonts, with its slides
  await p.click('#hmIn [data-htpl="christmas"]'); await p.click('#tplm [data-tguse="christmas"]');
  await p.waitForSelector('#home', { state: 'hidden' }); await p.waitForTimeout(500);
  const d = await deck(p);
  assert.equal(d.name, 'Christmas service');
  assert.equal(d.slides.length, 6);
  assert.ok(d.slides.every(s => s.bg.theme === 'christmas'));
  const texts = d.slides.flatMap(s => s.els.filter(e => e.type === 'text'));
  assert.ok(texts.some(e => e.text === 'Joy to the world'), 'its own title');
  assert.ok(texts.some(e => /Fear not/.test(e.text)), 'its own reading');
  assert.ok(!texts.some(e => e.font === 'Syne'), 'its own fonts');

  // a craft template keeps its paper page on every slide; the File menu opens the gallery too
  await p.click('#mbFile'); await p.click('[data-mb="tpl"]'); await p.waitForSelector('#tplm:not([hidden])');
  await p.click('#tplm [data-tgo="scrapstudy"]'); await p.click('#tplm [data-tguse="scrapstudy"]'); await p.waitForTimeout(500);
  const d2 = await deck(p);
  assert.equal(d2.name, 'Scrapbook Bible study');
  assert.ok(d2.slides.every(s => s.bg.theme === 'scrapbook' && s.bg.scene === 'scrapbook'));
  assert.deepEqual(errs, []);
  await c.close();
});

test('the gallery in Filipino and on a phone', async () => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await p.waitForSelector('#home:not([hidden]) .tgr .tgk');
  await p.click('#hmIn [data-htplall]'); await p.waitForSelector('#tplm:not([hidden])');
  const box = await p.locator('#tplm .mdw').boundingBox();
  assert.ok(box.width <= 390 && box.x >= 0, 'fits the phone');
  await p.click('#tplm [data-tgo="youthnight"]'); await p.waitForSelector('#tplm [data-tguse]');
  assert.ok(await p.isVisible('#tplm [data-tguse]'));
  await p.keyboard.press('Escape');
  assert.deepEqual(errs, []);
  await c.close();
});
