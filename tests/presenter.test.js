// Presenter view: the slides play in a second window for the projector; this screen shows the slide, the next one, notes and a timer.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { OUT, serve, launch, watchErrors, wizardReady, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

async function draft(p) {
  await wizardReady(p);
  await p.click('#wiz [data-wkind="sermon"]');
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(500);
  await p.fill('#wiz [data-bref]', 'John 3:16-21'); await p.waitForTimeout(400);
  await p.click('[data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden' }); await p.waitForTimeout(500);
}
const count = p => p.textContent('#pvCount');
const audAt = a => a.textContent('#pcount');

test('presenter view drives the audience window', async () => {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await draft(p);
  // a note on slide 3
  await p.click('#fthumbs [data-i="2"]'); await p.click('#notesBtn'); await p.fill('#f-notes', 'Pause here and ask the question.'); await p.waitForTimeout(300);
  await p.click('#fthumbs [data-i="1"]');
  const n = (await deck(p)).slides.length;

  await p.click('#presMore');
  const [aud] = await Promise.all([c.waitForEvent('page'), p.click('#pPv')]);
  const ae = []; watchErrors(aud, ae);
  await aud.waitForSelector('#pres.on'); await p.waitForTimeout(600);
  assert.ok(await p.locator('#pv').isVisible());
  assert.equal(await count(p), `Slide 2 of ${n}`);
  assert.equal(await audAt(aud), `2 / ${n}`, 'the audience window starts where the presenter is');
  assert.match(await p.textContent('#pvAudT'), /audience window is open/);
  assert.equal(await p.locator('#pvNext .slide').count(), 1, 'next slide is shown');

  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  assert.equal(await count(p), `Slide 3 of ${n}`); assert.equal(await audAt(aud), `3 / ${n}`);
  assert.equal(await p.textContent('#pvNotes'), 'Pause here and ask the question.');
  await p.click('#pvLg'); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#pvNotes')).fontSize), '24px');

  await p.keyboard.press('b'); await p.waitForTimeout(200);
  assert.ok(await aud.locator('#pres.black').count(), 'black screen on the projector');
  assert.ok(await p.locator('#pvBlack.on').count());
  await p.keyboard.press('b'); await p.waitForTimeout(200);
  assert.equal(await aud.locator('#pres.black').count(), 0);

  // someone clicks through on the audience window: the presenter follows
  await aud.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
  assert.equal(await count(p), `Slide 4 of ${n}`);
  assert.match(await p.textContent('#pvNotes'), /No notes|\S/);

  assert.match(await p.textContent('#pvEl'), /^0:0\d$/);
  await p.click('#pvPause'); assert.equal(await p.textContent('#pvPause'), 'Start');
  await p.click('#pvPause'); assert.equal(await p.textContent('#pvPause'), 'Pause');
  await p.screenshot({ path: path.join(OUT, 'presenter-view.png') });
  await aud.screenshot({ path: path.join(OUT, 'presenter-audience.png') });

  await p.click('#pvEnd'); await p.waitForTimeout(500);
  assert.ok(aud.isClosed(), 'ending closes the audience window');
  assert.ok(await p.locator('#pv').isHidden());
  assert.equal(await p.getAttribute('#fthumbs .ft.on', 'data-i'), '3', 'back in the editor on the last slide shown');
  assert.deepEqual(errs, []); assert.deepEqual(ae, []);
  await c.close();
});

test('without an audience window it is a rehearsal', async () => {
  const c = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await c.addInitScript(() => { window.open = () => null; });
  const errs = []; const p = await c.newPage(); watchErrors(p, errs);
  await p.goto(srv.url); await draft(p);
  await p.click('#presMore'); await p.click('#pPv'); await p.waitForTimeout(300);
  assert.match(await p.textContent('#toast'), /did not open/);
  assert.ok(await p.locator('#pvAud.off').count());
  assert.ok(await p.locator('#pvOpenAud').isVisible());
  await p.click('#pvGo'); assert.equal(await count(p), `Slide 2 of ${(await deck(p)).slides.length}`);
  await p.click('#pvGo'); await p.keyboard.press('Home'); assert.match(await count(p), /^Slide 1 /);
  assert.ok(await p.locator('#pvPrev').isDisabled());
  p.once('dialog', d => d.accept()); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  assert.ok(await p.locator('#pv').isHidden());
  // the ordinary Present still works from the same menu
  await p.click('#presMore'); await p.click('#pFull'); await p.waitForTimeout(300);
  assert.ok(await p.locator('#pres.on').count());
  assert.deepEqual(errs, []);
  await c.close();
});
