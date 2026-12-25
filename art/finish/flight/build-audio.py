"""Every sound of FINISH_FLIGHT that is not an engine recording, made from nothing but NumPy.

    python art/finish/flight/build-audio.py [loops] [cues]      (needs numpy and ffmpeg with libopus)

Writes public/finish/flight/audio/: loops as single files, all one-shots in cues.ogg, and audio.json, which says
where each one starts and how long it is. The same seed gives the same sounds.
"""
import json, os, subprocess, sys
import numpy as np

SR = 48000
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
OUT = os.path.join(ROOT, 'public', 'finish', 'flight', 'audio')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)
TAU = 2 * np.pi

# ---- small tools ---------------------------------------------------------------------------------
def T(sec): return np.arange(int(sec * SR)) / SR
def noise(n, ch=1): return rng.standard_normal((n, ch)) if ch > 1 else rng.standard_normal(n)
def band(x, lo, hi, order=2):
    """Band-pass over the whole sound at once: what goes in as a circle comes out as one, so loops stay seamless."""
    X = np.fft.rfft(x, axis=0); f = np.fft.rfftfreq(x.shape[0], 1 / SR); f[0] = 1e-3
    g = 1 / np.sqrt(1 + (lo / f) ** (2 * order)) / np.sqrt(1 + (f / hi) ** (2 * order))
    return np.fft.irfft(X * (g[:, None] if x.ndim > 1 else g), x.shape[0], axis=0)
def swell(n, lo, hi, depth):
    s = band(noise(n), lo, hi, 1); return np.exp(depth * s / s.std())
def unit(x): return x / np.sqrt((x ** 2).mean())
def pan(x, p): a = (p + 1) * np.pi / 4; return np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2)
def wide(x): return x if x.ndim > 1 else np.stack([x, x], 1)
def fade(x, a=.002, r=.02):
    n = x.shape[0]; e = np.ones(n); a, r = int(a * SR), int(r * SR); e[:a] = np.linspace(0, 1, a); e[n - r:] *= np.linspace(1, 0, r) ** 2; return x * (e[:, None] if x.ndim > 1 else e)
def bump(t, at, w): return np.exp(-((t - at) / w) ** 2)
def chirp(t, f0, f1, tau): return np.sin(TAU * (f1 * t + (f0 - f1) * tau * (1 - np.exp(-t / tau))))
def room(sec, dark, pre=.02):
    n = int(sec * SR); t = np.arange(n) / SR; ir = np.zeros((n, 2))
    for lo, hi, rt in [(60, 400, sec), (400, dark, sec * .7), (dark, dark * 4, sec * .3)]: ir += band(noise(n, 2), lo, min(hi, 16000), 1) * np.exp(-6.9 * t / rt)[:, None]
    ir[:int(pre * SR)] *= np.linspace(0, .2, int(pre * SR))[:, None]; return ir / np.sqrt((ir ** 2).sum(0)).mean()
def wet(x, ir, mix, tail=0.):
    x = wide(x); n = x.shape[0] + int(tail * SR); m = n + ir.shape[0]
    y = np.fft.irfft(np.fft.rfft(x, m, axis=0) * np.fft.rfft(ir, m, axis=0), m, axis=0)[:n]; out = y * mix; out[:x.shape[0]] += x; return out
OPEN, HALL = room(2.6, 1500, .09), room(1.7, 3800, .012)

# ---- loops: written longer than they are, so that a decoder's edge never sounds ---------------------
def dull(x, hz, order=2):
    """What the ear calls hiss is the open top of a noise: close it, as air and distance do."""
    return band(x, 1, hz, order)
def air(sec, parts, gust, slow=(.05, 1.6), top=5000):
    n = int(sec * SR); out = np.zeros((n, 2))
    for lo, hi, level in parts: out += unit(band(noise(n, 2), lo, hi, 1)) * (swell(n, *slow, gust) * level)[:, None]
    return dull(out, top)
def loops():
    n = 8 * SR; t = T(8)
    drops = np.zeros((n, 2))
    for _ in range(5200): # a patter, not a drum: many small ones, and none that stands out
        i = rng.integers(n); f = rng.uniform(700, 3600); m = int(.02 * SR); u = np.arange(m) / SR
        drops[(i + np.arange(m)) % n] += pan(np.sin(TAU * f * u) * np.exp(-u * rng.uniform(250, 700)) * min(1.3, rng.lognormal(-1.2, .75)), rng.uniform(-.9, .9))
    shake = 1 + .8 * np.clip(unit(band(noise(n), 7, 13, 2)), -1.2, 1.4)
    noise(int(4.8 * SR) + 960) # a sound that is gone took these; the ones after it stay as they are
    grit = np.clip(noise(3 * SR), 1.4, 5) - 1.4
    u = T(1); reed = sum(np.sin(TAU * f * u + f) / k for k, f in enumerate((412, 824, 1236, 2060, 2884), 1)); knock = sum(bump((u * 22) % 1, .06, .02) * np.sin(TAU * f * u) for f in (78, 156, 310))
    return {
        'wind-calm': air(12, [(60, 260, .9), (260, 1300, .55), (1300, 3200, .16)], .3, top=2600),
        'wind-fast': air(12, [(38, 200, 1.05), (260, 1300, .72), (1300, 5200, .3), (5200, 11000, .06)], .16, (.08, 3), 4200),
        'wind-buffet': air(8, [(28, 160, 1.3), (160, 700, .7), (700, 2200, .18)], .4, top=2400) * shake[:, None],
        'cabin': air(8, [(70, 300, .7), (300, 1200, .5), (1200, 6000, .16)], .04, top=3000) + pan(.05 * np.sin(TAU * 400 * t) + .03 * np.sin(TAU * 800 * t + 1), 0), # air conditioning, and the 400 Hz of the avionics
        'rain': dull(unit(band(noise(n, 2), 700, 5000, 1)) * .55 + unit(drops) * .7, 5200),
        'scrape': unit(band(noise(3 * SR, 2), 700, 7000, 1) * swell(3 * SR, 9, 40, .7)[:, None]) + pan(unit(band(grit, 1800, 5200)) * .8 + .25 * np.sin(TAU * 1130 * T(3)) * swell(3 * SR, 3, 20, .6), 0),
        'horn': wide(reed), 'shaker': wide(knock + .3 * band(noise(SR), 1200, 4000) * bump((u * 22) % 1, .06, .015)),
        **wheels(), **others(), **weight(),
    }
