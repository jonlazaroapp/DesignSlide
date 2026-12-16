// Backups: download one or every presentation in a file, and open it on another computer (another browser profile here).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { OUT, serve, launch, watchErrors, wizardReady, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

async function draft(p, kind, ref) {
  await wizardReady(p);
  await p.click(`#wiz [data-wkind="${kind}"]`);
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(500);
  await p.fill('#wiz [data-bref]', ref); await p.waitForTimeout(400);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(500);
}
const cards = p => p.$$eval('#home .dc[data-hopen] b', a => a.map(x => x.textContent).sort());
const home = async p => { await p.click('header a.logo'); await p.waitForSelector('#home:not([hidden]) .hmm'); };
const fileMenu = async p => { if (await p.locator('#home .hmm .menu').isHidden()) await p.click('#home [data-hcreate]'); return p.textContent('#home .hmm .menu'); };
async function save(p, click) {
  const [dl] = await Promise.all([p.waitForEvent('download'), click()]);
  const f = path.join(OUT, dl.suggestedFilename()); await dl.saveAs(f); return f;
}
// a browser that has never seen these presentations
async function fresh() {
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
  const p = await c.newPage(); await p.goto(srv.url);
  await p.waitForSelector('#home:not([hidden]) .hmh, #wiz:not([hidden])', { timeout: 20000 });
  if (await p.locator('#wiz').isVisible()) { await p.keyboard.press('Escape'); await p.waitForSelector('#wiz', { state: 'hidden' }); }
  if (await p.locator('#home').isHidden()) await home(p);
  return { c, p };
}
const restore = async (p, f) => { await p.setInputFiles('#bkfile', f); await p.waitForTimeout(700); return p.textContent('#toast'); };

test('back up every presentation, then open the backup on another computer', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url);
  await draft(p, 'sermon', 'John 3:16-21');
  await home(p); await p.click('#home .dc.new');
  await draft(p, 'study', 'Psalm 23:1-6');
  const ps = await deck(p);
  await home(p);
  assert.equal(await p.locator('#home .hbk').count(), 0, 'no backup banner on the home screen');
  assert.ok(await p.locator('#home [data-hcreate] .dot').count(), 'a dot on Create slide before the first backup');
  assert.match(await fileMenu(p), /Not backed up yet/);

  const all = await save(p, () => p.click('#home [data-hbkall]'));
  assert.match(path.basename(all), /^DesignSlide backup \d{4}-\d\d-\d\d\.json$/);
  const bk = JSON.parse(fs.readFileSync(all, 'utf8'));
  assert.equal(bk.app, 'DesignSlide'); assert.equal(bk.kind, 'backup');
  assert.deepEqual(bk.decks.map(d => d.name).sort(), ['John 3:16–21', 'Psalm 23']);
  await p.waitForTimeout(300);
  assert.match(await fileMenu(p), /Last backup just now/);
  assert.equal(await p.locator('#home [data-hcreate] .dot').count(), 0);
  await p.keyboard.press('Escape'); assert.ok(await p.locator('#home .hmm .menu').isHidden(), 'Escape closes the menu');
  assert.ok(await p.locator('#home').isVisible(), 'and leaves the home screen open');

  // one presentation from its card
  const card = p.locator('#home .dc', { hasText: 'Psalm 23' }); await card.hover();
  const one = await save(p, () => card.locator('[data-hbk]').click());
  assert.equal(path.basename(one), 'Psalm 23.designslide.json');
  assert.equal(JSON.parse(fs.readFileSync(one, 'utf8')).decks.length, 1);
  // and the presentation file (.html) can be opened as well
  await p.keyboard.press('Escape'); await p.click('#exp');
  const html = await save(p, () => p.click('#xHtml'));
  assert.deepEqual(errs, []);
  await c.close();

  // another computer
  const o = await fresh(); const e2 = []; watchErrors(o.p, e2);
  assert.match(await restore(o.p, all), /Restored 2 presentations/);
  assert.deepEqual(await cards(o.p), ['John 3:16–21', 'Psalm 23']);
  assert.match(await restore(o.p, all), /2 were already here/, 'opening it twice adds nothing');
  assert.equal((await cards(o.p)).length, 2);
  await o.p.locator('#home .dc', { hasText: 'Psalm 23' }).click(); await o.p.waitForTimeout(400);
  const got = await deck(o.p);
  assert.equal(got.id, ps.id); assert.equal(got.slides.length, ps.slides.length);
  const noH = sl => JSON.stringify(sl, (k, v) => k === 'h' ? undefined : v);   // text heights are measured again when shown
  assert.equal(noH(got.slides), noH(ps.slides), 'every slide comes back as it was');
  // change it here, then open the old backup again: the change is kept and the backup comes in as a copy
  await o.p.click('#fthumbs [data-i="1"]'); await o.p.click('#bar button[data-tab="bg"]'); await o.p.click('[data-theme="paper"]'); await o.p.waitForTimeout(900);
  await home(o.p);
  assert.match(await restore(o.p, all), /Restored “Psalm 23 \(restored\)”\. 1 was already here/);
  assert.deepEqual(await cards(o.p), ['John 3:16–21', 'Psalm 23', 'Psalm 23 (restored)']);
  await o.p.screenshot({ path: path.join(OUT, 'backup-restored.png') });
  assert.match(await restore(o.p, path.join(__dirname, 'package.json')), /not a DesignSlide backup/);
  assert.deepEqual(e2, []);
  await o.c.close();

  const h = await fresh();
  assert.match(await restore(h.p, html), /Restored “Psalm 23”/, 'an exported .html presentation opens too');
  assert.deepEqual(await cards(h.p), ['Psalm 23']);
  await h.c.close();
});

