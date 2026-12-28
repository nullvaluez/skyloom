"""What one hears round one on the ground, made from nothing but NumPy: birds, a dog behind a fence, chimes on a porch, a mower three gardens on, wind in bare twigs.

    python art/finish/foot/world/build-place.py [OUT for listening and looking: every sound as a WAV of its own]        (needs numpy and ffmpeg with libopus)

Writes public/finish/foot/world/: calls.ogg (single voices in a row, one ear: the game puts them where they are), beds.ogg (what lasts, both ears), work.ogg (machines, one ear, they last too)
and sounds.json (where each begins and how long it is). The same seed gives the same sounds. The small tools are those of art/finish/foot/build-sound.py.
Pitch and pace of the birds go by what field guides tell of them (crow 1 to 2 kHz, chickadee's dee 3 to 5 kHz in a row of 7 a second, fee-bee 3.9 and 3.4 kHz, mourning dove near 480 Hz).
"""
import json, os, subprocess, sys
import numpy as np

SR = 48000
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'finish', 'foot', 'world')
rng = np.random.default_rng(1228)
TAU = 2 * np.pi

# ---- small tools ---------------------------------------------------------------------------------
def T(sec): return np.arange(int(sec * SR)) / SR
def noise(n, ch=1): return rng.standard_normal((n, ch)) if ch > 1 else rng.standard_normal(n)
def band(x, lo, hi, order=2):
    X = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(x.shape[0], 1 / SR); f[0] = 1e-3
    g = 1 / np.sqrt(1 + (lo / f) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))
    return np.fft.irfft(X * (g[:, None] if x.ndim > 1 else g), x.shape[0], axis=0)
def unit(x): return x / (np.sqrt((x ** 2).mean()) + 1e-12)
def peak(x, to=1.): return x * to / (np.abs(x).max() + 1e-12)
def swell(n, lo, hi, depth): s = band(noise(n), lo, hi, 1); return np.exp(depth * s / s.std())
def fade(x, a=.002, r=.03):
    n = len(x); e = np.ones(n); a, r = max(1, int(a * SR)), max(1, int(r * SR)); e[:a] = np.linspace(0, 1, a); e[n - r:] *= np.linspace(1, 0, r) ** 2; return x * e if x.ndim == 1 else x * e[:, None]
def modes(t, freqs, decays, amps): return sum(a * np.sin(TAU * f * t + 1.7 * i) * np.exp(-t * d) for i, (f, d, a) in enumerate(zip(freqs, decays, amps))) * np.clip(t / .0004, 0, 1)
def line(sec, points):
    """A curve through [share of the time, value]: how a pitch or a loudness goes."""
    t = T(sec) / sec; p = np.array(points, float); return np.interp(t, p[:, 0], p[:, 1])
def smooth(x, sec): m = max(3, int(sec * SR)); w = np.hanning(m); return np.convolve(x, w / w.sum(), 'same')
def tone(f, amps=(1,), breath=0.):
    """A whistle that follows f (Hz a sample), with its overtones, and a little air in it."""
    ph = TAU * np.cumsum(f) / SR; x = sum(a * np.sin((k + 1) * ph) for k, a in enumerate(amps)); return x + breath * band(noise(len(f)), .8 * f.mean(), 1.3 * f.mean(), 1)
def throat(f, tract, rough=0., rate=80., breath=.1):
    """Something with vocal cords: pulses at f Hz, uneven, through a mouth: tract [(Hz, width, loudness)]."""
    n = len(f); wobble = 1 + rough * .12 * band(noise(n), 20, 260, 1) / .06 * .06; ph = np.cumsum(f * wobble) / SR; saw = 2 * (ph % 1) - 1; src = np.diff(np.concatenate([[0], -np.abs(saw) ** 6])) * 40 + .25 * saw
    src = src * (1 + rough * np.sin(TAU * rate * np.arange(n) / SR + 2 * np.sin(TAU * 11 * np.arange(n) / SR))) + breath * noise(n)
    X = np.fft.rfft(src); fr = np.fft.rfftfreq(n, 1 / SR); g = sum(a / (1 + ((fr - c) / w) ** 2) for c, w, a in tract); return np.fft.irfft(X * g, n)