def knocks(n, at, wide_, sound):
    """One short sound at many moments of a circle."""
    x = np.zeros(n); m = len(sound)
    for i, a in at: x[(int(i) + np.arange(m)) % n] += a * sound
    return x
def wheels():
    n = 6 * SR; u = T(.16); joint = np.sin(TAU * 58 * u) * np.exp(-u * 34) + .3 * np.sin(TAU * 143 * u) * np.exp(-u * 60)
    # Rubber on concrete at 60 m/s: a hum, stones, and the joints of the slabs every 7.5 m, twice, main wheels and nose.
    slabs = [(k * SR / 8 + rng.uniform(-60, 60) + o * SR, a) for k in range(48) for o, a in ((0, rng.uniform(.7, 1.2)), (.037, rng.uniform(.2, .5)))]
    roll = unit(band(noise(n), 28, 170, 1)) * 1.1 + unit(band(noise(n), 180, 900, 1) * swell(n, 3, 25, .3)) * .5 + knocks(n, slabs, 0, joint) * 3.2
    # A locked wheel: rubber sticks and slips, three voices that never agree, over the tearing of it.
    m = 4 * SR; t = T(4); squeal = np.zeros(m)
    for f, a in ((742, 1), (1063, .7), (1398, .45)):
        drift = band(noise(m), .7, 9, 1); squeal += a * np.sin(TAU * f * t + 14 * np.cumsum(drift / drift.std()) / SR * TAU) * swell(m, 5, 30, .55)
    skid = unit(np.tanh(1.8 * squeal)) + .9 * unit(band(noise(m), 500, 5200, 1) * swell(m, 9, 60, .6))
    drops = knocks(m, [(rng.integers(m), rng.pareto(2.4)) for _ in range(900)], 0, np.sin(TAU * 1700 * T(.012)) * np.exp(-T(.012) * 420))
    spray = unit(band(noise(m), 380, 9500, 1) * swell(m, 6, 40, .35)) + .7 * unit(band(noise(m), 45, 240, 1) * swell(m, 3, 14, .5)) + .35 * unit(drops)
    return {'roll': roll, 'skid': skid, 'spray': spray}
def weight():
    """What recordings of jets leave out and a chest does not: the pressure under the roar, and the tearing of a burner,
    a dense row of small shock waves, steep in front, long behind, no two alike."""
    global rng
    was, rng = rng, np.random.default_rng(23) # a source of its own, so that every other sound stays as it is
    n = 8 * SR
    low = unit(band(noise(n, 2), 27, 88, 2)) * swell(n, .6, 7, .3)[:, None] + .55 * unit(band(noise(n, 2), 88, 190, 2)) * swell(n, 2, 12, .3)[:, None]
    press = swell(n, 4, 22, .5); press /= press.max(); at = [i for i in rng.integers(0, n, 5200) if rng.random() < press[i]]
    m = int(.045 * SR); u = np.arange(m) / SR; shocks = np.zeros((n, 2))
    for i in at:
        tau = rng.uniform(.0014, .0055); one = (np.exp(-u / tau) - tau / .012 * np.exp(-u / .012)) * np.minimum(1, u / .00012); p = rng.uniform(-.5, .5)
        shocks[(i + np.arange(m)) % n] += pan(one * rng.lognormal(0, .62), p)
    tear = unit(dull(band(shocks, 55, 5200, 1), 5200)) + .6 * unit(band(noise(n, 2), 70, 520, 1)) * swell(n, 2, 14, .25)[:, None]
    rng = was
    return {'rumble': low, 'tear': tear}
