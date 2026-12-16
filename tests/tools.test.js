// Verse of the day, message notes, sending to another leader, the Instagram carousel,
// the readability check, Filipino screens, working offline, and Ask a question.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { OUT, serve, launch, watchErrors, deck } = require('./helpers');

let srv, browser;
before(async () => { srv = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await srv?.close(); });

const page = async (o = {}) => {
  const c = await browser.newContext({ viewport: { width: 1300, height: 860 }, ...o });
  const p = await c.newPage(); const errs = []; watchErrors(p, errs);
  return { c, p, errs };
};
async function draft(p, ref) {
  await p.click('#home [data-hcreate]').then(() => p.click('#home .hmm [data-hnew="wiz"]')); await p.waitForSelector('#wiz [data-btr]');
  await p.selectOption('#wiz [data-btr]', 'KJV'); await p.waitForTimeout(400);
  if (ref) { await p.fill('#wiz [data-bref]', ref); await p.waitForTimeout(500); }
  await p.waitForFunction(() => document.querySelector('#wiz .vh'), null, { timeout: 20000 });
  await p.click('#wiz [data-wgo]'); await p.waitForSelector('#wiz', { state: 'hidden', timeout: 30000 }); await p.waitForTimeout(600);
}

test('verse of the day: shows on home, shares, and makes slides', async () => {
  const { c, p, errs } = await page();
  await p.goto(srv.url); await p.waitForSelector('#home .votd');
  const cite = (await p.locator('#home .votd cite').textContent()).split(' · ')[0];
  assert.match(cite, /\d+:\d+/);
  await p.click('[data-hvotd="share"]'); await p.waitForSelector('#vsm:not([hidden])');
  await p.waitForFunction(() => /\d:\d/.test(document.querySelector('#vsm [data-vref]')?.value || ''), null, { timeout: 20000 });
  assert.ok((await p.inputValue('#vsm [data-vref]')).startsWith(cite.replace(/ \w+$/, '').split('-')[0].slice(0, 4)));
  await p.click('#vsm [data-vclose]');
  await p.click('[data-hvotd="wiz"]'); await p.waitForSelector('#wiz [data-bref]');
  await p.waitForFunction(() => /\d:\d/.test(document.querySelector('#wiz [data-bref]')?.value || ''), null, { timeout: 20000 });
  assert.equal(await p.inputValue('#wiz [data-bref]'), cite);
  assert.deepEqual(errs, []); await c.close();
});

