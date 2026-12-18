// Share buttons: the share menu only opens straight after a tap (Safari on iPhone allows about a second), so the
// pictures are made before the tap, and a video that takes longer gets a "Share now" button for a second tap.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve, launch, watchErrors, wizardReady } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

// a share menu as strict as Safari's: it refuses when the last tap was more than a second ago
const STRICT_SHARE = () => {
  let tap = -1e9; window.__shared = []; window.__refused = 0;
  addEventListener('pointerdown', e => { if (e.isTrusted) tap = performance.now(); }, true);
  const active = () => performance.now() - tap < 1000;
  Object.defineProperty(navigator, 'userActivation', { configurable: true, get: () => ({ isActive: active(), hasBeenActive: tap > 0 }) });
  navigator.canShare = d => !!d?.files?.length;
  navigator.share = d => {
    if (!active()) { window.__refused++; return Promise.reject(new DOMException('Must be handling a user gesture', 'NotAllowedError')); }
    tap = -1e9;   // a share uses up the tap
    window.__shared.push({ n: d.files.length, names: d.files.map(f => f.name), types: d.files.map(f => f.type), text: d.text || '', title: d.title || '' });
    return Promise.resolve();
  };
};

async function page(c) {
  await c.addInitScript(STRICT_SHARE);
  const p = await c.newPage(); const errs = []; watchErrors(p, errs);
  return { p, errs };
}

test('social media recap: Share opens the share menu at the first tap, with every picture', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await c.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { p, errs } = await page(c);
  await p.goto(srv.url); await wizardReady(p);
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(400);
  await p.fill('#wiz [data-bref]', 'Romans 8:28-39'); await p.waitForTimeout(400);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(400);
  await p.click('#exp'); await p.click('#xCar'); await p.waitForSelector('#carm [data-cshare]');
  const n = await p.locator('#carm .carc.on').count();
  const shown = () => p.waitForFunction(() => document.querySelectorAll('#carm .carc img').length === document.querySelectorAll('#carm .carc').length, null, { timeout: 60000 });
  await shown(); await p.waitForTimeout(1500);   // a moment to look at the pictures and the caption
  await p.click('#carm [data-cshare]');
  await p.waitForFunction(() => window.__shared.length === 1, null, { timeout: 20000 });
  const s = await p.evaluate(() => window.__shared[0]);
  assert.equal(s.n, n, 'every chosen slide is shared');
  assert.ok(s.types.every(t => t === 'image/jpeg'));
  assert.equal(await p.evaluate(() => window.__refused), 0, 'the share menu was not refused');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), await p.inputValue('#carm [data-ccap]'), 'the caption is copied too');
  // leave a slide out: the pictures are made again before the next share
  await p.click('#carm [data-cpick="0"]'); await p.waitForTimeout(300); await shown(); await p.waitForTimeout(800);
  await p.click('#carm [data-cshare]');
  await p.waitForFunction(() => window.__shared.length === 2, null, { timeout: 20000 });
  assert.equal(await p.evaluate(() => window.__shared[1].n), n - 1);
  assert.deepEqual(errs, []);
  await c.close();
});

test('a verse picture shares at the tap; a Reel is made first, then Share now', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const { p, errs } = await page(c);
  await p.goto(srv.url); await p.waitForSelector('#home .votd');
  await p.click('[data-hvotd="share"]'); await p.waitForSelector('#vsm:not([hidden]) [data-vshare]');
  await p.waitForFunction(() => /\d:\d/.test(document.querySelector('#vsm [data-vref]')?.value || ''), null, { timeout: 20000 });
  await p.click('#vsm [data-vfmt="square"]'); await p.waitForTimeout(6000);
  await p.click('#vsm [data-vshare]');
  await p.waitForFunction(() => window.__shared.length === 1, null, { timeout: 20000 });
  const s = await p.evaluate(() => window.__shared[0]);
  assert.equal(s.types[0], 'image/png'); assert.match(s.names[0], /square post\.png$/); assert.match(s.text, /\d:\d/);
  // a Reel takes about ten seconds to record, too long for the tap: the button asks for a second tap
  await p.click('#vsm [data-vfmt="reel"]'); await p.waitForTimeout(500);
  await p.click('#vsm [data-vshare]');
  await p.waitForFunction(() => document.querySelector('#vsm [data-vshare]')?.textContent === 'Share now', null, { timeout: 60000 });
  assert.equal(await p.evaluate(() => window.__refused), 0, 'no share was tried after the tap had expired');
  await p.click('#vsm [data-vshare]');
  await p.waitForFunction(() => window.__shared.length === 2, null, { timeout: 10000 });
  assert.match(await p.evaluate(() => window.__shared[1].types[0]), /^video\//);
  assert.equal(await p.locator('#vsm [data-vshare]').textContent(), 'Share…', 'the button goes back to Share');
  assert.deepEqual(errs, []);
  await c.close();
});
