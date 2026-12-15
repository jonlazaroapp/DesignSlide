// The "Study questions" section: Observe, Understand, Apply, one question per slide before the prayer.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { OUT, serve, launch, watchErrors, wizardReady, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

const texts = s => s.els.map(e => e.text || '').join(' | ');
const idx = (d, re) => d.slides.findIndex(s => re.test(texts(s)));

async function build(p, { kind, tr = 'KJV', ref = 'John 3:16-21', tick, again }) {
  if (again) await p.click('#mbFile').then(() => p.click('#sermon')); else await p.goto(srv.url);
  await wizardReady(p);
  await p.click(`#wiz [data-wkind="${kind}"]`);
  await p.selectOption('#wiz [data-btr]', tr); await p.waitForTimeout(600);
  await p.fill('#wiz [data-bref]', ref); await p.waitForTimeout(400);
  const box = p.locator('#wiz [data-wsq]');
  const checked = await box.isChecked();
  if (tick !== undefined && tick !== checked) await box.click();
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(600);
  return { checked, d: await deck(p) };
}

test('Bible study adds the section by default, before the prayer', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  const { checked, d } = await build(p, { kind: 'study' });
  assert.equal(idx(d, /Live it out/), -1, 'no Live it out slide');
  assert.equal(checked, true, 'ticked by default for Bible study');
  const intro = idx(d, /Study questions/), pray = idx(d, /Let's pray/);
  assert.ok(intro > 0 && pray > intro, 'section comes before the prayer');
  assert.equal(idx(d, /Let's discuss/), -1, 'the old single questions slide is left out');
  const qs = d.slides.slice(intro + 1, pray);
  assert.equal(qs.length, 3, 'at most three question slides');
  assert.deepEqual(qs.map(s => s.els[0].text.split(' · ')[0]), ['Observe', 'Understand', 'Apply']);
  assert.ok(qs.every(s => s.notes.length > 20), 'each question has a leader hint in the notes');
  for (const [k, i] of [intro, intro + 1, intro + 3].entries()) {
    await p.click(`#fthumbs [data-i="${i}"]`); await p.waitForTimeout(250);
    await p.locator('#cv').screenshot({ path: path.join(OUT, `study-${k}.png`) });
  }
  assert.deepEqual(errs, []);
  await c.close();
});

test('Message leaves it off unless ticked', async () => {
  const c = await browser.newContext(); const p = await c.newPage();
  let r = await build(p, { kind: 'sermon' });
  assert.equal(r.checked, false);
  assert.equal(idx(r.d, /Study questions/), -1);
  assert.ok(idx(r.d, /Reflect/) > 0, 'Message keeps its Reflect slide');
  r = await build(p, { kind: 'sermon', tick: true, again: true });
  assert.ok(idx(r.d, /Study questions/) > 0, 'ticking it adds the section to a Message');
  assert.equal(idx(r.d, /Reflect/), -1);
  await c.close();
});

test('Spanish passages get Spanish labels', async () => {
  const c = await browser.newContext(); const p = await c.newPage();
  const { d } = await build(p, { kind: 'study', tr: 'RV1909', ref: 'Juan 3:16-21' });
  assert.ok(idx(d, /Preguntas de estudio/) > 0);
  assert.ok(idx(d, /Observa · 1 \/ 3/) > 0);
  await c.close();
});

test('Claude writes the questions, tied to verses', async () => {
  const AI = { title: 'Love That Gives', points: [{ heading: 'God loves the world', verses: '16', text: 'x' }], prayer: 'Amen.', closing: 'Go',
    studyQuestions: [
      { type: 'apply', q: 'Who will you tell about this love?', verses: '16', hint: 'Ask for names.' },
      { type: 'observe', q: 'What did God give, according to verse 16?', verses: '16', hint: 'Point to the verse.' },
      { type: 'understand', q: 'Why does light expose deeds?', verses: '19-21', hint: 'Talk about hiding.' },
      { type: 'observe', q: 'A second observe question is left out', verses: '17' },
      { type: 'nonsense', q: 'Dropped', verses: '1' }] };
  const c = await browser.newContext();
  await c.addInitScript(a => { const s = async () => ({ text: '' }); s.json = async pr => { window.__prompt = pr; return a; }; s.limits = async () => ({});
    window.claude = { use: async n => n === 'sample' ? s : null }; }, AI);
  const p = await c.newPage();
  const { d } = await build(p, { kind: 'study' });
  assert.match(await p.evaluate(() => window.__prompt), /studyQuestions/);
  const intro = idx(d, /Study questions/);
  const qs = d.slides.slice(intro + 1, idx(d, /Let's pray/));
  assert.deepEqual(qs.map(s => s.els[2].text), ['What did God give, according to verse 16?', 'Why does light expose deeds?', 'Who will you tell about this love?']);
  assert.equal(qs[1].els[3].text, 'John 3:19–21');
  assert.equal(qs[0].notes, 'Point to the verse.');
  await c.close();
});
