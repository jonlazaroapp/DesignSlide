// Render the DesignSlide ads: square, portrait, story and wide pictures in the brand's look.
// Run from the repo root:  node marketing/source/render_ads.js
// Needs Playwright (the copy in tests/ works: NODE_PATH=tests/node_modules).
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..', '..'), OUT = path.join(ROOT, 'marketing', 'ads');
const B = path.join(ROOT, 'branding');
const img = f => `data:image/jpeg;base64,${fs.readFileSync(path.join(__dirname, 'screens', f)).toString('base64')}`;
const svg = f => fs.readFileSync(path.join(B, 'logo', f), 'utf8');
const sized = (s, w) => s.replace(/width="[^"]*" height="[^"]*"/, `style="width:${w}px;height:auto"`);
const font = `@font-face{font-family:'Archivo Black';src:url(data:font/ttf;base64,${fs.readFileSync(path.join(B, 'fonts', 'ArchivoBlack-Regular.ttf')).toString('base64')})}`;
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .06 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;
const BG = `radial-gradient(70% 60% at 6% -6%,rgba(242,179,61,.26),transparent 62%),radial-gradient(80% 70% at 104% 106%,rgba(91,70,230,.42),transparent 62%),${GRAIN},#121226`;
const URL_TEXT = 'jonlazaroapp.github.io/DesignSlide';
const logo = w => sized(svg('designslide-logo-for-dark-backgrounds.svg'), w);

const page = (w, h, body) => `<!DOCTYPE html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet"><style>${font}
*{box-sizing:border-box}html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;font-family:Inter,sans-serif;color:#eeedf6}
svg{display:block}.bg{position:relative;width:100%;height:100%;background:${BG};overflow:hidden}
h1{font-family:'Archivo Black';font-weight:400;line-height:1.02;margin:0;letter-spacing:-.01em}
.gold{color:#f2b33d}.slate{color:#a4a3bb}
.shot{border-radius:18px;box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.10);display:block}
.pill{display:inline-block;background:#f2b33d;color:#121226;font-weight:800;border-radius:999px}
.tag{display:inline-block;border:1.5px solid rgba(164,156,255,.55);color:#eeedf6;border-radius:999px;font-weight:600;background:rgba(18,18,38,.5)}
.foot{position:absolute;left:0;right:0;display:flex;align-items:center;justify-content:space-between}
</style></head><body>${body}</body></html>`;

const ads = [];

// 1. Square post: the promise and the editor
ads.push(['01-square-bible-passage-in.png', 1080, 1080, page(1080, 1080, `<div class="bg">
  <div style="position:absolute;left:80px;top:78px">${logo(300)}</div>
  <h1 style="position:absolute;left:80px;top:170px;width:920px;font-size:86px">Bible passage in,<br><span class="gold">beautiful slides out.</span></h1>
  <p style="position:absolute;left:80px;top:376px;width:880px;margin:0;font-size:31px;line-height:1.4;color:#c9c8dc">Type a passage. Get a full Message or Bible study, ready to present, in moments.</p>
  <img class="shot" src="${img('editor.jpg')}" style="position:absolute;left:80px;top:500px;width:1100px">
  <div style="position:absolute;left:0;right:0;bottom:0;height:230px;background:linear-gradient(transparent,#121226 70%)"></div>
  <div class="foot" style="bottom:56px;padding:0 80px;justify-content:flex-start;gap:18px">
    <span class="pill" style="font-size:28px;padding:16px 30px">Free to use</span>
    <span style="font-size:27px;font-weight:600;background:rgba(18,18,38,.85);padding:12px 18px;border-radius:12px">${URL_TEXT}</span></div>
</div>`)]);

// 2. Portrait post: how it works in three steps
const step = (n, t, d) => `<div style="display:flex;gap:26px;align-items:flex-start"><span class="pill" style="flex:none;width:64px;height:64px;font-size:32px;display:grid;place-items:center">${n}</span>
  <div><b style="font-size:36px;display:block;margin-bottom:6px">${t}</b><span class="slate" style="font-size:27px;line-height:1.35">${d}</span></div></div>`;
