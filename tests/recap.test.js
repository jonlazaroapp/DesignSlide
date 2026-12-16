// After the service: the social media recap caption, the QR slide for the Message notes, and the spelling check.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { serve, launch, watchErrors, wizardReady } = require('./helpers');

const JSQR = fs.readFileSync(require.resolve('jsqr/dist/jsQR.js'), 'utf8');
let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem('designslide.v2')));
async function message(c) {
  const p = await c.newPage(); const errs = []; watchErrors(p, errs);
  await p.goto(srv.url); await wizardReady(p);
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(400);
  await p.fill('#wiz [data-bref]', 'Romans 8:28-39'); await p.waitForTimeout(400);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(400);
  return { p, errs };
}

test('the recap has a caption made from the slides, ready to copy', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } }); await c.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { p, errs } = await message(c);
  await p.click('#exp'); await p.click('#xCar'); await p.waitForSelector('#carm [data-ccap]');
  const cap = await p.inputValue('#carm [data-ccap]');
  assert.match(cap, /^Romans 8:28–39\n/);
  assert.match(cap, /📖 Read: Romans 8:28–39\n/, 'the passage once, not each part of it');
  assert.doesNotMatch(cap, /· KJV|Let's pray|Go in peace|Study questions/, 'no reference lines or closing slides as points');
  assert.match(cap, /💭 Think about it: .+\?/);
  assert.match(cap, /#Bible #Faith #BibleStudy$/);
  await p.click('#carm [data-ctags]'); assert.doesNotMatch(await p.inputValue('#carm [data-ccap]'), /#Bible/);
  await p.click('#carm [data-ccopy]'); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), await p.inputValue('#carm [data-ccap]'));
  assert.deepEqual(errs, []); await c.close();
});

test('a QR slide at the end opens the Message notes on a phone, without the Bible text', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { p, errs } = await message(c);
  const n0 = (await saved(p)).slides.length;
  await p.click('#exp'); await p.click('#xQr'); await p.waitForTimeout(300);
  let d = await saved(p); assert.equal(d.slides.length, n0 + 1, 'one slide added at the end');
  const qr = d.slides.at(-1).els.find(e => e.qr); assert.ok(qr && d.assets[qr.src]);
  // the code scans
  await p.addScriptTag({ content: JSQR });
  const url = await p.evaluate(async src => { const im = new Image(); im.src = src; await im.decode(); const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
    const g = cv.getContext('2d'); g.drawImage(im, 0, 0); const r = jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height); return r && r.data; }, d.assets[qr.src]);
  assert.match(url, /^https:\/\/jonlazaroapp\.github\.io\/DesignSlide\/#notes=/); assert.ok(url.length <= 900);
  // choosing it again updates the same slide
  await p.click('#exp'); await p.click('#xQr'); await p.waitForTimeout(300);
  d = await saved(p); assert.equal(d.slides.length, n0 + 1); assert.notEqual(d.slides.at(-1).els.find(e => e.qr).src, qr.src);
  assert.ok(!d.assets[qr.src], 'the old code is cleared away');
  // a phone opens the link
  const m = await browser.newContext({ viewport: { width: 390, height: 844 } }); const q = await m.newPage(); const e2 = []; watchErrors(q, e2);
  await q.goto(srv.url + '#notes=' + url.split('#notes=')[1]); await q.waitForSelector('#nview');
  const t = await q.textContent('#nview');
  assert.match(t, /Romans 8:28–39/); assert.match(t, /Passages to read/); assert.match(t, /Questions to think about/);
  assert.doesNotMatch(t, /all things work together for good/, 'Bible text stays on the slides');
  assert.ok(await q.locator('#home').isHidden(), 'only the notes, not the app');
  await q.fill('#nvmine', 'God works for good'); await q.reload(); await q.waitForSelector('#nview');
  assert.equal(await q.inputValue('#nvmine'), 'God works for good', 'their own notes stay on the phone');
  assert.deepEqual(e2, []); await m.close();
  assert.deepEqual(errs, []); await c.close();
});

test('spelling: mistakes are found in English, Filipino is understood, Bible text is left alone', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const { p, errs } = await message(c);
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('designslide.v2'));
    const e = d.slides[1].els.find(x => x.type === 'text' && !/[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(x.text));
    e.text = 'Gods luve never failes us, Pastor Jonel. Mahal tayo ng Diyos at hindi niya tayo pababayaan.'; localStorage.setItem('designslide.v2', JSON.stringify(d)); });
  await p.reload(); await p.waitForTimeout(800);
  if (await p.locator('#home').isVisible()) await p.click('#home .dc .dco');
  await p.evaluate(() => document.querySelector('#pCheck').click());
  await p.waitForSelector('#rdm .spu li', { timeout: 20000 });
  const words = await p.$$eval('#rdm .spu li > b', a => a.map(x => x.textContent));
  assert.deepEqual(words.sort(), ['Jonel', 'failes', 'luve'], 'only the misspellings and an unknown name');
  // fix one with a suggestion, keep the name
  await p.click('#rdm .spu li:has(b:text-is("luve")) [data-sw="love"]');
  assert.match((await saved(p)).slides[1].els.map(e => e.text).join(' '), /Gods love never failes/);
  await p.click('#rdm .spu li:has(b:text-is("Jonel")) [data-spadd]');
  assert.deepEqual(await p.$$eval('#rdm .spu li > b', a => a.map(x => x.textContent)), ['failes']);
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('designslide.words'))), ['jonel'], 'kept for next time');
  assert.deepEqual(errs, []); await c.close();
});

