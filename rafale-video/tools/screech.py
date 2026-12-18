"""Synthetic tyre screech (no sample, no rights): a stick-slip squeal (tone ~1 kHz with jitter and harmonics)
over band-passed tyre-scrub noise, with flutter. usage: python tools/screech.py out.wav [dur=1.9] [seed=7]"""
import sys
import numpy as np
from scipy.signal import butter, sosfilt
import soundfile as sf

out = sys.argv[1]; dur = float(sys.argv[2]) if len(sys.argv) > 2 else 1.9; seed = int(sys.argv[3]) if len(sys.argv) > 3 else 7
sr = 48000; n = int(dur * sr); t = np.arange(n) / sr
rng = np.random.default_rng(seed)
def smooth_noise(rate, scale):
    k = np.interp(t, np.linspace(0, dur, int(dur * rate) + 2), rng.standard_normal(int(dur * rate) + 2))
    return k * scale
f0 = 1180 + smooth_noise(3, 70) + smooth_noise(25, 18) - 120 * t / dur      # pitch drifts down as grip comes back
ph = 2 * np.pi * np.cumsum(f0) / sr
tone = np.sin(ph) + 0.45 * np.sin(2 * ph + 0.3) + 0.22 * np.sin(3 * ph + 1.1) + 0.08 * np.sin(5 * ph)
flutter = 0.75 + 0.25 * np.sin(2 * np.pi * np.cumsum(28 + smooth_noise(4, 6)) / sr)
grip = np.clip(0.7 + smooth_noise(6, 0.35), 0.15, 1.0)                     # the squeal comes and goes a little
noise = sosfilt(butter(4, [700, 5200], "bandpass", fs=sr, output="sos"), rng.standard_normal(n))
rumble = sosfilt(butter(2, [60, 220], "bandpass", fs=sr, output="sos"), rng.standard_normal(n))
x = 1.0 * tone * flutter * grip + 0.3 * noise * (0.6 + 0.4 * grip) + 0.5 * rumble
env = np.minimum(1, t / 0.06) * np.clip((dur - t) / 0.55, 0, 1) ** 1.5
x = x * env
x = sosfilt(butter(2, 9000, "lowpass", fs=sr, output="sos"), x)
x = 0.5 * x / np.max(np.abs(x))
sf.write(out, x.astype(np.float32), sr)
print(out, dur)