ads.push(['02-portrait-how-it-works.png', 1080, 1350, page(1080, 1350, `<div class="bg" style="padding:80px">
  ${logo(280)}
  <h1 style="font-size:78px;margin:44px 0 50px">Sunday's slides,<br><span class="gold">done before Saturday.</span></h1>
  <div style="display:grid;gap:40px">
    ${step(1, 'Type a passage', 'Psalm 23, John 3:16-21, or a topic like "anxiety".')}
    ${step(2, 'Pick a look', 'Colours, lettering and a background drawn from the passage.')}
    ${step(3, 'Present or export', 'Full screen, PowerPoint, a handout or pictures for social media.')}
  </div>
  <div style="position:absolute;left:80px;right:80px;bottom:150px;display:grid;grid-template-columns:repeat(3,1fr);gap:16px">
    ${['slide-title.jpg', 'slide-reading.jpg', 'slide-key-verse.jpg', 'slide-point.jpg', 'slide-reflect.jpg', 'slide-prayer.jpg'].map(f => `<img class="shot" style="width:100%;border-radius:12px" src="${img(f)}">`).join('')}</div>
  <div class="foot" style="bottom:64px;padding:0 80px"><span style="font-size:27px;font-weight:600">${URL_TEXT}</span><span class="gold" style="font-size:27px;font-weight:700">Free · no sign-up</span></div>
</div>`)]);

// 3. Story / Reel cover: one passage, a whole set of slides
const fan = ['slide-title.jpg', 'slide-reading.jpg', 'slide-key-verse.jpg', 'slide-point.jpg', 'slide-reflect.jpg', 'slide-prayer.jpg'];
ads.push(['03-story-one-passage.png', 1080, 1920, page(1080, 1920, `<div class="bg" style="text-align:center">
  <div style="position:absolute;top:150px;left:0;right:0;display:flex;justify-content:center">${logo(340)}</div>
  <p class="gold" style="position:absolute;top:300px;left:0;right:0;margin:0;font-size:34px;font-weight:700;letter-spacing:.18em">YOU TYPE</p>
  <h1 style="position:absolute;top:350px;left:0;right:0;font-size:120px">Psalm 23</h1>
  <p class="gold" style="position:absolute;top:530px;left:0;right:0;margin:0;font-size:34px;font-weight:700;letter-spacing:.18em">YOU GET</p>
  ${fan.map((f, i) => `<img class="shot" src="${img(f)}" style="position:absolute;width:700px;left:${190 + (i % 2 ? 60 : -60)}px;top:${610 + i * 102}px;transform:rotate(${i % 2 ? 3 : -3}deg);border-radius:14px">`).join('')}
  <p style="position:absolute;bottom:250px;left:60px;right:60px;margin:0;font-size:40px;font-weight:700;line-height:1.3">Title, reading, key verse, points,<br>questions and a prayer.</p>
  <div style="position:absolute;bottom:120px;left:0;right:0"><span class="pill" style="font-size:36px;padding:22px 44px">Try it free</span></div>
  <p style="position:absolute;bottom:56px;left:0;right:0;margin:0;font-size:28px;font-weight:600;color:#c9c8dc">${URL_TEXT}</p>
</div>`)]);

// 4. Square post: what's included
const tags = ['Free, no sign-up', '8 Bible translations', 'English · Spanish · Tagalog', 'PowerPoint export', 'Works offline', 'Presenter view', 'Printable handouts', 'Social media pictures', 'Study questions', 'Verse of the day'];
ads.push(['04-square-made-for-ministry.png', 1080, 1080, page(1080, 1080, `<div class="bg" style="padding:80px">
  ${logo(280)}
  <p class="gold" style="font-size:26px;font-weight:800;letter-spacing:.16em;margin:40px 0 14px">THE CANVA FOR BIBLE STUDY</p>
  <h1 style="font-size:70px;margin:0 0 22px;white-space:nowrap">Made for everyone<br>who <span class="gold">shares the Gospel.</span></h1>
  <p class="slate" style="font-size:29px;line-height:1.4;margin:0 0 36px;width:900px">Bible study and church leaders, preachers, evangelists, teachers and youth workers. Less time on design, more time on the Message.</p>
  <div style="display:flex;flex-wrap:wrap;gap:16px">${tags.map(t => `<span class="tag" style="font-size:27px;padding:13px 24px">${t}</span>`).join('')}</div>
  <div class="foot" style="bottom:64px;padding:0 80px"><span style="font-size:28px;font-weight:600">${URL_TEXT}</span><span class="pill" style="font-size:26px;padding:14px 26px">Free to use</span></div>
</div>`)]);

