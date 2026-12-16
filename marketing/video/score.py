"""Music and sound for the DesignSlide promo video, made from scratch (no samples, nothing to license).

Writes score.wav (48 kHz stereo, 28 s). The timings follow the scenes in promo.html and promo-wide.html,
which share one timeline. Run from the repo root:  python3 marketing/video/score.py
Needs numpy. render.js adds the score to the videos.
"""
import os, wave
import numpy as np

SR, DUR = 48000, 28.0
N = int(SR * DUR)
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)           # dry mix
RL = np.zeros(N); RR = np.zeros(N)         # send to reverb

# scene starts, as in promo.html: s1 0, s2 3.1, s3 8.2, s4 10.8, s5 16.3, s6 19.8, s7 23.3
SCENES = [3.1, 8.2, 10.8, 16.3, 19.8, 23.3]
BEAT = 60 / 72                             # 72 beats a minute

def hz(name):
    """'D4' -> frequency."""
    notes = {'C': -9, 'C#': -8, 'D': -7, 'D#': -6, 'E': -5, 'F': -4, 'F#': -3, 'G': -2, 'G#': -1, 'A': 0, 'A#': 1, 'B': 2}
    n, o = name[:-1], int(name[-1])
    return 440.0 * 2 ** ((notes[n] + 12 * (o - 4)) / 12)

def put(sig, t0, gain=1.0, pan=0.0, send=0.3):
    """Add a mono signal at time t0 with equal-power pan (-1 left, 1 right) and a reverb send."""
    i = int(t0 * SR)
    if i >= N: return
    sig = sig[:N - i] * gain
    a = (pan + 1) * np.pi / 4
    gl, gr = np.cos(a), np.sin(a)
    L[i:i + len(sig)] += sig * gl; R[i:i + len(sig)] += sig * gr
    RL[i:i + len(sig)] += sig * gl * send; RR[i:i + len(sig)] += sig * gr * send

def env(n, a, r, hold=None):
    """Attack, hold, release envelope of n samples (seconds for a and r)."""
    e = np.ones(n); na, nr = int(a * SR), int(r * SR)
    if na: e[:na] = np.linspace(0, 1, na) ** 2
    if nr: e[-nr:] *= np.linspace(1, 0, nr) ** 2
    return e

def tt(d): return np.arange(int(d * SR)) / SR

# ---------- instruments ----------
def pad(notes, t0, t1, gain=.05):
    """Warm string pad: soft detuned additive tones, slow attack and release."""
    d = t1 - t0 + 1.6; t = tt(d)
    for k, nm in enumerate(notes):
        f = hz(nm)
        for det, pan in ((-.0035, -.6), (.0035, .6), (0, 0)):
            s = sum(np.sin(2 * np.pi * f * (1 + det) * h * t + h) / h ** 1.6 for h in range(1, 7))
            s *= 1 + .08 * np.sin(2 * np.pi * (.17 + .05 * k) * t)        # slow movement
            put(s * env(len(t), 1.1, 1.6), t0, gain / len(notes) ** .5, pan, .55)

def keys(nm, t0, gain=.11, d=2.4, pan=0.0):
    """Soft electric-piano note."""
    f, t = hz(nm), tt(d)
    s = (np.sin(2 * np.pi * f * t) * np.exp(-t * 2.2)
         + .35 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 4)
         + .12 * np.sin(2 * np.pi * 3.01 * f * t) * np.exp(-t * 7)
         + .05 * np.sin(2 * np.pi * 14 * f * t) * np.exp(-t * 40))     # small tine at the start
    s *= env(len(t), .004, .3)
    put(s, t0, gain, pan, .4)

def bell(nm, t0, gain=.09, pan=0.0):
    """Glass bell: inharmonic partials that ring out."""
    f, t = hz(nm), tt(3.0)
    s = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * dcy) for r, a, dcy in ((1, 1, 1.6), (2.0, .45, 2.4), (2.76, .3, 3.2), (5.4, .12, 6), (8.9, .05, 9)))
    s *= env(len(t), .002, .4)
    put(s, t0, gain, pan, .6)

