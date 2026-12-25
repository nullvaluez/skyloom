"""What a place sounds like, made from nothing but NumPy: beds that lie over a land (surf, leaves, a jungle, crickets, the hum of a
city) and voices that call out of it (gulls, bells, horns, sirens, dogs, a train far off).

    python art/finish/flight/build-places.py      (needs numpy and ffmpeg with libopus)

Writes public/finish/flight/audio/: place-<bed>.ogg, places.ogg with all the voices, and places.json: where each begins and how
long it is. The same seed gives the same sounds. lib/fly/finish/flight/audio/places.js plays them, lib/fly/finish/atlas/sound.js says where.
"""
import os
here = os.path.dirname(os.path.abspath(__file__)); __file__ = os.path.join(here, 'build-audio.py')
TOOLS = open(__file__, encoding='utf8').read(); exec(TOOLS.split('# ---- loops')[0])  # the small tools of the flight's own sounds
exec(next(l for l in TOOLS.splitlines() if l.startswith('def modes(')))
rng = np.random.default_rng(1225)

def dull(x, hz): return band(x, 1, hz)  # close the open top of a noise, as air and distance do
def hall(x, dark=1800, mix=.35, tail=.8): return wet(x, OPEN if dark < 2500 else HALL, mix, tail)
def ring(out, x, at):
    """Lay a sound into a loop at `at` seconds; what runs over the end comes in at the beginning."""
    i = (int(at * SR) + np.arange(len(x))) % len(out); np.add.at(out, i, wide(x))
def call(f, amp, harm=(1, .5, .25, .12), rough=0.):
    """A voice: f the note at every sample, amp its loudness, harm its overtones, rough how hoarse it is."""
    f = f * (1 + rough * band(noise(len(f)), 20, 140, 1)); ph = np.cumsum(f) / SR; return amp * sum(a * np.sin(TAU * ph * (i + 1)) for i, a in enumerate(harm))
def line(n, *points): x = np.linspace(0, 1, n); p = np.array(points, float); return np.interp(x, p[:, 0], p[:, 1])
def smoothed(x, sec): m = max(1, int(sec * SR)); return np.convolve(np.pad(x, m, 'edge'), np.ones(m) / m, 'same')[m:-m]

# ---- beds -------------------------------------------------------------------------------------------
def surf(sec=17):
    n = int(sec * SR); out = .10 * unit(band(noise(n, 2), 90, 2400, 1)); at = 0.
    for gap, big, side in [(4.1, 1., -.3), (3.3, .62, .5), (4.9, 1.15, .1), (2.6, .5, -.6), (2.1, .8, .35)]:
        t = T(7.5); m = len(t); rise = np.where(t < 1.5, (t / 1.5) ** 3, 0); falls = np.where(t >= 1.5, np.exp(-(t - 1.5) / .75), 0); wash = np.where(t >= 1.7, (1 - np.exp(-(t - 1.7) / .5)) * np.exp(-(t - 1.7) / 1.7), 0) * np.minimum(1, (7.5 - t) / 1.5)
        body = unit(band(noise(m, 2), 45, 420, 1)) * (rise * .8 + falls)[:, None]; crash = unit(band(noise(m, 2), 300, 3800, 1)) * (rise ** 2 * .3 + falls)[:, None]; hiss = unit(band(noise(m, 2), 1500, 7000, 1)) * (wash * (.7 + .3 * unit(band(noise(m), 2, 14)).clip(-2, 2)))[:, None]
        w = big * (body * 1.1 + crash * .8 + hiss * .42); w[:, 0] *= 1 - .5 * max(0, side); w[:, 1] *= 1 + .5 * min(0, side); ring(out, w, at); at += gap
    return out
def leaves(sec, lo, hi, depth): n = int(sec * SR); return unit(band(noise(n, 2), lo, hi, 1)) * swell(n, .07, .7, depth)[:, None] + .35 * unit(band(noise(n, 2), 120, 500, 1)) * swell(n, .05, .4, depth)[:, None]
def chorus(sec, voices, one):
    """Many of a kind, each with its own place, note and beat."""
    n = int(sec * SR); out = np.zeros((n, 2))
    for i in range(voices): out += pan(one(n, i), rng.uniform(-.95, .95)) * rng.lognormal(-.3, .7)
    return out
def pulses(n, rate, duty, phase, soft=.0015):
    whole = max(1, round(rate * n / SR)); x = ((np.arange(n) * whole / n + phase) % 1) / duty; return np.where(x < 1, np.sin(np.pi * np.clip(x, 0, 1)) ** .7, 0)