def put(out, x, at, level=1.):
    i = int(at * SR); m = min(len(x), len(out) - i)
    if m > 0: out[i:i + m] += level * x[:m]
def row(sec, parts): x = np.zeros(int(sec * SR)); [put(x, p, at, level) for p, at, level in parts]; return x
def yard(x, wet=.16, sec=.5, dull=3800):
    """The open air behind a house: a few walls answer, late and dull."""
    n = int(sec * SR); h = band(noise(n), 200, dull, 1) * np.exp(-np.arange(n) / SR * 9); h[:int(.018 * SR)] = 0; h = h / np.sqrt((h ** 2).sum()); N = len(x) + n
    return (np.concatenate([x, np.zeros(n)]) + wet * np.fft.irfft(np.fft.rfft(x, N) * np.fft.rfft(h, N), N))

# ---- birds -------------------------------------------------------------------------------------------
def caw(f0=470, sec=.3, low=1., rasp=.75):
    t = np.arange(int(sec * SR)); f = f0 * line(sec, [(0, .82), (.18, 1.08), (.6, 1), (1, .78)])[:len(t)] * (1 + .012 * np.sin(TAU * 33 * t / SR))
    x = throat(f, [(1180 * low, 190, 1), (1720 * low, 260, .8), (2900 * low, 520, .3), (620 * low, 160, .25)], rasp, 78, .22); return peak(fade(x * line(sec, [(0, 0), (.07, 1), (.55, .9), (1, 0)])[:len(x)], .008, .05))
def crow(n, gap, f0, low=1., rasp=.75, sec=.29): x = np.zeros(int((n * gap + .7) * SR)); [put(x, caw(f0 * rng.uniform(.96, 1.04), sec * rng.uniform(.88, 1.12), low, rasp), .02 + i * gap * rng.uniform(.93, 1.07), rng.uniform(.75, 1)) for i in range(n)]; return yard(x, .2)
def chirp(sec, points, amps=(1, .12), breath=.03): return peak(fade(tone(smooth(line(sec, points), .004), amps, breath) * np.sin(np.pi * np.linspace(0, 1, int(sec * SR))) ** .7, .002, .012))
def dee(sec=.135, base=412):
    t = T(sec); f = base * line(sec, [(0, 1.05), (.2, 1), (1, .955)]); ph = TAU * np.cumsum(f) / SR; x = sum(np.exp(-((k * base - 3750) / 850) ** 2) * np.sin(k * ph + k * k) for k in range(5, 15)); return peak(fade(x * line(sec, [(0, .4), (.12, 1), (.8, .85), (1, 0)]), .004, .02))
def chickadee(dees):
    x = np.zeros(int((.5 + .16 * dees) * SR)); put(x, chirp(.05, [(0, 8600), (.4, 7300), (1, 6100)]), .0, .55); put(x, chirp(.055, [(0, 7600), (.5, 6500), (1, 5400)]), .075, .5); put(x, chirp(.06, [(0, 5200), (.4, 6400), (1, 4700)], (1, .3)), .16, .5)
    for i in range(dees): put(x, dee(), .27 + .152 * i, .85 - .05 * i)
    return yard(x, .07, .35, 7000)
def feebee(): a = tone(line(.42, [(0, 3980), (.5, 3930), (1, 3900)]), (1, .02)) * line(.42, [(0, 0), (.08, 1), (.85, .9), (1, 0)]); b = tone(line(.44, [(0, 3440), (1, 3400)]), (1, .02)) * line(.44, [(0, 0), (.06, 1), (.42, .95), (.47, .55), (.53, .95), (.88, .8), (1, 0)]); return yard(row(1.1, [(a, 0, .7), (b, .47, .75)]), .1, .4, 6000)
def cardinal(): x = np.zeros(int(3.1 * SR)); [put(x, chirp(.33, [(0, 4700), (.3, 3500), (1, 2050)], (1, .05), .01), .02 + .46 * i, .8) for i in range(3)]; [put(x, chirp(.13, [(0, 1950), (.6, 2900), (1, 3300)], (1, .04), .01), 1.45 + .19 * i, .75 - .03 * i) for i in range(7)]; return yard(x, .12, .5, 5000)
def robin():
    x = np.zeros(int(4.4 * SR)); at = .02
    while at < 3.9:
        for _ in range(rng.integers(2, 4)): a, b, c = rng.uniform(2000, 3300, 3); s = rng.uniform(.13, .23); put(x, chirp(s, [(0, a), (.35, b), (.65, .5 * (b + c)), (1, c)], (1, .08), .015), at, rng.uniform(.55, .85)); at += s + .035
        at += rng.uniform(.26, .42)
    return yard(x, .14, .5, 5000)
