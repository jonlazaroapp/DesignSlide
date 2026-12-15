// Emphasis marks: AI-suggested marks, adding and removing marks by hand, exports, and the looping circle/box.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { OUT, serve, launch, localPptx, watchErrors, wizardReady, deck } = require('./helpers');

// A fake Claude answer, so the test does not need a real model.
const AI = { title: 'Love That Gives', subtitle: 'Why God sent his Son', bigIdea: 'God loved the world so much that he gave his Son so we could live.', bigIdeaStress: 'gave his Son', keyVerse: 16, keyVerseStress: 'everlasting life',
  context: ['Jesus talks with Nicodemus', 'He wants to understand new birth'],
  points: [{ heading: 'God loves the whole world', stress: 'whole world', verses: '16', text: 'No one is outside the reach of his love.', notes: 'n', mood: 'light' },
    { heading: 'Jesus came to save', stress: 'save', verses: '17-18', text: 'He came to rescue, not to condemn.', notes: 'n', mood: 'cross' },
    { heading: 'Step into the light', stress: 'not in heading', verses: '19-21', text: 'Truth draws us out of hiding.', notes: 'n', mood: 'path' }],
  questions: ['What surprises you?', 'Where do you hide?'],
  prayer: 'Lord, thank you. Amen.', closing: 'Walk in the light', mood: 'cross' };

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

