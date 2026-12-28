"""What one hears of oneself on a parachute jump, made from nothing but NumPy.

    python art/finish/foot/build-sound.py        (needs numpy and ffmpeg with libopus)

Writes public/finish/foot/sound/: cues.ogg (all short sounds in a row), loops.ogg (what lasts), sound.json (where each begins and how long it is).
Its tools stand in soundkit.py beside it. FOOT_SOUND=<folder> writes there instead.
"""
import sys
sys.dont_write_bytecode = True
from soundkit import *

def cues():
    # The hand at the hip, the small parachute thrown into the wind, and its pop as it stands there.
    n = int(.5 * SR); t = T(.5); pull = np.zeros((n, 2))
    for at, level in [(.0, .5), (.055, .35)]: u = T(.05); put(pull, band(noise(len(u)), 1300, 5600, 1) * np.sin(np.pi * np.minimum(1, u / .05)) ** 2, at, .5 * level, .55)
    flies = band(noise(n), 320, 1900, 1) * np.clip((t - .1) / .06, 0, 1) * np.clip((.31 - t) / .02, 0, 1) * (.35 + .65 * (np.sin(TAU * 41 * t) > 0)); put(pull, unit(flies), 0, .16, .4)
    put(pull, clap(1, 1.7), .3, .8, .2); put(pull, thump(.16, 170, 95, .03, 34), .3, .5, .2)

    # The bag leaves the back; the lines are torn out of their rubber bands, faster and faster, to the end of the last one.
    LONG = .56; n = int((LONG + .02) * SR); t = np.arange(n) / SR; rip = np.zeros((n, 2)); at, gap, i = .035, .046, 0
    put(rip, band(noise(int(.12 * SR)), 90, 460, 1) * np.exp(-T(.12) * 38), 0, 1.1)
    while at < LONG - .02: put(rip, snap(.86 + .32 * at / LONG + rng.uniform(-.06, .06)), at, (.42 + .6 * at / LONG) * rng.uniform(.75, 1.15), (.62 if i % 2 else -.62) * rng.uniform(.5, 1)); at += gap * rng.uniform(.82, 1.18); gap = max(.0165, gap * .935); i += 1
    lo, hi = band(noise(n, 2), 650, 1700, 1), band(noise(n, 2), 1900, 5600, 1); k = (t / LONG)[:, None]; hiss = (unit(lo) * (1 - k) + unit(hi) * k) * (k ** 1.7) * .34; hiss[int(LONG * SR):] = 0; rip += hiss

    # They are out: the harness is pulled tight, buckles and all.
    snatch = np.zeros((int(.75 * SR), 2)); u = T(.09)
    put(snatch, band(noise(len(u)), 900, 9500, 1) * np.exp(-u * 260), 0, .95); put(snatch, unit(band(noise(len(u)), 330, 1500, 1)) * np.exp(-u * 60), .001, .55); put(snatch, thump(.4, 108, 54, .04, 15), 0, .85)
    for at, level, side, p in [(.012, .10, -.6, 1.12), (.031, .07, .6, 1.27), (.058, .045, -.3, 1.4)]: put(snatch, steel(p), at, level, side)
    put(snatch, creak(.5, 300, 46), .11, .13, -.35); put(snatch, creak(.42, 390, 39), .17, .1, .4)

    # Twenty square metres of cloth that catch the air: the blow, the air that rushes into the cells, and the cloth that beats until they stand.
    LAST = 2.3; n = int(LAST * SR); t = np.arange(n) / SR; fill = np.zeros((n, 2))
    put(fill, thump(1.1, 74, 34, .10, 5.4, 2.6), 0, .8); put(fill, unit(band(noise(int(.9 * SR)), 70, 270, 1)) * rise(T(.9), .007) * np.exp(-T(.9) * 5.2), 0, .55)
    parts = [(150, 480, bump) for bump in [np.exp(-t * 3.2) * rise(t, .02)]] + [(480, 1500, np.exp(-((t - .26) / .3) ** 2) + .25 * np.exp(-t * 1.9)), (1500, 5200, .55 * np.exp(-((t - .2) / .2) ** 2) + .1 * np.exp(-t * 2.4))]
    for a, b, env in parts: fill += unit(band(noise(n, 2), a, b, 1)) * (env * swell(n, 3, 11, .28))[:, None] * .4
    put(fill, clap(1, 2.6), 0, 2.4); put(fill, clap(1, 1.9), .021, 1.5, -.4); put(fill, clap(1, 2.1), .047, 1.7, .45)
    at = .075
    while at < LAST - .15: put(fill, clap(1, rng.uniform(.8, 2.2)), at, min(2, .95 * rng.lognormal(0, .5)) * np.exp(-at / .8), rng.uniform(-.85, .85)); at += rng.exponential(1 / (8 + 34 * np.exp(-at / .4)))
    beat, at = np.zeros(n), .1 # the cells one after the other, slower and slower
    while at < LAST - .2: i = int(at * SR); u = t[:n - i]; beat[i:] += np.exp(-u * 26) * rise(u, .006) * rng.uniform(.6, 1.1) * np.exp(-at / .75); at += rng.uniform(.8, 1.2) / (14 - 4.5 * min(1, at / 1.5))
    fill += unit(band(noise(n, 2), 210, 1500, 1)) * beat[:, None] * .62
    # Down here in the middle of it a clap is never a click: every seam answers a little later than the last.
    m = int(.07 * SR); smear = noise(m, 2) * np.exp(-np.arange(m) / SR * 55)[:, None]; smear /= np.sqrt((smear ** 2).sum(0)); N = n + m
    fill += .3 * np.fft.irfft(np.fft.rfft(fill, N, axis=0) * np.fft.rfft(smear, N, axis=0), N, axis=0)[:n]; fill = np.tanh(fill / np.abs(fill).max() * 2.4)

    # The slider: a small sail that flutters its way down the lines to one's ears, and stops there on the links.
    WAY = 1.28; n = int((WAY + .4) * SR); slider = np.zeros((n, 2)); at = 0.; i = 0
    while at < WAY - .012:
        k = at / WAY; u = T(.07); flap = band(noise(len(u)), 480, 3400, 1) * np.exp(-u * 120); body = band(noise(len(u)), 120, 330, 1) * np.exp(-u * 70)
        put(slider, flap / np.abs(flap).max() + .55 * body / np.abs(body).max(), at, (.12 + .5 * k ** 1.4) * rng.uniform(.75, 1.2), rng.uniform(-.35, .35)); at += rng.uniform(.88, 1.12) / (31 - 21 * k ** .8); i += 1
    slider = near(slider, 1500, 9000); u = T(.12); put(slider, unit(band(noise(len(u)), 190, 2600, 1)) * np.exp(-u * 52), WAY, .5); put(slider, thump(.2, 150, 90, .03, 26), WAY, .5)
    for at, level, side, p in [(0, .3, -.75, 1), (.009, .27, .75, 1.045), (.027, .2, -.7, .97), (.034, .17, .7, 1.02), (.09, .06, -.7, 1)]: put(slider, steel(p), WAY + at, level, side)

    # An end cell that was still rolled in, and is thrown open.
    def cell(p):
        out = np.zeros((int(.7 * SR), 2)); u = T(.5); put(out, unit(band(noise(len(u)), 105, 720 * p, 1)) * rise(u, .012) * np.exp(-u * 13), 0, .6); put(out, thump(.4, 88 * p, 52, .045, 14), .004, .5); put(out, clap(1, 2.2), .012, 1.7)
        for at in np.cumsum(rng.uniform(.018, .05, 6)): put(out, clap(1, rng.uniform(.8, 1.6)), .02 + at, .9 * np.exp(-at / .12), rng.uniform(-.3, .3))
        shiver = unit(band(noise(len(u)), 700, 3000, 1)) * np.exp(-u * 9) * (np.sin(TAU * (23 * u - 9 * u * u)) > .2); put(out, shiver, .05, .11); return out

    # The harness, and then somebody breathes out.
    def strains(a, b, side): x = np.zeros((int(1.1 * SR), 2)); put(x, creak(.95, a, 34), 0, .5, side); put(x, creak(.8, b, 27), .12, .4, -side); return band(x, 120, 3600, 1)
    def says(sec, tract, env):
        x = noise(int(sec * SR)); y = sum(a * unit(band(x, f - w, f + w, 2)) for f, w, a in tract); return (y + .12 * unit(band(x, 3500, 8000, 1))) * env(T(sec))
    breath = np.zeros((int(2. * SR), 2)); put(breath, says(.32, [(480, 90, .7), (1750, 190, 1), (2850, 260, .6)], lambda t: np.sin(np.pi * np.minimum(1, t / .32)) ** 1.5), 0, .26)
    put(breath, says(1.45, [(640, 110, 1), (1180, 150, .8), (2500, 230, .4), (3400, 300, .18)], lambda t: rise(t, .05) * np.exp(-t * 2.3) * (1 + .12 * np.sin(TAU * 5.3 * t)) * np.clip((1.45 - t) / .3, 0, 1)), .42, .4)
    return {'pull': pull, 'rip': rip, 'snatch': snatch, 'fill': fill, 'slider': slider, 'cell-1': cell(1.), 'cell-2': cell(1.13), 'creak-1': strains(270, 415, -.4), 'creak-2': strains(320, 500, .35), 'breath': breath}

