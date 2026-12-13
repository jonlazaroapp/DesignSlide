// Shared helpers for the DesignSlide browser tests.
// Serves the app from the repo root on a free port, so no other server is needed.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || f.includes(`${path.sep}tests${path.sep}`)) { rsp.writeHead(404); return rsp.end(); }
      fs.readFile(f, (err, buf) => {
        if (err) { rsp.writeHead(404); return rsp.end(); }
        rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
        rsp.end(buf);
      });
    });
    srv.listen(0, '127.0.0.1', () => res({ url: `http://127.0.0.1:${srv.address().port}/`, close: () => new Promise(r => srv.close(r)) }));
  });
}

// CHROMIUM_PATH lets you point at a browser you already have.
const launch = () => chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

// The app loads PptxGenJS from jsDelivr; serve the local copy so the tests also run offline.
async function localPptx(ctx) {
  const file = require.resolve('pptxgenjs/dist/pptxgen.bundle.js');
  await ctx.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: file, contentType: 'text/javascript' }));
}

// Collect page errors (and console errors that are not expected network refusals).
function watchErrors(page, errs, ignore = /403|Failed to load resource/) {
  page.on('pageerror', e => errs.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !ignore.test(m.text())) errs.push(m.text()); });
  return errs;
}

const wizardReady = p => p.waitForFunction(() => document.querySelector('#wiz .vh'), null, { timeout: 20000 });
const deck = p => p.evaluate(() => JSON.parse(localStorage.getItem('designslide.v2')));

module.exports = { ROOT, OUT, serve, launch, localPptx, watchErrors, wizardReady, deck };