def sparrows(n):
    x = np.zeros(int((n * .4 + .3) * SR)); at = .02
    for _ in range(n): f = rng.uniform(3100, 4300); s = rng.uniform(.07, .11); put(x, chirp(s, [(0, f), (.3, 1.28 * f), (.6, .92 * f), (1, 1.12 * f)], (1, .35, .12), .06), at, rng.uniform(.5, .9)); at += rng.uniform(.2, .52)
    return yard(x, .08, .3, 7000)
def blackbird():
    x = np.zeros(int(3. * SR)); at = .02
    for f, g, s in [(1900, 2300, .24), (2350, 2150, .2), (1750, 1700, .3), (2500, 2050, .26)]: put(x, chirp(s, [(0, f), (.5, .5 * (f + g)), (1, g)], (1, .1, .03), .02), at, .8); at += s + rng.uniform(.02, .07)
    for _ in range(7): f = rng.uniform(4200, 7200); put(x, chirp(rng.uniform(.03, .06), [(0, f), (1, f * rng.uniform(.7, 1.3))], (1, .3), .05), at, rng.uniform(.2, .36)); at += rng.uniform(.04, .08)
    return yard(x, .16, .6, 4500)
def tit(): x = np.zeros(int(1.9 * SR)); [(put(x, chirp(.13, [(0, 5300), (1, 5100)], (1, .12), .02), .02 + .37 * i, .6), put(x, chirp(.16, [(0, 3950), (1, 3850)], (1, .12), .02), .02 + .37 * i + .155, .7)) for i in range(4)]; return yard(x, .09, .35, 6500)
def magpie():
    x = np.zeros(int(1.6 * SR)); at = .02
    for i in range(11): u = T(.062); put(x, peak(band(noise(len(u)), 1500, 4600, 1) * np.exp(-((u - .02) / .017) ** 2) * (1 + .7 * np.sin(TAU * 240 * u))), at, rng.uniform(.6, .85)); at += rng.uniform(.092, .112)
    return yard(x, .12, .4, 5000)
def dove():
    x = np.zeros(int(4.1 * SR))
    for at, s, pts, lv in [(.02, .42, [(0, 430), (.45, 470), (1, 455)], .5), (.45, .55, [(0, 460), (.35, 640), (.6, 600), (1, 480)], .9), (1.25, .62, [(0, 475), (.2, 490), (1, 462)], .75), (2.05, .62, [(0, 470), (.2, 485), (1, 455)], .7), (2.85, .7, [(0, 465), (.2, 478), (1, 440)], .62)]: put(x, fade(tone(smooth(line(s, pts), .03), (1, .06, .02), .05) * line(s, [(0, 0), (.18, 1), (.7, .85), (1, 0)]), .02, .06), at, lv)
    return yard(x, .16, .5, 2500)
def pigeon(): x = np.zeros(int(2.3 * SR)); [put(x, fade(tone(300 * line(s, [(0, .9), (.4, 1.12), (1, .86)]), (1, .3, .1), .08) * (1 + .5 * np.sin(TAU * 26 * T(s))) * line(s, [(0, 0), (.2, 1), (.8, .8), (1, 0)]), .01, .04), at, lv) for at, s, lv in [(.02, .3, .5), (.42, .62, .85), (1.2, .7, .7)]]; return yard(x, .1, .3, 2500)
def drum(): # a woodpecker on a hollow limb: some eighteen blows in a second, closer and softer to the end
    x = np.zeros(int(1.7 * SR)); at = .02
    for i in range(19): u = T(.07); put(x, modes(u, [690, 1130, 1840, 2950], [75, 95, 150, 260], [1, .8, .5, .25]) + .3 * band(noise(len(u)), 900, 5200, 1) * np.exp(-u * 380), at, .9 - .032 * i); at += .061 - .0011 * i + rng.uniform(-.002, .002)
    return yard(peak(x), .3, .8, 2600)
