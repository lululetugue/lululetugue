"""Build the v2 audio track: the voice-over ONLY (no music, no sound effects).

The music is added on TikTok; the picture is cut to its beat grid (see tools/timeline.py),
so this track just places each narration line at its slot from audio/timeline.json.
Reads  audio/timeline.json, audio/vo_*.wav
Writes out/voice.wav (48 kHz stereo, same length as the video)
usage: python tools/voice.py <duration_seconds>
"""
import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 48000
root = Path(__file__).resolve().parent.parent
P = os.environ.get("PROJ")                      # PROJ=durif: another video
proj = root / P if P else root
TL = json.loads((proj / "audio" / "timeline.json").read_text())
dur = float(sys.argv[1]) if len(sys.argv) > 1 else TL["total"]
buf = np.zeros(int(dur * SR) + 1, dtype=np.float32)


def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


for k, line in TL["lines"].items():
    x = load(proj / "audio" / f"vo_{k}.wav")
    act = x[np.abs(x) > 0.02]                       # same speech level for every line
    x = x * (0.12 / max(1e-6, float(np.sqrt(np.mean(act ** 2)))))
    i = int(round(line["start"] * SR))
    n = min(len(x), len(buf) - i)
    buf[i:i + n] += x[:n]

out = root / "out" / (f"{P}_voice.wav" if P else "voice.wav")
raw = root / "out" / "voice_raw.f32"
buf.tofile(raw)
# voice chain: rumble cut, a little body and presence, gentle compression
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", str(raw),
                "-af", "highpass=f=75,equalizer=f=180:t=q:w=1:g=2,equalizer=f=3500:t=q:w=1.2:g=3,"
                       "acompressor=threshold=-20dB:ratio=3:attack=5:release=120:makeup=2,alimiter=limit=0.9",
                "-ac", "2", "-c:a", "pcm_s16le", str(out)], check=True)
raw.unlink()
# sound effects, after the voice chain (not compressed with it): <proj>/audio/sfx.json [{"file", "at", "db"}]
sfx = proj / "audio" / "sfx.json"
if sfx.exists():
    import json
    st = load(out); v = np.zeros(int(round(dur * SR)), dtype=np.float32); v[:min(len(st), len(v))] = st[:len(v)]
    for e in json.loads(sfx.read_text()):
        x = load(proj / "audio" / e["file"]) * 10 ** (e.get("db", 0) / 20)
        i = int(round(e["at"] * SR)); n = min(len(x), len(v) - i)
        v[i:i + n] += x[:n]
    v.tofile(raw)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", str(raw),
                    "-af", "alimiter=limit=0.9", "-ac", "2", "-c:a", "pcm_s16le", str(out)], check=True)
    raw.unlink()
print("wrote", out, f"{dur:.2f}s")
