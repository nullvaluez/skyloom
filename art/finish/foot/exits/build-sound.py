"""What one hears at the door of an aircraft in flight, made from nothing but NumPy: six kinds of torn air, and what is done there by hand, by gas and by powder.

    python art/finish/foot/exits/build-sound.py        (needs numpy and ffmpeg with libopus)

Writes public/finish/foot/exits/sound/. How a cabin hums and how fast the air beats at its opening is told by the type itself (table.js) and laid over these by the game (noise.js)."""
import os, sys
sys.dont_write_bytecode = True; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from soundkit import *
rng = np.random.default_rng(41); import soundkit; soundkit.rng = rng
OUT = os.environ.get('FOOT_SOUND') or os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..', 'public', 'finish', 'foot', 'exits', 'sound'))


def ears(n, lo, hi, level, same=.45): one = noise(n); x = noise(n, 2) * np.sqrt(1 - same) + one[:, None] * np.sqrt(same); return unit(band(x, lo, hi, 1)) * level
def thread(n, hz, wide_=.012):
    """a tone the wind makes: never quite the same"""
    f = np.fft.rfftfreq(n, 1 / SR); return unit(np.fft.irfft(np.fft.rfft(noise(n)) * np.exp(-((f - hz) / (hz * wide_)) ** 2), n))
def ring(sec, freqs, dies, amps): return modes(T(sec), freqs, dies, amps)
def burst(sec, lo, hi, dies, a=.002): t = T(sec); return unit(band(noise(len(t)), lo, hi, 1)) * rise(t, a) * np.exp(-t * dies)
def sweep(sec, lo, hi, lo2, hi2):
    """air whose colour runs from one band to another"""
    n = int(sec * SR); k = np.linspace(0, 1, n)[:, None]; return unit(band(noise(n, 2), lo, hi, 1)) * (1 - k) + unit(band(noise(n, 2), lo2, hi2, 1)) * k
def hall(x, sec=.5, level=.3):
    """the answer of a large metal room"""
    m = int(sec * SR); tail = noise(m, 2) * np.exp(-np.arange(m) / SR * 6.9 / sec)[:, None]; tail = band(tail, 90, 2600, 1); tail /= np.sqrt((tail ** 2).sum(0)); n = len(x) + m; return np.concatenate([x, np.zeros((m, 2))]) + level * np.fft.irfft(np.fft.rfft(x, n, axis=0) * np.fft.rfft(tail, n, axis=0), n, axis=0)