def bass(nm, t0, t1, gain=.12):
    f = hz(nm); t = tt(t1 - t0 + .5)
    s = np.sin(2 * np.pi * f * t) + .25 * np.sin(2 * np.pi * 2 * f * t)
    put(s * env(len(t), .06, .5), t0, gain, 0, .05)

def kick(t0, gain=.22):
    t = tt(.45); f = 45 + 65 * np.exp(-t * 28)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 9)
    put(s, t0, gain, 0, .03)

def noise_band(d, lo, hi):
    """Noise limited to a frequency band (FFT shaping)."""
    n = int(d * SR); x = rng.standard_normal(n)
    X = np.fft.rfft(x); fr = np.fft.rfftfreq(n, 1 / SR)
    X *= ((fr > lo) & (fr < hi)) * 1.0
    y = np.fft.irfft(X, n); return y / (np.abs(y).max() + 1e-9)

def tick(t0, gain=.06, pan=0.0, bright=True):
    """Key click."""
    s = noise_band(.03, 2500 if bright else 1200, 9000 if bright else 5000) * np.exp(-tt(.03) * 180)
    put(s, t0, gain, pan, .1)

def shaker(t0, gain=.025, pan=.3):
    s = noise_band(.08, 5000, 14000) * np.sin(np.linspace(0, np.pi, int(.08 * SR))) ** 2
    put(s, t0, gain, pan, .15)

def whoosh(t_end, d=.7, gain=.07):
    """Airy rise that lands on a scene change."""
    t = tt(d); lo = noise_band(d, 200, 1500); hi = noise_band(d, 1500, 7000)
    p = (t / d) ** 2
    s = (lo * (1 - p) + hi * p) * np.sin(np.pi * np.clip(t / d, 0, 1) * .5) ** 3 * env(len(t), .02, .06)
    put(s, t_end - d + .05, gain, 0, .5)

def swell(t_end, d=1.2, gain=.05):
    """Reverse-cymbal-like swell into the end card."""
    t = tt(d); s = noise_band(d, 3000, 12000) * (t / d) ** 3 * env(len(t), 0, .03)
    put(s, t_end - d, gain, 0, .4)

def boom(t0, gain=.3):
    t = tt(2.2); f = 38 + 40 * np.exp(-t * 6)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 1.8)
    put(s, t0, gain, 0, .3)

# ---------- the music ----------
# chords: (start, end, pad notes, bass note, arpeggio notes)
CH = [
    (0.0, 3.1, ['D3', 'A3', 'C#4', 'E4', 'F#4'], None, None),                           # Dmaj9: the question
    (3.1, 5.65, ['B2', 'F#3', 'A3', 'D4'], None, ['B3', 'D4', 'F#4', 'A4']),             # Bm7: type a passage
    (5.65, 8.2, ['G2', 'D3', 'F#3', 'B3'], None, ['G3', 'B3', 'D4', 'F#4']),             # Gmaj7
    (8.2, 10.8, ['E3', 'B3', 'D4', 'G4'], 'E2', ['E4', 'G4', 'B4', 'D5']),               # Em7: pick a look
    (10.8, 13.55, ['D3', 'A3', 'D4', 'F#4'], 'D2', ['D4', 'F#4', 'A4', 'D5']),           # D: the whole Message
    (13.55, 16.3, ['B2', 'F#3', 'B3', 'D4'], 'B1', ['B3', 'D4', 'F#4', 'B4']),           # Bm
    (16.3, 18.05, ['G2', 'D3', 'G3', 'B3'], 'G1', ['G4', 'B4', 'D5', 'G5']),             # G: change anything
    (18.05, 19.8, ['A2', 'E3', 'A3', 'C#4'], 'A1', ['A4', 'C#5', 'E5', 'A5']),           # A
    (19.8, 21.55, ['B2', 'F#3', 'B3', 'D4'], 'B1', ['B4', 'D5', 'F#5', 'B5']),           # Bm: present it, share it
    (21.55, 23.3, ['A2', 'E3', 'A3', 'D4'], 'A1', ['A4', 'D5', 'E5', 'A5']),             # Asus4
    (23.3, 28.0, ['D2', 'A2', 'D3', 'F#3', 'A3', 'E4'], 'D1', None),                     # Dadd9: the Canva for Bible study
]
for a, b, p, bs, arp in CH:
    pad(p, a, b, .06 if a < 10.8 else .075)
    if bs: bass(bs, a, b, .10 if a < 23.3 else .14)
    if arp:                                                                            # eighth notes, up and down
        step, pat = BEAT / 2, [0, 1, 2, 3, 2, 1, 2, 3]
        k, t = 0, a
        while t < b - .05:
            g = .045 if a < 8.2 else .06 if a < 10.8 else .075
            keys(arp[pat[k % 8]], t, g * (1.15 if k % 2 == 0 else .85), 1.6, -.35 + .7 * (k % 4) / 3)
            k += 1; t += step

