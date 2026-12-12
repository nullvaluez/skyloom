"""Build the non-F35 flight banks. Usage: python scripts/build-fleet-audio.py SOURCES

NumPy and FFmpeg. Supply the credited originals named below (AAC from DVIDS
MP4s is stream-copied). Source time is decoded audio time, not video PTS.
All output is lossless, with sample-exact Web Audio boundaries at 5.25 and
11.75 s. Only the selected aircraft is fetched. See FLY_FLEET_FIDELITY.md.
"""
from pathlib import Path
import subprocess
import sys

import numpy as np

RATE = 32000
DEST = Path(__file__).resolve().parents[1] / "public/audio/immersive"

# A number selects a continuous bed. A list selects steady zones for circular
# overlap-add. This removes the microphone pass and any cut between shots.
# The third layer is a high-load texture, not an entire takeoff played on cue.
BANKS = {
    "vector": ("vector.aac", 54, 3800, 16.2, [(45.5, 50.2)], [(53.9, 56.9)]),
    "talon": ("talon.aac", 48, 4200, 34.2, 99.8, [(192.3, 193.7), (211, 213.5), (216.5, 218.4)]),
    "dart": ("dart.aac", 78, 2900, 77.5, [(10, 13.4), (157, 163.3)], [(33.2, 35), (36.6, 40.6)]),
    "umbra": ("umbra.aac", 72, 3200, 27.7, [(66.4, 69.2), (82, 85.1)], [(70.4, 74), (87.2, 91.1)]),
    "meridian": ("lear.aac", 50, 6300, 137, 189.6, [(120.3, 127.4), (201, 205.4)]),
    "stratoliner": ("wide.aac", 46, 6600, 86.2, 312.4, [(9.5, 17.3), (636, 645)]),
    "leviathan": ("leviathan.aac", 36, 5100, 66, 39.5, [(94.7, 98.3), (109.3, 113.4)]),
    "c17": ("c17.aac", 47, 4800, 16.2, [(120.2, 126.1)], [(144.7, 148.6), (150, 154.4)]),
    "concorde": ("concorde.webm", 59, 7800, 145.3, 58.1, [(68.5, 71.1), (72, 80.1)]),
    "mustang": ("ponies.ogv", 54, 5400, 13.1, 25.2, [(88.4, 91.2), (112.8, 116.4), (129.4, 131.8)]),
    "skylark": ("skylark.mp3", 40, 6000, 99, 937, 815),
    "whisper": ("whisper.mp3", 45, 7600, 13, 32, [(7.5, 11), (27.1, 30)]),
}


def decode(path, hp, lp, seconds):
    raw = subprocess.check_output([
        "ffmpeg", "-loglevel", "fatal", "-i", str(path), "-vn", "-t", str(seconds),
        "-af", f"highpass=f={hp},lowpass=f={lp},aresample={RATE},asetpts=N/SR/TB",
        "-ac", "2", "-f", "f32le", "pipe:1",
    ])
    return np.frombuffer(raw, dtype="<f4").reshape(-1, 2)


def level(samples):
    step = RATE // 5
    times = np.arange(0, len(samples), step)
    rms = np.array([np.mean(samples[max(t-step, 0):t+step] ** 2) ** .5 for t in times])
    if len(rms) == 0 or rms.min() < .0003:
        raise ValueError("Missing or silent source segment")
    return samples * np.interp(np.arange(len(samples)), times, .145 / rms)[:, None]


def loop(audio, where, seconds, rng):
    size = round(RATE * seconds)
    if not isinstance(where, list):
        fade = round(.7 * RATE)
        start = round(where * RATE)
        clip = level(audio[start:start+size+fade])
        theta = np.linspace(0, np.pi / 2, fade)[:, None]
        seam = clip[size:] * np.cos(theta) + clip[:fade] * np.sin(theta)
        return np.concatenate((seam, clip[fade:size]))
    hop = RATE * 3 // 8 if size % (RATE * 3 // 8) == 0 else RATE // 4
    i = np.arange(2 * hop)
    win = np.sin(i * np.pi / (2 * hop))[:, None]
    out = np.zeros((size, 2))
    for offset in range(0, size, hop):
        lo, hi = where[rng.integers(len(where))]
        start = rng.integers(round(RATE * lo), round(RATE * hi) - len(i))
        out[(i + offset) % size] += level(audio[start + i]) * win
    return out


def diffuse(clip, rng):
    # The close passes have Doppler sweeps, edits and microphone pans. Spread
    # each frequency around the circular loop, preserving inter-channel phase.
    # The resulting stationary layer can be pitched by the *player's* power.
    spectrum = np.fft.rfft(clip, axis=0)
    freq = np.fft.rfftfreq(len(clip), 1 / RATE)
    phase = rng.uniform(-np.pi, np.pi, size=(len(spectrum), 1))
    # Keep the bottom octave but tame close-mic turbine shrieks.
    gain = .2 + .8 / (1 + (freq / 1700) ** 2)
    spectrum *= np.exp(1j * phase) * gain[:, None]
    spectrum[0] = 0
    return level(np.fft.irfft(spectrum, n=len(clip), axis=0))


def build(root, name):
    source, hp, lp, *bands = BANKS[name]
    end = max(max(t[1] for t in zone) if isinstance(zone, list) else zone + 10 for zone in bands)
    audio = decode(root / source, hp, lp, end + 1)
    if name == "stratoliner":
        # The field recorder carries usable sound only on the right channel.
        audio = np.repeat(audio[:, 1:], 2, axis=1)
    rng = np.random.default_rng(125)
    layers = [loop(audio, zone, length, rng) for zone, length in zip(bands, (5.25, 6.5, 8.25))]
    if name not in ("skylark", "mustang", "whisper"):
        for i, clip in enumerate(layers):
            if i == 0 or isinstance(bands[i], list) or name == "concorde":
                layers[i] = diffuse(clip, rng)
        # Retain some body underneath the high intake whine on the flight line.
        layers[0] = level(.66 * layers[0] + .58 * diffuse(layers[1][:len(layers[0])], rng))
    if name == "mustang":
        layers[2] = diffuse(layers[2], rng)
    # Centre each stationary engine on the aircraft. Keep the recorded
    # stereo image, but remove fixed microphone gain differences.
    for clip in layers:
        channels = np.sqrt(np.mean(clip ** 2, axis=0))
        if channels.min() < .35 * channels.max():
            raise ValueError(f"{name} has a missing microphone channel")
        clip *= np.sqrt(np.mean(channels ** 2)) / channels
    bank = np.concatenate(layers)
    # Soft-limit rare mic transients without normalizing an entire bank to a peak.
    pcm = np.rint(.96 * np.tanh(bank / .96) * 32767).astype("<i2")
    dest = DEST / f"{name}-states.flac"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ac", "2",
                    "-ar", str(RATE), "-i", "pipe:0", "-compression_level", "8", str(dest)],
                   input=pcm.tobytes(), check=True)
    print(dest.name, dest.stat().st_size, flush=True)


if __name__ == "__main__":
    for key in sys.argv[2:] or BANKS:
        build(Path(sys.argv[1]), key)
