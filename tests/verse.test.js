// Share a verse: a Bible verse as a picture for Stories, Instagram and Facebook, or a 10-second video for Reels.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { OUT, serve, launch, watchErrors, toEditor } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

const size = p => p.evaluate(() => [vsc.width, vsc.height]);
async function save(p, sel) {
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30000 }), p.click(sel)]);
  const f = path.join(OUT, dl.suggestedFilename()); await dl.saveAs(f); return f;
}

test('a verse as a picture in every size, then as a Reel video', async () => {
  const c = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url);
  await p.waitForSelector('#home:not([hidden]), #wiz:not([hidden])');
  if (await p.locator('#wiz').isVisible()) { await p.keyboard.press('Escape'); await p.click('header a.logo'); }
  await p.click('#home [data-hverse]');
  await p.selectOption('#vsm [data-btr]', 'KJV'); await p.waitForTimeout(500);
  await p.fill('#vsm [data-bref]', 'Philippians 4:13'); await p.waitForTimeout(700);
  assert.equal(await p.inputValue('#vsm [data-vtext]'), 'I can do all things through Christ which strengtheneth me.');
  assert.equal(await p.inputValue('#vsm [data-vref]'), 'Philippians 4:13 KJV');

  const sizes = { story: [1080, 1920], reel: [1080, 1920], feed: [1080, 1350], square: [1080, 1080], fb: [1200, 630] };
  for (const [f, wh] of Object.entries(sizes)) { await p.click(`#vsm [data-vfmt="${f}"]`); await p.waitForTimeout(500); assert.deepEqual(await size(p), wh, f); }
  await p.click('#vsm [data-vfmt="feed"]'); await p.click('#vsm [data-vtheme="christmas"]'); await p.click('#vsm [data-vscene="nativity"]'); await p.click('#vsm [data-vsty="bold"]');
  const pic = await save(p, '#vsm [data-vsave]');
  assert.equal(path.basename(pic), 'Philippians 4.13 KJV instagram post.png');
  assert.ok(fs.statSync(pic).size > 100000);

  // change the words; the caption follows
  await p.fill('#vsm [data-vtext]', 'I can do all things through Christ');
  assert.ok(await p.locator('#vsm [data-vreset]').isVisible());
  await p.click('#vsm [data-vcopy]');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '“I can do all things through Christ”\n— Philippians 4:13 KJV\n\nMade with DesignSlide');
  // branding: the web address adds the link; None leaves it out of the caption
  await p.click('#vsm [data-vbrand="link"]'); await p.click('#vsm [data-vcopy]');
  assert.match(await p.evaluate(() => navigator.clipboard.readText()), /\n\nMade with DesignSlide · \S+$/);
  await p.click('#vsm [data-vbrand="off"]'); await p.click('#vsm [data-vcopy]');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), '“I can do all things through Christ”\n— Philippians 4:13 KJV');
  await p.click('#vsm [data-vbrand="logo"]');
  await p.click('#vsm [data-vreset]'); await p.waitForTimeout(200);
  assert.match(await p.inputValue('#vsm [data-vtext]'), /strengtheneth me\.$/);
  await p.screenshot({ path: path.join(OUT, 'verse-share.png') });

  // the settings are remembered
  await p.click('#vsm [data-vclose]');
  await p.click('#home [data-hverse]'); await p.waitForTimeout(500);
  assert.ok(await p.locator('#vsm [data-vfmt="feed"].on').count()); assert.ok(await p.locator('#vsm [data-vtheme="christmas"].on').count());

  // a Reel is a video
  await p.click('#vsm [data-vfmt="reel"]'); await p.click('#vsm [data-vtheme="auto"]'); await p.click('#vsm [data-vscene="auto"]');
  assert.ok(await p.locator('#vsm [data-vvideo]').isVisible());
  const vid = await save(p, '#vsm [data-vvideo]');
  assert.match(path.basename(vid), /^Philippians 4\.13 KJV reel\.(mp4|webm)$/);
  assert.ok(fs.statSync(vid).size > 200000, 'a real video');
  assert.deepEqual(errs, []);
  await c.close();
});

test('it opens from the Export menu and the Scripture tab too', async () => {
  const c = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url);
  await p.waitForSelector('#home:not([hidden]), #wiz:not([hidden])');
  if (await p.locator('#wiz').isVisible()) { await p.keyboard.press('Escape'); await p.click('header a.logo'); }
  await toEditor(p);
  await p.click('#exp'); await p.click('#xVerse'); await p.waitForSelector('#vsm:not([hidden]) [data-btr]');
  await p.click('#vsm [data-vclose]');
  if (!(await p.locator('#drawer [data-bshare]').isVisible())) await p.click('#bar button[data-tab="bible"]');
  await p.click('#drawer [data-bshare]'); await p.waitForSelector('#vsm:not([hidden])');
  assert.deepEqual(errs, []);
  await c.close();
});
