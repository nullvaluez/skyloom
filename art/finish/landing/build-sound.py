"""Every sound of FINISH_LANDING, made from nothing but NumPy.

    python art/finish/landing/build-sound.py      (needs numpy and ffmpeg with libopus)

Writes public/finish/landing/sound/: loops.ogg, cues.ogg and sound.json, which says where each one starts and how long
it is. The tools (noise, bands, rooms, blows) are those of ../flight/build-audio.py. The same seed gives the same sounds.
What turns with the wheels (joints of the runway, the groan of the brakes) is no file: public/finish/landing/sound/wheels.js.
"""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, '..', 'flight', 'build-audio.py'), encoding='utf-8').read().split('# ---- write')[0].replace('__file__', repr(os.path.join(HERE, '..', 'flight', 'x.py'))))
OUT = os.path.join(HERE, '..', '..', '..', 'public', 'finish', 'landing', 'sound')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(89)

def rise(t, sec): return np.sin(np.clip(t / sec, 0, 1) * np.pi / 2) ** 2
def felt(names, sec, gap=0., dark=1., attack=.011):
    """One family of tones: a felt hammer on wood. A round fundamental, its octave below, little above, gone in a second."""
    t = T(sec); out = np.zeros((len(t), 2))
    for j, name in enumerate(names):
        f = hz(name) if isinstance(name, str) else name; u = np.clip(t - j * gap, 0, None)
        for side, off in ((0, .9993), (1, 1.0007)): # two strings that are not quite one
            x = sum(a * np.sin(TAU * f * k * off * u + k) * np.exp(-u * d) for k, a, d in ((.5, .3, 2.6), (1, 1, 3.1), (2, .3 * dark, 5.2), (3, .13 * dark, 8), (4.07, .05 * dark, 15)))
            out[:, side] += x * rise(u, attack) * (t >= j * gap)
    return wet(out, HALL, .3, .25)
def slide(t, f0, f1): return np.cumsum(f0 + (f1 - f0) * t / t[-1]) / SR # turns of a tone that glides
def moving(x, f0, f1, wide_): # noise through a band that travels
    parts = 9; k = np.linspace(0, 1, len(x)) * (parts - 1); out = np.zeros_like(x)
    for i in range(parts):
        f = f0 * (f1 / f0) ** (i / (parts - 1)); g = np.clip(1 - np.abs(k - i), 0, 1); out += unit(band(x, f / wide_, f * wide_, 1)) * (g[:, None] if x.ndim > 1 else g)
    return out

def loops():
    n6, n8, n4 = 6 * SR, 8 * SR, 4 * SR
    shake = np.clip(1 + .75 * unit(band(noise(n6), 8, 21, 2)), .1, 3)
    slaps = knocks(n6, [(rng.integers(n6), rng.lognormal(-.4, .6)) for _ in range(74)], 0, np.sin(TAU * 71 * T(.09)) * np.exp(-T(.09) * 42))
    # An airbrake or a spoiler: air torn off a plate, in lumps.
    rough = (unit(band(noise(n6, 2), 48, 330, 1)) + .5 * unit(band(noise(n6, 2), 330, 1250, 1))) * shake[:, None] + .5 * wide(unit(slaps))
    # Wheels and flaps out: wells that hum like bottles, legs that throw eddies, all of it low.
    wells = air(8, [(36, 190, 1.2), (190, 620, .55)], .3, (.3, 7), 900) + .5 * unit(band(noise(n8, 2), 84, 108, 2)) + .3 * unit(band(noise(n8, 2), 150, 182, 2))
    # A hydraulic motor: nine pistons, forty-odd turns a second, never quite even; whole turns in the loop.
    t = T(4); wow = band(noise(n4), .5, 4, 1); wow /= wow.std(); turn = 43.; mesh = sum(a * np.sin(TAU * turn * 9 * k * t + .5 * k * wow + k) for k, a in ((1, 1), (2, .5), (3, .22), (4, .1)))
    pump = unit(mesh * (1 + .22 * np.sin(TAU * turn * t) + .1 * wow)) + .4 * unit(band(noise(n4), 500, 2600, 1)) + .35 * unit(band(noise(n4), 60, 180, 1))
    # Tyres on concrete without its joints (wheels.js counts those): a hum and stones.
    tyres = unit(band(noise(n6), 26, 150, 1)) * 1.1 + unit(band(noise(n6), 170, 820, 1) * swell(n6, 3, 25, .3)) * .55
    # Brakes: a stack of discs pressed together, a dry hiss with a grain in it, and a growl under it.
    grain = np.clip(1 + .8 * unit(band(noise(n4), 22, 64, 2)), .05, 3)
    rub = unit(band(noise(n4), 420, 2900, 1) * grain) + .9 * unit(band(noise(n4), 85, 260, 1) * swell(n4, 5, 30, .5))
    # Reversers: the whole breath of the fan thrown forward over the wing, a roar that rolls, a hollow in it, and sleeves that rattle.
    sleeves = knocks(n8, [(rng.integers(n8), rng.lognormal(-1, .7)) for _ in range(300)], 0, modes(T(.05), [540, 1130, 1720], [90, 130, 180], [1, .6, .35]))
    reverse = air(8, [(48, 260, 1.15), (260, 1100, .7), (1100, 2600, .16)], .3, (1.5, 17), 2600) + .42 * unit(band(noise(n8, 2), 188, 236, 2)) + .1 * wide(unit(sleeves))
    # A brake parachute: cloth that beats, and the air it holds. Beats at 9 a second when the loop runs at 1.
    at, beats = 0., []
    while at < 3.96: beats.append((int(at * SR), rng.uniform(.5, 1.3))); at += rng.uniform(.075, .15)
    snap = band(noise(int(.07 * SR)), 180, 2400, 1) * np.exp(-T(.07) * 60) * 3 + np.sin(TAU * 88 * T(.07)) * np.exp(-T(.07) * 40)
    flutter = unit(knocks(n4, beats, 0, snap)) + .5 * unit(band(noise(n4), 60, 420, 1) * swell(n4, 4, 14, .4))
    return dict(rough=rough, wells=wells, pump=pump, tyres=tyres, rub=rub, reverse=reverse, flutter=flutter)