def others():
    """Machines heard from outside, one voice each: the ear gets their direction, distance and pitch in the game."""
    n = 6 * SR; t = T(6); whole = lambda f: round(f * 6) / 6                     # whole turns in the loop, so that it closes
    slow = band(noise(n), .15, 2.5, 1); slow /= slow.std()
    # Turbofan from ahead: the saw of the fan's shock waves, uneven from blade to blade, its whistle, and the air it eats.
    shaft = whole(71); saw = sum(rng.uniform(.25, 1) / (1 + abs(k - 17) / 9) * np.sin(TAU * shaft * k * t + rng.uniform(0, TAU) + .05 * slow) for k in range(5, 46))
    whistle = sum(a * np.sin(TAU * whole(f) * t + .4 * slow) for f, a in ((2556, 1), (2627, .5), (3905, .35), (5112, .3)))
    front = unit(saw) * .8 + unit(whistle * (1 + .2 * slow)) * .5 + unit(band(noise(n), 700, 7000, 1)) * .75
    # And from behind: the roar, with its slow rolling and a little crackle.
    crack = np.clip(noise(n), 2.6, 9) - 2.6
    back = unit(band(noise(n), 60, 420, 1) * swell(n, 2, 16, .28)) + .55 * unit(band(noise(n), 420, 2600, 1) * swell(n, 4, 30, .3)) + .2 * unit(band(crack, 300, 3600, 1))
    # A piston engine and its propeller: two blades and six cylinders on one shaft of 40 turns a second, no two strokes alike.
    x = np.zeros(n); u = T(.03)
    blade, stroke = np.sin(TAU * 96 * u) * np.exp(-u * 95) + .5 * np.sin(TAU * 212 * u) * np.exp(-u * 150), np.sin(TAU * 170 * u) * np.exp(-u * 210) + .6 * np.sin(TAU * 610 * u) * np.exp(-u * 330)
    x += knocks(n, [(k * SR / 80 + rng.normal(0, 9), rng.uniform(.85, 1.1)) for k in range(480)], 0, blade) + knocks(n, [(k * SR / 120 + rng.normal(0, 14), rng.uniform(.6, 1.25)) for k in range(720)], 0, stroke) * .8
    prop = unit(x) + .28 * unit(band(noise(n), 300, 4200, 1) * (1 + .5 * np.sin(TAU * 80 * t)))
    # A helicopter: four blades that slap, a tail rotor, a turbine.
    m = int(.055 * SR); v = np.arange(m) / SR; slap = np.sin(TAU * (118 * v - 620 * v * v)) * np.exp(-v * 62) + .5 * band(noise(m), 150, 1500, 1) * np.exp(-v * 120)
    rotor = unit(knocks(n, [(k * SR / 20 + rng.normal(0, 25), rng.uniform(.8, 1.15)) for k in range(120)], 0, slap)) * 1.2 + .3 * unit(sum(np.sin(TAU * whole(f) * t + .2 * slow) / k for k, f in enumerate((104, 208, 312, 416), 1)))
    rotor = rotor + .13 * unit(np.sin(TAU * whole(4210) * t + .6 * slow) + .6 * np.sin(TAU * whole(5633) * t + .5 * slow)) + .3 * unit(band(noise(n), 200, 2600, 1) * (1 + .7 * np.cos(TAU * 20 * t)))
    return {'jet-front': front, 'jet-back': back, 'prop': prop, 'rotor': rotor}

# ---- one-shots -------------------------------------------------------------------------------------
def hz(name): notes = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11); k = notes[name[0]] + ('#' in name) + 12 * (int(name[-1]) + 1); return 440 * 2 ** ((k - 69) / 12)
def bell(names, dec=3.4, gap=0., sec=2.6):
    t = T(sec); x = np.zeros(len(t))
    for j, m in enumerate(names):
        f = hz(m); v = np.clip(t - j * gap, 0, None); x += np.where(t >= j * gap, np.sin(TAU * f * v + 1.2 * np.exp(-v * 11) * np.sin(TAU * f * 2.76 * v)) * np.exp(-v * dec) * np.minimum(1, v * 400), 0)
    return wet(x, HALL, .45)
def whoosh(sec, lo, hi, sharp, low):
    t = T(sec); mid = .38 * sec; e = np.where(t < mid, np.exp(-((t - mid) / (sharp * .75)) ** 2), np.exp(-(np.abs(t - mid) / (sharp * 1.7)) ** 1.6)); x = noise(len(t), 2)
    # The note falls while it passes: two bands cross over.
    up, down = band(x, lo * 1.5, hi * 1.5, 1), band(x, lo * .62, hi * .62, 1); k = 1 / (1 + np.exp((t - mid) / (sharp * .28)))
    return (unit(up) * k[:, None] + unit(down) * (1 - k)[:, None]) * e[:, None] + low * wide(unit(band(noise(len(t)), 30, 130)) * bump(t, mid + .02, sharp * 1.4))
def modes(t, freqs, decays, amps): return sum(a * np.sin(TAU * f * t + f) * np.exp(-t * d) for f, d, a in zip(freqs, decays, amps)) * np.clip(t / .0009, 0, 1) # a blow, not a step: a millisecond to come
def creak(sec, f, rate):
    t = T(sec); x = np.zeros(len(t)); at = 0.
    while at < sec * .8:                                     # stick and slip: a row of small blows, closer and closer
        i = int(at * SR); u = t[:len(t) - i]; g = np.sin(np.pi * min(1, (at / sec) * 1.2)) + .25; x[i:] += g * modes(u, [f, f * 1.83, f * 2.71, f * 4.1], [60, 90, 130, 190], [1, .6, .4, .2]); at += rng.uniform(.7, 1.3) / (rate * (1 + 1.4 * at / sec))
    return x
