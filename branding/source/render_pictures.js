// Render the DesignSlide branding pictures: PNGs of every logo, social media images, the palette and a brand sheet.
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const B = process.argv[2], FONT = process.argv[3];
const L = f => fs.readFileSync(path.join(B, 'logo', f), 'utf8');
const font = `@font-face{font-family:'Archivo Black';src:url(data:font/ttf;base64,${fs.readFileSync(FONT).toString('base64')})}`;
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .06 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;
const BG = `radial-gradient(70% 90% at 6% -6%,rgba(242,179,61,.24),transparent 62%),radial-gradient(80% 100% at 104% 106%,rgba(91,70,230,.38),transparent 62%),${GRAIN},#121226`;
const page = (w, h, body, css = '') => `<!DOCTYPE html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet"><style>${font}
html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;font-family:Inter,sans-serif;color:#eeedf6}svg{display:block}${css}</style></head><body>${body}</body></html>`;

(async () => {
  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const shot = async (file, w, h, html, transparent = false) => {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.setContent(html, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await p.screenshot({ path: file, omitBackground: transparent }); await p.close();
  };
  // PNGs of each logo, on a transparent background
  for (const f of fs.readdirSync(path.join(B, 'logo')).filter(f => f.endsWith('.svg'))) {
    const s = L(f), [, vw, vh] = s.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
    const W = f.includes('app-icon') ? 1024 : f.includes('mark') ? 1024 : f.includes('stacked') ? 1600 : 2400, H = Math.round(W * vh / vw);
    await shot(path.join(B, 'logo', 'png', f.replace('.svg', '.png')), W, H, page(W, H, s.replace(/width="[^"]*" height="[^"]*"/, `width="${W}" height="${H}"`)), true);
  }
  // social media: profile picture, X header, Facebook cover
  const markG = L('designslide-mark-gold.svg'), logoD = L('designslide-logo-for-dark-backgrounds.svg');
  const sized = (s, w) => s.replace(/width="[^"]*" height="[^"]*"/, `width="${w}" height="auto" style="width:${w}px;height:auto"`);
  await shot(path.join(B, 'social', 'profile-picture-1080.png'), 1080, 1080, page(1080, 1080, `<div class="bg">${sized(markG, 720)}</div>`, `.bg{width:100%;height:100%;background:${BG};display:grid;place-items:center}`));
  const banner = (w, h, lw, tag) => page(w, h, `<div class="bg"><div>${sized(logoD, lw)}<p style="margin:${Math.round(h * .03)}px 0 0;font:500 ${Math.round(h * .07)}px Inter;color:#c9c8dc">${tag}</p></div></div>`, `.bg{width:100%;height:100%;background:${BG};display:grid;place-items:center;text-align:center}.bg svg{margin:0 auto}`);
  await shot(path.join(B, 'social', 'x-header-1500x500.png'), 1500, 500, banner(1500, 500, 720, 'Bible passage in, beautiful slides out.'));
  await shot(path.join(B, 'social', 'facebook-cover-1640x624.png'), 1640, 624, banner(1640, 624, 760, 'Bible passage in, beautiful slides out.'));
  // the colour palette
  const C = [['Night navy', '#121226', 'Backgrounds, the app bar, text on gold'], ['Glory gold', '#f2b33d', 'The logo, main buttons, highlights'], ['Royal violet', '#a49cff', 'Links and accents on dark'], ['Deep royal', '#3b2bd9', 'Links and accents on light'], ['Glow violet', '#5b46e6', 'The soft glow in backgrounds'], ['Ember', '#ff6b4a', 'Rare warm accents'], ['Linen', '#efe9de', 'Light backgrounds'], ['Mist', '#eeedf6', 'Text on navy'], ['Slate', '#a4a3bb', 'Quiet text on navy']];
  const sw = C.map(([n, h, u]) => `<div class="s"><i style="background:${h}"></i><b>${n}</b><code>${h}</code><small>${u}</small></div>`).join('');
  await shot(path.join(B, 'colors', 'palette.png'), 1600, 640, page(1600, 640, `<div class="w"><h1>DesignSlide colours</h1><div class="g">${sw}</div></div>`,
    `.w{width:100%;height:100%;box-sizing:border-box;padding:60px 70px;background:${BG}}h1{font:400 44px 'Archivo Black';margin:0 0 36px}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:26px 34px}.s{display:grid;grid-template-columns:120px 1fr;grid-template-rows:auto auto 1fr;column-gap:20px}.s i{grid-row:1/4;height:120px;border-radius:18px;border:1px solid rgba(255,255,255,.15)}.s b{font-size:22px}.s code{font:600 18px ui-monospace,monospace;color:#f2b33d;margin-top:4px}.s small{font-size:16px;color:#a4a3bb;margin-top:6px}`));
  // a one-page brand sheet
  const logoL = L('designslide-logo-for-light-backgrounds.svg');
  await shot(path.join(B, 'designslide-brand-sheet.png'), 1600, 780, page(1600, 780, `<div class="w">
   <div class="hd">${sized(logoD, 520)}<p>Brand sheet · ${new Date().toISOString().slice(0, 10)}</p></div>
   <div class="row"><div class="card dark">${sized(logoD, 420)}</div><div class="card light">${sized(logoL, 420)}</div><div class="card dark sm">${sized(markG, 150)}</div><div class="card icon">${L('designslide-app-icon.svg').replace(/width="[^"]*" height="[^"]*"/, 'width="150" height="150"')}</div></div>
   <div class="row2"><div><h2>Type</h2><div class="t1">Archivo Black</div><p>The logo and panel headlines only.</p><div class="t2">Inter</div><p>Everything else: buttons, menus and body text, in sentence case.</p></div>
   <div><h2>Colour</h2><div class="cs">${C.slice(0, 6).map(([n, h]) => `<span><i style="background:${h}"></i>${n}<code>${h}</code></span>`).join('')}</div></div>
   <div><h2>Voice</h2><p>Warm, plain and humble. Say <b>Message</b>, not "sermon". Invite, never pressure: support is "only if you feel led to".</p><h2 style="margin-top:22px">Tagline</h2><p class="tg">Bible passage in, beautiful slides out.</p></div></div></div>`,
   `.w{width:100%;height:100%;box-sizing:border-box;padding:50px 64px;background:${BG}}.hd{display:flex;align-items:center;justify-content:space-between}.hd p{color:#a4a3bb;font-size:18px}
   .row{display:grid;grid-template-columns:1.6fr 1.6fr 1fr 1fr;gap:20px;margin:34px 0 40px}.card{height:220px;border-radius:20px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.1)}.dark{background:#0f0f22}.light{background:#efe9de}.icon{background:rgba(255,255,255,.04)}.icon svg{border-radius:28px;box-shadow:0 18px 40px -16px #000}
   .row2{display:grid;grid-template-columns:1fr 1fr 1fr;gap:44px}h2{font:400 24px 'Archivo Black';margin:0 0 14px;color:#f2b33d}p{font-size:18px;line-height:1.5;color:#c9c8dc;margin:4px 0 14px}.t1{font:400 40px 'Archivo Black'}.t2{font:600 36px Inter;margin-top:10px}
   .cs{display:grid;grid-template-columns:1fr 1fr;gap:14px}.cs span{display:grid;grid-template-columns:48px 1fr;column-gap:12px;font-size:17px;align-items:center}.cs i{grid-row:1/3;width:48px;height:48px;border-radius:12px;border:1px solid rgba(255,255,255,.15)}.cs code{font:13px ui-monospace,monospace;color:#a4a3bb}.tg{font:400 24px 'Archivo Black';color:#fff}`));
  await b.close(); console.log('ok');
})();
