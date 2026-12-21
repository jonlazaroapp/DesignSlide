// Brand kit: the church's name, logo, colours and fonts, kept in this browser and put on presentations and templates.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { OUT, serve, launch, watchErrors, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

// a small two-colour logo, drawn in the page
const logoPng = p => p.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 100; const g = c.getContext('2d');
  g.fillStyle = '#0b3d91'; g.fillRect(0, 0, 200, 100); g.fillStyle = '#f4a300'; g.beginPath(); g.arc(250, 50, 45, 0, 7); g.fill(); return c.toDataURL('image/png').split(',')[1]; });

test('set up a brand kit and use it on a template, a presentation and a verse picture', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await p.waitForSelector('#home:not([hidden]) [data-hbrand]');
  assert.match(await p.textContent('#hmIn .bkh0'), /Set up brand kit/);

  // the kit: name, logo (its colours come with it), fonts, logo corner
  await p.click('#hmIn [data-hbrand]'); await p.waitForSelector('#bkm:not([hidden])');
  await p.fill('#bkm [data-bkname]', 'Grace Fellowship');
  const fc = p.waitForEvent('filechooser'); await p.click('#bkm [data-bkup="logo"]'); await (await fc).setFiles( { name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(await logoPng(p), 'base64') });
  await p.waitForSelector('#bkm .bklp img');
  const cols = await p.$$eval('#bkm [data-bkcol]', a => a.map(x => x.value));
  assert.ok(cols.includes('#f0a800') || cols.some(h => parseInt(h.slice(1, 3), 16) > 200 && parseInt(h.slice(5, 7), 16) < 60), `orange from the logo: ${cols}`);
  assert.ok(cols.some(h => parseInt(h.slice(5, 7), 16) > 120 && parseInt(h.slice(1, 3), 16) < 40), `blue from the logo: ${cols}`);
  await p.selectOption('#bkm [data-bkfont="h"]', 'Montserrat'); await p.selectOption('#bkm [data-bkfont="b"]', 'Lora');
  await p.click('#bkm [data-bkpos="tr"]'); await p.waitForTimeout(300);
  assert.equal(await p.locator('#bkm .bkpvs .tv').count(), 2);
  await p.screenshot({ path: path.join(OUT, 'brand-kit.png') });
  await p.keyboard.press('Escape'); assert.equal(await p.isHidden('#bkm'), true);
  await p.waitForSelector('#hmIn .bkh0.on'); assert.match(await p.textContent('#hmIn .bkh0'), /Grace Fellowship/);

  // kept after a reload
  await p.reload(); await p.waitForSelector('#hmIn .bkh0.on');
  const kit = await p.evaluate(() => JSON.parse(localStorage.getItem('designslide.brand')));
  assert.equal(kit.name, 'Grace Fellowship'); assert.equal(kit.h, 'Montserrat'); assert.equal(kit.pos, 'tr'); assert.ok(kit.logo.startsWith('data:image/'));

  // a template with the brand: its colours, fonts, name and logo
  await p.click('#hmIn [data-htpl="sunday"]'); await p.waitForSelector('#tplm [data-tgbrand]');
  assert.equal(await p.isChecked('#tplm [data-tgbrand]'), true);
  await p.screenshot({ path: path.join(OUT, 'brand-template.png') });
  await p.click('#tplm [data-tguse="sunday"]'); await p.waitForSelector('#home', { state: 'hidden' }); await p.waitForTimeout(500);
  let d = await deck(p);
  assert.ok(d.brand && /^#/.test(d.brand.bg), 'the deck carries its brand colours');
  assert.ok(d.slides.every(s => s.bg.theme === 'brand'));
  assert.ok(d.slides.every(s => s.els.filter(e => e.brand && e.type === 'image').length === 1), 'one logo on each slide');
  const logo = d.slides[0].els.find(e => e.brand);
  assert.ok(logo.x > 1000 && logo.y < 120, 'top right');
  const texts = d.slides.flatMap(s => s.els.filter(e => e.type === 'text'));
  assert.ok(texts.some(e => e.text === 'Grace Fellowship'), 'church name filled in');
  assert.ok(texts.filter(e => e.size >= 64 && !e.upper).every(e => e.font === 'Montserrat'));
  assert.ok(texts.filter(e => e.size < 64).every(e => e.font === 'Lora'));
  await p.screenshot({ path: path.join(OUT, 'brand-deck.png') });

  // an ordinary presentation: apply from the Design tab, then undo
  await p.click('#mbFile'); await p.click('[data-mb="tpl"]'); await p.click('#tplm [data-tgo="smallgroup"]');
  await p.uncheck('#tplm [data-tgbrand]'); await p.click('#tplm [data-tguse="smallgroup"]'); await p.waitForTimeout(500);
  d = await deck(p); assert.ok(d.slides.every(s => s.bg.theme === 'notebook' && !s.els.some(e => e.brand)));
  if (!(await p.isVisible('#drawer [data-bkdeck]'))) await p.click('#bar [data-tab="tpl"]');
  await p.click('#drawer [data-bkdeck]'); await p.waitForTimeout(300);
  d = await deck(p); assert.ok(d.slides.every(s => s.bg.theme === 'brand' && s.bg.scene !== 'notebook' && s.els.some(e => e.brand)));
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
  d = await deck(p); assert.ok(d.slides.every(s => s.bg.theme === 'notebook'));

  // the brand colours in the colour picker and the "Your brand" theme first
  assert.equal(await p.$eval('#drawer [data-deck-theme]', b => b.dataset.deckTheme), 'brand');

  // Share a verse with the church's own logo and name
  await p.click('#logoBtn'); await p.waitForSelector('#hmIn [data-hverse]'); await p.click('#hmIn [data-hverse]');
  await p.waitForSelector('[data-vbrand="mine"]'); await p.click('[data-vbrand="mine"]'); await p.waitForTimeout(600);
  assert.deepEqual(errs, []);
  await c.close();
});

test('a presentation with brand colours looks the same in a browser without the kit', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await p.waitForSelector('#home:not([hidden])');
  const pal = { bg: '#101830', c1: '#203060', c2: '#080c18', c3: '#fdf0d0', ac: '#f4a300', ink: '#ffffff' };
  await p.evaluate(pal => localStorage.setItem('designslide.v2', JSON.stringify({ version: 2, id: 'shared1', name: 'Shared', created: Date.now(), updated: Date.now(), edits: [], assets: {}, brand: pal,
    slides: [{ bg: { theme: 'brand', scene: 'none' }, els: [{ type: 'text', text: 'Hi', x: 100, y: 100, w: 600, h: 100 }] }] })), pal);
  await p.reload(); await p.waitForSelector('#home:not([hidden])'); await p.evaluate(() => closeHome()); await p.waitForTimeout(400);
  const d = await deck(p);
  assert.deepEqual(d.brand, pal);
  assert.equal(d.slides[0].bg.theme, 'brand');
  const bg = await p.$eval('#stage .slide', el => getComputedStyle(el).getPropertyValue('--bg').trim());
  assert.equal(bg, '#101830');
  assert.deepEqual(errs, []);
  await c.close();
});