# gentle pulse from the slides to the end card
t = 10.8
while t < 23.25:
    kick(t, .16 if t < 16.3 else .2)
    if t >= 16.3: shaker(t + BEAT / 2, .03)
    t += BEAT

# ---------- scoring: sounds that follow what happens on screen ----------
for i, nm in enumerate(['A4', 'D5', 'F#5', 'A5']):                 # 1. the four words of the question
    keys(nm, .3 + i * .32, .14, 2.6, -.3 + .2 * i)
for k in range(1, 9):                                              # 2. typing "Psalm 23": one click per letter
    tick(3.1 + 1.0 + .3 * k, .07, -.1 + .05 * (k % 3))
bell('F#5', 6.55, .08, .2); bell('A5', 6.75, .06, -.2)            #    the passage appears
whoosh(8.2); whoosh(10.8, .8, .08); whoosh(16.3); whoosh(19.8)     # scene changes
whoosh(3.1, .6, .05)
for i, nm in enumerate(['D5', 'E5', 'F#5', 'A5', 'B5', 'D6', 'E6', 'F#6']):   # 4. a chime for each slide, rising
    bell(nm, 10.8 + .5 + i * .38, .075, -.5 + i / 7)
keys('D5', 16.3 + .6, .07); keys('A5', 16.3 + 1.0, .05)          # 5. the editor arrives
bell('B5', 19.8 + .5, .06, .3)                                    # 6. the phone slides in
for i in range(5):                                                #    a tick for each label
    tick(19.8 + 1 + i * .22, .045, -.4 + .2 * i)
swell(23.3); boom(23.3 + .5, .28)                                 # 7. the end card
for i, nm in enumerate(['D5', 'F#5', 'A5', 'D6']):                #    the headline and "Try it free"
    bell(nm, 23.3 + .5 + i * .09, .06, -.3 + .2 * i)
bell('A6', 23.3 + 1.3, .05, .3); bell('E6', 23.3 + 1.5, .04, -.3)
for i, nm in enumerate(['D4', 'A4', 'D5', 'F#5', 'A5']):
    keys(nm, 23.3 + .5 + i * .06, .07, 4.0)

# ---------- reverb (a soft hall) and master ----------
def hall(x, seed):
    g = np.random.default_rng(seed); n = int(2.6 * SR); t = np.arange(n) / SR
    ir = g.standard_normal(n) * np.exp(-t * 2.6)
    ir[:int(.012 * SR)] = 0                                        # small pre-delay
    m = len(x) + n; F = 1 << (m - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, F) * np.fft.rfft(ir, F), F)[:len(x)]
    return y / (np.abs(ir).sum() ** .5)

outL = L + .55 * hall(RL, 1); outR = R + .55 * hall(RR, 2)
fade = np.ones(N); nf = int(1.4 * SR); fade[-nf:] = np.linspace(1, 0, nf) ** 1.5
fade[:int(.02 * SR)] = np.linspace(0, 1, int(.02 * SR))
out = np.stack([outL, outR], 1) * fade[:, None]
out = np.tanh(out / np.abs(out).max() * 1.1) * .89                # gentle limiting

path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'score.wav')
with wave.open(path, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((out * 32767).astype('<i2').tobytes())
print('made', path)