def loops():
    S = 8; n = S * SR; slow = lambda d=.25: swell(n, .2, 1.6, d)[:, None]
    # An airliner's door at a hundred and sixty knots: a wall of it, low and wide, torn at its upper edge.
    gale = ears(n, 36, 150, 1.) * slow(.2) + ears(n, 150, 640, .95) * swell(n, 1, 8, .22)[:, None] + ears(n, 640, 2400, .46) * swell(n, 2, 14, .3)[:, None] + ears(n, 2400, 7600, .15, .2) * swell(n, 3, 20, .35)[:, None]
    # A hall as large as a house, open at its end: more below, less above, four engines somewhere, chains that rattle in their rings.
    bay = ears(n, 24, 105, 1.25, .7) * slow(.3) + ears(n, 105, 420, .85, .5) * slow(.2) + ears(n, 420, 1700, .24) + .10 * pan(thread(n, 1040, .006), -.2) + .06 * pan(thread(n, 2085, .006), .25) + .05 * pan(thread(n, 2960, .008), 0); clinks = np.zeros((n + SR, 2)); at = .05
    while at < S: p = rng.uniform(.8, 1.5); put(clinks, ring(.16, [1650 * p, 2730 * p, 4180 * p, 6050 * p], [38, 55, 80, 120], [1, .7, .5, .25]), at, .55 * rng.lognormal(-.6, .7), rng.uniform(-.9, .9)); at += rng.exponential(.16)
    clinks[:SR] += clinks[n:]; bay = bay + .16 * clinks[:n]
    # No glass over one any more: high and hard, straps and collars that beat.
    howl = ears(n, 60, 330, .62) + ears(n, 330, 1500, 1.) * swell(n, 2, 12, .3)[:, None] + ears(n, 1500, 6200, .52, .25) * swell(n, 3, 24, .35)[:, None]; flaps = np.zeros((n + SR // 2, 2)); at = 0
    while at < S: put(flaps, clap(1, rng.uniform(1.1, 2.4)), at, rng.lognormal(-.5, .5), rng.uniform(-.8, .8)); at += rng.uniform(.7, 1.3) / 19
    flaps[:SR // 2] += flaps[n:]; howl = howl + .38 * flaps[:n]
    # A hole in the floor, blown over like the neck of a bottle: one deep note, its twelfth, a whistle at the hinge.
    bottle = 1.15 * wide(thread(n, 43, .05)) + .55 * wide(thread(n, 87, .04)) + .3 * wide(thread(n, 129, .035)) + ears(n, 90, 520, .75) * slow(.25) + ears(n, 520, 2300, .30) + .16 * pan(thread(n, 612, .010), .4) * slow(.5) + .09 * pan(thread(n, 1243, .010), -.3) * slow(.5)
    # The strut of a small high-wing aeroplane: five centimetres thick in forty metres a second it sings at a hundred and fifty; a door that flutters against the wing over one.
    strut = ears(n, 55, 240, .8) + .5 * wide(thread(n, 151, .03)) * slow(.4) + ears(n, 300, 1500, .62) * swell(n, 1, 7, .3)[:, None] + ears(n, 1500, 6000, .16, .2); door = np.zeros((n + SR // 2, 2)); at = 0
    while at < S: put(door, thump(.07, 190, 120, .02, 60, 1.6), at, rng.lognormal(-.4, .4), -.3); put(door, clap(1, 2.), at + .004, .5 * rng.lognormal(-.5, .4), -.35); at += rng.uniform(.75, 1.25) / 9.5
    door[:SR // 2] += door[n:]; strut = strut + .30 * door[:n]
    # A sailplane without its canopy: hardly more than a cyclist hears.
    thin = ears(n, 160, 700, .55) * slow(.35) + ears(n, 700, 2600, .62) * slow(.3) + ears(n, 2600, 8000, .34, .2) * swell(n, 1, 6, .3)[:, None] + .10 * pan(thread(n, 1180, .012), .3) * slow(.7)
    return {'gale': gale, 'bay': bay, 'howl': howl, 'bottle': bottle, 'strut': strut, 'thin': thin}


def cues():
    def out(sec): return np.zeros((int(sec * SR), 2))
    clunk = lambda p=1., d=1.: ring(.4, [172 * p, 395 * p, 742 * p, 1290 * p, 2210 * p], [18 * d, 26 * d, 40 * d, 62 * d, 90 * d], [1, .8, .55, .35, .2])
    lever = out(.45)                                        # a hand on it, the ratchet, the hub
    for at, k in ((.0, .35), (.09, .45), (.17, .5), (.25, .6)): put(lever, ring(.06, [1320, 2480, 4100], [90, 130, 190], [1, .7, .4]), at, k, .1)
    put(lever, clunk(1.5, 1.6), .30, .9, .05); put(lever, burst(.12, 200, 1800, 45), .30, .3)
    bolt = out(.7); put(bolt, clunk(.8), 0, 1.1, -.25); put(bolt, clunk(.92), .035, .9, .25); put(bolt, thump(.3, 96, 58, .04, 16), .0, .9); put(bolt, burst(.2, 300, 3000, 30), 0, .25)
    dump = out(2.4); t = T(2.3); x = sweep(2.3, 3200, 9000, 500, 1900) * (rise(t, .05) * np.exp(-t * 1.25) * (1 + .25 * np.sin(TAU * 11 * t)))[:, None]; put(dump, x, 0, .7); put(dump, burst(.25, 80, 400, 14, .01), 0, .5)          # the air of the cabin on its way out
    pop = out(.22); put(pop, thump(.08, 420, 210, .012, 70, 1.5), 0, .8, -.6); put(pop, thump(.08, 440, 215, .012, 70, 1.5), .021, .7, .6)
    cracks = out(1.9); t = T(1.8); put(cracks, thump(.9, 74, 33, .09, 6.5, 2.8), 0, 1.); put(cracks, clap(1, 3.), 0, 1.6); put(cracks, sweep(1.8, 260, 1600, 120, 900) * (rise(t, .015) * (np.exp(-t * 2.3) + .25))[:, None] * np.clip((1.8 - t) / .7, 0, 1)[:, None], 0, .75); put(cracks, burst(.5, 1500, 7000, 9), .004, .5)
    stop = out(.8); put(stop, thump(.35, 88, 50, .05, 13), 0, 1.); put(stop, clunk(.7, .8), .004, .8, .5)
    for i in range(5): put(stop, ring(.09, [980, 1870, 3050], [60, 80, 120], [1, .6, .3]), .05 + .055 * i, .35 * .7 ** i, .6)
    step = out(.24); put(step, thump(.12, 118, 74, .02, 34, 1.7), 0, .9); put(step, burst(.07, 500, 3200, 70), .004, .4); put(step, ring(.12, [560, 1010], [55, 70], [.4, .25]), .006, .5)
    # Over the pilot's head: a motor and its latch; rails; glass and frame torn away, and gone over the tail.
    canopy = out(1.5); t = T(1.4); motor = np.sin(TAU * (190 * t + 60 * t * t)) + .6 * np.sin(TAU * (380 * t + 120 * t * t) + 1) + .3 * np.sin(TAU * (950 * t + 260 * t * t)); put(canopy, motor * rise(t, .08) * np.clip((1.4 - t) / .1, 0, 1), .06, .28); put(canopy, clunk(1.7, 1.5), 0, .9); put(canopy, clunk(1.2, 1.2), 1.36, .3)
    slides = out(.9); t = T(.62); put(slides, unit(band(noise(len(t)), 420, 3600, 1)) * np.sin(np.pi * t / .62) * (1 + .5 * np.sin(TAU * 62 * t)), 0, .5); put(slides, clunk(1.3, 1.2), .60, .8); put(slides, thump(.2, 130, 80, .03, 22), .60, .6)
    torn = out(1.6); put(torn, thump(.5, 120, 48, .05, 9, 3.), 0, 1.); put(torn, clap(1, 2.4), .0, 2.4); at = .03; i = 0
    while at < 1.0: put(torn, clap(1, rng.uniform(1.4, 2.6)), at, 1.5 * np.exp(-at / .28), -.2 + .9 * at); at += .034 + .02 * i * .2; i += 1
    put(torn, sweep(1.2, 700, 4200, 180, 800) * np.exp(-T(1.2) * 3.6)[:, None], .01, .9)
    # Powder: two charges at the frame; the cord that breaks the glass; the gun under the seat, then its rocket.
    bang = out(1.5); put(bang, clap(1, 1.4), 0, 3.); put(bang, clap(1, 1.6), .012, 2.4, .4); put(bang, thump(.8, 128, 36, .045, 7, 4.), 0, 1.2); put(bang, burst(1.2, 90, 1400, 5.5), .002, 1.); put(bang, burst(.5, 1800, 9000, 14), 0, .6)
    cord = out(1.7); put(cord, bang[:int(1.2 * SR)], 0, .8); at = .02
    while at < 1.3: p = rng.uniform(.8, 1.9); put(cord, ring(.12, [2900 * p, 4700 * p, 7300 * p], [45, 70, 110], [1, .7, .4]), at, .5 * rng.lognormal(-.5, .5) * np.exp(-at / .45), rng.uniform(-.9, .9)); at += rng.exponential(.018 + .05 * at)
    shot = out(2.4); t = T(2.2); put(shot, clap(1, 2.2), 0, 3.4); put(shot, thump(1., 92, 28, .06, 5.5, 4.5), 0, 1.4); put(shot, unit(band(noise(len(t)), 60, 900, 1)) * (rise(t, .02) * (.9 * np.exp(-t * 1.9) + .6 * (t < .55))), .03, .9); put(shot, unit(band(noise(len(t)), 900, 5200, 1)) * rise(t, .03) * np.exp(-t * 3.2), .03, .6)
    # What a crew has: pumps and a long door; the bell; a lamp that changes; gas that throws a hatch open; a stair that falls; masks.
    ramp = out(3.2); t = T(2.9); f = 300 + 190 * np.minimum(1, t / .7) - 90 * np.clip((t - 2.3) / .6, 0, 1); ph = TAU * np.cumsum(f) / SR; whine = np.sin(ph) + .55 * np.sin(2 * ph + .4) + .35 * np.sin(3.01 * ph) + .2 * np.sin(7.02 * ph); put(ramp, whine * rise(t, .12) * np.clip((2.9 - t) / .25, 0, 1) * (1 + .12 * np.sin(TAU * 13 * t)), 0, .30, -.3)
    put(ramp, unit(band(noise(len(t)), 45, 260, 1)) * rise(t, .2) * np.clip((2.9 - t) / .1, 0, 1), 0, .45); put(ramp, clunk(.62, .7), 0, .9); put(ramp, clunk(.5, .55), 2.82, 1.3); put(ramp, thump(.36, 72, 40, .05, 10), 2.82, 1.1); ramp = hall(ramp, .7, .45)[:int(3.6 * SR)]
    bell = out(1.5)
    for i in range(16): put(bell, ring(.5, [1480, 2960, 4020, 5330, 7100], [9, 14, 20, 32, 50], [1, .5, .65, .35, .2]), .055 * i, .5, .3)
    bell = hall(bell, .6, .3)[:int(1.9 * SR)]; relay = out(.12); put(relay, ring(.05, [2100, 3650, 5900], [110, 170, 260], [1, .7, .5]), 0, .8); put(relay, ring(.04, [900, 1700], [120, 160], [.6, .4]), .011, .5)
    gas = out(1.4); t = T(1.2); put(gas, unit(band(noise(len(t)), 1200, 8500, 1)) * rise(t, .004) * np.exp(-t * 4.2), 0, .9); put(gas, thump(.5, 105, 44, .05, 9, 3.), .02, 1.2); put(gas, clunk(.6, .7), .16, .9)
    falls_ = out(1.6); put(falls_, creak(.34, 240, 26), 0, .5); put(falls_, thump(.5, 82, 41, .06, 9, 2.6), .38, 1.2); put(falls_, clunk(.58, .6), .38, 1.)
    for i in range(6): put(falls_, thump(.12, 110, 70, .02, 30), .52 + .105 * i, .5 * .68 ** i); put(falls_, ring(.2, [330, 662, 1010], [16, 22, 30], [1, .6, .3]), .50 + .105 * i, .22 * .7 ** i, .4)
    masks = out(.9)
    for i in range(14): put(masks, burst(.05, 900, 5200, 90), rng.uniform(0, .45), .5 * rng.uniform(.5, 1), rng.uniform(-.8, .8)); put(masks, ring(.07, [720 * (1 + .1 * i), 1480], [80, 110], [1, .5]), rng.uniform(0, .45), .3, rng.uniform(-.8, .8))
    return dict(lever=lever, bolt=bolt, dump=dump, pop=pop, cracks=cracks, stop=stop, step=step, canopy=canopy, slides=slides, torn=torn, bang=bang, cord=cord, shot=shot, ramp=ramp, bell=bell, relay=relay, gas=gas, falls=falls_, masks=masks)


write(OUT, cues(), loops(), ('72k', '64k'))