# ---- what lasts --------------------------------------------------------------------------------------
def loops():
    n = 9 * SR; t = T(9)
    def ears(lo, hi, level, same=.45): one = noise(n); x = noise(n, 2) * np.sqrt(1 - same) + one[:, None] * np.sqrt(same); return unit(band(x, lo, hi, 1)) * level
    # The roar of the fall: most of it low, and it beats at the ears, each for itself.
    buffet = np.stack([np.clip(1 + .55 * unit(band(noise(n), 7, 19, 1)), .1, 2.6) for _ in range(2)], 1)
    fall = (ears(38, 150, 1.) + ears(150, 560, .82)) * buffet + ears(560, 2100, .34) * swell(n, .5, 6, .22)[:, None] + ears(2100, 6500, .075, .2) * swell(n, .8, 9, .3)[:, None]
    # Sleeves and trouser legs, one on each side, never in step.
    suit = np.zeros((n + SR // 2, 2))
    for side, rate in [(-.8, 31.), (.75, 35.5), (-.25, 24.)]:
        at = rng.uniform(0, .03)
        while at < 9: u = T(.045); x = band(noise(len(u)), 380, 3300, 1) * np.exp(-u * 95); put(suit, x / np.abs(x).max(), at, rng.uniform(.4, 1), side + rng.uniform(-.12, .12)); at += rng.uniform(.78, 1.22) / rate
    suit[:SR // 2] += suit[n:]; suit = suit[:n] * swell(n, .4, 3, .35)[:, None]
    # Under the cloth: a breath of air, and the lines sing in it: a thread of 2 to 3 mm in 12 m/s, some 700 to 1,100 Hz, never quite the same.
    sings = np.zeros((n, 2)); f = np.fft.rfftfreq(n, 1 / SR)
    for hz, level, side in [(612, .5, -.6), (748, .8, .5), (913, 1, -.35), (1094, .55, .65), (1391, .22, -.1)]:
        x = np.fft.irfft(np.fft.rfft(noise(n)) * np.exp(-((f - hz) / (hz * .013)) ** 2), n); sings += pan(unit(x) * swell(n, .12, .8, .55), side) * level
    tail = np.zeros((n + SR // 2, 2)); at = .02
    while at < 9: x = band(noise(int(.03 * SR)), 700, 2600, 1) * np.exp(-T(.03) * 150); put(tail, x / np.abs(x).max(), at, .5 * rng.lognormal(-.4, .6), rng.uniform(-.5, .5)); at += rng.uniform(.6, 1.6) / 15
    tail[:SR // 2] += tail[n:]
    lines = ears(90, 420, 1., .6) * swell(n, .15, 1.2, .35)[:, None] + ears(420, 1900, .3, .3) * swell(n, .2, 1.6, .4)[:, None] + .2 * unit(sings) + .1 * unit(tail[:n])
    return {'fall': fall, 'suit': suit, 'lines': lines}

write(os.environ.get('FOOT_SOUND') or os.path.join(ROOT, 'public', 'finish', 'foot', 'sound'), cues(), loops())
