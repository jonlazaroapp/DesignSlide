// Find a passage by topic: built-in suggestions, picking one fills the passage and topic, and Claude can suggest more.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, OUT, serve, launch, watchErrors, wizardReady, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

test('every built-in suggestion is a real passage of at most 80 verses', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const block = html.match(/const TOPICS = `([\s\S]*?)`/)[1];
  const refs = block.split('\n').filter(l => l.includes('~')).map(l => l.split('~')[0]);
  assert.ok(refs.length > 150, `${refs.length} suggestions`);
  const kjv = JSON.parse(fs.readFileSync(path.join(ROOT, 'bible/kjv.json'), 'utf8')).books;
  const name = n => n.replace(/^III /, '3 ').replace(/^II /, '2 ').replace(/^I /, '1 ').replace('Revelation of John', 'Revelation').replace('Psalms', 'Psalm');
  for (const ref of refs) {
    const m = ref.match(/^(.+?) (\d+)(?::(\d+)-(\d+)|:(\d+))?$/); assert.ok(m, ref);
    const b = kjv.find(x => name(x[0]) === m[1]); assert.ok(b, `book of ${ref}`);
    const ch = b[1][+m[2] - 1]; assert.ok(ch, `chapter of ${ref}`);
    const v1 = +(m[3] || m[5] || 1), v2 = +(m[4] || m[5] || ch.length);
    assert.ok(v1 <= v2 && v2 <= ch.length && v2 - v1 < 80, `verses of ${ref}`);
  }
});

test('searching a topic suggests passages; picking one fills the passage and the topic', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await wizardReady(p);
  await p.click('#wiz [data-tmode="topic"]');
  assert.equal(await p.locator('#wiz [data-bref]').isVisible(), false, 'the reference box steps aside');
  assert.ok(await p.locator('#tRes [data-tq]').count() >= 6, 'popular topics to start from');
  await p.fill('#tQ', 'worried'); await p.waitForTimeout(300);
  assert.match(await p.locator('#tRes').innerText(), /Worry and anxiety[\s\S]*Philippians 4:4–9/i);
  await p.fill('#tQ', 'perdón'); await p.waitForTimeout(300);
  assert.match(await p.locator('#tRes').innerText(), /Forgiveness/i, 'Spanish words find topics too');
  await p.fill('#tQ', 'grief'); await p.waitForTimeout(300);
  await p.locator('#tRes').screenshot({ path: path.join(OUT, 'topics.png') });
  await p.click('#tRes [data-tpick="1 Thessalonians 4:13-18"]');
  assert.equal(await p.locator('#wiz [data-bref]').inputValue(), '1 Thessalonians 4:13–18');
  assert.equal(await p.locator('#wTopic').inputValue(), 'Grief and comfort');
  assert.match(await p.locator('#wiz [data-bx="prev"]').innerText(), /asleep/);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(600);
  const d = await deck(p);
  assert.ok(JSON.stringify(d).includes('1 Thessalonians 4:13'), 'the draft uses the chosen passage');
  await p.click('#mbFile').then(() => p.click('#sermon')); await wizardReady(p);
  await p.click('#wiz [data-tmode="topic"]'); await p.fill('#tQ', 'xyzzy'); await p.waitForTimeout(300);
  assert.match(await p.locator('#tRes').innerText(), /Nothing matches/);
  assert.equal(await p.locator('#tRes [data-tai]').count(), 0, 'no Claude button without Claude');
  assert.deepEqual(errs, []);
  await c.close();
});

