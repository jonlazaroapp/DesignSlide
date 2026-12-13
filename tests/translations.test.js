// Remote translations (ESV, NIV, NLT) with mocked APIs: no real keys or network needed.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { serve, launch, watchErrors, wizardReady, deck } = require('./helpers');

const ESVK = 'abcdef0123456789abcdef0123456789abcdef01', ABSK = '0123456789abcdef0123456789abcdef';
const NIVID = '78a9f6124f344018-01', NLTID = 'd6e14a625393b4da-01';
const H = { 'access-control-allow-origin': '*' };
let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

async function mockApis(c, reqs) {
  await c.route('https://pkg.api.bible/**', r => { reqs.push('FUMS script'); r.fulfill({ contentType: 'text/javascript', headers: H,
    body: 'window.__fums=[];for(const a of (window.fumsData||[]))window.__fums.push(Array.from(a));window.fums=function(){window.__fums.push(Array.from(arguments))};' }); });
  await c.route('https://rest.api.bible/**', r => {
    const u = new URL(r.request().url()), k = r.request().headers()['api-key'];
    reqs.push(u.pathname);
    if (k !== ABSK) return r.fulfill({ status: 403, contentType: 'application/json', headers: H, body: '{"statusCode":403,"message":"Invalid API key"}' });
    if (u.pathname === '/v1/bibles') return r.fulfill({ contentType: 'application/json', headers: H, body: JSON.stringify({ data: [
      { id: 'de4e12af7f28f599-02', abbreviation: 'engKJV', name: 'King James (Authorised) Version' },
      { id: NIVID, abbreviation: 'NIV', abbreviationLocal: 'NIV', name: 'New International Version' },
      { id: NLTID, abbreviation: 'NLT', abbreviationLocal: 'NLT', name: 'New Living Translation' }] }) });
    const m = u.pathname.match(/bibles\/([^/]+)\/passages\/(.+)$/);
    const nlt = m[1] === NLTID;
    const txt = m[2].startsWith('ROM')
      ? ' [38] And I am convinced that nothing can ever separate us.\n [39] Indeed, nothing in all creation.\n [1] With Christ as my witness.\n [2] My heart is filled with sorrow.\n'
      : nlt ? ' [16] “For this is how God loved the world.\n [17] God sent his Son into the world.\n'
            : ' [16] For God so loved the world.\n [17] For God did not send his Son.\n';
    r.fulfill({ contentType: 'application/json', headers: H, body: JSON.stringify({ data: { id: m[2], bibleId: m[1], content: txt,
      copyright: nlt ? 'Holy Bible, New Living Translation, copyright © 1996, 2004, 2015 by Tyndale House Foundation. Used by permission.' : 'The Holy Bible, New International Version® NIV® Copyright © 2011 by Biblica, Inc.®' },
      meta: { fumsToken: 'TOK-' + m[2] } }) });
  });
  await c.route('https://api.esv.org/**', r => { reqs.push('ESV'); r.fulfill({ contentType: 'application/json', headers: H,
    body: JSON.stringify({ parsed: [[43003016, 43003017]], passages: [' [16] “For God so loved the world.\n [17] For God did not send his Son.'] }) }); });
}

const vh = (p, s) => p.waitForFunction(t => document.querySelector('#wiz .vh')?.textContent.includes(t), s, { timeout: 5000 });

