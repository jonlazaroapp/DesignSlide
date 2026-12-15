// Message series, other AI writers (ChatGPT with a key, any AI by copy and paste), social media pictures and the handout.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { OUT, serve, launch, watchErrors, wizardReady, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

const AI = { title: 'Love That Gives', subtitle: 'What God gave', bigIdea: 'God gave his Son so we could live', bigIdeaStress: 'gave his Son', keyVerse: 16, keyVerseStress: 'so loved',
  points: [{ heading: 'God loves the whole world', stress: 'whole world', verses: '16', text: 'No one is outside his love.' }],
  questions: ['What surprises you?'], prayer: 'Father, thank you for loving the whole world and giving your Son. Amen.', closing: 'Go in his love' };
const words = d => d.slides.map(s => s.els.map(e => e.text || '').join(' | '));
async function go(p, ref = 'John 3:16-21') {
  await p.fill('#wiz [data-bref]', ref); await p.waitForTimeout(300);
}
async function create(p) { await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(500); return deck(p); }

test('a series keeps its look and puts its name on the title slide', async () => {
  const c = await browser.newContext(); const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await wizardReady(p); await go(p);
  await p.click('#wiz [data-wkind="study"]'); await p.click('#wiz [data-wtheme="olive"]');
  await p.click('#wiz [data-wsernew]'); await p.fill('#wiz [data-wsername]', 'Faith That Works'); await p.press('#wiz [data-wsername]', 'Enter');
  let d = await create(p);
  assert.match(words(d)[0], /Faith That Works · Bible study/);
  assert.equal(d.slides[0].bg.theme, 'olive');
  // next week: a fresh page picks the saved series
  await p.reload(); await p.click('#mbFile').then(() => p.click('#sermon')).catch(() => {}); await wizardReady(p); await go(p, 'James 2:14-26');
  await p.click('#wiz [data-wkind="sermon"]'); await p.click('#wiz [data-wtheme="dawn"]');
  await p.click('#wiz .sers [data-wser]:not([data-wser=""])');
  assert.equal(await p.locator('#wiz [data-wkind="study"].on').count(), 1, 'the series brings back its kind');
  assert.equal(await p.locator('#wiz [data-wtheme="olive"].on').count(), 1, 'and its colours');
  d = await create(p);
  assert.match(words(d)[0], /Faith That Works · Bible study/); assert.equal(d.slides[0].bg.theme, 'olive');
  assert.deepEqual(errs, []);
  await c.close();
});

test('ChatGPT with the user\'s own key writes the draft; the key stays in the browser', async () => {
  const c = await browser.newContext(); const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  let req = null;
  await c.route('https://api.openai.com/**', r => { req = { url: r.request().url(), auth: r.request().headers().authorization, body: JSON.parse(r.request().postData()) };
    r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ message: { content: JSON.stringify(AI) } }] }) }); });
  await p.goto(srv.url); await wizardReady(p); await go(p);
  await p.click('#wiz [data-wwriter="openai"]');
  await p.fill('#wiz [data-woaikey]', 'not a key'); await p.click('#wiz [data-woaisave]');
  assert.equal(await p.locator('#wiz [data-woaikey]').count(), 1, 'a bad key is not saved');
  await p.fill('#wiz [data-woaikey]', 'sk-test_abcdefghijklmnopqrstuvwxyz'); await p.click('#wiz [data-woaisave]');
  const d = await create(p);
  assert.match(words(d)[0], /Love That Gives/);
  assert.equal(req.auth, 'Bearer sk-test_abcdefghijklmnopqrstuvwxyz');
  assert.match(req.body.messages[1].content, /God so loved the world/);
  assert.equal(await p.evaluate(() => localStorage.getItem('designslide.openaikey')), 'sk-test_abcdefghijklmnopqrstuvwxyz');
  assert.deepEqual(errs, []);
  await c.close();
});

