// The built-in sample ("Chasing northern light") is only a starting point: it must never turn into a card on the home screen.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { execSync } = require('child_process');
const { ROOT, serve, launch, watchErrors, wizardReady } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

const cards = p => p.$$eval('#home .dc[data-hopen] b', a => a.map(x => x.textContent));
async function draft(p) {
  await wizardReady(p);
  await p.click('#wiz [data-wkind="sermon"]');
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(500);
  await p.fill('#wiz [data-bref]', 'John 3:16'); await p.waitForTimeout(400);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(500);
}
async function deleteAll(p) {
  p.on('dialog', d => d.accept());
  await p.click('header a.logo'); await p.waitForSelector('#home:not([hidden]) .dc');
  for (let id; (id = await p.getAttribute('#home [data-hdel]', 'data-hdel').catch(() => null));) {
    await p.click(`#home [data-hdel="${id}"]`); await p.waitForTimeout(400);
  }
}
const homeCards = async p => { await p.reload(); await p.waitForSelector('#home:not([hidden])'); await p.waitForTimeout(800); return cards(p); };

test('deleting the last presentation does not bring the sample back as a card', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url);
  await draft(p);
  await deleteAll(p);
  assert.deepEqual(await cards(p), []);
  assert.deepEqual(await homeCards(p), [], 'still no cards after reopening the app');
  assert.deepEqual(await homeCards(p), [], 'and the time after');
  assert.deepEqual(errs, []);
  await c.close();
});

test('a sample card kept by an older version is tidied away', async () => {
  const old = execSync('git show ef74a71:index.html', { cwd: ROOT, maxBuffer: 1 << 26 }).toString();
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await c.newPage();
  // the older version: delete the last presentation, reopen, and the sample shows up as a card
  const page = u => new URL(u).pathname === '/';
  await p.route(page, r => r.fulfill({ body: old, contentType: 'text/html' }));
  await p.goto(srv.url);
  await draft(p);
  await deleteAll(p);
  assert.deepEqual(await homeCards(p), ['Chasing northern light'], 'the old bug, reproduced');
  // this version
  await p.unroute(page);
  const errs = []; watchErrors(p, errs);
  assert.deepEqual(await homeCards(p), []);
  assert.deepEqual(await homeCards(p), []);
  assert.deepEqual(errs, []);
  await c.close();
});
