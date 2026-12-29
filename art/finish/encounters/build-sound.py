"""Ten sounds that lie over what the game makes by itself: the exhaust and the cockpit air of a jet, tyres and two kinds of wheel at the touch, free fall, the lines of the parachute, its
opening, and the cloth when it is moved (FINISH_FLIGHT_DETAIL, lib/fly/finish/encounters/sound.js).

    python art/finish/encounters/build-sound.py        (needs numpy and ffmpeg with libvorbis)

Nothing is recorded or invented here. Every one is cut, filtered, pitched and laid together from files the repository has already: the F-35A recordings and Wind.ogg (public/audio/immersive/,
both in CREDITS.md) and our own sounds of flight, landing and foot. Writes public/finish/encounters/audio/: one .ogg each, and sound.json (where a loop begins and how long it is).
A loop stands in its file with .12 s of itself before and after: a decoder that has to change the sample rate bends the ends of a file, and at the seam one would hear it. Its first sample
is the one where what the codec made of the two copies meets best.
ENCOUNTER_SOUND=<folder> writes there instead, ENCOUNTER_MASTERS=<folder> keeps the .wav as well.
"""
import functools
import json
import os
import subprocess as sp
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3] / 'public'
OUT = Path(os.environ.get('ENCOUNTER_SOUND') or ROOT / 'finish' / 'encounters' / 'audio')
KEEP = os.environ.get('ENCOUNTER_MASTERS')
SR = 48000
LEAD = .12

n_of = lambda s: int(round(SR * s))
T = lambda sec: (np.arange(n_of(sec)) / SR)[:, None]
unit = lambda a: a / (1e-10 + np.mean(a ** 2) ** .5)
top = lambda a: abs(a).max()
db = lambda x: round(float(20 * np.log10(1e-9 + x)), 2)
bump = lambda t, centre, width: np.exp(-.5 * ((t - centre) / width) ** 2)


def smooth(x, lo, hi):
    y = np.clip((x - lo) / (hi - lo), 0, 1)
    return y * y * (3 - 2 * y)