def cues():
    out = {}
    # ---- the three words of the game, one family ----
    out['yes'] = felt(['D3'], .85)
    out['slot'] = felt(['A3', 'D4'], 1.15, .13, .8)
    out['no'] = dull(felt([hz('G2')], 1.15, dark=1.5, attack=.03) + np.roll(felt([hz('G2')], 1.15, dark=1.5, attack=.03) * .8, int(.34 * SR), 0) + .35 * felt([hz('G#2')], 1.15, attack=.03), 620)
    out['good-1'] = felt(['D3', 'A3', 'D4', 'F#4'], 2.5, .105, .7)
    out['good-2'] = felt(['D3', 'A3'], 1.7, .12, .8)
    t = T(.11); out['step'] = (np.sin(TAU * 610 * t) * np.exp(-t * 60) + .35 * np.sin(TAU * 1492 * t) * np.exp(-t * 95) + .5 * np.sin(TAU * 204 * t) * np.exp(-t * 42) + .1 * band(noise(len(t)), 1500, 4200) * np.exp(-t * 400)) * rise(t, .0025)
    # ---- air ----
    t = T(1.25); lumps = 1 + (.9 * np.clip(t / .8, 0, 1) * unit(band(noise(len(t)), 9, 19, 2))).clip(-.95, 2)
    out['breath'] = (moving(noise(len(t), 2), 420, 1500, 2.4) + .7 * unit(band(noise(len(t), 2), 60, 260, 1))) * (rise(t, .16) * np.exp(-np.clip(t - .3, 0, None) * 2.6) * lumps)[:, None]
    t = T(1.7); out['away'] = (moving(noise(len(t), 2), 150, 900, 2.6) + .9 * unit(band(noise(len(t), 2), 34, 120, 1))) * (rise(t, 1.15) * np.exp(-np.clip(t - 1.15, 0, None) * 5))[:, None]
    # ---- machinery ----
    def clunk(sec, low=1.): t = T(sec); return modes(t, [148 * low, 322 * low, 611 * low, 1180 * low], [23, 34, 52, 85], [1, .55, .3, .14]) + 1.3 * chirp(t, 92 * low, 58 * low, .03) * np.exp(-t * 17) * rise(t, .003)
    out['lock'] = wet(clunk(.42), HALL, .25, .1)
    t = T(1.1); out['doors'] = wet(1.2 * chirp(t, 84, 46, .04) * np.exp(-t * 13) * rise(t, .004) + modes(t, [890, 1730, 2610], [70, 95, 130], [.22, .14, .08]), HALL, .3) + (unit(band(noise(len(t), 2), 90, 900, 1)) * (.3 * rise(t, .3) * np.exp(-np.clip(t - .3, 0, None) * 4))[:, None])
    t = T(.95); boards = modes(t, [74, 156, 402], [15, 26, 48], [1.3, .5, .2]); boards += .8 * np.roll(boards, int(.105 * SR)); hiss = moving(noise(len(t), 2), 1500, 340, 2.2) * (.22 * rise(t, .05) * np.exp(-t * 4.2))[:, None]
    out['boards'] = wide(boards) + hiss + unit(band(noise(len(t), 2), 70, 480, 1)) * (.3 * rise(t, .5) * (1 - rise(np.clip(t - .55, 0, None), .4)))[:, None]
    # The lever of the wheels against its lock: a dull knock, once more softer, and the short buzz of a solenoid that will not let go.
    t = T(.46); knock = modes(t, [118, 207, 388], [30, 44, 70], [1, .6, .22]); knock += .55 * np.roll(knock, int(.085 * SR)) * (t > .085)
    buzz = sum(np.sin(TAU * 98 * k * t) / k for k in range(1, 9)); out['refused'] = dull(knock + .2 * buzz * rise(np.clip(t - .13, 0, None), .012) * (1 - rise(np.clip(t - .33, 0, None), .03)), 850)
    # ---- the wheels meet the ground ----
    t = T(.8); blow = lambda f0, f1: np.tanh(1.5 * chirp(t, f0, f1, .05) * np.exp(-t * 8.5) * rise(t, .005)) # what one feels in the seat: low, and bent enough that a small loudspeaker tells it too
    out['thump'] = wide(blow(76, 39) + .4 * np.sin(TAU * 121 * t) * np.exp(-t * 20) * rise(t, .003)) + .1 * dull(unit(noise(len(t), 2)), 900) * np.exp(-t * 26)[:, None]
    t = T(.95); out['sigh'] = moving(noise(len(t), 2), 2300, 420, 1.9) * (rise(t, .07) * np.exp(-t * 4.4))[:, None] + .55 * wide(chirp(t, 74, 43, .22) * np.exp(-t * 6) * rise(t, .03))
    t = T(1.5); panels = np.zeros(len(t))
    for _ in range(120):
        i = int(min(1.25, rng.exponential(.3)) * SR); u = T(.07); f = rng.uniform(280, 2300); k = np.sin(TAU * f * u) * np.exp(-u * rng.uniform(60, 160)) * rng.lognormal(-.6, .6) * np.exp(-i / SR * 2); panels[i:i + len(k)] += k[:len(panels) - i]
    out['airframe'] = wet(unit(modes(t, [33, 48, 85, 128, 214, 391], [4, 5, 7, 11, 16, 26], [1, .9, .7, .5, .3, .2])) + .5 * unit(panels), HALL, .3)
    # ---- the last metre ----
    t = T(.42); e = rise(t, .2) * (1 - rise(np.clip(t - .34, 0, None), .05)); slip = 1 + .6 * np.sin(TAU * 68 * t + 3 * np.sin(TAU * 7 * t))
    out['squeak'] = dull(wide(e * slip * (np.sin(TAU * slide(t, 1240, 1010)) + .4 * np.sin(TAU * slide(t, 2530, 2080)) + .5 * unit(band(noise(len(t)), 900, 1500, 1)) * .5) + .9 * e * np.sin(TAU * slide(t, 190, 120))), 3000)
    x = np.zeros(int(1.1 * SR)); c = creak(.6, 172, 22); x[:len(c)] += .5 * c / np.abs(c).max(); t = T(1.1); u = np.clip(t - .1, 0, None); x += .9 * chirp(u, 62, 41, .06) * np.exp(-u * 9) * rise(u, .02)
    out['settle'] = wet(x, HALL, .3) + moving(noise(len(t), 2), 1300, 500, 1.8) * (.1 * rise(t, .15) * np.exp(-t * 4))[:, None]
    for i, f in enumerate((1, 1.27, .81), 1): t = T(.17); out[f'tink-{i}'] = wet(modes(t, [2340 * f, 3790 * f, 5450 * f, 910 * f], [62, 95, 150, 80], [1, .5, .2, .3]), HALL, .35)
    # ---- the place, once it is quiet: a jet somewhere behind the field ----
    t = T(9); e = np.exp(-((t - 4.2) / 2.3) ** 2); far = moving(noise(len(t)), 330, 130, 2.2) * swell(len(t), .3, 2.4, .35) * e; a = (.55 - 1.1 * t / 9 + 1) * np.pi / 4
    out['far-jet'] = wet(np.stack([far * np.cos(a), far * np.sin(a)], 1), OPEN, .6)
    # ---- the brake parachute, by CHUTE's clock (landing/chute.js): door 0, lines .10 to .55, taut .55, a crumpled bubble to .95, full at 1.25 ----
    t = T(2.1); x = np.zeros((len(t), 2)); u = T(.2)
    x[:len(u)] += wide(.7 * modes(u, [210, 520, 1240], [40, 60, 95], [1, .6, .3]) + .5 * chirp(u, 130, 70, .02) * np.exp(-u * 30))
    x += moving(noise(len(t), 2), 700, 2600, 1.8) * (.3 * rise(np.clip(t - .1, 0, None), .42) * (t < .56))[:, None]
    v = np.clip(t - .55, 0, None); x += (band(noise(len(t), 2), 300, 4200, 1) * (2.6 * np.exp(-v * 55) * (t >= .55))[:, None]) + wide(.8 * modes(v, [155, 370], [34, 50], [1, .5]) * (t >= .55))
    w = np.clip(t - .55, 0, None); x += band(noise(len(t), 2), 260, 2400, 1) * (.3 * swell(len(t), 9, 26, .8) * rise(w, .12) * (1 - rise(np.clip(t - .95, 0, None), .2)))[:, None]; fill = rise(np.clip(t - .95, 0, None), .3) * np.exp(-np.clip(t - 1.25, 0, None) * 5.5); x += (1.1 * unit(band(noise(len(t), 2), 34, 170, 1)) + .35 * unit(band(noise(len(t), 2), 170, 800, 1))) * (fill ** 1.6)[:, None]
    out['chute'] = x
    t = T(2.7); x = moving(noise(len(t), 2), 1500, 380, 2.1) * (.5 * swell(len(t), 3, 11, .7) * rise(np.clip(t - .06, 0, None), .25) * np.exp(-np.clip(t - .4, 0, None) * 1.5))[:, None]; m = clunk(.3, 1.7); x[:len(m)] += wide(m); out['chute-drop'] = x
    return out

