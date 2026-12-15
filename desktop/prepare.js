// Copies the web app (index.html, the Bibles, icons) into desktop/app so Electron can serve it.
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), APP = path.join(__dirname, 'app');
fs.rmSync(APP, { recursive: true, force: true });
fs.mkdirSync(APP, { recursive: true });
for (const f of ['index.html', 'manifest.webmanifest']) fs.copyFileSync(path.join(ROOT, f), path.join(APP, f));
for (const d of ['bible', 'icons']) fs.cpSync(path.join(ROOT, d), path.join(APP, d), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'icons', 'icon-512.png'), path.join(__dirname, 'build', 'icon.png'));
console.log('Copied the app into desktop/app');
