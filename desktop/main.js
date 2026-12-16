// DesignSlide for the desktop: the same app as the website, in its own window, working offline.
const { app, BrowserWindow, Menu, protocol, net, shell, session, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const APP_DIR = path.join(__dirname, 'app');
const ORIGIN = 'app://designslide';
const SITE = 'https://jonlazaroapp.github.io/DesignSlide/';
const GITHUB = 'https://github.com/jonlazaroapp/DesignSlide';
const PPTX = path.join(__dirname, 'node_modules', 'pptxgenjs', 'dist', 'pptxgen.bundle.js');
const MEDIAPIPE = path.join(__dirname, 'node_modules', '@mediapipe', 'tasks-vision');
// Fonts and the background-removal model, downloaded when the app was built (see prepare.js).
let OFFLINE = {};
try { OFFLINE = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'offline', 'index.json'), 'utf8')); } catch (e) {}

// app:// behaves like a real website origin, so saved presentations (IndexedDB), settings and the clipboard work.
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();

const TYPES = { '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.js': 'text/javascript' };

// Serve the app's own files.
async function serveApp(req) {
  let p = decodeURIComponent(new URL(req.url).pathname);
  if (p === '/' || p === '') p = '/index.html';
  const file = path.normalize(path.join(APP_DIR, p));
  if (!file.startsWith(APP_DIR + path.sep)) return new Response('Not found', { status: 404 });
  try {
    const buf = await fs.promises.readFile(file);
    return new Response(buf, { headers: { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' } });
  } catch (e) { return new Response('Not found', { status: 404 }); }
}

// Fonts come from Google Fonts. Keep a copy of each one the first time it loads, so the app looks right offline.
const CACHE = () => path.join(app.getPath('userData'), 'offline-cache');
const keyOf = url => path.join(CACHE(), crypto.createHash('sha1').update(url).digest('hex'));
async function cached(req) {
  const k = keyOf(req.url);
  try {
    const r = await net.fetch(req, { bypassCustomProtocolHandlers: true });
    if (r.ok) {
      const buf = Buffer.from(await r.arrayBuffer());
      const type = r.headers.get('content-type') || 'application/octet-stream';
      fs.promises.mkdir(CACHE(), { recursive: true }).then(() => Promise.all([fs.promises.writeFile(k, buf), fs.promises.writeFile(k + '.type', type)])).catch(() => {});
      return new Response(buf, { status: 200, headers: { 'content-type': type, 'access-control-allow-origin': '*' } });
    }
    return r;
  } catch (e) {
    try {
      const [buf, type] = await Promise.all([fs.promises.readFile(k), fs.promises.readFile(k + '.type', 'utf8')]);
      return new Response(buf, { headers: { 'content-type': type, 'access-control-allow-origin': '*' } });
    } catch (e2) { return new Response('', { status: 504 }); }
  }
}

const CORS = { 'access-control-allow-origin': '*' };
async function local(file, type) {
  return new Response(await fs.promises.readFile(file), { headers: { 'content-type': type, ...CORS } });
}

async function https(req) {
  const u = new URL(req.url);
  // Kept inside the app: fonts and the background-removal model.
  const off = req.method === 'GET' && OFFLINE[req.url];
  if (off) { try { return await local(path.join(APP_DIR, 'offline', off.file), off.type); } catch (e) {} }
  // Background removal: the MediaPipe library ships inside the app.
  const mp = u.hostname === 'cdn.jsdelivr.net' && u.pathname.match(/^\/npm\/@mediapipe\/tasks-vision@[^/]+\/(.+)$/);
  if (mp) {
    const file = path.normalize(path.join(MEDIAPIPE, mp[1]));
    if (file.startsWith(MEDIAPIPE + path.sep)) { try { return await local(file, TYPES[path.extname(file)] || 'application/octet-stream'); } catch (e) {} }
  }
  // PowerPoint export: the library ships inside the app.
  if (u.hostname === 'cdn.jsdelivr.net' && u.pathname.includes('/pptxgenjs')) {
    return new Response(await fs.promises.readFile(PPTX), { headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' } });
  }
  if (req.method === 'GET' && (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com')) return cached(req);
  // Everything else (ESV, API.Bible, OpenAI, photos) goes out as usual.
  return net.fetch(req, { bypassCustomProtocolHandlers: true });
}

// Remember where the window was.
const STATE = () => path.join(app.getPath('userData'), 'window.json');
function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(STATE(), 'utf8'));
    const on = screen.getAllDisplays().some(d => s.x >= d.bounds.x - 50 && s.y >= d.bounds.y - 50 && s.x < d.bounds.x + d.bounds.width && s.y < d.bounds.y + d.bounds.height);
    return on ? s : { width: s.width, height: s.height, maximized: s.maximized };
  } catch (e) { return { width: 1400, height: 900 }; }
}
function saveState(w) {
  try { fs.writeFileSync(STATE(), JSON.stringify({ ...w.getNormalBounds(), maximized: w.isMaximized() })); } catch (e) {}
}

const isExternal = url => /^(https?:|mailto:)/i.test(url);
let main = null;

function createWindow() {
  const s = loadState();
  main = new BrowserWindow({
    x: s.x, y: s.y, width: s.width || 1400, height: s.height || 900, minWidth: 900, minHeight: 600,
    title: 'DesignSlide', backgroundColor: '#121226', show: false,
    icon: path.join(APP_DIR, 'icons', 'icon-512.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true },
  });
  if (s.maximized) main.maximize();
  main.once('ready-to-show', () => main.show());
  main.on('close', () => saveState(main));
  main.on('closed', () => { main = null; });

  const wc = main.webContents;
  // Presenter view opens the audience window (a blob: page); allow it as a real window you can move to the projector.
  wc.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('blob:') || url === 'about:blank' || url.startsWith(ORIGIN)) {
      return { action: 'allow', overrideBrowserWindowOptions: { title: 'DesignSlide', backgroundColor: '#000000', autoHideMenuBar: true, icon: path.join(APP_DIR, 'icons', 'icon-512.png'), webPreferences: { contextIsolation: true, sandbox: true } } };
    }
    if (isExternal(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  wc.on('will-navigate', (ev, url) => {
    if (url.startsWith(ORIGIN)) return;
    ev.preventDefault();
    if (isExternal(url)) shell.openExternal(url);
  });
  main.loadURL(ORIGIN + '/index.html');
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  const open = url => () => shell.openExternal(url);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [
      { label: 'Home', accelerator: 'CmdOrCtrl+Shift+H', click: () => main?.webContents.executeJavaScript("location.hash = '#presentations'") },
      { type: 'separator' }, mac ? { role: 'close' } : { role: 'quit' } ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [
      { role: 'reload' }, { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' },
      { role: 'togglefullscreen' }, { type: 'separator' }, { role: 'toggleDevTools' } ] },
    { role: 'windowMenu' },
    { role: 'help', submenu: [
      { label: 'DesignSlide website', click: open(SITE) },
      { label: 'Send an idea or report a problem', click: open(GITHUB + '/issues') } ] },
  ]));
}

app.on('second-instance', () => { if (main) { if (main.isMinimized()) main.restore(); main.focus(); } });

app.whenReady().then(() => {
  protocol.handle('app', serveApp);
  session.defaultSession.protocol.handle('https', https);
  buildMenu();
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
