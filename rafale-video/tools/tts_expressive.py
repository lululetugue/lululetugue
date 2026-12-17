"""Expressive voice-over with Chatterbox Multilingual (MIT licence), phrase by phrase.

Each narration line has "parts": [{"say", "pause", "exag", "cfg"}]: the phrases are spoken
separately (exag up = more emphatic, cfg down = slower, more deliberate) and joined with the
given pause, so every rise, stop and slow-down is chosen, not left to chance.
For each phrase N takes are generated; Whisper transcribes them and the take that says the
text best (and adds nothing after it, a known Chatterbox glitch) is kept, trimmed after its
last word.

usage: PROJ=cheval python tools/tts_expressive.py <reference.wav> [--takes 3] [--only id1,id2]
writes out/<PROJ>_takes/line_<id>.wav (every take is kept there too); then tools/vo_fit.py
"""
import difflib, json, os, re, subprocess, sys, unicodedata
from pathlib import Path

import numpy as np
import torch
import torchaudio as ta
from chatterbox.mtl_tts import ChatterboxMultilingualTTS
from faster_whisper import WhisperModel

args = sys.argv[1:]
def opt(name, default):
    if name in args:
        k = args.index(name); v = args[k + 1]; del args[k:k + 2]; return v
    return default
TAKES = int(opt("--takes", "3"))
ONLY = opt("--only", None)
ONLY = set(ONLY.split(",")) if ONLY else None
ref = args[0]

root = Path(__file__).resolve().parent.parent
P = os.environ["PROJ"]
proj = root / P
lines = json.loads((proj / "narration.json").read_text())
takes_dir = root / "out" / f"{P}_takes"; takes_dir.mkdir(parents=True, exist_ok=True)

tts = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
SR = tts.sr
asr = WhisperModel("small", device="cpu", compute_type="int8")


def norm(s):
    s = unicodedata.normalize("NFD", s.lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9 ]", " ", s).split()


def judge(wav, text):
    """(score, end of speech in s): how well the take says the text, and where it stops"""
    a16 = ta.functional.resample(torch.from_numpy(wav), SR, 16000).numpy()
    segs, _ = asr.transcribe(a16, language="fr", word_timestamps=True, initial_prompt=None)
    words = [(norm(w.word), w) for s in segs for w in s.words]
    words = [(t, w) for ts, w in words for t in ts]     # "l'architecte" -> l, architecte
    want = norm(text)
    # a take that repeats itself ("un facteur un facteur") is cut after the first time the
    # last word of the text is heard, once most of the text has been said
    cut = len(words)
    for i, (t, w) in enumerate(words):
        if t[:4] == want[-1][:4] and i + 1 >= 0.6 * len(want):
            cut = i + 1; break
    heard = [t for t, _ in words[:cut]]
    sim = difflib.SequenceMatcher(None, " ".join(want), " ".join(heard)).ratio()
    extra = max(0, len(heard) - len(want))
    end = words[cut - 1][1].end + 0.22 if words else len(wav) / SR    # whisper ends words early
    if cut < len(words):
        end = min(end, words[cut][1].start - 0.02)
    heard = " ".join(heard) + (" |cut| " + " ".join(t for t, _ in words[cut:]) if cut < len(words) else "")
    return sim - 0.15 * extra, min(len(wav) / SR, end), heard


def trim(wav):
    """cut leading/trailing silence (frames below -40 dB of the peak), 30 ms margin"""
    fr = int(0.01 * SR)
    e = np.array([np.sqrt(np.mean(wav[i:i + fr] ** 2)) for i in range(0, len(wav) - fr, fr)])
    on = np.where(e > e.max() * 0.01)[0]
    if not len(on): return wav
    a, b = max(0, on[0] * fr - int(0.03 * SR)), min(len(wav), (on[-1] + 1) * fr + int(0.03 * SR))
    out = wav[a:b].copy()
    f = int(0.012 * SR); out[:f] *= np.linspace(0, 1, f); out[-f:] *= np.linspace(1, 0, f)
    return out


for line in lines:
    if ONLY and line["id"] not in ONLY:
        continue
    pieces = []
    for j, part in enumerate(line["parts"]):
        best = None
        n = TAKES + (2 if len(part["say"].split()) <= 4 else 0)   # short phrases misfire more
        for k in range(n):
            torch.manual_seed(1000 * j + k + 7)
            w = tts.generate(part["say"], language_id="fr", audio_prompt_path=ref,
                             exaggeration=part["exag"], cfg_weight=part["cfg"]).squeeze(0).numpy()
            ta.save(str(takes_dir / f"{line['id']}_{j}_{k}.wav"), torch.from_numpy(w)[None], SR)
            score, end, heard = judge(w, part["say"])
            print(f"  {line['id']}/{j} take {k}: {score:.2f}  «{heard}»", flush=True)
            if best is None or score > best[0] + 1e-6:
                best = (score, w[:int(end * SR)])
        x = trim(best[1])
        x = x * (0.1 / max(1e-6, float(np.sqrt(np.mean(x[np.abs(x) > 0.02] ** 2)))))   # same level per phrase
        pieces.append(x)
        if part["pause"]:
            pieces.append(np.zeros(int(part["pause"] * SR), dtype=np.float32))
    y = np.concatenate(pieces).astype(np.float32)
    y = y / max(1.0, float(np.abs(y).max()) / 0.95)
    ta.save(str(takes_dir / f"line_{line['id']}.wav"), torch.from_numpy(y)[None], SR)   # tools/vo_fit.py -> vo_<id>.wav
    print(f"{line['id']:9s} {len(y) / SR:.2f}s", flush=True)