def wings(big): # a few birds that go up all at once
    n = int(1.5 * SR); t = np.arange(n) / SR; x = np.zeros(n)
    for _ in range(5): r = rng.uniform(9, 12) if big else rng.uniform(15, 21); d = rng.uniform(0, .18); u = np.clip(t - d, 0, None); beat = np.clip(np.sin(TAU * r * u + rng.uniform(0, 6)), 0, 1) ** 2.2; x += band(noise(n), 260 if big else 520, 2600 if big else 5200, 1) * beat * np.exp(-u * rng.uniform(2.2, 3.4)) * np.clip(u / .015, 0, 1)
    return peak(fade(x, .002, .2))

# ---- others that live there ------------------------------------------------------------------------------
def woof(f0, sec, tract, rough): t = T(sec); f = f0 * line(sec, [(0, .72), (.2, 1.18), (.5, 1), (1, .62)]); return peak(fade(throat(f, tract, rough, 62, .5) * line(sec, [(0, 0), (.06, 1), (.35, .8), (1, 0)]), .003, .04))
BIG, SMALL = [(520, 150, 1), (980, 220, .8), (2300, 480, .25)], [(1050, 230, 1), (1900, 330, .8), (3400, 600, .3)]
def dog(big, plan): x = np.zeros(int((plan[-1] + .8) * SR)); [put(x, woof((215 if big else 520) * rng.uniform(.93, 1.08), (.2 if big else .13) * rng.uniform(.9, 1.15), BIG if big else SMALL, .5 if big else .3), at, rng.uniform(.7, 1)) for at in plan]; return yard(x, .3, .6, 2600)
def scolds():
    x = np.zeros(int(3.4 * SR)); at = .02
    for i in range(12): put(x, peak(fade(throat(1150 * line(.05, [(0, 1.2), (1, .75)]), [(1900, 420, 1), (3300, 600, .7), (5200, 900, .3)], .6, 140, .5), .002, .015)), at, rng.uniform(.5, .85)); at += .13 + .012 * i
    put(x, peak(fade(throat(900 * line(.75, [(0, 1.15), (.3, 1), (1, .8)]), [(1700, 380, 1), (2900, 520, .6)], .9, 46, .6) * line(.75, [(0, 0), (.1, 1), (.7, .7), (1, 0)]))), at + .05, .6); return yard(peak(x), .14, .4, 5000)
def child(f0, sec, pts, tract): f = f0 * smooth(line(sec, pts), .03) * (1 + .018 * np.sin(TAU * 5.6 * T(sec))); return peak(fade(throat(f, tract, .06, 40, .16) * line(sec, [(0, 0), (.1, 1), (.7, .8), (1, 0)]), .015, .06))
A, E, O, I = [(980, 130, 1), (1500, 170, .6), (3100, 300, .3)], [(620, 110, 1), (2500, 230, .5), (3400, 320, .3)], [(560, 110, 1), (1000, 150, .7), (3000, 330, .12)], [(400, 90, 1), (3000, 260, .55), (3700, 340, .3)]
def play(): # children two gardens on: calls, a laugh, somebody runs; far enough that nobody hears words
    n = int(12 * SR); x = np.zeros(n + 2 * SR); at = .3
    while at < 11.2:
        f0 = rng.uniform(330, 520); kind = rng.integers(0, 4)
        if kind == 0: put(x, child(f0, rng.uniform(.35, .6), [(0, .9), (.3, 1.25), (1, .95)], E), at, rng.uniform(.4, .8)); at += .5
        elif kind == 1: put(x, child(f0, .22, [(0, 1), (1, 1.1)], O), at, .5); put(x, child(f0, .5, [(0, 1.3), (.4, 1.35), (1, .9)], A), at + .24, .7); at += .8
        elif kind == 2: [put(x, child(f0 * (1.25 - .06 * i), .11, [(0, 1.1), (1, .9)], A), at + .15 * i, .55 - .06 * i) for i in range(6)]; at += 1.
        else: put(x, child(1.5 * f0, rng.uniform(.5, .9), [(0, .8), (.25, 1.3), (.7, 1.2), (1, 1)], I), at, rng.uniform(.3, .55)); at += .9
        at += rng.exponential(.55)
    x[:2 * SR] += x[n:]; return yard(x[:n], .55, .9, 2200)[:n]

