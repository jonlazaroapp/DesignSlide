// Slides from the user's own text: pasted notes, a Word document, and an AI answer pasted back.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');
const JSZip = require('jszip');
const { OUT, serve, launch, watchErrors, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

const texts = s => s.els.map(e => e.text || '').join(' | ');
const find = (d, re) => d.slides.findIndex(s => re.test(texts(s)));

async function openText(p) {
  await p.goto(srv.url);
  await p.waitForSelector('#home:not([hidden]) .hmh', { timeout: 20000 });
  await p.click('#home [data-hcreate]'); await p.click('#home .hmm [data-hnew="text"]');
  await p.waitForSelector('#wiz:not([hidden]) #txIn', { timeout: 20000 });
}
async function create(p) {
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden', timeout: 20000 }); await p.waitForTimeout(500);
  return deck(p);
}

const NOTES = `# The Good Shepherd
A message on Psalm 23

## He provides
The Lord is my shepherd, so I lack nothing. He knows what we need before we ask. He leads us to rest when we are tired.

Psalm 23:1-3

## He protects
- He walks with us through the dark valley
- His rod and staff comfort us
- We do not have to be afraid

## He welcomes us home
Goodness and mercy follow us all our days, as Jesus says in John 10:11. We will dwell in the house of the Lord forever.

> I am the good shepherd. The good shepherd lays down his life for the sheep.

## Respond`;

test('pasted notes become a title, parts, bullet lists, verse slides and a quote', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await openText(p);
  assert.equal(await p.locator('#wiz [data-broot]').isHidden(), true, 'the passage picker is hidden');
  await p.fill('#txIn', NOTES);
  await p.waitForFunction(() => /slides/.test(document.querySelector('#txPrev')?.textContent || ''));
  await p.waitForFunction(() => /John 10:11/.test(document.querySelector('#txPrev').textContent), null, { timeout: 15000 });
  await p.locator('#wiz .wz').screenshot({ path: path.join(OUT, 'fromtext-dialog.png') });
  const d = await create(p);
  assert.equal(d.name, 'The Good Shepherd');
  assert.match(texts(d.slides[0]), /The Good Shepherd/);
  assert.match(texts(d.slides[0]), /A message on Psalm 23/, 'subtitle kept');
  const prov = find(d, /He provides/), prot = find(d, /He protects/), home = find(d, /He welcomes us home/);
  assert.ok(prov > 0 && prot > prov && home > prot, 'parts in the order of the text');
  assert.match(texts(d.slides[prov]), /The Lord is my shepherd/, 'main line on the slide');
  assert.match(d.slides[prov].notes, /He leads us to rest/, 'full text in the notes');
  const v = find(d, /Psalm 23:1/);
  assert.ok(v > prov && v < prot, 'verse slide follows its part');
  assert.match(texts(d.slides[v]), /shepherd/i, 'verse text from the translation');
  assert.ok(d.slides[prot].els.some(e => e.list && /dark valley/.test(e.text)), 'list becomes bullets');
  assert.ok(find(d, /John 10:11 · /) > home, 'reference inside a sentence gets a verse slide');
  assert.ok(find(d, /“/) > home, 'quote slide');
  assert.match(texts(d.slides.at(-1)), /Respond/, 'a heading with nothing under it is a part slide');
  for (const i of [0, prov, prot, v]) {
    await p.click(`#fthumbs [data-i="${i}"]`); await p.waitForTimeout(250);
    await p.locator('#cv').screenshot({ path: path.join(OUT, `fromtext-${i}.png`) });
  }
  assert.deepEqual(errs, []);
  await c.close();
});

test('all of the text, and no verse slides when unticked', async () => {
  const c = await browser.newContext(); const p = await c.newPage();
  await openText(p);
  await p.fill('#txIn', NOTES);
  await p.click('#wiz [data-wdense="all"]');
  await p.locator('#wiz [data-wrefs]').uncheck();
  await p.fill('#wTopic', 'Shepherd Sunday');
  const d = await create(p);
  assert.equal(d.name, 'Shepherd Sunday');
  assert.equal(find(d, /Psalm 23:1/), -1);
  assert.ok(find(d, /He leads us to rest when we are tired/) > 0, 'every sentence is on a slide');
  await c.close();
});

test('a Word document keeps its headings and lists', async () => {
  const zip = new JSZip();
  const P = (t, sty, num) => `<w:p><w:pPr>${sty ? `<w:pStyle w:val="${sty}"/>` : ''}${num ? '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>' : ''}</w:pPr><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
    ${P('Faith That Works', 'Title')}${P('Hearing and doing', 'Heading1')}${P('Faith shows itself in what we do. James calls us to be doers of the word.')}
    ${P('Serve a neighbour', '', 1)}${P('Pray for one person daily', '', 1)}${P('Give quietly', '', 1)}</w:body></w:document>`);
  const file = path.join(OUT, 'notes.docx');
  fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  const c = await browser.newContext(); const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await openText(p);
  await p.setInputFiles('#txFileIn', file);
  await p.waitForFunction(() => /Faith That Works/.test(document.querySelector('#txIn').value));
  assert.match(await p.inputValue('#txIn'), /^# Faith That Works/);
  assert.match(await p.locator('#txFile').textContent(), /notes\.docx/);
  const d = await create(p);
  assert.equal(d.name, 'Faith That Works');
  const i = find(d, /Serve a neighbour/);
  assert.ok(i > 0 && d.slides[i].els.some(e => e.list), 'Word list becomes bullets');
  assert.ok(find(d, /Hearing and doing/) > 0);
  assert.deepEqual(errs, []);
  await c.close();
});

test('a PDF gets a clear way forward', async () => {
  const file = path.join(OUT, 'notes.pdf'); fs.writeFileSync(file, '%PDF-1.4\n%%EOF');
  const c = await browser.newContext(); const p = await c.newPage();
  await openText(p);
  await p.setInputFiles('#txFileIn', file);
  await p.waitForFunction(() => /PDF/.test(document.querySelector('#toast').textContent));
  assert.equal(await p.inputValue('#txIn'), '');
  await c.close();
});

test('any AI by copy and paste: the answer becomes the slides', async () => {
  const c = await browser.newContext(); const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await openText(p);
  await p.fill('#txIn', NOTES);
  await p.click('#wiz [data-wwriter="paste"]');
  await p.click('[data-wgo]');
  await p.waitForSelector('.wpaste');
  assert.match(await p.inputValue('.wpaste [data-pp]'), /He walks with us through the dark valley/, 'the instructions carry the text');
  await p.fill('.wpaste [data-pa]', 'Here you go:\n```json\n' + JSON.stringify({ title: 'The Shepherd Who Stays', subtitle: 'Psalm 23', mood: 'path', slides: [
    { type: 'section', heading: 'He provides' },
    { type: 'points', heading: 'What he gives', points: ['Rest', 'Direction', 'Enough'], notes: 'He knows what we need.' },
    { type: 'verse', ref: 'Psalm 23:4' },
    { type: 'text', heading: 'Home', text: 'Goodness and mercy follow us.' },
    { type: 'nonsense' }] }) + '\n```');
  await p.click('.wpaste [data-pbuild]');
  await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(400);
  const d = await deck(p);
  assert.equal(d.name, 'The Shepherd Who Stays');
  assert.ok(find(d, /What he gives/) > 0);
  assert.match(texts(d.slides[find(d, /Psalm 23:4/)]), /valley/i, 'verse text filled in by the app');
  assert.deepEqual(errs, []);
  await c.close();
});