test('the open topic index: any topic, ranked verses with their text, and words in the verses', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await wizardReady(p);
  await p.click('#wiz [data-tmode="topic"]');
  await p.fill('#tQ', 'anxiety'); await p.waitForSelector('#tRes [data-tset]');
  let t = await p.locator('#tRes').innerText();
  assert.match(t, /What the Bible says about anxiety/i);
  const first = p.locator('#tRes [data-tset]').first();
  assert.match(await first.innerText(), /^Philippians 4:6–7\n.*careful for nothing/, 'most helpful verse first, with its text');
  assert.match(t, /OpenBible\.info/, 'credits the topic data');
  await p.fill('#tQ', 'raising teenagers'); await p.waitForTimeout(300);
  assert.ok(await p.locator('#tRes [data-tset]').count() >= 4, 'everyday topics beyond the built-in list');
  await p.fill('#tQ', 'mustard seed'); await p.waitForTimeout(300);
  t = await p.locator('#tRes').innerText();
  assert.match(t, /Verses that say “mustard seed”[\s\S]*Matthew 13:31/i, 'searches the words of the verses too');
  await p.fill('#tQ', 'anxiety'); await p.waitForTimeout(300);
  await p.locator('#tRes').screenshot({ path: path.join(OUT, 'topics-openbible.png') });
  await first.click();
  assert.equal(await p.locator('#wiz [data-bref]').inputValue(), 'Philippians 4:6–7');
  assert.equal(await p.locator('#wTopic').inputValue(), 'Anxiety');
  // a Spanish translation shows its own text and names
  await p.selectOption('#wiz [data-btr]', 'RV1909'); await p.waitForTimeout(800);
  await p.click('#wiz [data-tmode="topic"]'); await p.waitForTimeout(300);
  assert.match(await p.locator('#tRes [data-tset]').first().innerText(), /^Filipenses 4:6–7/);
  await p.locator('#tRes .tp[data-tset]').nth(1).click();
  assert.match(await p.locator('#wiz [data-bref]').inputValue(), /^1 Pedro 5:7/);
  assert.deepEqual(errs, []);
  await c.close();
});

test('a single verse can be widened, Nave\'s Topical Bible on request, and Spanish titles and reasons', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await wizardReady(p);
  await p.click('#wiz [data-tmode="topic"]'); await p.fill('#tQ', 'hope'); await p.waitForSelector('#tRes .tctx');
  const ctx = p.locator('#tRes .tctx').first();
  assert.match(await ctx.innerText(), /context\s*15:10–17/);
  await ctx.click();
  assert.equal(await p.locator('#wiz [data-bref]').inputValue(), 'Romans 15:10–17', 'Romans 15:13 with the verses around it');
  await p.click('#wiz [data-tmode="topic"]'); await p.fill('#tQ', 'prayer'); await p.waitForTimeout(300);
  await p.click('#tRes [data-nvload]'); await p.waitForSelector('#tRes .nvs', { timeout: 20000 });
  const nv = await p.locator('#tRes .nvs').first().innerText();
  assert.match(nv, /^Prayer/); assert.match(nv, /Without ceasing\s*1 Thessalonians 5:17/);
  await p.locator('#tRes .nvs [data-tset]').first().click();
  assert.equal(await p.locator('#wTopic').inputValue(), 'Prayer');
  await p.selectOption('#wiz [data-btr]', 'RV1909'); await p.waitForTimeout(800);
  await p.click('#wiz [data-tmode="topic"]'); await p.fill('#tQ', 'perdón'); await p.waitForTimeout(400);
  const t = await p.locator('#tRes').innerText();
  assert.match(t, /Message passages · Perdón[\s\S]*Mateo 18:21–35\s*Perdonen como han sido perdonados/i);
  assert.deepEqual(errs, []);
  await c.close();
});

test('Claude suggests more passages from the topic alone, and bad references are dropped', async () => {
  const c = await browser.newContext();
  await c.addInitScript(() => { const s = async () => ({ text: '' });
    s.json = async pr => { window.__prompts = (window.__prompts || []).concat(pr); return { passages: [
      { ref: 'Psalm 34:15-22', why: 'The Lord is near the brokenhearted' }, { ref: 'Hezekiah 4:1', why: 'not a book' },
      { ref: 'psalm 34:15-22', why: 'duplicate' }, { ref: 'Matthew 5:1-12', why: 'Blessed are those who mourn' }] }; };
    s.limits = async () => ({}); window.claude = { use: async n => n === 'sample' ? s : null }; });
  const p = await c.newPage();
  await p.goto(srv.url); await wizardReady(p);
  await p.click('#wiz [data-tmode="topic"]'); await p.fill('#tQ', 'heartbreak');
  await p.waitForTimeout(300); await p.click('#tRes [data-tai]'); await p.waitForSelector('#tRes [data-tpick]');
  const txt = await p.locator('#tRes').innerText();
  assert.match(txt, /Suggested by Claude[\s\S]*Psalm 34:15–22[\s\S]*Matthew 5:1–12/i);
  assert.doesNotMatch(txt, /Hezekiah|duplicate/);
  const pr = (await p.evaluate(() => window.__prompts))[0];
  assert.match(pr, /heartbreak/); assert.doesNotMatch(pr, /God so loved/, 'no Bible text is sent');
  await c.close();
});