def circle(n, f): return np.sin(TAU * round(f * n / SR) * np.arange(n) / n + rng.uniform(0, 6))
def cicadas(n, i): f = rng.uniform(3900, 6400); buzz = band(noise(n), f / 1.09, f * 1.09, 3); return unit(buzz * pulses(n, rng.uniform(95, 190), .7, rng.random())) * swell(n, .06, .5, .55)
def rasps(n, i): f = rng.uniform(4300, 5400); whirr = pulses(n, rng.uniform(7, 10), .72, rng.random()); return unit(band(noise(n), f / 1.05, f * 1.05, 3) * pulses(n, 170, .7, 0) * whirr) * swell(n, .05, .3, .6) # the summer of Japan
def crickets(n, i): f = rng.uniform(3700, 4900); return circle(n, f) * pulses(n, rng.uniform(26, 34), .55, 0) * (pulses(n, rng.uniform(1.4, 2.6), .42, rng.random()) > .12) * swell(n, .05, .4, .35)
def frogs(n, i):
    f = rng.uniform(420, 1500); croak = pulses(n, rng.uniform(38, 75), .5, 0); return (circle(n, f) + .5 * circle(n, f * 2.02)) * croak * pulses(n, rng.uniform(.7, 1.9), .38, rng.random())
def song(kind):
    """One phrase of a small bird."""
    out = []
    for _ in range(rng.integers(2, 6)):
        d = rng.uniform(.05, .16); m = int(d * SR); f0 = rng.uniform(*kind); shape = rng.integers(4); f = f0 * (1 + {0: line(m, (0, .25), (1, -.2)), 1: line(m, (0, -.18), (.5, .15), (1, -.1)), 2: .09 * np.sin(TAU * 32 * T(d)[:m]), 3: line(m, (0, -.2), (1, .25))}[int(shape)]); out += [call(f, np.sin(np.pi * np.linspace(0, 1, m)) ** .8, (1, .12)), np.zeros(int(rng.uniform(.02, .09) * SR))]
    return np.concatenate(out)
def birds(sec, many, kind, bed=.05):
    n = int(sec * SR); out = bed * unit(band(noise(n, 2), 700, 5000, 1)) * swell(n, .06, .5, .5)[:, None]; at = 0.
    for _ in range(many): x = song(kind); far = rng.random(); ring(out, hall(pan(x * (.16 + .5 * (1 - far) ** 2), rng.uniform(-.95, .95)), 1800, .25 + .5 * far, .6), rng.uniform(0, sec))
    return out
def jungle(sec=16):
    n = int(sec * SR); out = .55 * unit(chorus(sec, 5, cicadas)) + .5 * unit(chorus(sec, 5, crickets)) + .12 * unit(band(noise(n, 2), 200, 1800, 1)); out += 2.1 * birds(sec, 11, (900, 2600), 0.)
    for at in (2.2, 7.9, 12.6): # one with a big voice, that whoops upward
        t = T(1.5); m = len(t); f = line(m, (0, 420), (.3, 520), (.62, 980), (1, 700)); amp = np.interp(t, [0, .1, .4, .5, .62, 1.2, 1.5], [0, .8, .7, 0, 1, .6, 0]); ring(out, hall(pan(call(f, .6 * amp, (1, .4, .12)), rng.uniform(-.8, .8)), 1800, .8, 1.4), at)
    return out
def city(sec=16):
    n = int(sec * SR); out = 1.25 * unit(band(noise(n, 2), 38, 190, 1)) * swell(n, .05, .4, .25)[:, None] + .55 * unit(band(noise(n, 2), 350, 1700, 1)) * swell(n, .06, .5, .35)[:, None]
    for _ in range(9): # one drives by
        d = rng.uniform(2.5, 5); t = T(d); e = np.exp(-((t - d / 2) / (d / 6)) ** 2); side = rng.choice([-1, 1]); a = side * np.tanh((t - d / 2) / (d / 7)); x = (unit(band(noise(len(t)), 450, 2300, 1)) + .8 * unit(band(noise(len(t)), 60, 160, 1))) * e * rng.uniform(.25, .7); ring(out, np.stack([x * np.sqrt((1 - .8 * a) / 2), x * np.sqrt((1 + .8 * a) / 2)], 1), rng.uniform(0, sec))
    return out
