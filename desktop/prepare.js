// Copies the web app (index.html, the Bibles, icons) into desktop/app so Electron can serve it,
// and downloads what the app would otherwise fetch from the internet (fonts, the background-removal model),
// so the desktop app works offline from the very first time it opens.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..'), APP = path.join(__dirname, 'app'), OFF = path.join(APP, 'offline');
const KEEP = path.join(__dirname, '.offline-cache');   // downloads kept between builds

// What the app loads from the internet, besides Bible APIs, AI and photo search (those need a connection anyway).
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const FONT_CSS = [...new Set(html.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"'\s<>]+/g) || [])].map(u => u.replace(/&amp;/g, '&'));
const MODELS = [...new Set(html.match(/https:\/\/storage\.googleapis\.com\/mediapipe-models\/[^"'\s<>]+\.tflite/g) || [])];
// The same browser the app runs in, so Google Fonts sends woff2 files.
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

const sha = s => crypto.createHash('sha1').update(s).digest('hex');
async function get(url) {
  const keep = path.join(KEEP, sha(url));
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA } });
      if (!r.ok) throw new Error(r.status + ' ' + url);
      const buf = Buffer.from(await r.arrayBuffer());
      fs.mkdirSync(KEEP, { recursive: true });
      fs.writeFileSync(keep, buf); fs.writeFileSync(keep + '.type', r.headers.get('content-type') || '');
      return { buf, type: r.headers.get('content-type') || 'application/octet-stream' };
    } catch (e) { if (i === 2) { if (fs.existsSync(keep)) return { buf: fs.readFileSync(keep), type: fs.readFileSync(keep + '.type', 'utf8') }; throw e; } }
  }
}

async function main() {
  fs.rmSync(APP, { recursive: true, force: true });
  fs.mkdirSync(OFF, { recursive: true });
  for (const f of ['index.html', 'manifest.webmanifest']) fs.copyFileSync(path.join(ROOT, f), path.join(APP, f));
  for (const d of ['bible', 'icons']) fs.cpSync(path.join(ROOT, d), path.join(APP, d), { recursive: true });
  fs.mkdirSync(path.join(__dirname, 'build'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'icons', 'icon-512.png'), path.join(__dirname, 'build', 'icon.png'));

  // index.json: web address -> the file kept inside the app, with its type.
  const index = {};
  const save = (url, { buf, type }) => { const f = sha(url); fs.writeFileSync(path.join(OFF, f), buf); index[url] = { file: f, type }; };
  let fonts = 0, bytes = 0;
  for (const css of FONT_CSS) {
    const got = await get(css); save(css, got);
    const files = [...new Set(got.buf.toString('utf8').match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g) || [])];
    for (let i = 0; i < files.length; i += 8) {
      await Promise.all(files.slice(i, i + 8).map(async u => { const g = await get(u); save(u, g); fonts++; bytes += g.buf.length; }));
    }
  }
  for (const m of MODELS) { const g = await get(m); save(m, g); bytes += g.buf.length; }
  fs.writeFileSync(path.join(OFF, 'index.json'), JSON.stringify(index));
  console.log(`Copied the app into desktop/app, with ${fonts} font files and ${MODELS.length} model(s) for offline use (${(bytes / 1048576).toFixed(1)} MB)`);
}

main().catch(e => { console.error('Could not prepare the app:', e.message); process.exit(1); });
