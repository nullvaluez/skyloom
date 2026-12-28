"""What the sounds of foot/ are made with: small tools, the things one hears (cloth, blows, steel, webbing), and the writer. The same seed gives the same sounds.
The small tools are those of art/finish/flight/build-audio.py."""
import json, os, subprocess
import numpy as np

SR = 48000
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
rng = np.random.default_rng(27)
TAU = 2 * np.pi

# ---- small tools ---------------------------------------------------------------------------------
def T(sec): return np.arange(int(sec * SR)) / SR
def noise(n, ch=1): return rng.standard_normal((n, ch)) if ch > 1 else rng.standard_normal(n)
def band(x, lo, hi, order=2):
    X = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(x.shape[0], 1 / SR); f[0] = 1e-3
    g = 1 / np.sqrt(1 + (lo / f) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))
    return np.fft.irfft(X * (g[:, None] if x.ndim > 1 else g), x.shape[0], axis=0)
def unit(x): return x / np.sqrt((x ** 2).mean())
def pan(x, p): a = (np.clip(p, -1, 1) + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2)
def wide(x): return x if x.ndim > 1 else np.stack([x, x], 1)
def swell(n, lo, hi, depth): s = band(noise(n), lo, hi, 1); return np.exp(depth * s / s.std())
def rise(t, a): return 1 - np.exp(-t / a)
def fade(x, a=.001, r=.02):
    n = x.shape[0]; e = np.ones(n); a, r = int(a * SR), int(r * SR); e[:a] = np.linspace(0, 1, a); e[n - r:] *= np.linspace(1, 0, r) ** 2; return x * e[:, None]
def modes(t, freqs, decays, amps): return sum(a * np.sin(TAU * f * t + f) * np.exp(-t * d) for f, d, a in zip(freqs, decays, amps)) * np.clip(t / .0006, 0, 1)
def falls(t, f0, f1, tau): return np.sin(TAU * (f1 * t + (f0 - f1) * tau * (1 - np.exp(-t / tau))))
def put(out, x, at, level=1., side=None):
    i = int(at * SR); x = wide(x) if side is None else pan(x, side); m = min(len(x), len(out) - i)
    if m > 0: out[i:i + m] += level * x[:m]

# ---- what a parachute is made of ---------------------------------------------------------------------
def clap(hard=1., big=1.):
    """Nylon that snaps straight: the pressure of the cloth itself (an N as long as it is wide), the crackle of its coating, and what is left as it shivers."""
    m = int(.0016 * big * SR); n = int(.085 * SR); u = np.arange(n) / SR; x = np.zeros(n)
    x[:m] = np.linspace(1, -1, m) * np.minimum(1, np.minimum(np.arange(m), np.arange(m)[::-1]) / 5)
    crackle = band(noise(n), 1100 / big, 8200, 1) * np.exp(-u * 210 / big); shiver = band(noise(n), 240 / big, 900 / big, 1) * np.exp(-u * 62 / big) * (1 + .6 * np.sin(TAU * 96 / big * u))
    return hard * (1.1 * x + .42 * crackle / np.abs(crackle).max() + .5 * shiver / np.abs(shiver).max())
def thump(sec, f0, f1, tau, dies, drive=2.2):
    """A blow in the chest: it falls, and is bent a little so that a small loudspeaker has something of it too."""
    t = T(sec); return np.tanh(drive * falls(t, f0, f1, tau) * np.exp(-t * dies) * np.minimum(1, t / .004)) / np.tanh(drive)
def snap(pitch):
    """A rubber band that lets go of a bunch of lines."""
    t = T(.05); return modes(t, [1750 * pitch, 2900 * pitch, 4850 * pitch, 7300 * pitch], [230, 330, 480, 700], [1, .75, .5, .28]) + .5 * band(noise(len(t)), 2200, 11000, 1) * np.exp(-t * 600)
def steel(pitch=1.):
    """The ring of the slider on the link."""
    t = T(.22); return modes(t, [2870 * pitch, 4390 * pitch, 6820 * pitch, 9150 * pitch], [34, 52, 84, 130], [.8, 1, .55, .3])
def creak(sec, f, rate):
    """Webbing that takes a load: stick and slip, a row of small blows, closer and closer."""
    t = T(sec); x = np.zeros(len(t)); at = 0.
    while at < sec * .82:
        i = int(at * SR); u = t[:len(t) - i]; g = np.sin(np.pi * min(1, (at / sec) * 1.15)) + .15; x[i:] += g * rng.uniform(.6, 1.2) * modes(u, [f, f * 1.83, f * 2.71, f * 4.1], [75, 110, 160, 230], [1, .65, .45, .25]); at += rng.uniform(.65, 1.35) / (rate * (1 + 1.6 * at / sec))
    return x
def near(x, lo, hi):
    """As it comes closer the air takes less of its high notes: from lo to hi over its length."""
    k = np.linspace(0, 1, len(x)) ** 1.6; a, b = band(x, 1, lo, 1), band(x, 1, hi, 1); return a * (1 - k)[:, None] + b * k[:, None] if x.ndim > 1 else a * (1 - k) + b * k


# ---- write -----------------------------------------------------------------------------------------
EDGE = int(.12 * SR)
def save(p, x, rate):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', 'pipe:0', '-map_metadata', '-1', '-c:a', 'libopus', '-b:a', rate, '-application', 'audio', p], input=pcm.tobytes(), check=True); return os.path.getsize(p)
def looped(x): x = unit(x) * .1; x = np.tanh(x * 1.1) / 1.1; print(f'  peak {np.abs(x).max():.2f}, seam {np.abs(x[0] - x[-1]).max() / np.quantile(np.abs(np.diff(x, axis=0)), .999):.2f}'); return np.concatenate([x[-EDGE:], x, x[:EDGE]]), EDGE # -20 dB, all alike: the levels are the game's
def loudest(x): y = fade(wide(x)); return y * .89 / np.abs(y).max(), 0
def write(out, cues, loops, rates=('128k', '80k')):
    """cues.ogg (all short sounds in a row), loops.ogg (what lasts), sound.json (where each begins and how long it is)."""
    os.makedirs(out, exist_ok=True); info = {'cues': {}, 'loops': {}}
    for name, sounds, rate, ready in (('cues', cues, rates[0], loudest), ('loops', loops, rates[1], looped)):
        at = EDGE; row = [np.zeros((EDGE, 2))]
        for key, x in sounds.items(): x, first = ready(x); info[name][key] = {'from': round((at + first) / SR, 4), 'sec': round((len(x) - 2 * first) / SR, 4)}; row += [x, np.zeros((EDGE, 2))]; at += len(x) + EDGE
        print(f'{name}: {len(sounds)} sounds, {at / SR:.1f} s, {save(os.path.join(out, name + ".ogg"), np.concatenate(row), rate) // 1024} kB')
    json.dump(info, open(os.path.join(out, 'sound.json'), 'w'), separators=(',', ':'))