def thunder(far, sec, seed):
    """A stroke seen from `far` metres, the way it is made: a crooked channel to the cloud with its branches, every eight metres of
    it a small clap at the same moment, and the sound of the near ones is here first. The air takes the high notes on the way."""
    r = np.random.default_rng(seed); parts = []
    def channel(at, way, length, strong, branches):
        n = int(length / 8); steps = np.repeat(r.normal(0, .55, (n // 9 + 1, 3)), 9, 0)[:n] + r.normal(0, .45, (n, 3)) + way; steps *= 8 / np.linalg.norm(steps, axis=1)[:, None]; path = at + np.cumsum(steps, 0)
        parts.append((path, steps / 8, np.full(n, strong)))
        for k in r.integers(n // 8, n, branches): out = r.normal(0, 1, 3); out[1] = -abs(out[1]) * .5; channel(path[k], .9 * out / np.linalg.norm(out), length * r.uniform(.12, .3), strong * .35, 0)
    channel(np.array([far, 0, 0.]), np.array([0, 1., 0]), 5200, 1., 6)
    p, way, strong = (np.concatenate(q) for q in zip(*parts)); d = np.linalg.norm(p, axis=1); at = (d - d.min()) / 340 + .01 + r.normal(0, .0015, len(d))
    push = strong * (.12 + np.exp(-(np.abs((way * p).sum(1) / d) / .35) ** 2)) / d * r.lognormal(0, .5, len(d)); side = .5 + .42 * np.sin(np.arctan2(p[:, 2], p[:, 0]) * 2.2); n = int(sec * SR); out = np.zeros((n, 2))
    def clap(longer): m = int((.003 + .008 * min(1, far / 4000)) * longer * SR); return np.linspace(1, -1, m) * np.minimum(1, np.minimum(np.arange(m), np.arange(m)[::-1]) / 6)
    kind = r.integers(0, 6, len(d)); N = 1 << int(np.ceil(np.log2(n + 1500))); claps = [np.fft.rfft(clap(q), N) for q in (.45, .66, .9, 1.25, 1.8, 2.7)] # no two pieces of the channel are as long: with one length for all of them the thunder sounds through a pipe
    for lo in np.geomspace(max(d.min(), 1), d.max(), 14): # by distance, for each has its own share of the high notes
        hi = lo * (d.max() / max(d.min(), 1)) ** (1 / 13); near = (d >= lo * .999) & (d < hi) & (at < sec - .02); y = np.zeros((n, 2))
        for j, one in enumerate(claps):
            pick = near & (kind == j); x = np.zeros((n, 2)); i = (at[pick] * SR).astype(int); np.add.at(x, (i, 0), push[pick] * np.cos(side[pick] * np.pi / 2)); np.add.at(x, (i, 1), push[pick] * np.sin(side[pick] * np.pi / 2))
            y += np.fft.irfft(np.fft.rfft(x, N, axis=0) * one[:, None], N, axis=0)[:n]
        out += band(y, 22, 90 + 12000 / (1 + lo / 420) ** 1.6, 1)
    t = T(sec)[:, None]; out = wet(out, OPEN, .5) * np.minimum(1, (sec - t) / (.35 * sec)); return np.tanh(out / np.abs(out).max() * 2.2)
def body():
    """A pilot under load, close to the microphone of his mask, the suit that squeezes his legs, his heart, and the aircraft that
    carries it all. The breath is the drill of every fighter pilot: a gulp of air, held against the load, changed within a second."""
    global rng
    was, rng = rng, np.random.default_rng(41) # a source of its own, so that every other sound stays as it is
    def through(n, notes): x = noise(n); return sum(a * unit(band(x, f / w, f * w, 2)) for f, w, a in notes) # a throat: noise with a few places that ring
    def mask(x): x = band(x, 260, 3600, 2); return np.tanh(1.6 * x / np.abs(x).max()) / 1.6 # rubber round it, a small microphone in it
    def out(sec, hard, low=1., voice=0.): # the air held back breaks out, with a little of the throat that held it and a puff at the microphone
        t = T(sec); u = t / sec; e = (1 - np.exp(-t / .006)) * (np.exp(-t / (.16 * sec)) * hard + .55 * np.exp(-((t - .3 * sec) / (.3 * sec)) ** 2)) * np.minimum(1, (1 - u) / .25); throat = [(640 * low, 1.3, 1), (1180 * low, 1.25, .9), (2450 * low, 1.3, .5)]
        a = through(len(t), throat) + .5 * unit(band(noise(len(t)), 90, 240, 1)) * np.exp(-t / .05)
        turns = np.cumsum((118 - 34 * u) * (1 + .03 * band(noise(len(t)), 3, 24, 1) / .02)) / SR; reed = np.maximum(0, np.sin(TAU * turns)) ** 6; a += voice * sum(k * unit(band(reed, f / 1.3, f * 1.3, 2)) for f, _, k in throat) * np.exp(-t / (.3 * sec))
        return a * e
    def draw(sec): # a quiet breath in, nothing held back any more
        t = T(sec); u = t / sec; return through(len(t), [(760, 1.35, 1), (1500, 1.3, .7)]) * np.sin(np.pi * u ** .8) ** 1.6
    def gulp(sec): # and new air in, faster and faster, shut off in the throat
        t = T(sec); u = t / sec; e = u ** .7 * (1 - np.exp(-(sec - t) / .008)); k = np.linspace(0, 1, len(t)); a = through(len(t), [(820, 1.3, .8), (1650, 1.3, 1)]) * (1 - k) + through(len(t), [(1050, 1.3, .8), (2250, 1.3, 1)]) * k
        a = a * e; m = int(.012 * SR); a[-m:] += 1.2 * band(noise(m), 500, 2600, 1) * np.exp(-T(.012) / .003)[:m]; return a
    def row(parts): return mask(np.concatenate([np.concatenate([p, np.zeros(int(g * SR))]) for p, g in parts]))
    def press(sec, filling): # air through a valve into cushions round legs and belly, and out again
        t = T(sec); u = t / sec; flow = (1 - np.exp(-t / (.03 if filling else .012))) * np.exp(-(u / (.52 if filling else .4)) ** 1.6) * np.minimum(1, (1 - u) / .2); k = u ** .6 if filling else (1 - u) ** 1.5 # the cushions ring higher the fuller they are
        hiss = sum(unit(band(noise(len(t)), f / 1.7, f * 1.7, 1)) * np.exp(-((k - at) / .38) ** 2) for f, at in ((900, 0.), (2100, .5), (4300, 1.)))
        thud = chirp(t, 150, 62, .05) * np.exp(-t * 16) * (1. if filling else .45); cloth = band(np.clip(noise(len(t)), 2.2, 6) - 2.2, 600, 3800, 1) * 5 * np.exp(-((u - .35) / .25) ** 2)
        return wide(hiss * flow * .9 + .7 * thud + .3 * cloth)
    def groan(sec, f, rate): # metal and rivets the size of a bus: the stick and slip of a creak, slow and deep, with the hull ringing after it
        x = creak(sec, f, rate); deep = unit(band(x, 40, 520, 1)) + .45 * unit(band(x, 520, 1900, 1)); t = T(sec); e = np.sin(np.pi * np.clip(t / sec, 0, 1)) ** .6
        return wet(deep * e, HALL, .5, .35)
    t = T(.62); beat = lambda at, f, a: a * (t >= at) * np.sin(TAU * f * (np.clip(t - at, 0, None) * (1 - .25 * np.clip(t - at, 0, .4)))) * np.exp(-np.clip(t - at, 0, None) * 17) * np.minimum(1, np.clip(t - at, 0, None) / .012)
    sounds = {
        'gulp': row([(gulp(.36), 0)]), 'hold-1': row([(out(.34, 1., 1., .3), .05), (gulp(.33), 0)]), 'hold-2': row([(out(.40, .8, .94, .24), .07), (gulp(.38), 0)]), 'hold-3': row([(out(.29, 1.2, 1.06, .36), .04), (gulp(.30), 0)]),
        'relief': row([(out(1.3, .35, .86, .1), .16), (.4 * draw(.9), .14), (.36 * out(1.1, .1, .84), .2), (.24 * draw(.95), .1), (.2 * out(1.1, .05, .84), 0)]),
        'suit-in': press(1.0, True), 'suit-out': press(.85, False), 'heart': beat(0, 52, 1) + beat(.17, 60, .62) + .3 * (beat(0, 104, 1) + beat(.17, 118, .62)),
        'groan-1': groan(1.5, 71, 21), 'groan-2': groan(1.1, 96, 27), 'groan-3': groan(1.9, 58, 17), 'groan-4': groan(.8, 122, 38),
    }
    rng = was
    return sounds
def rough_air():
    """An edge in the air: the whole airframe is struck from below, shudders for a third of a second and is quiet again; in the
    cabin what is loose answers. And a shred of cloud that goes by: no whistle, a soft wet hush, for water swallows the high notes."""
    global rng
    was, rng = rng, np.random.default_rng(61) # a source of its own, so that every other sound stays as it is
    def blow(sec, f0, f1, shiver, soft):
        t = T(sec); body = chirp(t, f0, f1, .05) * np.exp(-t * 9) * np.minimum(1, t / .006); shudder = band(noise(len(t), 2), 48, 210, 2) * ((.3 + .7 * np.clip(np.sin(TAU * shiver * t + 1), 0, 1)) * np.exp(-t * 6.5) * np.minimum(1, t / .012))[:, None]
        gust = band(noise(len(t), 2), 160, 1500, 1) * (np.minimum(1, t / .02) * np.exp(-t * soft))[:, None]; skin = modes(np.clip(t - .008, 0, None), [f1 * 3.1, f1 * 5.3, f1 * 8.9], [21, 27, 36], [.5, .28, .13])
        return 1.5 * wide(body) + 1.1 * unit(shudder) * .5 + .34 * unit(gust) + .42 * wide(skin)
    def loose(sec, seed): # a buckle, a map case, a panel that is not quite tight: a few dry knocks, one after the other, each one weaker
        r = np.random.default_rng(seed); t = T(sec); out = np.zeros((len(t), 2)); at = .012
        for i in range(r.integers(5, 8)):
            k = int(at * SR); u = t[:len(t) - k]; f = r.choice([610, 940, 1370, 1980]) * r.uniform(.9, 1.1); out[k:] += pan(modes(u, [f, f * 1.61, f * 2.9], [70, 110, 170], [1, .5, .2]) * .8 ** i * r.uniform(.5, 1), r.uniform(-.7, .7)); at += r.uniform(.028, .085)
        return dull(out, 3600)
    t = T(1.15); e = np.sin(np.pi * np.clip(t / 1.15, 0, 1)) ** 2.2; hush = unit(band(noise(len(t), 2), 110, 900, 1)) * (e * (.75 + .25 * unit(band(noise(len(t)), 5, 16)).clip(-1.5, 1.5) / 1.5))[:, None] + .5 * wide(unit(band(noise(len(t)), 28, 95)) * e)
    sounds = {'bump-1': blow(.75, 78, 39, 12.5, 11), 'bump-2': blow(.62, 96, 46, 14.5, 14), 'bump-3': blow(.9, 66, 33, 10.5, 9), 'rattle-1': loose(.55, 5), 'rattle-2': loose(.48, 8), 'shred': hush}
    rng = was
    return sounds
def cues():
    t = T(3.4); w = .13
    wave = np.where(t < w, 1 - 2 * t / w, 0.) * np.minimum(1, t / .0016); crack = sum(noise(len(t)) * bump(t, o, .0035) * .5 for o in (.002, w))
    boom = wet(band(wave, 14, 900, 1) * 1.5 + band(crack, 250, 5200, 1), OPEN, 1.6)
    t = T(1.1); light = .95 * chirp(t, 96, 38, .09) * np.exp(-t * 5) + band(noise(len(t)), 60, 420, 1) * 4 * (1 - np.exp(-t * 60)) * np.exp(-t * 3.4) + band(np.clip(noise(len(t)), 2.4, 9) - 2.4, 300, 3400, 1) * 9 * np.exp(-t * 4)
    t = T(.5); shut = .5 * chirp(t, 70, 34, .06) * np.exp(-t * 11) + band(noise(len(t)), 60, 900, 1) * 1.6 * np.exp(-t * 13)
    t = T(2.2); debris = sum(np.roll(noise(len(t)) * np.exp(-t * d) * a, int(o * SR)) for o, d, a in [(.0, 26, 1), (.045, 14, .7), (.12, 9, .5), (.26, 7, .28)])
    ring = modes(t, [187, 311, 523, 877, 1396, 2210], [7, 9, 8, 13, 19, 27], [1, .7, .5, .4, .22, .12])
    hit = wet(2.2 * chirp(t, 140, 27, .07) * np.exp(-t * 4.5) + band(debris, 90, 5200, 1) * 1.8 + ring * .22, OPEN, .5)
    splash = wet(1.6 * chirp(t, 110, 30, .08) * np.exp(-t * 5.5) + band(noise(len(t)), 260, 7800, 1) * (1 - np.exp(-t * 34)) * np.exp(-t * 2.6) * 2.4 + band(noise(len(t)), 60, 300, 1) * np.exp(-t * 4) * 2, OPEN, .35)
    # The world runs back: a tape at speed, its flutter rising and falling, and the blow it began with sucked in again.
    t = T(1.45); run = np.sin(np.pi * np.clip(t / 1.3, 0, 1)); phase = np.cumsum(9 + 46 * run) / SR; tape = band(noise(len(t), 2), 500, 5200, 1) * (.35 + .65 * (np.sin(TAU * phase) > -.2))[:, None] * (run ** .7)[:, None]
    whirr = np.sin(TAU * np.cumsum(180 + 760 * run) / SR) * .22 * run + np.sin(TAU * np.cumsum(271 + 1140 * run) / SR) * .12 * run
    back = np.zeros(len(t)); m = int(.55 * SR); u = T(.55); end = int(1.3 * SR); back[end - m:end] += (chirp(u, 120, 34, .07) * np.exp(-u * 6))[::-1]; rewind = tape * 1.5 + wide(whirr + 1.3 * back)
    def gear(f0, f1): t = T(2.6); motor = np.clip(np.minimum(t / .25, (2.25 - t) / .1), 0, 1); f = f0 + (f1 - f0) * np.clip(t / 2.2, 0, 1); ph = np.cumsum(f) / SR; return motor * (.30 * np.sin(TAU * ph) + .16 * np.sin(TAU * 2.02 * ph) + .1 * np.sin(TAU * 5.1 * ph) + band(noise(len(t)), 200, 1600, 1) * .7) + np.roll(modes(t, [74, 131, 290, 610], [16, 22, 30, 45], [1.6, 1., .6, .35]), int(2.27 * SR)) * (t > 2.27) + modes(t, [92, 210, 480], [30, 40, 60], [.7, .4, .25])
    t = T(1.3); flap = np.clip(np.minimum(t / .12, (1.2 - t) / .12), 0, 1) * (.24 * np.sin(TAU * 231 * t) + .12 * np.sin(TAU * 693 * t) + band(noise(len(t)), 250, 1500, 1) * .4)
    t = T(.7); leaves = band(noise(len(t), 2), 1400, 9000, 1) * (bump(t, .1, .07) + .5 * bump(t, .24, .1))[:, None] * 2 + wide(sum(np.roll(creak(.7, f, 60) * .5, int(o * SR)) for f, o in [(640, .03), (910, .09)]))
    def chirp_(f, sec): t = T(sec); e = np.minimum(1, t / .004) * np.exp(-((t / sec) * 2.2) ** 2); tone = sum(a * np.sin(TAU * np.cumsum(f * q * (1.08 - .34 * t / sec) + 40 * band(noise(len(t)), 20, 200)) / SR) for q, a in ((1, 1), (1.43, .6), (1.9, .35))); return (np.tanh(2 * tone) * .5 + band(noise(len(t)), 700, 6500, 1) * 1.3) * e
    t = T(.6); strut = 1.5 * chirp(t, 88, 41, .06) * np.exp(-t * 11) + modes(t, [137, 291, 463, 1130], [19, 27, 34, 60], [.6, .35, .22, .1]) + band(noise(len(t)), 90, 900, 1) * np.exp(-t * 26) * 1.2
    t = T(.8); bang = 1.2 * chirp(t, 160, 48, .03) * np.exp(-t * 9) + band(noise(len(t)), 250, 8000, 1) * np.exp(-t * 32) * 2.6 + band(noise(len(t)), 90, 700, 1) * np.exp(-t * 7) * (np.sin(TAU * 15 * t) > 0) * .8
    t = T(1.7); flutter = np.clip(np.sin(TAU * np.cumsum(15 - 5.5 * t / 1.7) / SR), -.2, 1); wake = (band(noise(len(t), 2), 30, 190, 1) * 3 + band(noise(len(t), 2), 190, 1500, 1) * .8) * (np.sin(np.pi * np.clip(t / 1.65, 0, 1)) ** .8 * (.35 + .65 * flutter))[:, None]
    def tick(f, sec=.05, d=90, body=0., click=.25): t = T(sec); return np.sin(TAU * f * t) * np.exp(-t * d) + click * band(noise(len(t)), 1800, 9000, 1) * np.exp(-t * 700) + body * chirp(t, 190, 90, .02) * np.exp(-t * 45)
    def two(a, b, gap, sec, d): t = T(sec); v = np.clip(t - gap, 0, None); return np.sin(TAU * a * t) * np.exp(-t * d) * np.minimum(1, t * 900) + (t >= gap) * np.sin(TAU * b * v) * np.exp(-v * d) * np.minimum(1, v * 900)
    t = T(1.2); launch = band(noise(len(t), 2), 90, 2600, 1) * ((1 - np.exp(-t * 9)) * np.exp(-t * 2.4))[:, None] * 2.4 + wide(chirp(t, 60, 150, .5) * np.exp(-t * 3) * .8)
    t = T(.4); contactor = modes(t, [118, 263, 720, 1900], [28, 40, 80, 160], [1.2, .8, .5, .3]); door = wet(modes(T(1.6), [52, 97, 171, 402], [5, 8, 14, 30], [1.5, .9, .5, .2]) + band(noise(int(1.6 * SR)), 120, 1200, 1) * np.exp(-T(1.6) * 6), HALL, .6)
    # A deck at sea. The hook meets steel, the wire screams out of its drum, slower and lower until it stands.
    t = T(2.9); run = np.clip(1 - t / 2.35, 0, 1); turns = np.cumsum(70 + 900 * run ** .9) / SR; wire = sum(a * np.sin(TAU * turns * q + .6 * np.sin(TAU * turns * .13)) for q, a in ((1, .5), (1.51, .3), (2.07, .24), (3.1, .12))) + .9 * unit(band(noise(len(t)), 240, 4200, 1)) * (.6 + .4 * np.sin(TAU * np.cumsum(9 + 46 * run) / SR))
    trap = wet(1.9 * chirp(t, 130, 29, .05) * np.exp(-t * 5.5) + 1.1 * modes(t, [92, 181, 277, 433, 701, 1180], [5, 7, 10, 14, 21, 33], [1, .8, .6, .45, .3, .2]) + .34 * wire * run ** 1.1 * np.minimum(1, t / .05) + .5 * modes(np.clip(t - 2.35, 0, None), [66, 143], [9, 15], [1, .5]) * (t > 2.35), OPEN, .18)
    # Hook on steel and no wire: sparks one can hear.
    t = T(1.1); hook = 1.2 * modes(t, [210, 388, 777, 1465], [16, 19, 26, 40], [1, .7, .5, .3]) + band(np.clip(noise(len(t)), 1.6, 6) - 1.6, 1100, 6200, 1) * 7 * np.clip(1 - t / .85, 0, 1) ** .7 * (.55 + .45 * np.sin(TAU * 31 * t + 3 * np.sin(TAU * 7 * t)))
    # The catapult: the hold-back breaks, steam drives the piston along the whole bow, the water brake stops it dead.
    t = T(3.7); on = np.clip(t / 2.55, 0, 1); ends = np.clip(t - 2.55, 0, None); drives, over = t < 2.55, t >= 2.55; steam = unit(band(noise(len(t), 2), 500, 4800, 1)); push = unit(band(noise(len(t), 2), 24, 130, 2))
    shot = wet(1.3 * chirp(t, 105, 33, .06) * np.exp(-t * 7) + .8 * modes(t, [122, 249, 510], [14, 19, 30], [1, .6, .3]) + 2.1 * chirp(ends, 96, 25, .06) * np.exp(-ends * 5) * over, OPEN, .3)
    shot += (steam * (.1 + .34 * on ** 1.4 * drives + .5 * np.exp(-ends * 3.2) * over)[:, None] + push * (.75 * on ** .8 * drives + .4 * np.exp(-ends * 6) * over)[:, None]) * np.minimum(1, t / .04)[:, None]
    t = T(.22); shutter = band(noise(len(t)), 900, 9000, 1) * (bump(t, .012, .006) + .8 * bump(t, .085, .008)) * 3 + modes(t, [410, 980], [90, 130], [.4, .2])
    return {
        'boom': boom, 'light': wet(light, OPEN, .3), 'shut': shut, 'impact': hit, 'splash': splash, 'rewind': rewind,
        'whoosh-1': whoosh(.8, 260, 2200, .10, .9), 'whoosh-2': whoosh(.7, 340, 3000, .075, .7), 'whoosh-3': whoosh(1.0, 200, 1500, .14, 1.1), 'whoosh-4': whoosh(.6, 420, 3800, .06, .5),
        'creak-1': creak(.5, 212, 46), 'creak-2': creak(.36, 334, 70), 'creak-3': creak(.7, 158, 34), 'creak-4': creak(.28, 477, 90),
        'chirp-1': chirp_(1480, .19), 'chirp-2': chirp_(1210, .26), 'chirp-3': chirp_(1730, .15), 'strut': strut, 'bang': bang, 'wake': wake, 'trap': trap, 'hook': hook, 'shot': shot,
        'gear-down': gear(320, 262), 'gear-up': gear(268, 342), 'flap': flap, 'leaves': leaves,
        **{f'ring-{i + 1}': bell([m, m[:-1] + str(int(m[-1]) + 1)], 5.5, 0, 1.8) for i, m in enumerate(['D5', 'E5', 'F#5', 'A5', 'B5'])}, 'miss': two(293, 220, .09, .5, 11) * .8,
        'medal-1': bell(['D5', 'F#5', 'A5'], 2.4, .11), 'medal-2': bell(['D5', 'F#5', 'A5', 'D6'], 2.1, .11), 'medal-3': bell(['D5', 'F#5', 'A5', 'D6', 'F#6'], 1.9, .11, 3.2), 'medal-4': bell(['A4', 'D5', 'F#5', 'A5', 'D6', 'F#6', 'A6'], 1.6, .10, 3.8),
        'focus': tick(2350, .04, 120, 0, .1), 'confirm': two(784, 1175, .07, .3, 14), 'back': two(740, 494, .055, .26, 16), 'toggle': tick(1175, .08, 60), 'tab': two(880, 988, .045, .16, 26), 'error': two(233, 208, .1, .4, 12),
        'launch': launch, 'contactor': contactor, 'door': door, 'shutter': shutter, 'stamp': tick(116, .24, 22, 1.4, .5),
        'thunder-1': thunder(320, 7, 3), 'thunder-2': thunder(1700, 8.5, 5), 'thunder-3': thunder(6000, 9, 8), **body(), **rough_air(),
    }

# ---- write -----------------------------------------------------------------------------------------
def save(name, x, rate):
    p = os.path.join(OUT, name + '.ogg'); pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', str(x.ndim), '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', rate, '-application', 'audio', p], input=pcm.tobytes(), check=True); return os.path.getsize(p)
want = sys.argv[1:] or ['loops', 'cues']; table = os.path.join(OUT, 'audio.json'); info = json.load(open(table)) if os.path.exists(table) else {'loops': {}, 'cues': {}}
EDGE = int(.12 * SR)
if 'loops' in want:
    info['loops'] = {}
    for name, x in loops().items():
        # Loops all have the same loudness (-20 dB RMS): the mix sets the levels, not the files.
        x = unit(x) * 10 ** (-20 / 20); x = np.tanh(x * 1.1) / 1.1; size = save('loop-' + name, np.concatenate([x[-EDGE:], x, x[:EDGE]]), '80k' if 'wind' in name else '64k')
        info['loops'][name] = {'from': round(EDGE / SR, 4), 'sec': round(len(x) / SR, 4)}; print(f'{name:12s} {len(x) / SR:5.1f} s {size // 1024:4d} kB  peak {np.abs(x).max():.2f}  seam {np.abs(x[0] - x[-1]).max() / np.quantile(np.abs(np.diff(x, axis=0)), .999):.2f}')
if 'cues' in want:
    info['cues'] = {}; at = EDGE; strip = [np.zeros((EDGE, 2))]
    for name, x in cues().items():
        x = fade(wide(x)); x = x * .89 / np.abs(x).max(); info['cues'][name] = {'from': round(at / SR, 4), 'sec': round(len(x) / SR, 4)}; strip += [x, np.zeros((EDGE, 2))]; at += len(x) + EDGE
    size = save('cues', np.concatenate(strip), '112k'); print(f'cues: {len(info["cues"])} sounds, {at / SR:.1f} s, {size // 1024} kB')
json.dump(info, open(table, 'w'), indent=0, separators=(',', ':'))