test('NIV, NLT and ESV load with keys, show notices and report FUMS', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const reqs = [], errs = [];
  await mockApis(c, reqs);
  const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await wizardReady(p);
  const list = await p.$$eval('#wiz [data-btr] option', a => a.map(o => o.value));
  for (const v of ['ESV', 'NIV', 'NLT', 'KJV', 'PASTE']) assert.ok(list.includes(v), `translation list has ${v}`);

  // a bad key gives a clear message and does not retry in a loop
  await p.selectOption('#wiz [data-btr]', 'NIV'); await p.waitForSelector('#wiz [data-rkey]');
  await p.fill('#wiz [data-rkey]', 'badbadbadbadbadbadbad1234'); await p.click('#wiz [data-rsave]');
  await p.fill('#wiz [data-bref]', 'John 3:16-17'); await p.waitForTimeout(1500);
  assert.match(await p.$eval('#wiz .esvst', e => e.textContent), /did not accept/);
  const n = reqs.length; await p.waitForTimeout(1200);
  assert.equal(reqs.length, n, 'no request loop after a bad key');

  await p.click('#wiz [data-rforget]'); await p.fill('#wiz [data-rkey]', ABSK); await p.click('#wiz [data-rsave]');
  await vh(p, 'NIV');
  assert.match(await p.$eval('#wiz .vprev p', e => e.textContent), /God so loved/);
  await p.selectOption('#wiz [data-btr]', 'NLT'); await vh(p, 'NLT');
  assert.match(await p.$eval('#wiz .vprev p', e => e.textContent), /this is how God loved/);

  // a passage across a chapter break
  await p.fill('#wiz [data-bref]', 'Rom 8:38-9:2'); await vh(p, 'Romans');
  assert.equal(await p.$$eval('#wiz .vprev sup', a => a.map(x => x.textContent).join(',')), '38,39,1,2');

  await p.fill('#wiz [data-bref]', 'John 3:16-17'); await p.waitForTimeout(700);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(500);
  const d = await deck(p);
  assert.ok(d.slides.length > 5, 'deck has slides');
  assert.ok(d.slides.at(-1).els.some(e => e.text?.includes('Tyndale')), 'closing slide carries the NLT copyright notice');
  const fums = await p.evaluate(() => window.__fums);
  assert.ok(fums.some(f => f[0] === 'trackView'), 'FUMS trackView reported');

  // ESV still works
  await p.click('#sermon'); await p.selectOption('#wiz [data-btr]', 'ESV'); await p.waitForSelector('#wiz [data-rkey]');
  await p.fill('#wiz [data-rkey]', ESVK); await p.click('#wiz [data-rsave]'); await vh(p, 'ESV');
  assert.deepEqual(errs, []);
  await c.close();
});

test('inside Claude, keyed translations are hidden', async () => {
  const c = await browser.newContext();
  await c.addInitScript(() => { window.claude = { use: async () => null }; });
  const p = await c.newPage(); await p.goto(srv.url); await p.waitForSelector('#wiz [data-btr]', { timeout: 20000 });
  const list = await p.$$eval('#wiz [data-btr] option', a => a.map(o => o.value));
  for (const v of ['ESV', 'NIV', 'NLT']) assert.ok(!list.includes(v), `${v} hidden inside Claude`);
  await c.close();
});

test('a reference typed while a translation loads is kept', async () => {
  const c = await browser.newContext(); const errs = [];
  await c.route('**/bible/kjv*.json', async r => { await new Promise(z => setTimeout(z, 2500)); r.continue(); });
  await c.route('https://rest.api.bible/**', r => r.fulfill({ status: 403, body: '{}', headers: H }));
  const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await p.waitForSelector('#wiz [data-btr]', { timeout: 20000 });
  await p.selectOption('#wiz [data-btr]', 'NIV'); await p.fill('#wiz [data-bref]', 'John 3:16');
  await p.waitForSelector('#wiz [data-bto]', { timeout: 10000 });
  assert.equal(await p.$eval('#wiz [data-bto]', e => e.value), '3:16');
  assert.equal(await p.$eval('#wiz [data-bfrom]', e => e.value), '16');
  await p.fill('#wiz [data-rkey]', ABSK); await p.click('#wiz [data-rsave]'); await p.waitForTimeout(1200);
  assert.equal(await p.$eval('#wiz [data-bx="prev"]', e => getComputedStyle(e).display), 'none', 'empty preview box stays hidden');
  assert.deepEqual(errs, []);
  await c.close();
});
