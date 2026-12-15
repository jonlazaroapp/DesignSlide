// Elements panel: graphics, photo frames and grids, and charts with their own data.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { OUT, ROOT, serve, launch, localPptx, watchErrors } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

const PHOTO = path.join(ROOT, 'icons', 'icon-512.png');
const els = p => p.evaluate(() => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els);
async function editor() {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await localPptx(c);
  const p = await c.newPage(); const errs = []; watchErrors(p, errs);
  await p.goto(srv.url); await p.click('#home [data-hcreate]').then(() => p.click('#home .hmm [data-hnew="blank"]')); await p.waitForSelector('#home', { state: 'hidden' });
  await p.click('#bar [data-tab="el"]'); await p.waitForSelector('#drawer [data-chart]');
  return { c, p, errs };
}

test('the Elements panel lists graphics, frames, photo grids and charts, and search narrows them', async () => {
  const { c, p, errs } = await editor();
  assert.ok(await p.locator('#drawer [data-shape="cross"]').count());
  assert.ok((await p.locator('#drawer [data-frame]').count()) >= 14);
  assert.equal(await p.locator('#drawer [data-grid]').count(), 4);
  assert.equal(await p.locator('#drawer [data-chart]').count(), 7);
  await p.fill('#drawer [data-elsearch]', 'dove');
  assert.equal(await p.locator('#drawer [data-elq]:visible').count(), 1);
  await p.fill('#drawer [data-elsearch]', 'chart');
  assert.equal(await p.locator('#drawer [data-elq]:visible').count(), 7);
  await p.fill('#drawer [data-elsearch]', '');
  await p.click('#drawer [data-shape="dove"]');
  const [g] = await els(p); assert.equal(g.shape, 'dove'); assert.ok(Math.abs(g.w / g.h - 200 / 165) < .02);
  assert.equal(await p.locator('#cv .el svg.shp').count(), 1);
  assert.deepEqual(errs, []); await c.close();
});

test('a chart takes its numbers from a table, pasted rows, and a new chart type', async () => {
  const { c, p, errs } = await editor();
  await p.click('#drawer [data-chart="col"]'); await p.waitForSelector('#ctx [data-act="cdata"]');
  assert.equal(await p.locator('#cv .el svg.chart path').count(), 5);
  await p.click('#ctx [data-act="cdata"]'); await p.fill('#pop [data-cv="0"]', '90'); await p.fill('#pop [data-cl="0"]', 'January');
  await p.click('#pop [data-cadd]'); assert.equal(await p.locator('#pop .cdr').count(), 6);
  let [e] = await els(p); assert.deepEqual(e.data[0], { l: 'January', v: 90 }); assert.equal(e.data.length, 6);
  assert.match(await p.textContent('#cv .el svg.chart'), /January/);
  await p.focus('#pop [data-cl="0"]');
  await p.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'Kids\t30\nYouth\t45\nAdults\t60'); document.querySelector('#pop [data-cl="0"]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); });
  [e] = await els(p); assert.deepEqual(e.data, [{ l: 'Kids', v: 30 }, { l: 'Youth', v: 45 }, { l: 'Adults', v: 60 }]);
  await p.keyboard.press('Escape');
  await p.selectOption('#ctx [data-p="kind"]', 'donut');
  assert.equal(await p.locator('#cv .el svg.chart circle.cs').count(), 3);
  await p.selectOption('#ctx [data-p="kind"]', 'prog');
  [e] = await els(p); assert.equal(e.data.length, 1); assert.equal(e.data[0].v, 30);
  assert.match(await p.textContent('#cv .el svg.chart'), /30%/);
  assert.deepEqual(errs, []); await c.close();
});

test('frames hold a photo, grids add empty frames, and both export to PowerPoint with a real chart', async () => {
  const { c, p, errs } = await editor();
  await p.click('#bar [data-tab="up"]');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#drawer [data-upload="lib"]')]); await fc.setFiles(PHOTO);
  await p.waitForSelector('#drawer button[data-asset]');
  await p.click('#bar [data-tab="el"]'); await p.click('#drawer [data-frame="circle"]');
  assert.equal(await p.locator('#cv .el .miss').count(), 1);
  await p.click('#bar [data-tab="up"]'); await p.click('#drawer button[data-asset]');
  let list = await els(p); assert.equal(list.length, 1, 'the photo fills the frame, it is not added beside it');
  assert.equal(list[0].frame, 'circle'); assert.ok(list[0].src);
  const mask = await p.$eval('#cv .el .imw', n => getComputedStyle(n).maskImage || getComputedStyle(n).webkitMaskImage);
  assert.match(mask, /data:image\/svg/);
  await p.click('#ctx [data-act="padj"]'); await p.fill('#pop [data-pp="zm"]', '2');
  [list] = [await els(p)]; assert.equal(list[0].zm, 2);
  await p.keyboard.press('Escape');
  await p.click('#bar [data-tab="el"]'); await p.click('#drawer [data-grid="g4"]');
  list = await els(p); assert.equal(list.length, 5); assert.equal(list.filter(x => x.type === 'image' && !x.src).length, 4);
  await p.click('#drawer [data-chart="pie"]'); await p.click('#drawer [data-chart="prog"]');
  await p.click('#exp'); const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('#xPptx')]);
  const f = path.join(OUT, 'elements.pptx'); await dl.saveAs(f);
  // file names in a .pptx (a zip) are stored as plain text
  const names = [...new Set(fs.readFileSync(f).toString('latin1').match(/ppt\/(charts\/chart\d+\.xml|media\/[\w.-]+)/g))];
  assert.equal(names.filter(n => n.startsWith('ppt/charts/')).length, 1, 'the pie is a real chart; the progress ring is a picture');
  assert.ok(names.filter(n => n.startsWith('ppt/media/')).length >= 3);
  assert.deepEqual(errs, []); await c.close();
});
