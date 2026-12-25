"""The instruments of the score (lib/fly/finish/flight/audio/score.js), made from nothing but NumPy.

    python art/finish/flight/build-band.py      (needs numpy and ffmpeg with libopus)

Writes public/finish/flight/audio/band.ogg, all notes one after the other, and band.json: where each one starts, how
long it is, its pitch (MIDI) and, for notes that are held, the part that repeats without a seam.
"""
import json, os, subprocess
import numpy as np

SR = 48000
OUT = os.path.join(os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')), 'public', 'finish', 'flight', 'audio')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(90)
TAU = 2 * np.pi
hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)

def T(sec): return np.arange(int(round(sec * SR))) / SR
def noise(n, ch=1): return rng.standard_normal((n, ch)) if ch > 1 else rng.standard_normal(n)
def band(x, lo, hi, order=2):
    X = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(x.shape[0], 1 / SR); f[0] = 1e-3
    g = 1 / np.sqrt(1 + (lo / f) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))
    return np.fft.irfft(X * (g[:, None] if x.ndim > 1 else g), x.shape[0], axis=0)
def unit(x): return x / np.sqrt((x ** 2).mean())
def pan(x, p): a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2)
def wide(x): return x if x.ndim > 1 else np.stack([x, x], 1)
def ends(x, a=.001, r=.03):
    e = np.ones(len(x)); i, j = int(a * SR), int(r * SR); e[:i] = np.linspace(0, 1, i); e[len(x) - j:] *= np.linspace(1, 0, j) ** 2; return x * (e[:, None] if x.ndim > 1 else e)
def bump(t, at, w): return np.exp(-((t - at) / w) ** 2)
def sweep(t, f0, f1, tau): return np.sin(TAU * (f1 * t + (f0 - f1) * tau * (1 - np.exp(-t / tau))))
def modes(t, freqs, decays, amps): return sum(a * np.sin(TAU * f * t + f) * np.exp(-t * d) for f, d, a in zip(freqs, decays, amps))
def room(sec, dark, pre):
    n = int(sec * SR); t = np.arange(n) / SR; ir = np.zeros((n, 2))
    for lo, hi, rt in [(110, 500, sec), (500, 2400, sec * .85), (2400, dark, sec * .55), (dark, 15000, sec * .25)]: ir += band(noise(n, 2), lo, hi, 1) * np.exp(-6.9 * t / rt)[:, None]
    ir[:int(pre * SR)] *= np.linspace(0, .12, int(pre * SR))[:, None]; return ir / np.sqrt((ir ** 2).sum(0)).mean()
def wet(x, ir, mix):
    x = wide(x); m = len(x) + len(ir); y = np.fft.irfft(np.fft.rfft(x, m, axis=0) * np.fft.rfft(ir, m, axis=0), m, axis=0)[:len(x)]; return x + y * mix
CLUB = room(.45, 5200, .006)