# ---- things ------------------------------------------------------------------------------------------------
def tube(f, hard): t = T(4.2); r = [1, 2.756, 5.404, 8.933]; return modes(t, [f * k for k in r], [.95, 1.9, 4.6, 9.], [1, .55 * hard, .26 * hard, .1 * hard])
def chimes(n): # six tubes on a porch, a wooden ball between them
    x = np.zeros(int(6.2 * SR)); at, notes = .02, [523.3, 587.3, 698.5, 784., 880., 1046.5]
    for _ in range(n): put(x, tube(notes[rng.integers(0, 6)] * 1.004, rng.uniform(.4, 1)), at, rng.uniform(.35, .9)); at += rng.choice([.09, .17, .31, .52, .8]) * rng.uniform(.85, 1.2)
    return fade(peak(x), .001, .5)
def halyard(n): # the clip of a flag's rope against its pole
    x = np.zeros(int(3.6 * SR)); at = .02
    for _ in range(n): t = T(1.1); put(x, modes(t, [396, 1085, 2110, 3460, 5120], [5.2, 7.5, 12, 21, 38], [.8, 1, .7, .4, .2]), at, rng.uniform(.4, .95)); at += rng.choice([.13, .3, .62]) * rng.uniform(.8, 1.25)
    return yard(fade(peak(x), .001, .3), .1, .5, 5000)
def shuts(): u = T(.35); return yard(peak(np.tanh(2 * np.sin(TAU * (62 * u + 1.6 * (1 - np.exp(-u * 30)))) * np.exp(-u * 17)) + .5 * band(noise(len(u)), 180, 1400, 1) * np.exp(-u * 42) + row(.35, [(modes(T(.05), [1650, 2900, 4300], [120, 170, 260], [1, .7, .4]), .028, .4)])), .3, .6, 2400)
def starts(): # a car on a drive: the starter, it catches, it idles and drives off
    n = int(6.5 * SR); t = np.arange(n) / SR; rpm = np.interp(t, [0, .75, .95, 1.5, 3.2, 4.2, 6.5], [0, 0, 1700, 1050, 820, 1500, 1900]); ph = TAU * np.cumsum(rpm / 60 * 2) / SR
    e = sum(np.sin(k * ph / 2 + k) * a for k, a in [(1, .3), (2, 1), (3, .28), (4, .6), (6, .34), (8, .2)]) * np.clip((t - .75) / .08, 0, 1); crank = np.sin(TAU * 11.5 * t) * .5 + band(noise(n), 300, 2300, 1) * (1 + .8 * np.sin(TAU * 11.5 * t))
    x = np.tanh(1.3 * e) + .18 * unit(band(noise(n), 90, 900, 1)) * np.clip((t - .8) / .3, 0, 1) + .6 * unit(crank) * (t < .78) * np.clip(t / .03, 0, 1); return fade(peak(band(x, 40, 2600, 1) * np.interp(t, [0, 3.6, 6.5], [1, .9, .12])), .005, .9)
def gate(): # a garage door on its chain
    n = int(6.2 * SR); t = np.arange(n) / SR; hum = sum(a * np.sin(TAU * f * t) for f, a in [(120, 1), (240, .5), (87, .4)]); x = .35 * hum + .6 * unit(band(noise(n), 250, 2400, 1)) * swell(n, 2, 9, .5) * (.6 + .4 * np.sin(TAU * 7.4 * t) ** 2)
    x *= np.clip(t / .15, 0, 1) * np.clip((5.7 - t) / .1, 0, 1); put(x, peak(shuts()), 5.62, 1.6 * np.abs(x).max()); return yard(fade(peak(x), .01, .2), .2, .5, 2600)
