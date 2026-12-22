// Video on slides: a YouTube link or a clip kept in this browser. In the editor and in pictures it is a cover frame;
// when presenting it plays. Backups carry the clips.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const { OUT, serve, launch, watchErrors, deck, localPptx } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

// a real two-second WebM clip, recorded from a canvas in the page
const recordClip = p => p.evaluate(() => new Promise(res => {
  const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d');
  const rec = new MediaRecorder(c.captureStream(25), { mimeType: 'video/webm' }), parts = []; let f = 0;
  const tick = setInterval(() => { g.fillStyle = `hsl(${f++ * 9},70%,50%)`; g.fillRect(0, 0, 320, 180); }, 40);
  rec.ondataavailable = e => parts.push(e.data);
  rec.onstop = async () => { clearInterval(tick); const b = new Blob(parts, { type: 'video/webm' }); const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.readAsDataURL(b); };
  rec.start(); setTimeout(() => rec.stop(), 2000);
}));

test('add a clip and a YouTube video, present them, and keep them in a backup', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await localPptx(c); const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await p.waitForSelector('#home:not([hidden]) [data-hcreate]');
  await p.click('#hmIn [data-hcreate]'); await p.click('#hmIn [data-hnew="blank"]'); await p.waitForSelector('#home', { state: 'hidden' });
  const clip = Buffer.from(await recordClip(p), 'base64');

  // Insert → Video… opens the Uploads tab at the YouTube box
  await p.click('#mbInsert').catch(() => p.click('#mb button:has-text("Insert")'));
  await p.click('[data-mb="video"]'); await p.waitForSelector('#drawer [data-vyt]');
  assert.equal(await p.evaluate(() => document.activeElement.matches('[data-vyt]')), true);

  // a YouTube link with a start time
  await p.fill('#drawer [data-vyt]', 'https://youtu.be/dQw4w9WgXcQ?t=1m5s'); await p.keyboard.press('Enter');
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els.some(e => e.vid));
  let d = await deck(p), yt = d.slides[0].els.find(e => e.vid);
  assert.equal(yt.vid, 'yt:dQw4w9WgXcQ'); assert.equal(yt.start, 65); assert.equal(yt.auto, true);
  assert.ok(d.assets[yt.src].startsWith('data:image/'), 'a cover frame');

  // the toolbar: sound off, loop
  assert.ok(await p.isVisible('#ctx [data-t="mute"]'));
  assert.equal(await p.locator('#ctx [data-act="pedit"]').count(), 0, 'no photo editing on a video');
  await p.click('#ctx [data-t="mute"]'); await p.click('#ctx [data-t="loop"]');
  d = await deck(p); yt = d.slides[0].els.find(e => e.vid);
  assert.equal(yt.mute, true); assert.equal(yt.loop, true);

  // a clip from this computer
  const fc = p.waitForEvent('filechooser'); await p.click('#drawer [data-vupload]');
  await (await fc).setFiles({ name: 'clip.webm', mimeType: 'video/webm', buffer: clip });
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('designslide.v2')).slides[0].els.filter(e => e.vid).length === 2, null, { timeout: 20000 });
  d = await deck(p); const cl = d.slides[0].els.find(e => e.vid?.startsWith('clip:'));
  assert.ok(Math.abs(cl.w / cl.h - 16 / 9) < .05, 'sized to the clip');
  assert.equal(await p.locator('#stage .vbadge').count(), 2, 'a play mark in the editor');
  assert.equal(await p.locator('#stage iframe, #stage video').count(), 0, 'nothing plays while editing');
  await p.screenshot({ path: path.join(OUT, 'video-editor.png') });

  // PowerPoint: the YouTube video online, the clip inside the file
  await p.click('#exp'); const [pp] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('#xPptx')]);
  const pfile = path.join(OUT, 'video.pptx'); await pp.saveAs(pfile);
  const JSZip = require('jszip'); const z = await JSZip.loadAsync(fs.readFileSync(pfile));
  const names = Object.keys(z.files);
  assert.ok(names.some(n => /^ppt\/media\/.*\.webm$/.test(n)), `clip inside: ${names.filter(n => n.includes('media'))}`);
  const rels = await z.file('ppt/slides/_rels/slide1.xml.rels').async('string');
  assert.match(rels, /youtube\.com\/embed\/dQw4w9WgXcQ/);
  await p.keyboard.press('Escape').catch(() => {});

  // presenting plays them
  await p.click('#present'); await p.waitForSelector('#pvp iframe');
  const src = await p.getAttribute('#pvp iframe', 'src');
  assert.match(src, /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
  assert.match(src, /start=65/); assert.match(src, /mute=1/); assert.match(src, /loop=1/);
  const vs = await p.getAttribute('#pvp video', 'src'); assert.match(vs, /^blob:/);
  await p.waitForFunction(() => { const v = document.querySelector('#pvp video'); return v && v.readyState >= 1; }, null, { timeout: 10000 });
  await p.click('#pvp video', { position: { x: 20, y: 20 }, force: true }); await p.waitForTimeout(200);
  assert.ok(await p.isVisible('#pvp video'), 'clicking the video does not leave the slide');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  // a backup carries the clip; another browser gets it back
  const [dl] = await Promise.all([p.waitForEvent('download'), (async () => { await p.click('#mbFile'); await p.click('[data-mb="save"]'); })()]);
  const file = path.join(OUT, 'video-backup.json'); await dl.saveAs(file);
  const o = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(Object.keys(o.clips).length, 1); assert.match(Object.values(o.clips)[0], /^data:video\/webm/);

  const c2 = await browser.newContext({ viewport: { width: 1280, height: 800 } }); const p2 = await c2.newPage(); watchErrors(p2, errs);
  await p2.goto(srv.url); await p2.waitForSelector('#home:not([hidden]) [data-hcreate]');
  await p2.click('#hmIn [data-hcreate]'); const fc2 = p2.waitForEvent('filechooser'); await p2.click('#hmIn [data-hrestore]'); await (await fc2).setFiles(file);
  await p2.waitForSelector('#hmIn .dc[data-hopen]'); await p2.click('#hmIn .dc[data-hopen] .dco'); await p2.waitForSelector('#home', { state: 'hidden' });
  await p2.waitForTimeout(500); await p2.click('#present'); await p2.waitForSelector('#pvp video');
  assert.match(await p2.getAttribute('#pvp video', 'src'), /^blob:/);
  await c2.close();
  assert.deepEqual(errs.filter(e => !/i\.ytimg\.com|youtube/.test(e)), []);
  await c.close();
});