# ---- notes that are held: every partial makes whole turns in the loop, so it closes on itself ---------------------
def turns(f, sec): return np.maximum(1, np.round(f * sec)) / sec
def ensemble(midi, sec, voices, cents, cut, slope, tilt=1.0, sub=0., breath=0.):
    """A handful of analogue oscillators a few cents apart, left and right not the same ones, through a soft low-pass."""
    n = int(sec * SR); f = hz(midi); out = np.zeros((n, 2)); t = np.arange(n) / SR
    for v in range(voices):
        d = 2 ** (cents * (2 * v / max(1, voices - 1) - 1 + rng.uniform(-.12, .12)) / 1200); spec = np.zeros((n // 2 + 1, 2), complex); ph = rng.uniform(0, TAU)
        for k in range(1, int(min(11000, SR * .45) / f) + 1):
            i = int(round(f * d * k * sec)); a = k ** -tilt / np.sqrt(1 + (k * f / cut) ** (2 * slope)); spec[i] += a * np.exp(1j * (k * ph + .15 * k)) * n / 2
        x = np.fft.irfft(spec[:, 0], n); out += pan(x, np.clip((2 * v / max(1, voices - 1) - 1) * .85, -1, 1)) if voices > 1 else wide(x)
    if sub: out += wide(np.sin(TAU * turns(f, sec) * t)) * sub * np.sqrt((out ** 2).mean()) * 1.4
    slow = 1 + .1 * np.sin(TAU * t * turns(.4, sec)) + .06 * np.sin(TAU * t * turns(.9, sec) + 1); out *= slow[:, None]
    if breath: out = unit(out) + breath * unit(band(noise(n, 2), 1200, 7000, 1))
    return out

# ---- notes that are struck ----------------------------------------------------------------------------------------
def opened(midi, sec, base, peak, tau, decay, detune, square=0., drive=1., top=46):
    """A synthesiser string under a filter that snaps open and falls shut: every partial with its own envelope."""
    t = T(sec); f = hz(midi); out = np.zeros((len(t), 2)); cut = base + peak * np.exp(-t / tau)
    for side, d in ((-.55, -detune), (.55, detune), (0, 0)):
        g = f * 2 ** (d / 1200); x = np.zeros(len(t))
        for k in range(1, min(top, int(15000 / g)) + 1):
            a = (1 / k) * (1 - square * (k % 2 == 0)); x += a * np.sin(TAU * g * k * t + rng.uniform(0, .6)) / np.sqrt(1 + (k * g / cut) ** 5)
        out += pan(x, side)
    out = np.tanh(drive * out / 2.2) / drive; return ends(out * np.exp(-t * decay)[:, None] * np.minimum(1, t / .0015)[:, None], .001, .06)
def bass(midi):
    x = opened(midi, 1.6, 230, 1100, .12, 1.4, 4, square=.4, drive=1.5, top=40); t = T(1.6); return x + wide(np.sin(TAU * hz(midi) * t) * np.exp(-t * 1.9) * np.minimum(1, t / .006)) * .4

def drums():
    t = T(.5); kick = np.tanh(1.7 * (1.25 * sweep(t, 168, 47, .028) * np.exp(-t * 8.2) + .5 * np.exp(-t * 620) * noise(len(t)) + .16 * np.sin(TAU * 1700 * t) * np.exp(-t * 240)))
    t = T(.55); clap = band(noise(len(t), 2), 850, 7200, 1) * (sum(a * np.exp(-np.clip(t - o, 0, None) * 170) * (t >= o) for o, a in ((0, .7), (.011, .8), (.023, 1))) + .5 * np.exp(-np.clip(t - .024, 0, None) * 19) * (t >= .024))[:, None]
    clap = wet(clap + wide(.35 * np.sin(TAU * 196 * t) * np.exp(-t * 30)), CLUB, .5)
    def metal(sec, d, lo): t = T(sec); x = sum(np.sign(np.sin(TAU * f * t + f)) for f in (2050, 3090, 3690, 4570, 5410, 8010)) / 3 + noise(len(t)) * .9; return band(x, lo, 17000, 2) * np.exp(-t * d)
    hat, ring = pan(metal(.09, 62, 7200), .1), pan(metal(.34, 11, 6400), -.1)
    def shake(p, w): t = T(.11); return pan(band(noise(len(t)), 4300, 14000, 1) * (bump(t, p, w) + .35 * bump(t, p + .034, w * 1.4)), 0)
    def tom(f): t = T(1.1); return wet(1.3 * sweep(t, f * 1.7, f, .035) * np.exp(-t * 6) + modes(t, [f * 1.59, f * 2.14, f * 2.65], [11, 15, 19], [.35, .22, .12]) + band(noise(len(t)), 300, 3200, 1) * np.exp(-t * 75) * .6, CLUB, .55)
    t = T(.12); tick = modes(t, [1180, 1893, 2710], [60, 85, 120], [1, .5, .3]) + band(noise(len(t)), 2000, 9000, 1) * np.exp(-t * 500) * .5
    t = T(3.2); crash = band(noise(len(t), 2) + wide(sum(np.sin(TAU * f * t + 3 * np.sin(TAU * f * 1.41 * t)) for f in (2310, 3270, 4470, 5210)) * .25), 2100, 16000, 1) * (np.exp(-t * 2.1) * .8 + np.exp(-t * 14))[:, None]
    t = T(2.35); u = t / 2.35; rise = band(noise(len(t), 2), 900, 15000, 1) * (u ** 2.6)[:, None] + wide(np.sin(TAU * np.cumsum(240 * 2 ** (2.4 * u)) / SR) * u ** 3 * .22)
    t = T(2.4); drop = np.sin(TAU * np.cumsum(36.7 + 60 * np.exp(-t * 3.2)) / SR) * np.exp(-t * 1.5) * np.minimum(1, t / .004)
    return {'kick': wide(kick), 'clap': clap, 'hat': hat, 'open': ring, 'shake-1': shake(.02, .013), 'shake-2': shake(.03, .02), 'tom-1': tom(98), 'tom-2': tom(73.4), 'tom-3': tom(55), 'tick': wide(tick), 'crash': crash, 'rise': rise, 'drop': wide(drop)}

# ---- write -------------------------------------------------------------------------------------------------------
EDGE = int(.1 * SR); table, strip, at = {}, [np.zeros((EDGE, 2))], EDGE
def put(name, x, level, midi=None, loop=None):
    global at
    x = wide(x) * level; x = np.tanh(x * 1.05) / 1.05
    e = {'from': round(at / SR, 5), 'sec': round(len(x) / SR, 5)}
    if midi is not None: e['midi'] = midi
    if loop: x = np.concatenate([x, x[:EDGE]]); e['loop'] = True
    table[name] = e; strip.extend([x, np.zeros((EDGE, 2))]); at += len(x) + EDGE
LOUD = 10 ** (-19 / 20)
for m in (50, 55, 60, 65, 70, 75, 80): put(f'pad-{m}', unit(ensemble(m, 5, 7, 13, 2600, 1.4, 1.0, sub=.12)), LOUD, m, True)
for m in (69, 74, 79, 84, 89): put(f'lead-{m}', unit(ensemble(m, 4, 5, 7, 3600, 1.8, 1.05, breath=.05)), LOUD, m, True)
for m in range(57, 91, 3): x = opened(m, .95, 420, 7600, .085, 3.4, 8); put(f'pluck-{m}', x / np.abs(x).max(), .8, m)
for m in (31, 35, 39, 43, 47, 51, 55): x = bass(m); put(f'bass-{m}', x / np.abs(x).max(), .85, m)
for name, x in drums().items(): put(name, ends(x, .0005, .02) / np.abs(x).max(), .88)
hall = room(2.6, 5600, .024); put('hall', hall / np.abs(hall).max(), .9)
pcm = (np.clip(np.concatenate(strip), -1, 1) * 32767).astype('<i2'); p = os.path.join(OUT, 'band.ogg')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', '128k', '-application', 'audio', p], input=pcm.tobytes(), check=True)
json.dump(table, open(os.path.join(OUT, 'band.json'), 'w'), indent=0, separators=(',', ':'))
print(f'{len(table)} notes, {at / SR:.1f} s, {os.path.getsize(p) // 1024} kB')
