"""The voices of what LIFE shows, made from nothing but NumPy: a flight of geese that talks on its way, a thousand gnus, their hooves
when they walk and when they bolt, an elephant that does not like jets.

    python art/finish/life/build-voices.py      (needs numpy and ffmpeg with libopus)

Writes public/finish/life/voices.ogg, one strip, and voices.json: where each begins and how long it is. The same seed gives the same
sounds. lib/fly/finish/life/voices.js says them through the land's own door (lib/fly/finish/flight/audio/places.js).
"""
import os
here = os.path.dirname(os.path.abspath(__file__)); flight = os.path.join(here, '..', 'flight'); __file__ = os.path.join(flight, 'build-places.py')
exec(open(__file__, encoding='utf8').read().split('BEDS = {')[0].replace("here = os.path.dirname(os.path.abspath(__file__));", "here = flight;"))  # the tools of the flight's own sounds and of its places
OUT = os.path.join(here, '..', '..', '..', 'public', 'finish', 'life'); rng = np.random.default_rng(2027)

def formants(x, *rows): return sum(a * band(x, f / w, f * w, 1) for f, w, a in rows)
def honk1(low, high, sec, hoarse):
    """One goose: it breaks from a low note into a high one, h-ronk, and both are more reed than flute."""
    m = int(sec * SR); u = np.linspace(0, 1, m); f = line(m, (0, low * .92), (.26, low), (.33, high * .97), (.6, high), (1, high * .86)); amp = np.clip(u / .05, 0, 1) * np.clip((1 - u) / .28, 0, 1) * line(m, (0, .55), (.3, .6), (.36, 1), (.8, .9), (1, .6))
    x = call(f, amp, tuple(1 / (i + 1) ** .55 for i in range(12)), hoarse); return np.tanh(1.8 * formants(x, (620, 1.5, 1), (1250, 1.45, 1.1), (2500, 1.4, .45)))
def geese(sec, birds, talk):
    """A V of them, each with its own voice, and all at once."""
    out = np.zeros((int(sec * SR), 2)); own = [(rng.uniform(270, 350), rng.uniform(1.55, 1.85), rng.uniform(.17, .34), rng.uniform(-.8, .8), rng.uniform(.35, 1)) for _ in range(birds)]
    for low, up, d, side, loud in own:
        at = rng.uniform(0, 1.1)
        while at < sec - .5:
            x = pan(honk1(low * rng.uniform(.97, 1.03), low * up * rng.uniform(.97, 1.04), d * rng.uniform(.85, 1.2), .30), side) * loud * rng.uniform(.6, 1); i = int(at * SR); x = x[:len(out) - i]; out[i:i + len(x)] += x; at += rng.uniform(.38, 1.5) / talk
    return hall(out * np.sin(np.pi * np.linspace(0, 1, len(out)) ** .8)[:, None] ** .5, 1500, .55, .9)
def grunt(f, sec):
    """One gnu: a short croak through the nose, more frog than cow."""
    m = int(sec * SR); u = np.linspace(0, 1, m); x = call(line(m, (0, f * .86), (.3, f * 1.08), (1, f * .8)), np.sin(np.pi * u ** .45) ** .8, tuple(1 / (i + 1) ** .25 for i in range(18)), .55) * (1 + .5 * pulses(m, 31, .6, 0)); return np.tanh(1.5 * formants(x, (260, 1.5, 1), (540, 1.4, 1.2), (1150, 1.4, .5)))
def gnus(sec, many, near):
    out = np.zeros((int(sec * SR), 2))
    for i in range(many):
        x = pan(grunt(rng.uniform(78, 135), rng.uniform(.16, .42)), rng.uniform(-.95, .95)) * rng.lognormal(-.8, .7); k = int(rng.uniform(0, sec - .5) * SR); x = x[:len(out) - k]; out[k:k + len(x)] += x
    return hall(out, 1500, .5, .9) * near
def hooves(sec, rate, hard):
    """So many feet a second on dry ground: each a dull knock, together a rumble with grain."""
    n = int(sec * SR); hit = np.zeros((n, 2)); at = rng.integers(0, n - 1, int(rate * sec)); side = rng.uniform(-1, 1, len(at)); loud = rng.lognormal(-.4, .8, len(at)); np.add.at(hit, (at, 0), loud * np.sqrt((1 - side) / 2)); np.add.at(hit, (at, 1), loud * np.sqrt((1 + side) / 2))
    t = T(.12); blow = modes(t, [62, 104, 171, 260], [46, 60, 80, 110], [1, .8, .55, .35]); clack = band(noise(len(t)), 700, 2600, 1) * np.exp(-t * 130) * hard
    size = 2 ** int(np.ceil(np.log2(n + len(t)))); foot = np.fft.rfft(blow + clack, size); out = np.stack([np.fft.irfft(np.fft.rfft(hit[:, c], size) * foot, size)[:n] for c in (0, 1)], 1); swells = np.sin(np.pi * np.linspace(0, 1, n)) ** .7; return hall(unit(out) * swells[:, None] + .28 * unit(band(noise(n, 2), 40, 190, 1)) * swells[:, None], 1200, .35, .5)