test('marks from Claude, manual marks, and exports', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await localPptx(ctx);
  await ctx.addInitScript(a => {
    window.__saved = [];
    const s = async () => ({ text: '' });
    s.json = async p => { window.__prompt = p; await new Promise(r => setTimeout(r, 200)); return a; };
    s.limits = async () => ({});
    window.claude = { use: async n => n === 'downloads' ? { save: async ({ filename, data }) => {
      const d = typeof data === 'string' ? data : Array.from(new Uint8Array(await data.arrayBuffer()));
      window.__saved.push({ filename, data: d }); return { status: 'saved' }; } } : n === 'sample' ? s : null };
  }, AI);
  const errs = []; const p = await ctx.newPage(); watchErrors(p, errs, /^$/);
  await p.goto(srv.url); await wizardReady(p);
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(600);
  await p.fill('#wiz [data-bref]', 'John 3:16-21'); await p.waitForTimeout(300);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(600);

  assert.match(await p.evaluate(() => window.__prompt), /bigIdeaStress/, 'prompt asks Claude for stressed words');
  const d = await deck(p);
  const marks = d.slides.flatMap(s => s.els.flatMap(e => e.marks || []));
  assert.ok(marks.some(m => m.t === 'gave his Son' && m.k === 'under'), 'big idea underlined');
  assert.ok(marks.some(m => m.k === 'hl'), 'key verse highlighted');
  assert.ok(marks.some(m => m.t === 'whole world' && m.k === 'circle'), 'point heading circled');
  assert.ok(!marks.some(m => m.t === 'not in heading'), 'a stress that is not in the text is dropped');

  // select a word in the title, then add marks from the Emphasis popover
  await p.click('#fthumbs [data-i="0"]'); await p.waitForTimeout(200);
  const tid = d.slides[0].els.find(e => e.text === 'Love That Gives').id;
  await p.locator(`#cv .el[data-id="${tid}"]`).dblclick(); await p.waitForTimeout(200);
  await p.evaluate(id => { const t = document.querySelector(`#cv .el[data-id="${id}"] .tx`).firstChild; const r = document.createRange(); r.setStart(t, 0); r.setEnd(t, 4); const g = getSelection(); g.removeAllRanges(); g.addRange(r); }, tid);
  await p.waitForTimeout(100);
  await p.click('#ctx [data-act="emph"]'); await p.waitForSelector('#pop:not([hidden]) [data-mkt]');
  assert.equal(await p.$eval('#pop [data-mkt]', e => e.value), 'Love', 'selected word fills the box');
  await p.click('#pop [data-mk="circle"]'); await p.waitForTimeout(200);
  await p.fill('#pop [data-mkt]', 'Gives'); await p.click('#pop [data-mkc="#f2b33d"]'); await p.click('#pop [data-mk="under"]'); await p.waitForTimeout(200);
  await p.fill('#pop [data-mkt]', 'nothing here'); await p.click('#pop [data-mk="hl"]'); await p.waitForTimeout(200);
  assert.match(await p.$eval('#toast', e => e.textContent), /\S/, 'a word that is not in the text shows a message');
  const tm = (await deck(p)).slides[0].els.find(e => e.id === tid).marks;
  assert.deepEqual(tm.map(m => [m.t, m.k]), [['Love', 'circle'], ['Gives', 'under']]);
  await p.click('#pop [data-mkdel="1"]'); await p.waitForTimeout(200);
  assert.equal((await p.$$('#pop .mkl span')).length, 1, 'remove works');
  await p.keyboard.press('Escape'); await p.mouse.click(5, 450);

  // PowerPoint and HTML exports
  await p.click('#exp'); await p.click('#xPptx'); await p.waitForFunction(() => window.__saved.length > 0, null, { timeout: 120000 });
  await p.click('#exp'); await p.click('#xHtml'); await p.waitForFunction(() => window.__saved.length > 1, null, { timeout: 30000 });
  const sv = await p.evaluate(() => window.__saved.map(x => ({ f: x.filename, d: x.data })));
  assert.deepEqual(sv.map(x => path.extname(x.f)), ['.pptx', '.html']);
  fs.writeFileSync(path.join(OUT, 'emphasis.pptx'), Buffer.from(sv[0].d));
  const htmlFile = path.join(OUT, 'emphasis.html'); fs.writeFileSync(htmlFile, sv[1].d);

  // in the exported player, circles keep redrawing in a loop
  const pl = await ctx.newPage(); watchErrors(pl, errs, /^$/);
  await pl.goto('file://' + htmlFile); await pl.waitForTimeout(600);
  assert.ok(await pl.evaluate(() => document.querySelectorAll('.mk').length) > 0, 'player shows marks');
  let a = null;
  for (let i = 0; i < 14 && !a; i++) {
    a = await pl.evaluate(() => { const el = [...document.querySelectorAll('.K-circle .mkd path')].find(x => x.getAnimations().length); if (!el) return null; const t = el.getAnimations()[0]; return { name: t.animationName, iter: t.effect.getTiming().iterations }; });
    if (!a) { await pl.keyboard.press('ArrowRight'); await pl.waitForTimeout(400); }
  }
  assert.deepEqual(a, { name: 'mkL', iter: Infinity }, 'circle mark loops');
  const seen = new Set();
  for (let k = 0; k < 48 && seen.size < 3; k++) {   // sample until each phase is seen (up to about 12 s)
    await pl.waitForTimeout(250);
    const o = await pl.evaluate(() => parseFloat(getComputedStyle([...document.querySelectorAll('.K-circle .mkd path')].find(x => x.getAnimations().length)).strokeDashoffset));
    const ph = o > 0.5 ? 'drawing' : o < -0.5 ? 'wiping' : Math.abs(o) < 0.01 ? 'held' : null; if (ph) seen.add(ph);
  }
  for (const s of ['drawing', 'held', 'wiping']) assert.ok(seen.has(s), `loop passes through ${s}`);
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('all eight mark styles render and export to PowerPoint', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await localPptx(ctx);
  const errs = []; const p = await ctx.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await wizardReady(p);
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(500);
  await p.fill('#wiz [data-bref]', 'Romans 5:1-5'); await p.waitForTimeout(300);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(500);
  const auto = (await deck(p)).slides.flatMap(s => s.els.flatMap(e => e.marks || []));
  assert.ok(auto.length > 0, 'a draft without Claude still marks a key word');

  const ks = ['hl', 'circle', 'under', 'dash', 'box', 'strike', 'cross', 'color'];
  await p.evaluate(ks => {
    const d = JSON.parse(localStorage.getItem('designslide.v2'));
    d.slides[0].els = [{ type: 'text', id: 'aa1', text: 'Faith hope love grace\npeace joy truth light', font: 'Lora', size: 96, lh: 1.5, color: 'ink', align: 'center', x: 100, y: 250, w: 1400, anim: 'rise',
      marks: ks.map((k, i) => ({ t: ['Faith', 'hope', 'love', 'grace', 'peace', 'joy', 'truth', 'light'][i], k, c: 'ac' })) }];
    localStorage.setItem('designslide.v2', JSON.stringify(d));
  }, ks);
  await p.reload(); await p.waitForSelector('#home:not([hidden]) .hmh'); await p.keyboard.press('Escape');
  await p.click('#fthumbs [data-i="0"]'); await p.waitForTimeout(300);
  for (const k of ks) assert.equal(await p.locator(`#cv .K-${k}`).count(), 1, `${k} renders`);
  await p.locator('#cv').screenshot({ path: path.join(OUT, 'emphasis-styles.png') });
  await p.click('#exp');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('#xPptx')]);
  await dl.saveAs(path.join(OUT, 'emphasis-styles.pptx'));
  assert.ok(fs.statSync(path.join(OUT, 'emphasis-styles.pptx')).size > 10000);
  assert.deepEqual(errs, []);
  await ctx.close();
});
