"""Build the F-35 engine sample bank from DVIDS 952678 and 1024068.

Usage: python scripts/build-f35-audio.py TAXI_FOOTAGE NIGHT_TAKEOFF_FOOTAGE
Requires FFmpeg and NumPy. Both inputs may be the original video or its audio.
https://www.dvidshub.net/video/952678/jasdf-f-35-taxi-and-takeoff-b-roll
https://www.dvidshub.net/video/1024068/f-35a-lightning-ii-night-take-offs-centcom-aor
"""

import subprocess
import sys
from pathlib import Path

import numpy as np

RATE = 32000
OUTPUT = Path(__file__).resolve().parents[1] / "public/audio/immersive/f35a-engine-states.flac"


def decode(path, filters):
    audio = subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", path, "-vn", "-af", filters,
        "-ac", "2", "-ar", str(RATE), "-f", "f32le", "pipe:1",
    ])
    return np.frombuffer(audio, dtype="<f4").reshape(-1, 2)


def match_level(audio, rms=0.19):
    # Linked stereo gain removes microphone level drift but leaves the short
    # fluctuations and stereo image of the engine intact.
    step = RATE // 4
    centres = np.arange(0, len(audio), step)
    levels = [np.sqrt(np.mean(audio[max(0, i - step):i + step] ** 2)) for i in centres]
    gain = rms / np.maximum(levels, 0.001)
    return audio * np.interp(np.arange(len(audio)), centres, gain)[:, None]


def stationary_loop(audio, start, seconds, overlap):
    length, fade = round(seconds * RATE), round(overlap * RATE)
    offset = round(start * RATE)
    clip = match_level(audio[offset:offset + length + fade])
    angle = np.linspace(0, np.pi / 2, fade)[:, None]
    seam = clip[length:] * np.cos(angle) + clip[:fade] * np.sin(angle)
    return np.concatenate((seam, clip[fade:length]))


def exhaust_loop(audio):
    # Only steady portions of the exhaust across three passes. Overlap short
    # pieces on a circular timeline so no approach, departure or mic pan plays.
    rng = np.random.default_rng(358)
    zones = [(1.8, 3.3), (7.5, 9.5), (13.7, 15.4)]
    hop = int(0.375 * RATE)
    size = 2 * hop
    window = np.sin(np.arange(size) * np.pi / size)[:, None]
    out = np.zeros((47 * hop, 2))
    for i in range(47):
        low, high = zones[rng.integers(len(zones))]
        start = round(rng.uniform(low, high - size / RATE) * RATE)
        grain = audio[start:start + size]
        out[(i * hop + np.arange(size)) % len(out)] += match_level(grain) * window
    return out


def main(taxi, departure):
    ground = decode(taxi, "highpass=f=38,equalizer=f=3780:t=q:w=3:g=-5")
    jet = decode(departure, "highpass=f=34")
    # Native contiguous fan and core recordings. The split times are also
    # the two loop boundaries in the F-35 audio profile.
    fan = stationary_loop(ground, 60.7, 6.25, 0.6)
    core = stationary_loop(ground, 40.4, 6.5, 0.7)
    bank = np.concatenate((fan, core, exhaust_loop(jet)))
    bank *= min(1, 0.95 / np.max(np.abs(bank)))
    pcm = np.rint(bank * 32767).astype("<i2")
    subprocess.run([
        "ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ac", "2",
        "-ar", str(RATE), "-i", "pipe:0", "-compression_level", "8", str(OUTPUT),
    ], input=pcm.tobytes(), check=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
