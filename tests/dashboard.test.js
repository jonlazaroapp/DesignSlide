// The Presentations dashboard: every deck kept in the browser, recent edits, open, duplicate, delete.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { OUT, serve, launch, watchErrors, wizardReady, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

async function draft(p, kind, ref) {
  await wizardReady(p);
  await p.click(`#wiz [data-wkind="${kind}"]`);
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(500);
  await p.fill('#wiz [data-bref]', ref); await p.waitForTimeout(400);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(500);
}
const cards = p => p.$$eval('#home .dc[data-hopen] b', a => a.map(x => x.textContent));
const home = async p => { await p.click('header a.logo'); await p.waitForSelector('#home:not([hidden]) .dc'); };

test('presentations are kept, listed with recent edits, and can be reopened', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url);
  assert.equal(await p.locator('#wiz [data-wmode]').count(), 0, 'first draft: no "where to put it" choice');
  await draft(p, 'sermon', 'John 3:16-21');
  const a = await deck(p);

  await home(p);
  assert.deepEqual(await cards(p), ['John 3:16–21']);
  assert.equal(await p.locator('#home .dc .now').count(), 1, 'marks the open presentation');
  await p.keyboard.press('Escape'); assert.ok(await p.locator('#home').isHidden());

  // edit slide 3, then it shows under Recent edits
  await p.click('#fthumbs [data-i="2"]'); await p.click('#bar button[data-tab="bg"]'); await p.click('[data-theme="paper"]'); await p.waitForTimeout(900);

  // a second presentation from the dashboard
  await home(p); await p.click('#home .dc.new');
  await draft(p, 'study', 'Psalm 23:1-6');
  const b = await deck(p);
  assert.notEqual(a.id, b.id, 'a new presentation, not a replacement');
  await home(p);
  assert.deepEqual(await cards(p), ['Psalm 23', 'John 3:16–21'], 'most recent first');
  const rec = await p.$$eval('#home .re small', x => x.map(e => e.textContent));
  assert.ok(rec.some(t => /^Slide 3 · edited just now/.test(t)), 'recent edit on slide 3 is listed: ' + rec.join(' / '));
  await p.screenshot({ path: path.join(OUT, 'dashboard.png') });

  // open the recent edit: John 3 at slide 3, with the change kept
  await p.locator('#home .re', { hasText: 'Slide 3' }).first().click(); await p.waitForTimeout(400);
  let d = await deck(p);
  assert.equal(d.id, a.id); assert.equal(d.slides[2].bg.theme, 'paper');
  assert.equal(await p.getAttribute('#fthumbs .ft.on', 'data-i'), '2');
  assert.equal(await p.inputValue('#deckName'), 'John 3:16–21');

  // reload: with two presentations the app starts on the dashboard; Escape goes back to the last one
  await p.reload(); await p.waitForSelector('#home:not([hidden]) .dc');
  assert.equal((await cards(p)).length, 2);
  await p.keyboard.press('Escape'); assert.equal((await deck(p)).id, a.id);

  // duplicate, then delete the copy
  await home(p);
  await p.click(`#home [data-hdup="${a.id}"]`); await p.waitForFunction(() => document.querySelectorAll('#home .dc[data-hopen]').length === 3);
  assert.ok((await cards(p)).includes('John 3:16–21 (copy)'));
  const copyId = await p.$eval('#home .dc[data-hopen]:has(b:text-is("John 3:16–21 (copy)"))', e => e.dataset.hopen).catch(async () =>
    p.$$eval('#home .dc[data-hopen]', a => a.find(x => x.querySelector('b').textContent.endsWith('(copy)')).dataset.hopen));
  p.once('dialog', dl => dl.accept());
  await p.click(`#home [data-hdel="${copyId}"]`); await p.waitForFunction(() => document.querySelectorAll('#home .dc[data-hopen]').length === 2);

  // blank presentation
  await p.click('#home [data-hnew="blank"]'); await p.waitForTimeout(400);
  d = await deck(p); assert.equal(d.slides.length, 1); assert.equal(d.name, 'Untitled presentation');
  await home(p); assert.equal((await cards(p)).length, 3);

  // "Add to this one" still appends to the open presentation
  await p.keyboard.press('Escape'); await p.click('#mbFile').then(() => p.click('#sermon')); await wizardReady(p);
  await p.click('#wiz [data-wmode="append"]');
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(400); await p.fill('#wiz [data-bref]', 'Ps 23:1'); await p.waitForTimeout(300);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(400);
  const d2 = await deck(p); assert.equal(d2.id, d.id); assert.ok(d2.slides.length > 1);
  assert.deepEqual(errs, []);
  await c.close();
});