test('every social media export comes with alt text, and the page tells search and link previews what the app is', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }); await c.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { p, errs } = await message(c);
  // one slide as a picture: the Message's name, what's behind the words, and the words themselves
  await p.click('#fthumbs [data-i="1"]'); await p.click('#exp'); await p.click('#xGfx'); await p.waitForSelector('#galt');
  const g = await p.inputValue('#galt');
  assert.match(g, /^Slide from “Romans 8:28–39” on an? [a-z ]+ background( with [a-z ]+)?\. It reads: .+/, g);
  assert.doesNotMatch(g, /[⁰¹²³⁴⁵⁶⁷⁸⁹]/, 'no verse-number superscripts');
  await p.click('#gfxm [data-altcopy="galt"]'); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), g);
  await p.fill('#galt', 'My own words'); await p.click('#gfxm [data-gfmt="st"]'); await p.waitForTimeout(500);
  assert.equal(await p.inputValue('#galt'), 'My own words', 'what the person wrote is kept');
  await p.click('#gfxm [data-altagain="galt"]'); assert.equal(await p.inputValue('#galt'), g);
  await p.click('#gfxm [data-gclose]');
  // the recap: one description per picture, in order, kept in step with the slides chosen, and in the .zip
  await p.click('#exp'); await p.click('#xCar'); await p.waitForSelector('#calt');
  const n = await p.locator('#carm .carc.on').count();
  let ca = (await p.inputValue('#calt')).split('\n\n');
  assert.equal(ca.length, n); assert.match(ca[0], new RegExp(`^Picture 1 of ${n}: Slide from`));
  await p.click('#carm .carc.on >> nth=1'); await p.waitForFunction(k => document.querySelector('#calt').value.split('\n\n').length === k, n - 1);
  ca = (await p.inputValue('#calt')).split('\n\n'); assert.equal(ca.length, n - 1, 'a slide left out leaves its alt text out too');
  await p.waitForSelector('#carm .carc img'); assert.ok(await p.$eval('#carm .carc img', i => i.alt.startsWith('Slide from')), 'the previews describe themselves');
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('#carm [data-csave]')]);
  const zip = fs.readFileSync(await dl.path());
  assert.ok(zip.includes(Buffer.from('alt text.txt')), 'the .zip holds alt text.txt');
  assert.ok(zip.includes(Buffer.from(ca[0])), 'with the same words');
  await p.click('#carm [data-cclose]');
  // Share a verse: the verse, its reference, and the background; a Reel says it moves
  await p.click('#exp'); await p.click('#xVerse'); await p.waitForFunction(() => document.querySelector('#valt')?.value);
  await p.click('#vsm [data-vfmt="feed"]'); await p.waitForFunction(() => /^Bible verse on /.test(document.querySelector('#valt')?.value || ''));
  const v = await p.inputValue('#valt');
  assert.match(v, /^Bible verse on an? [a-z ]+ background( with [a-z ]+)?: “.+” .+\d+:\d+.*\. A small DesignSlide logo is at the bottom\.$/, v);
  await p.click('#vsm [data-vfmt="reel"]'); await p.waitForFunction(() => /^Short video/.test(document.querySelector('#valt')?.value || ''), null, { timeout: 15000 });
  assert.match(await p.inputValue('#valt'), /^Short video: the words of .+ appear one by one over a slowly moving /);
  await p.click('#vsm [data-vbrand="off"]'); await p.waitForFunction(() => !/logo/.test(document.querySelector('#valt')?.value || ''), null, { timeout: 15000 });
  assert.doesNotMatch(await p.inputValue('#valt'), /logo/);
  // search engines and link previews
  const head = await p.evaluate(() => ({ d: document.querySelector('meta[name=description]')?.content, img: document.querySelector('meta[property="og:image"]')?.content, alt: document.querySelector('meta[property="og:image:alt"]')?.content, tw: document.querySelector('meta[name="twitter:image:alt"]')?.content, ld: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent) }));
  assert.match(head.d, /Bible passage into beautiful slides/);
  assert.match(head.img, /icons\/og-image\.png$/); assert.ok(fs.existsSync(require('path').join(__dirname, '..', 'icons', 'og-image.png')));
  assert.match(head.alt, /DesignSlide logo/); assert.equal(head.tw, head.alt);
  assert.equal(head.ld['@type'], 'WebApplication'); assert.equal(head.ld.isAccessibleForFree, true);
  assert.deepEqual(errs, []); await c.close();
});