def dunes(sec=15):
    n = int(sec * SR); out = .6 * unit(band(noise(n, 2), 90, 700, 1)) * swell(n, .05, .35, .6)[:, None]
    for f, a in ((430, .8), (610, .55), (880, .3)): # the wind over an edge: a note that wanders with its strength
        g = swell(n, .05, .3, .7); x = noise(n, 1); lowhi = [unit(band(x, f * q / 1.06, f * q * 1.06, 3)) for q in (.86, 1., 1.16)]; k = np.clip((g - .6) * 1.1, 0, 2); y = lowhi[0] * np.clip(1 - k, 0, 1) + lowhi[1] * np.clip(1 - np.abs(k - 1), 0, 1) + lowhi[2] * np.clip(k - 1, 0, 1); out += pan(y * g * a * .7, rng.uniform(-.5, .5))
    return out + .2 * unit(band(noise(n, 2), 3000, 9000, 1)) * swell(n, .08, .8, .9)[:, None] # and the sand it carries
def falls(sec=12): n = int(sec * SR); return 1.2 * unit(band(noise(n, 2), 35, 260, 1)) * swell(n, .3, 3, .12)[:, None] + unit(band(noise(n, 2), 260, 2600, 1)) + .4 * unit(band(noise(n, 2), 2600, 8000, 1)) * swell(n, .5, 6, .15)[:, None]
def crowd(sec=12):
    n = int(sec * SR); out = np.zeros((n, 2))
    for f, w, a in ((480, 1.5, 1.), (900, 1.4, .7), (1500, 1.35, .4), (2600, 1.3, .18)): out += a * unit(band(noise(n, 2), f / w, f * w, 1))
    return out * swell(n, .08, .5, .3)[:, None]

# ---- voices -----------------------------------------------------------------------------------------
def gull(notes):
    out = []
    for d, f0, f1, a in notes: m = int(d * SR); u = np.linspace(0, 1, m); f = line(m, (0, f0 * .8), (.12, f0), (.45, (f0 + f1) / 2), (1, f1)); out += [call(f, a * np.sin(np.pi * u ** .6) ** .8, (1, .8, .75, .45, .3, .15), .5), np.zeros(int(.07 * SR))]
    return hall(np.tanh(1.4 * band(np.concatenate(out), 700, 6500, 1)), 1800, .4, .7)
def bell(f, sec, partials, strike=.5):
    t = T(sec); x = sum(a * np.exp(-t * d) * np.sin(TAU * f * q * t + q) * (1 + .12 * np.sin(TAU * b * t)) for q, a, d, b in partials) * np.minimum(1, t / .002); return hall(x + strike * band(noise(len(t)), f * 3, f * 14, 1) * np.exp(-t * 60), 1500, .55, 1.2)
CHURCH = [(.5, .8, .55, .7), (1, 1, .9, 1.1), (1.19, .75, 1.1, .9), (1.5, .4, 1.6, 1.3), (2, .75, 1.5, .8), (2.52, .3, 2.6, 1), (3.01, .28, 3.2, 1.4), (4.1, .16, 4.8, 1)]
def horn(notes, spans, sec, hoarse=.02, lo=140, hi=4200):
    t = T(sec); amp = np.zeros(len(t))
    for a, b in spans: amp = np.maximum(amp, np.clip(np.minimum((t - a) / .09, (b - t) / .16), 0, 1))
    x = sum(call(np.full(len(t), f) * (1 - .02 * np.exp(-((t - spans[0][0]) / .12) ** 2)), np.ones(len(t)), (1, .8, .7, .45, .3, .2, .12), hoarse) for f in notes); return hall(np.tanh(band(x, lo, hi, 1) / len(notes) * 1.5) * smoothed(amp, .03) * (1 + .05 * band(noise(len(t)), 2, 9) / .01 * .1), 1500, .7, 1.6)
def siren(kind, sec):
    t = T(sec)
    if kind == 'wail': f = 1050 + 420 * np.sin(TAU * t / 4.2 - 1.4)
    elif kind == 'two': f = smoothed(np.where((t % 1.1) < .55, 435., 580.), .012)
    else: f = 760 + 230 * np.sign(np.sin(TAU * t * 1.7)) * 0 + 230 * np.abs(((t * .55) % 1) * 2 - 1) # the slow rise and fall of Japan
    return hall(band(call(f, np.minimum(1, np.minimum(t / .8, (sec - t) / 1.6)), (1, .5, .55, .25, .2), .004), 350, 4200, 1), 1500, .9, 1.5)
