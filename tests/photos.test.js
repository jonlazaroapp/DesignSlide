// Free photo search (Openverse, mocked) on the Photos tab, photo backgrounds with Darken and Soften, credit lines.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { OUT, serve, launch, localPptx, watchErrors, deck } = require('./helpers');

const PHOTO = path.join(__dirname, 'fixtures', 'golden.jpg');
let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

const H = { 'access-control-allow-origin': '*' };
async function mockOpenverse(c, log) {
  await c.route('https://api.openverse.org/v1/images/?*', r => {
    const u = new URL(r.request().url()); log.push(u.search);
    if (u.searchParams.get('q') === 'busy') return r.fulfill({ status: 429, headers: H, body: '{}' });
    r.fulfill({ contentType: 'application/json', headers: H, body: JSON.stringify({ result_count: 2, results: [
      { id: 'a', title: 'File:Golden <b>wheat</b> at dawn.jpg', creator: 'A. Farmer', license: 'by', license_version: '2.0', url: 'https://photos.example/full-a.jpg', thumbnail: 'https://api.openverse.org/v1/images/a/thumb/', foreign_landing_url: 'https://photos.example/a' },
      { id: 'b', title: 'Calm lake', creator: '', license: 'cc0', url: 'https://photos.example/full-b.jpg', thumbnail: 'https://api.openverse.org/v1/images/b/thumb/' },
      { id: 'c', title: 'Not allowed', license: 'by-nc', url: 'https://photos.example/c.jpg', thumbnail: 'https://api.openverse.org/v1/images/c/thumb/' }] }) });
  });
  await c.route('https://api.openverse.org/v1/images/*/thumb/**', r => r.fulfill({ path: PHOTO, contentType: 'image/jpeg', headers: H }));
  // the first photo's full image fails, so the app falls back to the full-size thumbnail
  await c.route('https://photos.example/full-a.jpg', r => r.fulfill({ status: 404, headers: H, body: '' }));
  await c.route('https://photos.example/full-b.jpg', r => r.fulfill({ path: PHOTO, contentType: 'image/jpeg', headers: H }));
}

async function openPhotos(p) {
  await p.goto(srv.url); await p.waitForTimeout(800); await p.keyboard.press('Escape');
  await p.click('#bar button[data-tab="up"]'); await p.waitForTimeout(200);
}

test('ideas search Openverse and a photo becomes a readable background with a credit', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await localPptx(c);
  const log = [], errs = []; await mockOpenverse(c, log);
  const p = await c.newPage(); watchErrors(p, errs);
  await openPhotos(p);
  assert.equal(await p.textContent('#bar button[data-tab="up"]'), 'Photos');
  for (const n of ['Golden light', 'Dark & moody', 'Quiet details', 'New beginnings']) assert.ok(await p.locator(`[data-phidea]:has-text("${n}")`).count(), n);

  await p.click('[data-phidea="fresh"]'); await p.waitForSelector('[data-ph="0"]');
  const q = new URLSearchParams(log.at(-1));
  assert.equal(q.get('q'), 'sky after rain');
  assert.equal(q.get('license'), 'cc0,pdm,by,by-sa');
  assert.equal(q.get('aspect_ratio'), 'wide', 'backgrounds ask for wide photos');
  assert.equal(await p.locator('[data-ph]').count(), 2, 'non-commercial licences are filtered out');
  assert.equal(await p.locator('[data-ph="0"] .lic').textContent(), 'CC BY 2.0');

  const before = (await deck(p)).slides[0];
  await p.click('[data-ph="0"]'); await p.waitForFunction(() => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].bg.img, null, { timeout: 10000 });
  const s = (await deck(p)).slides[0];
  assert.equal(s.bg.scene, 'none'); assert.ok(s.bg.dim >= .55, 'photo is darkened for readability');
  const credit = s.els.find(e => /^Photo: /.test(e.text || ''));
  assert.equal(credit?.text, 'Photo: Golden wheat at dawn.jpg by A. Farmer · CC BY 2.0', 'CC BY photo gets a visible credit');
  assert.match(s.notes, /photos\.example\/a/, 'source link in the notes');
  assert.equal(s.els.length, before.els.length + 1);

  // Soften (blur) on the Background tab
  await p.click('#bar button[data-tab="bg"]'); await p.waitForTimeout(200);
  await p.locator('[data-blur]').fill('8'); await p.waitForTimeout(200);
  assert.equal((await deck(p)).slides[0].bg.blur, 8);
  assert.match(await p.$eval('#cv .ph', e => e.style.filter), /blur/);
  await p.locator('#cv').screenshot({ path: path.join(OUT, 'photo-background.png') });

  // a CC0 photo as a picture: no credit line on the slide
  await p.click('#bar button[data-tab="up"]'); await p.waitForTimeout(200);
  await p.click('[data-phas="pic"]'); await p.click('[data-phterm="open road"]'); await p.waitForSelector('[data-ph="1"]');
  assert.equal(new URLSearchParams(log.at(-1)).get('aspect_ratio'), null);
  const n0 = (await deck(p)).slides[0].els.length;
  await p.click('[data-ph="1"]'); await p.waitForFunction(n => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els.length > n, n0, { timeout: 10000 });
  const s2 = (await deck(p)).slides[0];
  assert.equal(s2.els.length, n0 + 1, 'only the picture is added');
  assert.equal(s2.els.at(-1).type, 'image');

  // typed search and a busy service
  await p.fill('[data-phq]', 'busy'); await p.press('[data-phq]', 'Enter'); await p.waitForTimeout(300);
  assert.match(await p.textContent('#drawer'), /busy right now/);

  // PowerPoint export still works with a blurred photo background
  await p.click('#exp');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('#xPptx')]);
  await dl.saveAs(path.join(OUT, 'photos.pptx'));
  assert.deepEqual(errs, []);
  await c.close();
});

test('inside Claude the online search is hidden', async () => {
  const c = await browser.newContext();
  await c.addInitScript(() => { window.claude = { use: async () => null }; });
  const p = await c.newPage(); await openPhotos(p);
  assert.equal(await p.locator('[data-phform]').count(), 0);
  assert.equal(await p.locator('[data-upload="lib"]').count(), 1, 'uploads still there');
  await c.close();
});