// 5. Wide picture: church announcement screen, Facebook or YouTube
ads.push(['05-wide-announcement-1920x1080.png', 1920, 1080, page(1920, 1080, `<div class="bg">
  <div style="position:absolute;left:120px;top:120px;width:860px">${logo(380)}
    <p class="gold" style="font-size:30px;font-weight:800;letter-spacing:.16em;margin:50px 0 18px">THE CANVA FOR BIBLE STUDY</p>
    <h1 style="font-size:80px;margin:0 0 34px;white-space:nowrap">Bible passage in,<br><span class="gold">beautiful slides out.</span></h1>
    <p style="font-size:36px;line-height:1.4;color:#c9c8dc;margin:0 0 50px">Slides, posts and handouts for church leaders, preachers, evangelists and anyone who shares the Gospel. Free.</p>
    <span class="pill" style="font-size:36px;padding:22px 44px">Try it free</span>
    <p style="font-size:34px;font-weight:600;margin:40px 0 0">${URL_TEXT}</p></div>
  <img class="shot" src="${img('slide-key-verse.jpg')}" style="position:absolute;left:1050px;top:130px;width:800px;transform:rotate(2deg)">
  <img class="shot" src="${img('slide-title.jpg')}" style="position:absolute;left:1090px;top:510px;width:800px;transform:rotate(-2deg)">
</div>`)]);

// 6. Square post: the Canva for Bible study
const makes = ['Message slides', 'Bible study slides', 'Verse pictures', 'Social media posts', 'Printable handouts', 'Church templates'];
ads.push(['06-square-canva-for-bible-study.png', 1080, 1080, page(1080, 1080, `<div class="bg" style="padding:80px">
  ${logo(280)}
  <h1 style="font-size:96px;margin:50px 0 26px">The Canva for<br><span class="gold">Bible study.</span></h1>
  <p style="font-size:31px;line-height:1.4;color:#c9c8dc;margin:0 0 34px;width:900px">A design app made for church leaders, preachers, evangelists and anyone who wants to share the Gospel.</p>
  <div style="display:flex;flex-wrap:wrap;gap:14px;width:920px">${makes.map(t => `<span class="tag" style="font-size:26px;padding:12px 22px">${t}</span>`).join('')}</div>
  <img class="shot" src="${img('slide-key-verse.jpg')}" style="position:absolute;left:500px;top:690px;width:540px;transform:rotate(-3deg);border-radius:14px">
  <div class="foot" style="bottom:64px;padding:0 80px;justify-content:flex-start;flex-direction:column;align-items:flex-start;gap:14px">
    <span class="pill" style="font-size:28px;padding:16px 30px">Free to use</span>
    <span style="font-size:26px;font-weight:600">${URL_TEXT}</span></div>
</div>`)]);

// 7. Story: who it is for
const who = ['Bible study leaders', 'Church leaders', 'Preachers', 'Evangelists', 'Anyone sharing the Gospel'];
ads.push(['07-story-canva-for-bible-study.png', 1080, 1920, page(1080, 1920, `<div class="bg" style="text-align:center">
  <div style="position:absolute;top:150px;left:0;right:0;display:flex;justify-content:center">${logo(340)}</div>
  <h1 style="position:absolute;top:320px;left:0;right:0;font-size:116px">The Canva for<br><span class="gold">Bible study.</span></h1>
  <p class="gold" style="position:absolute;top:640px;left:0;right:0;margin:0;font-size:32px;font-weight:800;letter-spacing:.18em">MADE FOR</p>
  <div style="position:absolute;top:710px;left:90px;right:90px;display:flex;flex-direction:column;align-items:center;gap:14px">${who.map(t => `<span class="tag" style="font-size:38px;padding:14px 34px">${t}</span>`).join('')}</div>
  <img class="shot" src="${img('slide-title.jpg')}" style="position:absolute;left:120px;top:1250px;width:520px;transform:rotate(-4deg);border-radius:14px">
  <img class="shot" src="${img('slide-prayer.jpg')}" style="position:absolute;left:440px;top:1330px;width:520px;transform:rotate(3deg);border-radius:14px">
  <div style="position:absolute;bottom:130px;left:0;right:0"><span class="pill" style="font-size:36px;padding:22px 44px">Try it free</span></div>
  <p style="position:absolute;bottom:60px;left:0;right:0;margin:0;font-size:28px;font-weight:600;color:#c9c8dc">${URL_TEXT}</p>
</div>`)]);

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  fs.mkdirSync(OUT, { recursive: true });
  for (const [file, w, h, html] of ads) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.setContent(html, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(250);
    await p.screenshot({ path: path.join(OUT, file) }); await p.close();
    console.log('made', file);
  }
  await b.close();
})();