@functools.lru_cache(maxsize=16)
def read(file):
    raw = sp.check_output(['ffmpeg', '-v', 'error', '-i', str(file), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'])
    return np.frombuffer(raw, '<f4').reshape(-1, 2).astype(float)


def clip(bank, name, kind='loops'):
    """One loop or cue of a bank of the game, by its own table."""
    folder = ROOT / 'finish' / bank / ('audio' if bank == 'flight' else 'sound')
    at = json.loads((folder / ('audio.json' if bank == 'flight' else 'sound.json')).read_text())[kind][name]
    x = read(folder / f"{'loop-' + name if kind == 'loops' and bank == 'flight' else kind}.ogg")
    return x[n_of(at['from']):n_of(at['from'] + at['sec'])].copy()


def fade(a, rise=.01, fall=.04):
    a = a.copy()
    x, y = min(n_of(rise), len(a) // 2), min(n_of(fall), len(a) // 2)
    if x: a[:x] *= np.linspace(0, 1, x)[:, None]
    if y: a[-y:] *= np.linspace(1, 0, y)[:, None]
    return a


def wrap(a, sec):
    """The end runs over into the beginning, at equal power."""
    n = n_of(sec)
    t = np.linspace(0, np.pi / 2, n)[:, None]
    return np.concatenate([a[n:-n], a[-n:] * np.cos(t) + a[:n] * np.sin(t)])


def band(a, lo=28, hi=9000, hills=()):
    f = np.fft.rfftfreq(len(a), 1 / SR)
    h = (1 / (1 + (lo / np.maximum(f, 1)) ** 6) / (1 + (f / hi) ** 6)) ** .5
    for centre, width, gain in hills: h *= 10 ** (gain * np.exp(-.5 * ((f - centre) / width) ** 2) / 20)
    return np.fft.irfft(np.fft.rfft(a, axis=0) * h[:, None], n=len(a), axis=0)


def at(a, t):
    i = np.floor(t).astype(np.int64)
    f = t - i
    return a[i % len(a)] * (1 - f[:, None]) + a[(i + 1) % len(a)] * f[:, None]


pitched = lambda a, rate: at(a, np.arange(round(len(a) / rate)) * rate)


def runs(a, sec, rate=1, start=0):
    """A loop played for so long, at one pitch or at one for every sample."""
    x = np.arange(n_of(sec)) * rate if np.isscalar(rate) else np.cumsum(rate.ravel())
    return at(a, x + n_of(start))


def pan(a, side=0):
    p = np.zeros(len(a)) + np.asarray(side).reshape(-1)
    return a * np.sqrt(np.clip(np.stack([1 - p, 1 + p], axis=1), 0, 2))


def put(a, b, sec, gain=1, side=0):
    i = n_of(sec)
    h = min(len(b), len(a) - i)
    if h > 0: a[i:i + h] += pan(b[:h], side) * gain


def room(a, much=.12):
    """The first answers inside an aluminium cabin; no tail."""
    y = a.copy()
    for sec, gain, side in [(.008, .84, -.41), (.016, .66, .56), (.031, .37, .38), (.058, .18, -.34), (.089, .13, .12)]: put(y, a, sec, gain * much, side)
    return y


voice = lambda a, sec, rate, start, lo, hi, hills=(): unit(band(runs(a, sec, rate, start), lo, hi, hills))


def shot(a, rate, lo, hi):
    x = fade(band(pitched(a, rate), lo, hi), .001, .035)
    return x / (top(x) + 1e-9)


table = {}


def write(name, a, loop=False):
    a = unit(a) * (.125 if loop else .14)
    a = a * min(1, .76 / (top(a) + 1e-9))
    assert np.isfinite(a).all() and .001 < top(a) < 1
    n = n_of(LEAD)
    whole = np.concatenate([a[-n:], a, a[:n]]) if loop else a
    raw = np.round(whole * 32767).astype('<i2').tobytes()
    if KEEP:
        with wave.open(str(Path(KEEP) / f'{name}.wav'), 'wb') as w: w.setparams((2, 2, SR, 0, 'NONE', '')); w.writeframes(raw)
    file = OUT / f'{name}.ogg'
    sp.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-c:a', 'libvorbis', '-q:a', '5', str(file)], input=raw, check=True)
    b = read(file)
    assert abs(len(b) - len(whole)) < 128 and top(b) < .99
    table[name] = {'loop': loop, 'from': 0, 'sec': round(len(a) / SR, 5), 'peakDbFS': db(top(b)), 'rmsDbFS': db(np.mean(b * b) ** .5), 'bytes': file.stat().st_size}
    if loop:
        apart = (b[len(a):len(a) + 2 * n] - b[:2 * n]) ** 2 # how far the two copies are from each other, and round every sample of them
        first = 64 + int(np.argmin(np.convolve(apart.sum(1), np.hanning(18)[1:-1], 'same')[64:-64]))
        power = np.concatenate([[0], np.cumsum(np.mean(b[first:first + len(a)] ** 2, axis=1))])
        loud = 10 * np.log10((power[n_of(.4)::480] - power[:-n_of(.4):480]) / n_of(.4)) # over .4 s: what stands out here comes back with every turn
        table[name] |= {'from': round(first / SR, 6), 'seam': round(float(abs(b[first + len(a)] - b[first]).max()), 6), 'swellDb': round(float(loud.max() - np.median(loud)), 2)}
    print(name, table[name], flush=True)
    return a


flight, landing, foot = (lambda k: clip('flight', k)), (lambda k: clip('landing', k)), (lambda k: clip('foot', k))
cue = lambda bank, k: clip(bank, k, 'cues')
for folder in [OUT, *([Path(KEEP)] if KEEP else [])]: folder.mkdir(parents=True, exist_ok=True)

jet = read(ROOT / 'audio/immersive/f35a-engine-states.flac')
fan, core, hot = jet[:n_of(6.25)], jet[n_of(6.25):n_of(12.75)], jet[n_of(12.75):]
wind = read(ROOT / 'audio/immersive/wind.ogg')

# Wind.ogg is one gust with a whistle in it: nothing that goes round is made of it, or one would know it again at every turn; only the two movements of the cloth have a piece.

# ---- a jet: what comes out of the back, from two places of the same recording so that it does not pump; and the air that goes over the canopy ----
d = 11.6
tail = voice(hot, d, .984, .64, 38, 7600, [(118, 70, 3), (340, 130, -3)]) * .64 + pan(voice(hot, d, .804, 5.1, 25, 1120), .28) * .43
tail += pan(voice(core, d, 1.03, .35, 230, 6300), -.32) * .40 + voice(flight('tear'), d, .87, .16, 1000, 8400) * .16
tail += voice(flight('rumble'), d, 1.05, 0, 29, 168) * .47 + voice(fan, d, 1.061, 2.84, 390, 6300) * .12
write('jet-exhaust', wrap(tail, .6), True)
d = 12.42
seat = .32 * voice(core, d, .88, .2, 68, 990, [(262, 72, 1)]) + .15 * voice(fan, d, .914, .32, 170, 2250) + .40 * voice(flight('cabin'), d, .97, .14, 46, 590)
seat += voice(flight('wind-fast'), d, .83, .3, 145, 2570) * .52 + pan(voice(flight('wind-calm'), d, 1.05, 1.3, 28, 360), -.1) * .28
write('cockpit-air', wrap(room(seat), .42), True)

# ---- the wheels: what rolls, and two touches ----
d = 7.52
roll = voice(landing('tyres'), d, .958, .5, 40, 2200) * .62 + voice(landing('rough'), d, .9, .13, 46, 560) * .29 + voice(flight('roll'), d, 1.04, 1.2, 30, 560) * .42
roll += pan(voice(landing('rub'), d, .9, .1, 520, 4000), .15) * .15 + voice(landing('wells'), d, .87, .74, 52, 293) * .32
write('tire-roll', wrap(roll, .52), True)
TOUCH = [('flight', 'chirp-1', .004, .165, .91, 225, 3520), ('landing', 'thump', .022, .87, 1, 38, 375), ('flight', 'strut', .027, .45, .9, 35, 1700), ('landing', 'sigh', .07, .16, 1.1, 130, 1850), ('flight', 'rattle-1', .095, .23, 1.01, 85, 3600), ('landing', 'settle', .13, .22, 1.1, 67, 1580)]
OTHER = {'chirp-1': 'chirp-3', 'rattle-1': 'rattle-2'} # the third wheel has its own
for third, name in enumerate(['main-gear', 'nose-gear']):
    z, pitch, t = np.zeros((n_of(1.52), 2)), 1.18 if third else .84, T(1.52)
    for bank, k, start, much, rate, lo, hi in TOUCH: put(z, shot(cue(bank, OTHER.get(k, k) if third else k), pitch * rate, lo, hi), start, much)
    squeal = runs(flight('skid'), 1.52, (.63 + .55 * smooth(t, 0, .23)) * pitch, .41)
    z += unit(band(squeal, 570, 4220)) * (.117 - .031 * third) * bump(t, .1, .061) * smooth(t, .001, .044)
    write(name, fade(room(z, .18), .002, .25))

# ---- out of the aircraft: the fall, the lines, the opening, the cloth ----
d = 10.4
fall = voice(foot('fall'), d, .915, .28, 35, 7300) * .8 + voice(foot('suit'), d, .94, .38, 250, 4600) * .27 + voice(flight('wind-fast'), d, .944, .29, 56, 5600) * .46
fall += pan(voice(flight('wind-buffet'), d, .81, .47, 32, 226), -.19) * .33
write('freefall-air', wrap(fall, .40), True)
d = 9.48
lines = voice(foot('lines'), d, .9, .2, 320, 5800) * .46 + voice(flight('wind-calm'), d, .77, .22, 65, 2840) * .56 + voice(flight('wind-calm'), d, .93, 4.1, 58, 750) * .44
lines += pan(voice(foot('suit'), d, .71, 3.4, 570, 6300), -.24) * .105
write('line-air', wrap(lines, .48), True)
# The cloth gives way for a moment and fills again: a dip of the air, a cell, the harness.
for i in [0, 1]:
    d, side = 1.65 + .24 * i, 1 if i else -1
    t = T(d)
    z = voice(flight('wind-buffet'), d, .82 + .1 * i, 2.7 * i, 28, 285) * bump(t, .46, .31) * .15
    z += pan(voice(foot('suit'), d, 1.03, 1 + .7 * i, 120, 7800) * (.06 * bump(t, .23, .13) + .08 * bump(t, .75, .12) + .043 * bump(t, 1.05, .21)), side * .24)
    put(z, shot(cue('foot', f'cell-{i + 1}'), .89 + .08 * i, 80, 5000), .19, .33, side * .35)
    put(z, shot(cue('foot', f'creak-{2 - i}'), 1.09 - .12 * i, 135, 4200), .4, .13, -side * .28)
    if not i: put(z, shot(cue('foot', 'fill'), 1.25, 145, 3070), .54, .116, side * .08)
    else:
        put(z, shot(cue('foot', 'cell-1'), 1.28, 110, 3620), .34, .18, -.13)
        put(z, shot(cue('foot', 'creak-1'), .93, 180, 2900), .71, .12, .34)
    z += pan(voice(wind, d, 1.22, .28 + i, 180, 2110) * .085 * bump(t, .66, .4), .22 * side)
    write(f'canopy-gust-{i + 1}', fade(z, .033, .21))
z = np.zeros((n_of(2.7), 2)) # from the moment the bag leaves the back: .56 s later the lines are taut, .85 s the first cells catch, 1.4 s the slider comes down
for k, start, much, rate, lo, hi in [('rip', .001, .15, .78, 210, 4800), ('snatch', .56, .79, .84, 35, 1640), ('creak-1', .69, .2, .84, 120, 2600), ('fill', .85, .58, .98, 80, 5900), ('slider', 1.4, .21, .93, 310, 5100)]: put(z, shot(cue('foot', k), rate, lo, hi), start, much)
write('opening-detail', fade(z, .003, .31))

(OUT / 'sound.json').write_text(json.dumps(table, indent=1) + '\n', newline='\n')
print(sum(row['bytes'] for row in table.values()), 'bytes')
