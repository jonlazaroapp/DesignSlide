// Render the DesignSlide promo video: plays promo.html frame by frame and encodes an MP4 with ffmpeg.
// Run from the repo root:  NODE_PATH=tests/node_modules node marketing/video/render.js
// Make the music first with  python3 marketing/video/score.py  (it writes score.wav, which this adds).
// Add  --wide  for the 1920×1080 version (promo-wide.html), and  --preview  to make only a few still frames (in marketing/video/preview/).
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const DIR = __dirname, FPS = 30, PREVIEW = process.argv.includes('--preview'), WIDE = process.argv.includes('--wide');
const [W, H, PAGE] = WIDE ? [1920, 1080, 'promo-wide.html'] : [1080, 1920, 'promo.html'];
(async () => {
  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const p = await b.newPage({ viewport: { width: W, height: H } });
  await p.goto('file://' + path.join(DIR, PAGE), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  // load every typing frame once so swaps are instant
  await p.evaluate(() => Promise.all([...Array(9)].map((_, i) => new Promise(r => { const im = new Image(); im.onload = im.onerror = r; im.src = `frames-src/c_t0${i}.jpg`; }))));
  const dur = await p.evaluate(() => window.DURATION);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-frames-'));
  const times = PREVIEW ? [1.6, 4.4, 6.5, 9.5, 13.8, 17.5, 21.8, 26] : [...Array(Math.round(dur * FPS)).keys()].map(i => i / FPS);
  if (PREVIEW) fs.mkdirSync(path.join(DIR, 'preview'), { recursive: true });
  for (const [i, t] of times.entries()) {
    await p.evaluate(t => render(t), t);
    await p.evaluate(() => new Promise(r => requestAnimationFrame(() => r())));
    const file = PREVIEW ? path.join(DIR, 'preview', `t${t}.jpg`) : path.join(out, `f${String(i).padStart(5, '0')}.jpg`);
    await p.screenshot({ path: file, type: 'jpeg', quality: 92 });
  }
  await b.close();
  if (PREVIEW) return console.log('preview frames in marketing/video/preview/');
  const mp4 = path.join(DIR, `designslide-promo-${W}x${H}.mp4`);
  // the music and sound from score.py, levelled for social media (-14 LUFS); silence if there is no score
  const SCORE = path.join(DIR, 'score.wav');
  const AUDIO = fs.existsSync(SCORE) ? ['-i', SCORE, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11'] : ['-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000'];
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(out, 'f%05d.jpg'),
    ...AUDIO, '-shortest',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'slow', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '192k', mp4]);
  fs.rmSync(out, { recursive: true });
  console.log('made', mp4);
})();