def drips(): # a gutter after the rain
    x = np.zeros(int(4. * SR)); at = .05
    while at < 3.6: u = T(.05); f = rng.uniform(850, 2100); put(x, np.sin(TAU * f * (u + 5.5 * u * u)) * np.exp(-u * 95) + .2 * band(noise(len(u)), 2000, 8000, 1) * np.exp(-u * 500), at, rng.uniform(.25, .9)); at += rng.choice([.21, .34, .55]) * rng.uniform(.8, 1.2)
    return peak(x)
def snaps(): u = T(.3); return yard(peak(modes(u, [820, 1700, 3100], [60, 110, 190], [1, .8, .5]) + 1.2 * band(noise(len(u)), 900, 7000, 1) * np.exp(-u * 210) + row(.3, [(band(noise(int(.05 * SR)), 1500, 8000, 1) * np.exp(-T(.05) * 260), .06, .6)])), .25, .7, 3500)
def groans(f): # a trunk that leans on another
    n = int(1.9 * SR); t = np.arange(n) / SR; x = np.zeros(n); at = .02
    while at < 1.7: i = int(at * SR); u = t[:n - i]; x[i:] += modes(u, [f, 1.9 * f, 3.1 * f, 4.7 * f], [34, 60, 95, 140], [1, .7, .4, .2]) * np.sin(np.pi * at / 1.75) * rng.uniform(.6, 1.1); at += 1 / (26 + 30 * np.sin(np.pi * at / 1.75)) * rng.uniform(.75, 1.3)
    return yard(peak(x), .2, .6, 2400)
def jingle(): x = np.zeros(int(1.6 * SR)); [put(x, modes(T(.14), [4300 * p, 6700 * p, 9100 * p], [55, 80, 120], [1, .7, .4]), at, rng.uniform(.25, .8)) for at, p in zip(np.sort(rng.uniform(.02, 1.4, 13)), rng.uniform(.92, 1.1, 13))]; return peak(x)
def bell(): x = np.zeros(int(1.6 * SR)); [put(x, modes(T(1.), [2090, 4310, 6650], [5, 9, 17], [1, .5, .25]), .02 + .11 * i, .8 if i % 2 else 1) for i in range(4)]; return fade(peak(x), .001, .3)

# ---- machines: what lasts, one ear ------------------------------------------------------------------------------
def ring(x, sec): n = int(sec * SR); m = len(x) - n; k = np.linspace(0, 1, m); y = x[:n].copy(); y[:m] = y[:m] * np.sqrt(k if y.ndim == 1 else k[:, None]) + x[n:] * np.sqrt(1 - (k if y.ndim == 1 else k[:, None])); return y
def engine(sec, rpm, fires, bright, noise_, load):
    n = int((sec + .5) * SR); t = np.arange(n) / SR; r = rpm * (1 + .02 * band(noise(n), .3, 3, 1) / .02 * .02) * np.interp(t % sec, load[0], load[1]); ph = np.cumsum(r / 60 * fires) / SR; saw = (ph % 1); puls = np.exp(-saw * bright) * (1 + .22 * np.sin(np.pi * np.floor(ph) + 1)); x = unit(puls - puls.mean()) + noise_[0] * unit(band(noise(n), *noise_[1:], 1)) * (.7 + .6 * puls); return ring(x, sec)