test('any AI by copy and paste: the instructions out, the answer back in', async () => {
  const c = await browser.newContext(); const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await wizardReady(p); await go(p);
  await p.click('#wiz [data-wwriter="paste"]'); await p.click('[data-wgo]'); await p.waitForSelector('.wpaste');
  assert.match(await p.locator('.wpaste [data-pp]').inputValue(), /God so loved[\s\S]*Reply with only one JSON object/);
  await p.fill('.wpaste [data-pa]', 'nothing useful'); await p.click('.wpaste [data-pbuild]');
  assert.match(await p.locator('.wpaste [data-perr]').innerText(), /doesn't look like/);
  await p.fill('.wpaste [data-pa]', 'Here it is:\n```json\n' + JSON.stringify(AI) + '\n```');
  await p.click('.wpaste [data-pbuild]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(500);
  assert.match(words(await deck(p))[0], /Love That Gives/);
  assert.deepEqual(errs, []);
  await c.close();
});

test('ESV, NIV and NLT text is never offered to an AI', async () => {
  const c = await browser.newContext(); const p = await c.newPage();
  await c.addInitScript(() => localStorage.setItem('designslide.esvkey', 'abcdefghijklmnopqrstuvwxyz1234'));
  await c.route('https://api.esv.org/**', r => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ canonical: 'John 3:16', passages: ['[16] For God so loved the world… (ESV)'] }) }));
  await p.goto(srv.url); await wizardReady(p);
  await p.selectOption('#wiz [data-btr]', 'ESV'); await p.waitForTimeout(800); await go(p, 'John 3:16');
  await p.waitForTimeout(800);
  await p.click('#wiz [data-wwriter="paste"]');
  assert.match(await p.locator('#wOpts').innerText(), /publisher doesn't allow its text to be sent to an AI/);
  await p.click('[data-wgo]'); await p.waitForTimeout(800);
  assert.equal(await p.locator('.wpaste').count(), 0, 'no copy-and-paste instructions with ESV text');
  await c.close();
});

test('a slide as a picture for social media, and a handout with fill-in blanks', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await c.addInitScript(a => { const s = async () => ({ text: '' }); s.json = async () => a; s.limits = async () => ({});
    const dl = { save: async ({ filename, data }) => { window.__dl = { filename, size: data.size, type: data.type }; } };
    window.claude = { use: async n => n === 'sample' ? s : n === 'downloads' ? dl : null }; }, AI);
  await p.goto(srv.url); await wizardReady(p); await go(p);
  const d = await create(p);
  const ki = d.slides.findIndex(s => s.els.some(e => /Key verse/i.test(e.text || '')));
  await p.click(`#fthumbs [data-i="${ki}"]`); await p.waitForTimeout(300);
  await p.click('#exp'); await p.click('#xGfx'); await p.waitForTimeout(800);
  for (const [f, w, h] of [['sq', 1080, 1080], ['pt', 1080, 1350], ['st', 1080, 1920], ['wd', 1920, 1080]]) {
    await p.click(`#gfxm [data-gfmt="${f}"]`); await p.waitForTimeout(500);
    assert.deepEqual(await p.evaluate(() => [gfxc.width, gfxc.height]), [w, h]);
  }
  await p.click('#gfxm [data-gfmt="sq"]'); await p.waitForTimeout(500);
  const url = await p.evaluate(() => gfxc.toDataURL('image/png'));
  fs.writeFileSync(path.join(OUT, 'social-square.png'), Buffer.from(url.split(',')[1], 'base64'));
  await p.click('#gfxm [data-gsave]'); await p.waitForFunction(() => window.__dl, null, { timeout: 15000 });
  const g = await p.evaluate(() => window.__dl);
  assert.match(g.filename, /^Love That Gives-slide\d+-square-post\.png$/); assert.equal(g.type, 'image/png'); assert.ok(g.size > 50000);
  await p.click('#gfxm [data-gclose]');
  await p.click('#exp'); await p.click('#xHand'); await p.waitForTimeout(300);
  let t = await p.locator('#hom .hopv').innerText();
  assert.match(t, /^Love That Gives/);
  assert.match(t, /1\. God loves the 2/, 'the emphasised words become numbered blanks');
  assert.match(t, /Answers: 1\. so loved · 2\. whole world/);
  assert.doesNotMatch(t, /that he gave his only begotten Son, that whosoever[\s\S]*whosoever/, 'Bible text is left out unless asked for');
  await p.locator('#hom .mdw').screenshot({ path: path.join(OUT, 'handout.png') });
  await p.click('#hom [data-ho="blanks"]');
  t = await p.locator('#hom .hopv').innerText();
  assert.match(t, /God loves the whole world/); assert.doesNotMatch(t, /Answers/);
  await p.click('#hom [data-hsave]'); await p.waitForTimeout(400);
  assert.match((await p.evaluate(() => window.__dl)).filename, /-handout\.html$/);
  assert.deepEqual(errs, []);
  await c.close();
});
