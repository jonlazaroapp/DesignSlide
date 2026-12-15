// Using the app with a keyboard and a screen reader: names, headings and keyboard picking on the slide.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve, launch, watchErrors } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

test('the slide can be worked with the keyboard, and buttons have names that match what they show', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); const errs = []; watchErrors(p, errs);
  await p.goto(srv.url); await p.click('#home [data-hcreate]').then(() => p.click('#home .hmm [data-hnew="blank"]')); await p.waitForSelector('#home', { state: 'hidden' });
  assert.equal(await p.locator('h1').count(), 1, 'one main heading');
  await p.click('#bar [data-tab="text"]'); await p.click('#drawer button >> nth=0');
  await p.click('#bar [data-tab="el"]'); await p.click('#drawer [data-shape] >> nth=0');
  const n = await p.evaluate(() => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els.length);
  assert.ok(n >= 2, 'the blank slide has a few things on it');
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.focus('#cv'); await p.keyboard.press('Tab');
  assert.match(await p.textContent('#cvsay'), /\(1\/\d+\)/, 'the first thing is picked and announced');
  const x0 = await p.evaluate(() => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els[0].x);
  await p.keyboard.press('Shift+ArrowRight');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els[0].x), x0 + 10, 'arrow keys move it');
  await p.focus('#cv');
  for (let i = 1; i < n; i++) await p.keyboard.press('Tab');
  assert.match(await p.textContent('#cvsay'), new RegExp(`\\(${n}/${n}\\)`));
  await p.keyboard.press('Tab');
  assert.notEqual(await p.evaluate(() => document.activeElement.id), 'cv', 'Tab after the last thing leaves the slide, so nobody is trapped');
  // names
  assert.equal(await p.locator('#fthumbs [data-i="0"]').getAttribute('aria-label'), null);
  assert.match(await p.locator('#fthumbs [data-i="0"]').innerText(), /1/);
  assert.equal(await p.evaluate(() => document.querySelector('#fthumbs [data-i="0"] .tv').getAttribute('aria-hidden')), 'true');
  // the home cards open from the keyboard, and their small buttons are not inside another button
  await p.click('header a.logo'); await p.waitForSelector('#home:not([hidden]) .dc');
  assert.equal(await p.locator('#home .dc[role="button"]').count(), 0);
  await p.focus('#home .dc .dco'); await p.keyboard.press('Enter'); await p.waitForSelector('#home', { state: 'hidden' });
  assert.deepEqual(errs, []); await c.close();
});