def save(name, x, rate):
    p = os.path.join(OUT, name + '.ogg'); pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', rate, '-application', 'audio', p], input=pcm.tobytes(), check=True); return os.path.getsize(p) // 1024
if __name__ == '__main__':
    EDGE = int(.12 * SR); info = {}
    TOP = dict(breath=3000, sigh=3200, rub=3400, flutter=3000, away=2000, reverse=2400, rough=2200, chute=4200, squeak=3200); TOP['chute-drop'] = 3000; TOP['far-jet'] = 620 # what the ear calls hiss is the open top of a noise
    for file, sounds, rate in (('loops', loops(), '72k'), ('cues', cues(), '104k')):
        strip, at, table = [np.zeros((EDGE, 2))], EDGE, info.setdefault(file, {})
        for name, x in sounds.items():
            x = dull(wide(x), TOP.get(name, 6000))
            if file == 'loops': # the same loudness for all, -20 dB RMS; written round their own ends, so that a decoder's edge never sounds
                x = np.tanh(unit(x) * .1 * 1.1) / 1.1; seam = np.abs(x[0] - x[-1]).max() / np.quantile(np.abs(np.diff(x, axis=0)), .999); whole = np.concatenate([x[-EDGE:], x, x[:EDGE]]); first = at + EDGE
            else: x = fade(x); x = x * .89 / np.abs(x).max(); seam = 0; whole, first = x, at
            table[name] = {'from': round(first / SR, 5), 'sec': round(len(x) / SR, 5)}; strip += [whole, np.zeros((EDGE, 2))]; at += len(whole) + EDGE
            S = np.abs(np.fft.rfft(x.mean(1))) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR); share = np.cumsum(S) / S.sum(); q = [f[np.searchsorted(share, p)] for p in (.1, .5, .9)]
            print(f'{file[:4]} {name:11s} {len(x) / SR:5.2f} s  peak {np.abs(x).max():.2f}  rms {10 * np.log10((x ** 2).mean()):6.1f} dB  10/50/90 % of the energy below {q[0]:5.0f} {q[1]:5.0f} {q[2]:5.0f} Hz' + (f'  seam {seam:.2f}' if seam else ''))
        print(file, f'{at / SR:.1f} s', save(file, np.concatenate(strip), rate), 'kB')
    json.dump(info, open(os.path.join(OUT, 'sound.json'), 'w', newline='\n'), indent=0, separators=(',', ':'))
