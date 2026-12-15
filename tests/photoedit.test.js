// Photo editing in Uploads: adjustments, filters, crop, and background removal.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { ROOT, serve, launch, localPptx, watchErrors } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

const PHOTO = path.join(ROOT, 'icons', 'icon-maskable-512.png');   // a fish on a plain backdrop
const el = p => p.evaluate(() => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els[0]);

async function withPhoto() {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await localPptx(c);
  await c.route('https://cdn.jsdelivr.net/npm/@mediapipe/**', r => r.abort());   // no people model here: the plain-backdrop method must do it
  const p = await c.newPage(); const errs = []; watchErrors(p, errs);
  await p.goto(srv.url); await p.click('#home [data-hcreate]').then(() => p.click('#home .hmm [data-hnew="blank"]')); await p.waitForSelector('#home', { state: 'hidden' });
  await p.click('#bar [data-tab="up"]');
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('#drawer [data-upload="lib"]')]); await fc.setFiles(PHOTO);
  await p.waitForSelector('#drawer button[data-asset]'); await p.click('#drawer button[data-asset]');
  await p.waitForSelector('#ctx [data-act="pedit"]');
  return { c, p, errs };
}

test('adjustments and filters change the photo on the slide and add up', async () => {
  const { c, p, errs } = await withPhoto();
  await p.click('#ctx [data-act="pedit"]'); await p.waitForSelector('#drawer .pe [data-adj="br"]');
  await p.fill('#drawer [data-adj="br"]', '40'); await p.fill('#drawer [data-adj="vig"]', '50');
  let e = await el(p); assert.deepEqual(e.adj, { br: 40, vig: 50 });
  const f1 = await p.$eval('#cv .el img', n => n.style.filter); assert.match(f1, /brightness\(1\.2\)/);
  assert.equal(await p.locator('#cv .el .pov').count(), 1, 'the vignette');
  await p.click('#drawer [data-pesec="flt"]'); assert.equal(await p.locator('#drawer [data-pflt]').count(), 14);
  await p.click('#drawer [data-pflt="noir"]'); await p.fill('#drawer [data-pfi]', '50');
  e = await el(p); assert.equal(e.filter, 'noir'); assert.equal(e.fi, 50);
  const f2 = await p.$eval('#cv .el img', n => n.style.filter); assert.match(f2, /grayscale\(0\.5\)/); assert.match(f2, /brightness\(1\.18\)/);
  await p.click('#drawer [data-pesec="adj"]'); await p.click('#drawer [data-adjreset]');
  e = await el(p); assert.deepEqual(e.adj, {});
  await p.keyboard.press('Control+z'); e = await el(p); assert.equal(e.adj.br, 40, 'undo brings the adjustments back');
  assert.deepEqual(errs, []); await c.close();
});

test('crop to a ratio, drag the box, and show the whole photo again', async () => {
  const { c, p, errs } = await withPhoto();
  await p.click('#ctx [data-act="pedit"]'); await p.click('#drawer [data-pesec="crop"]'); await p.waitForSelector('#drawer .crbox');
  await p.click('#drawer [data-car="w169"]');
  const h = await p.locator('#drawer .crh-se').boundingBox();
  await p.mouse.move(h.x + 8, h.y + 8); await p.mouse.down(); await p.mouse.move(h.x - 80, h.y - 40, { steps: 4 }); await p.mouse.up();
  await p.click('#drawer [data-crapply]');
  let e = await el(p);
  assert.ok(Math.abs(e.w / e.h - 16 / 9) < .03, `16:9 box, got ${e.w}x${e.h}`);
  assert.ok(e.zm > 1.3, 'zoomed in on the smaller box');
  await p.click('#drawer [data-crreset]'); await p.click('#drawer [data-crapply]');
  e = await el(p); assert.ok(Math.abs(e.w / e.h - 1) < .02); assert.equal(e.zm, 1);
  assert.deepEqual(errs, []); await c.close();
});