test('message notes, a send link that opens as the other leader\'s own copy, and the readability check', async () => {
  const { c, p, errs } = await page();
  await c.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: srv.url.replace(/\/$/, '') });
  await p.goto(srv.url); await draft(p, 'Romans 8:28-39');
  const d1 = await deck(p);

  await p.click('#exp'); await p.click('#xNotes'); await p.waitForSelector('#mnm:not([hidden])');
  assert.equal(await p.locator('#mnm section').count(), d1.slides.length, 'one section per slide');
  assert.match(await p.locator('#mnm .mnh').textContent(), new RegExp(`${d1.slides.length} slides · about \\d+ minutes?`));
  assert.ok(await p.locator('#mnm blockquote sup').count() > 0, 'Bible text keeps verse numbers');
  await p.keyboard.press('Escape'); assert.ok(await p.locator('#mnm').isHidden(), 'Esc closes the notes');

  await p.click('#exp'); await p.click('#xSend'); await p.waitForSelector('#sdm [data-slink]:not([disabled])');
  await p.click('#sdm [data-slink]'); const link = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(link, /^https:\/\/jonlazaroapp\.github\.io\/DesignSlide\/#open=/);
  const o = await page(); await o.p.goto(link.replace(/^https:\/\/jonlazaroapp\.github\.io\/DesignSlide\//, srv.url)); await o.p.waitForTimeout(1500);
  const d2 = await deck(o.p);
  assert.equal(d2.name, d1.name); assert.equal(d2.slides.length, d1.slides.length); assert.notEqual(d2.id, d1.id);
  assert.equal(await o.p.evaluate(() => location.hash), '', 'the link is cleared once opened');
  assert.deepEqual(o.errs, []); await o.c.close();
  await p.keyboard.press('Escape');

  await p.click('#presMore'); await p.click('#pCheck'); await p.waitForSelector('#rdm:not([hidden])');
  const split = p.locator('#rdm [data-rfix]', { hasText: 'Split' });
  assert.ok(await split.count() >= 1, 'a crowded slide is found');
  await split.first().click(); await p.waitForTimeout(400);
  if (await p.locator('#rdm [data-rall]').count()) { await p.click('#rdm [data-rall]'); await p.waitForTimeout(400); }
  assert.equal(await p.locator('#rdm [data-rfix]').count(), 0, 'nothing left to fix');
  assert.ok((await deck(p)).slides.length > d1.slides.length, 'the crowded slide was split');
  assert.deepEqual(errs, []); await c.close();
});

test('Instagram carousel downloads one picture per slide in a zip', async () => {
  const { c, p, errs } = await page({ acceptDownloads: true });
  await p.goto(srv.url); await draft(p);
  const n = (await deck(p)).slides.length;
  await p.click('#exp'); await p.click('#xCar');
  await p.waitForFunction(k => document.querySelectorAll('#carm .cim img').length >= k, n, { timeout: 60000 });
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#carm [data-csave]')]);
  assert.match(dl.suggestedFilename(), /\.zip$/);
  const f = path.join(OUT, 'carousel.zip'); await dl.saveAs(f);
  const buf = fs.readFileSync(f); let files = 0;
  for (let i = buf.indexOf('PK\x03\x04'); i >= 0; i = buf.indexOf('PK\x03\x04', i + 4)) files++;
  assert.equal(files, Math.min(n, 20) + 1, 'one picture per slide, plus alt text.txt');
  assert.deepEqual(errs, []); await c.close();
});

test('Filipino screens leave slides and Bible text as they are, and stay on after a reload', async () => {
  const { c, p, errs } = await page();
  await p.goto(srv.url); await draft(p, 'John 3:16');
  const slideText = await p.locator('#stage').textContent();
  await p.click('header a.logo'); await p.waitForSelector('#home:not([hidden])');
  await p.click('[data-hlang="tl"]'); await p.waitForTimeout(400);
  assert.equal(await p.evaluate(() => document.documentElement.lang), 'fil');
  assert.match(await p.locator('#home').textContent(), /Tungkol sa DesignSlide/);
  assert.match(await p.locator('#toast').textContent(), /Filipino na ang mga screen/);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  assert.equal(await p.locator('#stage').textContent(), slideText, 'slides untouched');
  assert.match(await p.locator('#bar').textContent(), /Kasulatan/);
  // dropdowns are in Filipino too, while Bible book names stay as the translation has them
  await p.click('#bar [data-tab="el"]'); await p.click('#drawer [data-frame="circle"]'); await p.waitForSelector('#ctx [data-p="frame"]');
  assert.equal(await p.$eval('#ctx [data-p="frame"]', s => s.selectedOptions[0].textContent), 'Bilog');
  assert.match(await p.locator('#ctx [data-p="anim"]').textContent(), /Umaangat/);
  await p.click('#bar [data-tab="bible"]'); await p.waitForSelector('#drawer [data-bbook]');
  assert.equal(await p.$eval('#drawer [data-bbook] option[value="42"]', o => o.textContent), 'John');
  await p.reload(); await p.waitForSelector('#home:not([hidden])');
  assert.match(await p.locator('#home').textContent(), /Tungkol sa DesignSlide/);
  await Promise.all([p.waitForEvent('load'), p.click('[data-hlang="en"]')]); await p.waitForSelector('#home:not([hidden])');
  assert.match(await p.locator('#home').textContent(), /About DesignSlide/);
  assert.deepEqual(errs, []); await c.close();
});

test('installed app works offline: home, the app and a Bible already used', async () => {
  const { c, p, errs } = await page({ serviceWorkers: 'allow' });
  await p.goto(srv.url); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload();
  assert.ok(await p.evaluate(() => !!navigator.serviceWorker.controller));
  assert.equal(await p.evaluate(async () => (await (await fetch('manifest.webmanifest')).json()).name), 'DesignSlide');
  await p.click('#home [data-hcreate]').then(() => p.click('#home .hmm [data-hnew="wiz"]')); await p.selectOption('#wiz [data-btr]', 'KJV');
  await p.waitForFunction(() => /loved the world/.test(document.querySelector('#wiz').textContent), null, { timeout: 20000 });
  await c.setOffline(true); await p.reload(); await p.waitForSelector('#home .votd');
  await p.click('#home [data-hcreate]').then(() => p.click('#home .hmm [data-hnew="wiz"]'));
  await p.waitForFunction(() => /loved the world/.test(document.querySelector('#wiz').textContent), null, { timeout: 20000 });
  assert.deepEqual(errs.filter(e => !/net::|Failed to load|fonts/.test(e)), []); await c.close();
});

const QA_ANSWER = `**Yes. Forgiveness is at the heart of the gospel.** God forgives everyone who turns to Him (1 John 1:9), and He calls those He has forgiven to forgive others (Ephesians 4:32).

Jesus told Peter to forgive without limit (Matthew 18:21-22).

PASSAGES: Matthew 18:21-35; Ephesians 4:31-32; Colossians 3:13
RELATED: What is the unforgivable sin? | How do I know God has forgiven me?`;

test('Ask a question: passages without AI, then a streamed answer with linked verses, follow-ups and slides', async () => {
  const { c, p, errs } = await page();
  await p.goto(srv.url); await p.click('#askfab'); await p.waitForSelector('#qam:not([hidden]) .qwel');
  await p.fill('#qam [data-qin]', 'What does the Bible say about anxiety?'); await p.press('#qam [data-qin]', 'Enter');
  await p.waitForSelector('#qam .qn .tp', { timeout: 20000 });
  assert.ok((await p.locator('#qam .qn .tp').count()) >= 2);
  assert.equal(await p.locator('#qam [data-qkey]').count(), 1);

  const sent = [];
  await c.route('https://api.openai.com/**', async r => {
    sent.push(JSON.parse(r.request().postData()));
    const body = QA_ANSWER.match(/[\s\S]{1,40}/g).map(t => `data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`).join('') + 'data: [DONE]\n\n';
    await r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body });
  });
  await p.fill('#qam [data-qkey]', 'sk-test-aaaaaaaaaaaaaaaaaaaaaaaa'); await p.click('#qam [data-qkeysave]');
  await p.click('#qam [data-qnew]');
  assert.match(await p.textContent('#qam .qwho'), /ChatGPT/);
  await p.fill('#qam [data-qin]', 'Do I have to forgive?'); await p.click('#qam [data-qsend]');
  await p.waitForSelector('#qam .qact', { timeout: 20000 });
  assert.equal(sent[0].stream, true); assert.equal(sent[0].messages[0].role, 'system');
  assert.deepEqual(await p.locator('#qam .qa .qref').allTextContents(), ['1 John 1:9', 'Ephesians 4:32', 'Matthew 18:21-22']);
  assert.equal(await p.locator('#qam .qa .qps .tp').count(), 3);
  assert.ok(!(await p.textContent('#qam .qa')).includes('PASSAGES:'));
  await p.click('#qam .qa .qref >> nth=0'); await p.waitForSelector('#qam .qvs');
  assert.match(await p.textContent('#qam .qvs'), /confess/i);
  await p.click('#qam .qa .qrel .chip >> nth=0');
  await p.waitForFunction(() => document.querySelectorAll('#qam .qact').length === 2, null, { timeout: 20000 });
  assert.equal(sent[1].messages.length, 4); assert.equal(await p.locator('#qam .qrel').count(), 1);
  await p.click('#qam [data-qmake="1"]'); await p.waitForSelector('#wiz:not([hidden])');
  assert.match(await p.inputValue('#wiz [data-bref]'), /^Matthew 18:21/);
  assert.equal(await p.inputValue('#wTopic'), 'Do I have to forgive?');
  assert.deepEqual(errs, []); await c.close();
});
