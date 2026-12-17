"""Fit the expressive voice-over into the music: per-line tempo, pauses scaled.

Reads out/<PROJ>_takes/line_<id>.wav (tools/tts_expressive.py; the pauses there are exact
silence), scales those pauses by PAUSE, time-stretches the line by its "tempo" in
narration.json with Rubber Band (pitch and formants kept), and writes <PROJ>/audio/vo_<id>.wav
and vo.json. Narrative lines go a little faster, the dramatic ones keep their own pace.

usage: PROJ=cheval python3 tools/vo_fit.py [pause_scale]
"""
import json, os, subprocess, sys, wave
from pathlib import Path

import numpy as np

root = Path(__file__).resolve().parent.parent
P = os.environ["PROJ"]; proj = root / P
PAUSE = float(sys.argv[1]) if len(sys.argv) > 1 else 0.8
lines = json.loads((proj / "narration.json").read_text())
SR = 24000
dur = {}


def read(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


for line in lines:
    x = read(root / "out" / f"{P}_takes" / f"line_{line['id']}.wav")
    z = np.concatenate([[1], (x != 0).astype(int), [1]])
    starts, ends = np.where(np.diff(z) == -1)[0], np.where(np.diff(z) == 1)[0]
    keep, last = [], 0
    for a, b in zip(starts, ends):
        if b - a >= int(0.08 * SR):                     # a pause put there on purpose
            keep += [x[last:a], np.zeros(int((b - a) * PAUSE), dtype=np.float32)]; last = b
    y = np.concatenate(keep + [x[last:]])
    tmp = proj / "audio" / f".fit_{line['id']}.f32"
    y.tofile(tmp)
    out = proj / "audio" / f"vo_{line['id']}.wav"
    tempo = line.get("tempo", 1.0)
    af = f"rubberband=tempo={tempo}:formant=preserved:pitchq=quality" if tempo != 1 else "anull"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", str(tmp),
                    "-af", af, "-c:a", "pcm_s16le", str(out)], check=True)
    tmp.unlink()
    with wave.open(str(out)) as w:
        dur[line["id"]] = round(w.getnframes() / w.getframerate(), 3)
    print(f"{line['id']:9s} x{tempo:<5} {len(x) / SR:5.2f}s -> {dur[line['id']]:5.2f}s")
(proj / "audio" / "vo.json").write_text(json.dumps(dur, indent=2))
s = sum(dur.values()); p = sum(l.get("pause_after", 0) for l in lines[:-1])
print(f"voice {s:.2f}s + pauses between lines {p:.2f}s = {s + p:.2f}s")