def mower(): x = engine(12, 2900, .5, 9, (.5, 300, 3200), ([0, 3, 4, 8, 9, 12], [1, 1, .93, .95, 1.02, 1])); n = len(x); t = np.arange(n) / SR; return peak(band(x, 45, 2600, 1) + .5 * unit(band(noise(n), 85, 115, 3)))
def blower(): x = engine(12, 6600, 1, 6, (1.1, 900, 6500), ([0, 1.2, 1.6, 5, 5.5, 7, 7.4, 11, 12], [1, 1, .72, .74, 1, 1, .8, 1, 1])); return peak(band(x, 90, 5200, 1))
def plough(): x = engine(12, 3400, .5, 8, (.95, 160, 2600), ([0, 2, 3, 6, 7, 10, 12], [1, .9, .86, .9, 1.02, .97, 1])); n = len(x); return peak(band(x, 40, 2300, 1) + .7 * unit(band(noise(n), 700, 3800, 1)) * np.clip(swell(n, .6, 5, .6), 0, 3))
def fans(): n = int(12.5 * SR); t = np.arange(n) / SR; x = sum(a * np.sin(TAU * f * t + f) for f, a in [(60, .5), (120, 1), (180, .22), (240, .4), (358, .12)]) + 1.5 * unit(band(noise(n), 110, 1500, 1)) * (1 + .1 * np.sin(TAU * 17.6 * t)); return peak(ring(x, 12))

# ---- what lies over a place: both ears ---------------------------------------------------------------------------
def ears(n, lo, hi, level, same=.3): one = noise(n); x = noise(n, 2) * np.sqrt(1 - same) + one[:, None] * np.sqrt(same); return unit(band(x, lo, hi, 1)) * level
def grains(n, rate, lo, hi, dies, swells, spread=.9):
    out = np.zeros((n, 2)); k = int(n / SR * rate); at = np.sort(rng.uniform(0, n / SR - .1, k)); shapes = [peak(band(noise(int(.06 * SR)), lo * rng.uniform(.8, 1.3), hi * rng.uniform(.8, 1.2), 1) * np.exp(-T(.06) * dies * rng.uniform(.7, 1.5))) for _ in range(40)]
    for a in at: i = int(a * SR); s = shapes[rng.integers(0, 40)]; p = (rng.uniform(-spread, spread) + 1) * np.pi / 4; g = rng.lognormal(-.5, .7) * swells[i]; m = min(len(s), n - i); out[i:i + m, 0] += s[:m] * g * np.cos(p); out[i:i + m, 1] += s[:m] * g * np.sin(p)
    return unit(out)
def beds():
    L = 14; n = int((L + 1.) * SR); two = lambda lo, hi, d: np.stack([swell(n, lo, hi, d) for _ in range(2)], 1)
    # Bare twigs: a soft rush that comes and goes, a thin whistle in it, and the brown leaves an oak keeps all winter.
    g = swell(n, .08, .5, .55); twigs = (ears(n, 260, 1300, 1.) + ears(n, 1300, 4200, .34) * two(.3, 2.5, .3)) * g[:, None]
    f = np.fft.rfftfreq(n, 1 / SR)
    for hz, lv, k in [(720, .3, .02), (985, .24, .018), (1420, .14, .02)]: w = unit(np.fft.irfft(np.fft.rfft(noise(n)) * np.exp(-((f - hz) / (hz * k)) ** 2), n)) * swell(n, .15, .9, .7) * g; twigs += np.stack([w * (.6 + .4 * np.sin(hz)), w * (.6 - .4 * np.sin(hz))], 1) * lv
    twigs += .42 * grains(n, 210, 2600, 9500, 190, g ** 2.2)
    leaves = (ears(n, 900, 4200, 1.) * two(.8, 6, .22) + ears(n, 3800, 11000, .5) * two(1, 8, .3) + .5 * grains(n, 420, 1800, 9000, 150, g)) * (g ** 1.2)[:, None]
    needles = (ears(n, 240, 950, 1.) + ears(n, 950, 2600, .5) + ears(n, 2600, 6000, .1)) * swell(n, .06, .35, .6)[:, None]
    # A road that is a mile away: tyres and wind, no single car, now and then a lorry in it.
    street = ears(n, 70, 260, .8, .7) * swell(n, .05, .3, .35)[:, None] + ears(n, 420, 1500, .6, .6) * swell(n, .08, .5, .4)[:, None] + ears(n, 60, 130, .5, .8) * swell(n, .04, .15, .9)[:, None]
    rain = ears(n, 1200, 9000, .75) + .7 * grains(n, 900, 1500, 9500, 240, np.ones(n)) + .3 * grains(n, 60, 400, 1900, 110, np.ones(n)); trickle = band(noise(n), 500, 2300, 1) * swell(n, 5, 22, .8); rain += .22 * np.stack([unit(trickle) * .5, unit(trickle)], 1)
    hush = ears(n, 90, 420, 1., .6) + ears(n, 420, 1600, .18, .4)
    return {k: peak(ring(v, L), .7) for k, v in dict(twigs=twigs, leaves=leaves, needles=needles, street=street, rain=rain, hush=hush).items()}