def honk(notes, spans): return horn(notes, spans, spans[-1][1] + .25, .015, 250, 5200)
def bark(f, n, gap):
    out = []
    for i in range(n): m = int(rng.uniform(.10, .15) * SR); u = np.linspace(0, 1, m); out += [np.tanh(2.2 * (call(line(m, (0, f * .8), (.25, f * 1.25), (1, f * .7)), np.sin(np.pi * u ** .5), (1, .9, .8, .7, .5, .35), 1.6) + .5 * unit(band(noise(m), 500, 2400, 1)) * np.sin(np.pi * u ** .4))), np.zeros(int(gap * rng.uniform(.8, 1.3) * SR))]
    return hall(band(np.concatenate(out), 260, 3000, 1), 1500, .8, .9)
def cow(f): m = int(1.7 * SR); u = np.linspace(0, 1, m); x = call(line(m, (0, f * .9), (.3, f * 1.12), (.8, f * 1.05), (1, f * .85)), np.sin(np.pi * u ** .7) ** .7, tuple(1 / (i + 1) ** .5 for i in range(16)), .25); return hall(sum(a * band(x, c / 1.4, c * 1.4, 1) for c, a in ((300, 1), (720, .8), (1700, .22))), 1500, .6, .8)
def cowbells():
    out = np.zeros((int(4.5 * SR), 2))
    for _ in range(26): f = rng.choice([410, 520, 640, 760, 930]) * rng.uniform(.99, 1.01); t = T(.7); ring(out, pan(sum(a * np.sin(TAU * f * q * t) * np.exp(-t * d) for q, a, d in ((1, 1, 7), (1.63, .7, 10), (2.4, .5, 15), (3.9, .25, 24))) * np.minimum(1, t / .001) * rng.uniform(.3, 1), rng.uniform(-.9, .9)), rng.uniform(0, 3.7))
    return out
def owl(): t = T(2.6); amp = sum(np.exp(-((t - at) / w) ** 4) * a for at, w, a in ((.25, .16, .7), (.95, .10, .6), (1.22, .10, .7), (1.75, .30, 1))); return hall(call(365 * (1 + .03 * np.sin(TAU * 1.1 * t)), amp, (1, .12, .04)), 1500, .5, 1.2)
def wolf(f): t = T(4.6); u = t / 4.6; return hall(call(f * line(len(t), (0, .7), (.12, 1.), (.3, 1.32), (.7, 1.26), (1, .8)) * (1 + .012 * np.sin(TAU * 4.4 * t)), np.sin(np.pi * np.clip(u, 0, 1) ** .6) ** .8, (1, .45, .2, .08), .02), 1500, 1.1, 2.2)
def rooster(): parts = [(.16, 620, 760), (.12, 780, 800), (.16, 860, 980), (.75, 1010, 620)]; x = np.concatenate([np.concatenate([call(line(int(d * SR), (0, a), (.3, max(a, b)), (1, b)), np.sin(np.pi * np.linspace(0, 1, int(d * SR)) ** .5) ** .6, (1, .8, .8, .5, .4, .25), .35), np.zeros(int(.03 * SR))]) for d, a, b in parts]); return hall(band(x, 500, 5000, 1), 1500, .4, .8)
def burner(): t = T(2.6); e = np.minimum(1, t / .08) * np.where(t < 1.9, 1, np.exp(-(t - 1.9) / .16)); return hall((unit(band(noise(len(t), 2), 70, 420, 1)) + .8 * unit(band(noise(len(t), 2), 420, 2600, 1))) * (e * (1 + .18 * unit(band(noise(len(t)), 9, 26))))[:, None], 1500, .35, .6) # of a hot air balloon
def rail(sec=6.5): # a long train a mile off: the roar of it, and its wheels on the joints
    t = T(sec); e = np.sin(np.pi * t / sec) ** 1.5; clack = np.zeros(len(t))
    for i in range(int(sec / .62)):
        for off in (0, .13): k = int((i * .62 + off) * SR); u = t[:len(t) - k]; clack[k:] += modes(u, [160, 390, 840], [40, 60, 90], [1, .5, .3])
    return hall((unit(band(noise(len(t), 2), 60, 900, 1)) * .8 + .5 * wide(clack)) * e[:, None], 1500, .6, .8)

