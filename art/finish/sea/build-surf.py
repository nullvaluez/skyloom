"""The surf one flies along, made from nothing but NumPy: a roar without single waves in it, and single breakers of four kinds.

    python art/finish/sea/build-surf.py      (needs numpy and ffmpeg with libopus)

Writes public/finish/sea/surf.ogg, one strip, and surf.json: where the roar and each breaker begin and how long they are. The same
seed gives the same sounds. lib/fly/finish/sea/surf-voice.js lays each of them on a crest that breaks just then.
"""
import os
here = os.path.dirname(os.path.abspath(__file__)); __file__ = os.path.join(here, '..', 'flight', 'build-audio.py')
exec(open(__file__, encoding='utf8').read().split('# ---- loops')[0])  # the small tools of the flight's own sounds
OUT = os.path.join(ROOT, 'public', 'finish', 'sea'); os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(2027)

def roar(sec=11):
    n = int(sec * SR)
    out = 1.15 * unit(band(noise(n, 2), 32, 210, 1)) * swell(n, .08, .7, .22)[:, None] + unit(band(noise(n, 2), 210, 1500, 1)) * swell(n, .10, 1.1, .30)[:, None]
    out += .34 * unit(band(noise(n, 2), 1500, 6500, 1)) * swell(n, .15, 1.6, .42)[:, None]; return band(out, 1, 7500)
def moving(x, frm, to, rate=1.):
    """A sound that runs from one side to the other, as a crest closes along a reef."""
    n = len(x); p = frm + (to - frm) * np.clip(np.arange(n) / n * rate, 0, 1); a = (p + 1) * np.pi / 4; return np.stack([x[:, 0] * np.cos(a), x[:, 1] * np.sin(a)], 1) * np.sqrt(2)
def bubbles(n, many, lo, hi, amp):
    out = np.zeros((n, 2)); t0 = rng.uniform(0, 1, many) ** 1.3
    for q in t0:
        i = int(q * (n - 2400)); f = rng.uniform(lo, hi); m = int(rng.uniform(.012, .045) * SR); u = np.arange(m) / SR; x = np.sin(TAU * f * (u + 4 * u * u)) * np.exp(-u * rng.uniform(60, 160)) * np.sin(np.pi * np.arange(m) / m) ** .5
        out[i:i + m] += pan(x * rng.lognormal(-1.4, .8), rng.uniform(-.9, .9))
    return out * amp
def plunge(sec=7.2, big=1., at=1.35):
    """A crest that throws itself over: it growls as it stands up, claps, bursts and boils."""
    t = T(sec); n = len(t); up = np.where(t < at, np.clip(t / at, 0, 1) ** 2.6, np.exp(-(t - at) / .55)); after = np.where(t >= at, 1., 0.) ; s = np.maximum(0, t - at)
    growl = unit(band(noise(n, 2), 38, 240, 1)) * up[:, None]; clap = np.sin(TAU * (34 * s + 30 * .10 * (1 - np.exp(-s / .10)))) * np.exp(-s / .26) * after * np.minimum(1, s / .004)
    burst = unit(band(noise(n, 2), 180, 2600, 1)) * (np.exp(-s / .85) * after * np.minimum(1, s / .05) + .16 * up ** 2 * (1 - after))[:, None]
    boil = unit(band(noise(n, 2), 900, 6800, 1)) * ((1 - np.exp(-s / .35)) * np.exp(-s / 1.55) * after * (1 + .5 * unit(band(noise(n), 5, 22, 1)).clip(-1, 2)))[:, None]
    return big * (1.15 * growl + 1.5 * wide(clap) + .95 * burst + .46 * boil) + bubbles(n, int(260 * big), 420, 2100, .22 * big)
def spill(sec=6.4, frm=-.8, to=.8, big=.75):
    """A crest that crumbles from one end to the other."""
    t = T(sec); n = len(t); u = t / sec; a = np.sin(np.pi * np.clip(u * 1.02, 0, 1)) ** 1.4 * np.exp(-1.4 * u) * 2.1
    x = .8 * unit(band(noise(n, 2), 60, 420, 1)) + unit(band(noise(n, 2), 420, 2400, 1)) * (1 + .35 * unit(band(noise(n), 3, 14, 1)).clip(-1, 2))[:, None] + .4 * unit(band(noise(n, 2), 2400, 7000, 1)) * (.4 + .9 * u)[:, None]
    return big * moving(x * a[:, None], frm, to, 1.2) + bubbles(n, 180, 500, 2400, .12)
def runs_out(sec=6.0):
    """The last sheet: up the sand with a hiss, a breath, and back over shells."""
    t = T(sec); n = len(t); up = np.exp(-((t - 1.2) / .75) ** 2); back = np.exp(-((t - 3.7) / .95) ** 2)
    x = unit(band(noise(n, 2), 700, 7500, 1)) * (up + .55 * back * (1 + .8 * unit(band(noise(n), 14, 60, 1)).clip(-1, 2)))[:, None] + .35 * unit(band(noise(n, 2), 120, 700, 1)) * up[:, None]; return .55 * x + bubbles(n, 420, 1400, 4200, .16)

EDGE = int(.12 * SR); info = {}; strip = [np.zeros((EDGE, 2))]; at = EDGE
x = roar(); x = x / np.abs(x).max() * .55; info['roar'] = {'from': round((at + EDGE) / SR, 4), 'sec': round(len(x) / SR, 4)}; strip += [np.concatenate([x[-EDGE:], x, x[:EDGE]]), np.zeros((EDGE, 2))]; at += len(x) + 3 * EDGE
for name, x in {'plunge-1': plunge(), 'plunge-2': plunge(6.4, .8, 1.05), 'spill-1': spill(), 'spill-2': spill(5.6, .7, -.7, .62), 'out-1': runs_out()}.items():
    x = fade(band(wide(x), 24, 9000, 1), .02, .6); x = np.tanh(x / np.sqrt((x ** 2).mean()) * .16) ; x = x * .92 / np.abs(x).max(); info[name] = {'from': round(at / SR, 4), 'sec': round(len(x) / SR, 4)}; strip += [x, np.zeros((EDGE, 2))]; at += len(x) + EDGE
    print(f'{name:9s} {len(x) / SR:4.1f} s  rms {np.sqrt((x ** 2).mean()):.3f}')
pcm = (np.clip(np.concatenate(strip), -1, 1) * 32767).astype('<i2'); path = os.path.join(OUT, 'surf.ogg')
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', '72k', '-application', 'audio', path], input=pcm.tobytes(), check=True)
json.dump(info, open(os.path.join(OUT, 'surf.json'), 'w'), separators=(',', ':')); print(f'{at / SR:.0f} s, {os.path.getsize(path) // 1024} kB')