CALLS = {
    'crow-1': lambda: crow(3, .52, 470), 'crow-2': lambda: crow(4, .43, 505, 1.05), 'crow-3': lambda: crow(2, .8, 440, .95, sec=.38), 'raven-1': lambda: crow(2, .62, 235, .62, 1., .34), 'raven-2': lambda: crow(3, .5, 260, .68, .95, .24),
    'chickadee-1': lambda: chickadee(4), 'chickadee-2': lambda: chickadee(2), 'feebee': feebee, 'cardinal': cardinal, 'robin': robin, 'sparrow-1': lambda: sparrows(5), 'sparrow-2': lambda: sparrows(8), 'blackbird': blackbird, 'tit': tit, 'magpie': magpie, 'dove': dove, 'pigeon': pigeon, 'drum': drum, 'wings-1': lambda: wings(False), 'wings-2': lambda: wings(True),
    'dog-1': lambda: dog(True, [.02, .36, 1.15]), 'dog-2': lambda: dog(True, [.02, .31, .6, .95]), 'dog-3': lambda: dog(False, [.02, .2, .38, .85, 1.03]), 'scolds': scolds,
    'chimes-1': lambda: chimes(6), 'chimes-2': lambda: chimes(9), 'chimes-3': lambda: chimes(4), 'halyard-1': lambda: halyard(4), 'halyard-2': lambda: halyard(6), 'door': shuts, 'starts': starts, 'garage': gate, 'drips': drips, 'snap': snaps, 'groan-1': lambda: groans(310), 'groan-2': lambda: groans(410), 'jingle': jingle, 'bell': bell,
}
WORK = {'mower': mower, 'blower': blower, 'plough': plough, 'fans': fans, 'play': lambda: peak(play())}

def pack(name, parts, gap, rate):
    """All in a row, each with a rest behind it; what lasts gets a piece of its own beginning after its end, so that no ear hears the seam of the file."""
    told, rows, at = {}, [], 0
    for key, x in parts.items():
        ch = 1 if x.ndim == 1 else x.shape[1]; loop = gap == 0; pad = int(.24 * SR); body = np.concatenate([x[-pad:], x, x[:pad]]) if loop else np.concatenate([x, np.zeros((int(gap * SR),) + x.shape[1:])])
        told[key] = {'from': round((at + (pad if loop else 0)) / SR, 4), 'sec': round(len(x) / SR, 4)}; rows.append(body); at += len(body)
    y = np.concatenate(rows); y = np.clip(y, -1, 1).astype(np.float32); path = os.path.join(OUT, name)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(1 if y.ndim == 1 else y.shape[1]), '-i', '-', '-c:a', 'libopus', '-b:a', rate, '-application', 'audio', path], input=y.tobytes(), check=True)
    print(name, f'{len(y) / SR:.1f} s, {os.path.getsize(path) / 1024:.0f} KB'); return told

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    calls = {k: peak(fade(f(), .001, .05), .85) for k, f in CALLS.items()}; work = {k: .8 * f() for k, f in WORK.items()}; lasts = beds()
    if len(sys.argv) > 1:
        os.makedirs(sys.argv[1], exist_ok=True)
        for k, x in {**calls, **work, **lasts}.items(): subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(1 if x.ndim == 1 else 2), '-i', '-', os.path.join(sys.argv[1], k + '.wav')], input=x.astype(np.float32).tobytes(), check=True)
    told = {'calls': pack('calls.ogg', calls, .12, '56k'), 'work': pack('work.ogg', work, 0, '48k'), 'beds': pack('beds.ogg', lasts, 0, '88k')}
    json.dump(told, open(os.path.join(OUT, 'sounds.json'), 'w'), separators=(',', ':'))