test('the menu bar: save, open, new slide, insert, edit and present', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await p.waitForSelector('#home:not([hidden]) .hmh');
  // the home header: Create slide (a menu), Share a verse, Download desktop app (on computers), then the language switch
  assert.deepEqual(await p.$$eval('#home .hmh > :not(.logo)', a => a.map(x => x.matches('.hmm') ? x.querySelector('[data-hcreate]').textContent.trim() : x.matches('.lng') ? 'language' : x.textContent.trim())).then(a => a.slice(0, 4)), ['Create slide', 'Share a verse', 'Download desktop app', 'language']);
  assert.equal(await p.getAttribute('#home [data-hdesktop]', 'href'), 'https://github.com/jonlazaroapp/DesignSlide/releases/latest');
  await p.click('#home [data-hcreate]');
  assert.deepEqual(await p.$$eval('#home .hmm .menu button', a => a.map(b => b.firstChild.textContent.trim())), ['Blank presentation', 'Generate from a passage', 'Open file…']);
  await p.keyboard.press('Escape');
  await p.click('#home [data-hcreate]').then(() => p.click('#home .hmm [data-hnew="blank"]')); await p.waitForSelector('#home', { state: 'hidden' });
  assert.equal(await p.locator('header #sermon:visible').count(), 0, 'no New presentation button in the top bar');
  assert.deepEqual(await p.$$eval('#mb .mbb', a => a.map(b => b.textContent)), ['File', 'Edit', 'Insert', 'Slide', 'Present']);
  const pick = async (m, a) => { await p.click('#mb' + m); await p.click(`#mb [data-mb="${a}"]`); await p.waitForTimeout(150); };
  const thumbs = () => p.locator('#fthumbs .ft:not(.add)').count();
  // Slide → New slide, Insert → Heading, Edit → Duplicate, Undo
  await pick('Slide', 'new'); assert.equal(await thumbs(), 2);
  await pick('Insert', 't:h'); const n = await p.evaluate(() => document.querySelectorAll('#stage [data-id]').length);
  await p.click('#mbEdit'); assert.ok(await p.locator('#mb [data-mb="dup"]').isEnabled(), 'Duplicate is on with something picked');
  await p.click('#mb [data-mb="dup"]'); await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => document.querySelectorAll('#stage [data-id]').length), n + 1);
  await pick('Edit', 'undo'); assert.equal(await p.evaluate(() => document.querySelectorAll('#stage [data-id]').length), n);
  await p.keyboard.press('Escape'); await p.click('#mbEdit');
  assert.ok(await p.locator('#mb [data-mb="dup"]').isDisabled(), 'Duplicate is off with nothing picked');
  await p.keyboard.press('Escape'); assert.equal(await p.locator('#mb .mbm:not([hidden])').count(), 0);
  // File → Save to this computer, and Ctrl+S, give this presentation as a file
  await p.fill('#deckName', 'Menu test'); await p.press('#deckName', 'Enter'); await p.waitForTimeout(300);
  const [d1] = await Promise.all([p.waitForEvent('download'), pick('File', 'save')]);
  assert.equal(d1.suggestedFilename(), 'Menu test.designslide.json');
  await p.click('#cv', { position: { x: 5, y: 5 } });
  const [d2] = await Promise.all([p.waitForEvent('download'), p.keyboard.press('Control+s')]);
  assert.equal(d2.suggestedFilename(), 'Menu test.designslide.json');
  // the keyboard: Enter opens a menu on its first item, arrows move across menus, Escape goes back to the button
  await p.focus('#mbFile'); await p.keyboard.press('Enter');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'sermon');
  await p.keyboard.press('ArrowRight'); assert.equal(await p.evaluate(() => document.activeElement.closest('.mbm')?.getAttribute('aria-label')), 'Edit');
  await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => document.activeElement.id), 'mbEdit');
  // File → New message or study opens the passage picker
  await pick('File', 'home'); assert.ok(await p.locator('#home').isVisible());
  // with a presentation open, Create slide also has Save and Export; Export opens the editor's export list
  await p.click('#home [data-hcreate]');
  assert.deepEqual(await p.$$eval('#home .hmm .menu button', a => a.map(b => b.firstChild.textContent.trim())), ['Blank presentation', 'Generate from a passage', 'Open file…', 'Save', 'Export…']);
  await p.click('#home [data-hexport]'); assert.ok(await p.locator('#home').isHidden()); assert.ok(await p.locator('#menu').isVisible());
  await p.keyboard.press('Escape'); await p.click('#cv', { position: { x: 5, y: 5 } });
  await p.click('#mbFile'); await p.click('#sermon'); await p.waitForSelector('#wiz:not([hidden])');
  assert.deepEqual(errs, []);
  await c.close();
});