test('a deck saved before the dashboard existed is kept once, not duplicated', async () => {
  const c = await browser.newContext(); const p = await c.newPage();
  await p.goto(srv.url); await draft(p, 'sermon', 'John 1:1-5');
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('designslide.v2')); delete d.id; delete d.edits; delete d.created; delete d.updated; localStorage.setItem('designslide.v2', JSON.stringify(d)); });
  for (let i = 0; i < 2; i++) { await p.reload(); await p.waitForTimeout(900); }
  await p.keyboard.press('Escape');
  await home(p);
  const names = await cards(p);
  assert.equal(names.filter(n => n === 'John 1:1–5').length, 2, 'the original plus the copy kept from the first load, no more');
  await c.close();
});

test('the dashboard is the home screen, and the logo links to it', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url);
  await p.waitForSelector('#home:not([hidden]) .hmh');
  assert.ok(await p.locator('#wiz').isHidden(), 'no wizard pop-up on a first visit');
  assert.match(await p.textContent('#home'), /No presentations yet/);
  assert.match(await p.textContent('#home .hab'), /make sharing the gospel easier[\s\S]*Made by Jon Lazaro/);
  for (const h of ['About DesignSlide', 'Support DesignSlide']) assert.ok(await p.locator('#home .hab h2', { hasText: h }).count(), h);
  await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: srv.url.replace(/\/$/, '') });
  await p.evaluate(() => { delete Navigator.prototype.share; });
  await p.click('#home [data-hshare]'); await p.waitForTimeout(200);
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /jonlazaroapp\.github\.io\/DesignSlide/, 'Share copies the app link');
  for (const t of ['Credits', 'Send an idea or report a problem'])
    assert.equal(await p.getAttribute(`#home .hab a:text-is("${t}")`, 'target'), '_blank', t + ' opens in a new tab');
  assert.equal(await p.locator('#home .hab a:text-is("Source code on GitHub")').count(), 0, 'no source code link');
  // buy me a coffee: no QR on the page until asked for; it opens, saves and closes
  assert.match(await p.textContent('#home .coffee'), /only if you feel led to/);
  assert.equal(await p.locator('#home img[alt*="QR"]').count(), 0, 'the QR is not shown on the page');
  await p.click('#home [data-hcoffee]'); await p.locator('.qrbig img').waitFor({ state: 'visible', timeout: 5000 });
  await p.waitForFunction(() => { const i = document.querySelector('.qrbig img'); return i.complete && i.naturalWidth > 500; }, null, {timeout:5000}); // the QR picture loads
  const [qr] = await Promise.all([p.waitForEvent('download'), p.click('.qrbig [data-qsave]')]);
  assert.equal(qr.suggestedFilename(), 'DesignSlide coffee QR.jpg');
  await p.keyboard.press('Escape'); assert.equal(await p.locator('.qrbig').count(), 0);
  await p.keyboard.press('Escape'); assert.ok(await p.locator('#home').isVisible(), 'Escape keeps the home screen when there is no presentation');

  // closing the wizard without making anything returns home
  await p.click('#home [data-hnew="wiz"] >> nth=0'); await p.waitForSelector('#wiz [data-btr]');
  await p.click('#wiz [data-wclose]'); await p.waitForSelector('#home:not([hidden])');

  await draft(p, 'sermon', 'John 3:16-21');
  // even with one presentation, a reload starts on the dashboard
  await p.reload(); await p.waitForSelector('#home:not([hidden]) .dc[data-hopen]');
  assert.equal(new URL(p.url()).hash, '#presentations');
  await p.click('#home .dc:has(.now)'); await p.waitForSelector('#home', { state: 'hidden' });
  assert.equal(new URL(p.url()).hash, '', 'leaving the dashboard clears the link');

  // the logo is a link to the dashboard, and Back returns to the editor
  assert.equal(await p.getAttribute('header a.logo', 'href'), '#presentations');
  await p.click('header a.logo'); await p.waitForSelector('#home:not([hidden]) .dc[data-hopen]');
  assert.equal(new URL(p.url()).hash, '#presentations');
  await p.goBack(); await p.waitForSelector('#home', { state: 'hidden' });
  assert.equal((await deck(p)).name, 'John 3:16–21');

  // opening the link directly shows the dashboard too
  await p.goto(srv.url + '#presentations'); await p.waitForSelector('#home:not([hidden]) .dc[data-hopen]');
  assert.deepEqual(errs, []);
  await c.close();
});