test('remove a plain background, restore it, and export the edited photo', async () => {
  const { c, p, errs } = await withPhoto();
  await p.dblclick('#cv .el'); await p.waitForSelector('#drawer .pe');
  await p.click('#drawer [data-pesec="bg"]'); await p.click('#drawer [data-pbg]');
  await p.waitForFunction(() => !document.querySelector('#drawer .pebusy'), null, { timeout: 30000 });
  assert.match(await p.textContent('#toast'), /background removed/i);
  let e = await el(p); assert.ok(e.orig && e.src !== e.orig);
  const alpha = await p.evaluate(async id => { const d = JSON.parse(localStorage.getItem('designslide.v2')).assets[id];
    const im = new Image(); im.src = d; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0); return [g.getImageData(4, 4, 1, 1).data[3], g.getImageData(im.width / 2, im.height / 2, 1, 1).data[3]]; }, e.src);
  assert.ok(alpha[0] < 30 && alpha[1] > 220, `corner clear, fish kept: ${alpha}`);
  await p.click('#drawer [data-pbgundo]'); e = await el(p); assert.equal(e.orig, ''); assert.ok(e.src);
  await p.click('#drawer [data-pesec="adj"]'); await p.fill('#drawer [data-adj="warm"]', '60');
  await p.click('#exp'); const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('#xPptx')]);
  assert.ok(await dl.path());
  assert.deepEqual(errs, []); await c.close();
});

test('straighten and turn a photo, soften and outline a cut-out, and use one look on every photo', async () => {
  const { c, p, errs } = await withPhoto();
  // a second photo on the slide, to receive the look
  await p.click('#drawer button[data-asset]'); await p.waitForFunction(() => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els.length === 2);
  const el = p => p.evaluate(() => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els[1]);   // the new one is selected
  await p.click('#ctx [data-act="pedit"]'); await p.click('#drawer [data-pesec="crop"]'); await p.waitForSelector('#drawer [data-perot]');
  await p.fill('#drawer [data-perot]', '10');
  let e = await el(p); assert.equal(e.st, 10); assert.equal(e.rot, 0, 'the box itself stays level');
  assert.match(await p.$eval('#cv .el:last-child img', n => n.style.transform), /rotate\(10deg\) scale\(1\.1[0-9]*\)/, 'turned and enlarged so no corners show');
  const src0 = e.src;
  await p.click('#drawer [data-car="w169"]'); await p.click('#drawer [data-crapply]'); e = await el(p); const w0 = e.w, h0 = e.h;
  await p.click('#drawer [data-perot90]'); await p.waitForFunction(s => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els[1].src !== s, src0);
  e = await el(p); assert.ok(Math.abs(e.w - h0) <= 1 && Math.abs(e.h - w0) <= 1, `box turned: ${w0}x${h0} -> ${e.w}x${e.h}`); assert.equal(e.zm, 1);
  // cut-out edges
  await p.click('#drawer [data-pesec="bg"]'); await p.click('#drawer [data-pbg]');
  await p.waitForFunction(() => !document.querySelector('#drawer .pebusy'), null, { timeout: 30000 });
  e = await el(p); assert.ok(e.cut && e.src === e.cut);
  await p.fill('#drawer [data-pol]', '12'); await p.click('#drawer [data-polc="#111111"]'); await p.fill('#drawer [data-pds]', '60');
  const f = await p.$eval('#cv .el:last-child img', n => n.style.filter); assert.match(f, /drop-shadow/);
  const soft = await p.$('#drawer [data-pedge]'); await soft.fill('60'); await soft.dispatchEvent('change');
  await p.waitForFunction(() => { const e = JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els[1]; return e.edge === 60 && e.src !== e.cut; });
  e = await el(p); assert.equal(e.ol, 12); assert.equal(e.olc, '#111111'); assert.equal(e.ds, 60);
  // the look goes to the other photo
  await p.click('#drawer [data-pesec="flt"]'); await p.click('#drawer [data-pflt="golden"]'); await p.click('#drawer [data-peall]');
  assert.match(await p.textContent('#toast'), /1 more photo/);
  const other = await p.evaluate(() => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els[0]);
  assert.equal(other.filter, 'golden');
  await p.click('#exp'); const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('#xPptx')]);
  assert.ok(await dl.path());
  assert.deepEqual(errs, []); await c.close();
});