def trumpet():
    t = T(1.9); m = len(t); f = line(m, (0, 330), (.10, 520), (.35, 690), (.62, 640), (.8, 720), (1, 430)) * (1 + .018 * np.sin(TAU * 23 * t)); amp = np.interp(t, [0, .07, .5, 1.1, 1.6, 1.9], [0, 1, .85, 1, .5, 0]); x = call(f, amp, (1, .9, 1, .8, .7, .5, .4, .3, .2), 1.1) + .35 * unit(band(noise(m), 900, 5200, 1)) * amp
    return hall(np.tanh(2 * band(x, 380, 5600, 1)), 1500, .8, 1.5)

def beats(at, loud, one, n):
    """The same blow at each of these moments (s), so loud."""
    hit = np.zeros(n); k = (np.asarray(at) * SR).astype(int); ok = (k >= 0) & (k < n); np.add.at(hit, k[ok], np.asarray(loud)[ok]); size = 2 ** int(np.ceil(np.log2(n + len(one)))); return np.fft.irfft(np.fft.rfft(hit, size) * np.fft.rfft(one, size), size)[:n]
def rotor(sec):
    """A helicopter that comes by: four blades that slap the air, and a turbine that whines behind them."""
    n = int(sec * SR); t = T(.11); at = np.cumsum((1 + .012 * rng.standard_normal(int(sec * 26))) / 25.6); loud = np.tile([1, .84, .95, .88], len(at))[:len(at)] * (1 + .10 * rng.standard_normal(len(at)))
    blow = modes(t, [47, 89, 143, 238], [20, 32, 50, 78], [1, .95, .7, .45]) + .55 * band(noise(len(t)), 180, 1300, 1) * np.exp(-t * 62); x = unit(beats(at, loud, blow, n)) + .05 * call(line(n, (0, 1210), (.5, 1190), (1, 1120)), np.ones(n), (1, .5, .3), .1) + .10 * unit(band(noise(n), 300, 2400, 1))
    return wide(x) * np.sin(np.pi * np.linspace(0, 1, n))[:, None] ** .55
def prop(sec):
    """A light aircraft: two blades and four cylinders, a drone that sinks by a tone as it passes."""
    n = int(sec * SR); f = line(n, (0, 83), (.42, 82), (.60, 75), (1, 74)); x = call(f, np.ones(n), tuple(1 / (i + 1) ** .55 for i in range(20)), .10) * (1 + .22 * np.sin(TAU * np.cumsum(f / 2) / SR)); return wide(unit(np.tanh(1.4 * unit(x))) + .10 * unit(band(noise(n), 250, 2600, 1))) * np.sin(np.pi * np.linspace(0, 1, n))[:, None] ** .55

VOICES = {
    'rotor': lambda: rotor(4.4), 'prop': lambda: prop(4.4),
    'geese-1': lambda: geese(4.2, 9, 1.), 'geese-2': lambda: geese(4.6, 14, 1.2), 'geese-3': lambda: geese(3.2, 5, .8), 'gnus-1': lambda: gnus(3.6, 46, 1), 'gnus-2': lambda: gnus(3.2, 24, 1), 'gnus-3': lambda: gnus(4., 80, 1),
    'hooves-walk': lambda: hooves(4.5, 90, .5), 'hooves-run': lambda: hooves(4.2, 420, 1.), 'trumpet': trumpet,
}
EDGE = int(.12 * SR); at = EDGE; strip = [np.zeros((EDGE, 2))]; cues = {}
for name, make in VOICES.items():
    rng = np.random.default_rng(sum(ord(c) * 131 ** i for i, c in enumerate(name)) % 2 ** 32); x = dull(wide(make()), 8000); x = fade(x, .01, .2); x = x * .86 / np.abs(x).max()
    cues[name] = {'from': round(at / SR, 4), 'sec': round(len(x) / SR, 4)}; strip += [x, np.zeros((EDGE, 2))]; at += len(x) + EDGE; print(f'{name:12s} {len(x) / SR:4.1f} s  rms {np.sqrt((x ** 2).mean()):.3f}')
def save(name, x, rate):
    p = os.path.join(OUT, name + '.ogg'); pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', str(x.ndim), '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', rate, '-application', 'audio', p], input=pcm.tobytes(), check=True); return os.path.getsize(p)
size = save('voices', np.concatenate(strip), '72k'); json.dump({'cues': cues}, open(os.path.join(OUT, 'voices.json'), 'w'), indent=0, separators=(',', ':')); print(f'{len(cues)} voices, {at / SR:.0f} s, {size // 1024} kB')