BEDS = {
    'surf': lambda: surf(), 'leaves': lambda: leaves(14, 900, 6000, .5), 'firs': lambda: leaves(14, 350, 2400, .6), 'birds': lambda: birds(16, 16, (2300, 5200)), 'dawn': lambda: birds(16, 40, (1900, 5600)), 'jungle': lambda: jungle(), 'cicadas': lambda: chorus(14, 9, cicadas), 'semi': lambda: chorus(14, 8, rasps),
    'crickets': lambda: chorus(15, 9, crickets), 'frogs': lambda: .8 * unit(chorus(15, 12, frogs)) + .5 * unit(chorus(15, 5, crickets)), 'city': lambda: city(), 'dunes': lambda: dunes(), 'falls': lambda: falls(), 'crowd': lambda: crowd(),
}
def voices():
    AM7 = [277, 330, 370, 440, 554]
    return {
        'gull-1': gull([(.42, 1500, 980, 1), (.30, 1420, 930, .8), (.28, 1400, 900, .7)]), 'gull-2': gull([(.7, 1650, 900, 1)]), 'gull-3': gull([(.16, 1250, 1050, .8), (.15, 1260, 1040, .9), (.15, 1280, 1050, 1), (.17, 1260, 1000, .9), (.2, 1230, 960, .7)]),
        'bell-church': bell(208, 5.2, CHURCH), 'bell-campanile': bell(392, 3.6, CHURCH), 'bell-temple': bell(118, 8.5, [(1, 1, .35, 1.6), (1.02, .7, .33, .9), (2.03, .5, .8, 1.2), (2.9, .35, 1.4, 1), (4.2, .2, 2.4, 1)], .25),
        'train-us': horn(AM7, [(.05, 1.25), (1.75, 2.95), (3.4, 3.8), (4.15, 5.7)], 6), 'train-eu': horn([311, 370], [(.05, .75), (.8, 1.7)], 2), 'train-low': horn([196, 247, 294], [(.05, 2.4)], 2.7), 'ship': horn([73, 110, 147], [(.1, 3.9)], 4.3, .03, 55, 900),
        'siren-wail': siren('wail', 8.6), 'siren-two': siren('two', 6.6), 'siren-rise': siren('rise', 7.4), 'honk-1': honk([415, 523], [(.02, .34)]), 'honk-2': honk([370, 466], [(.02, .16), (.26, .62)]), 'honk-3': honk([620, 740], [(.02, .10), (.16, .24), (.30, .42)]),
        'dog': bark(430, 4, .28), 'dog-big': bark(260, 3, .4), 'cow': cow(118), 'cowbells': cowbells(), 'owl': owl(), 'wolf': wolf(330), 'rooster': rooster(), 'burner': burner(), 'rail': rail(),
        'tram': bell(980, 1., [(1, 1, 7, 2), (2.3, .5, 11, 1), (3.7, .3, 16, 1)], .3) + 0,
    }
def save(name, x, rate):
    p = os.path.join(OUT, name + '.ogg'); pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', str(x.ndim), '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', rate, '-application', 'audio', p], input=pcm.tobytes(), check=True); return os.path.getsize(p)
EDGE = int(.12 * SR); info = {'loops': {}, 'cues': {}}; total = 0
for name, make in BEDS.items():
    rng = np.random.default_rng(abs(hash_ := sum(ord(c) * 131 ** i for i, c in enumerate(name))) % 2 ** 32) # a bed that is changed leaves the others as they are
    x = dull(wide(make()), 9000); x = unit(x) * .1; x = np.tanh(x * 1.1) / 1.1; size = save('place-' + name, np.concatenate([x[-EDGE:], x, x[:EDGE]]), '56k'); total += size
    info['loops'][name] = {'from': round(EDGE / SR, 4), 'sec': round(len(x) / SR, 4)}; print(f'{name:10s} {len(x) / SR:5.1f} s {size // 1024:4d} kB  peak {np.abs(x).max():.2f}')
rng = np.random.default_rng(24); at = EDGE; strip = [np.zeros((EDGE, 2))]
for name, x in voices().items():
    x = fade(wide(x), .004, .15); x = x * .89 / np.abs(x).max(); info['cues'][name] = {'from': round(at / SR, 4), 'sec': round(len(x) / SR, 4)}; strip += [x, np.zeros((EDGE, 2))]; at += len(x) + EDGE
size = save('places', np.concatenate(strip), '80k'); print(f'voices: {len(info["cues"])}, {at / SR:.0f} s, {size // 1024} kB; all {(total + size) // 1024} kB')
json.dump(info, open(os.path.join(OUT, 'places.json'), 'w'), indent=0, separators=(',', ':'))
