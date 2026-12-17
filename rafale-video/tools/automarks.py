"""Fill the "marks" of narration.json from the voice files, with word timings from faster-whisper.

Each line may carry "find": {"mark": "word"} (word prefix, accents and case ignored;
"word#2" for its second occurrence, "trente|30" for alternatives). The time of that word in audio/vo_<id>.wav is written
to "marks"; a word Whisper does not hear (it writes "hideux" as "I2") is placed in proportion
to its position in the text, and reported.

usage: PROJ=cheval HF_HUB_OFFLINE=1 python tools/automarks.py [id ...]
"""
import json, os, re, subprocess, sys, unicodedata
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

root = Path(__file__).resolve().parent.parent
proj = root / os.environ["PROJ"] if os.environ.get("PROJ") else root
nar_path = proj / "narration.json"
lines = json.loads(nar_path.read_text())
only = set(sys.argv[1:])


def norm(s):
    s = unicodedata.normalize("NFD", s.lower())
    return re.sub(r"[^a-z0-9]", "", "".join(c for c in s if unicodedata.category(c) != "Mn"))


def load(path):   # decode with ffmpeg to 16 kHz mono float
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "s16le", "-ac", "1", "-ar", "16000", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768


model = WhisperModel("small", device="cpu", compute_type="int8")
for line in lines:
    if "find" not in line or (only and line["id"] not in only):
        continue
    wav = proj / "audio" / f"vo_{line['id']}.wav"
    audio = load(wav)
    segs, _ = model.transcribe(audio, language="fr", word_timestamps=True)   # no prompt: with one, Whisper can skip the first words
    words = [(norm(w.word), w.start) for s in segs for w in s.words]
    dur = len(audio) / 16000
    said = [norm(w) for w in line["say"].replace("'", " ").replace("’", " ").replace("-", " ").split()]
    marks = {}
    for key, spec in line["find"].items():
        word, _, n = spec.partition("#")
        alts = [norm(a) for a in word.split("|")]          # "trente|30": Whisper writes numbers
        n, w = int(n or 1), alts[0]
        hits = [t for x, t in words if any(x.startswith(a) or (len(x) > 3 and a.startswith(x)) for a in alts)]
        if len(hits) >= n:
            marks[key] = round(hits[n - 1], 2)
        else:
            idx = [i for i, x in enumerate(said) if x.startswith(w)]
            marks[key] = round(dur * idx[min(n, len(idx)) - 1] / len(said), 2) if idx else 0.0
            print(f"  ! {line['id']}.{key}: '{word}' not heard, estimated {marks[key]}s")
    line["marks"] = marks
    print(f"{line['id']:9s} {dur:5.2f}s  {marks}   | {' '.join(x for x, _ in words)}")
nar_path.write_text(json.dumps(lines, indent=1, ensure_ascii=False) + "\n")
