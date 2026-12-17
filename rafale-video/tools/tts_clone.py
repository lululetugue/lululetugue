"""Voice-over in a cloned voice: Chatterbox Multilingual (MIT licence), zero-shot from a reference clip.

The reference is the user's own voice-over, taken from one of their videos with the music removed
(Demucs, vocals stem) and cut to ~10 s of clean speech. Each narration line is generated N times;
Whisper transcribes the takes and the one that says the text best (and adds nothing after it, a known
Chatterbox glitch) is kept and trimmed. The lines are joined with short pauses into one take, which
tools/split_voice.py then fits to the music and cuts into vo_<id>.wav, as with tools/tts_kyutai.py.

usage: PROJ=gt3 python tools/tts_clone.py <reference.wav> <take.wav> [--takes 3] [--exag 0.55] [--cfg 0.4]
"""
import difflib, json, os, re, sys, unicodedata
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
EXAG = float(opt("--exag", "0.55"))
CFG = float(opt("--cfg", "0.4"))
ref, out = args[0], Path(args[1])
PAUSE_SECTION, PAUSE_LINE = 0.32, 0.18      # between two parts of the story / inside one

root = Path(__file__).resolve().parent.parent
lines = json.loads((root / os.environ["PROJ"] / "narration.json").read_text())
takes_dir = out.parent / (out.stem + "_takes"); takes_dir.mkdir(parents=True, exist_ok=True)

tts = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
SR = tts.sr
asr = WhisperModel("small", device="cpu", compute_type="int8")


def spell(s):
    try:
        from num2words import num2words
    except ImportError:
        return s
    return re.sub(r"\d+", lambda m: " " + num2words(int(m.group()), lang="fr") + " ", s)


def norm(s):
    s = unicodedata.normalize("NFD", spell(s).lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9 ]", " ", s).split()


def judge(wav, text):
    """(score, end of speech in s, what was heard)"""
    a16 = ta.functional.resample(torch.from_numpy(wav), SR, 16000).numpy()
    segs, _ = asr.transcribe(a16, language="fr", word_timestamps=True)
    words = [(t, w) for s in segs for w in s.words for t in norm(w.word)]
    want = norm(text)
    cut = len(words)                         # a take that repeats itself is cut after the last word of the text
    for i, (t, w) in enumerate(words):
        if t[:4] == want[-1][:4] and i + 1 >= 0.6 * len(want):
            cut = i + 1; break
    heard = [t for t, _ in words[:cut]]
    sim = difflib.SequenceMatcher(None, " ".join(want), " ".join(heard)).ratio()
    extra = max(0, len(heard) - len(want))
    end = words[cut - 1][1].end + 0.22 if words else len(wav) / SR
    if cut < len(words):
        end = min(end, words[cut][1].start - 0.02)
    return sim - 0.15 * extra, min(len(wav) / SR, end), " ".join(heard)


def trim(wav):
    """cut leading/trailing silence (below -40 dB of the peak), 30 ms margin, short fades"""
    fr = int(0.01 * SR)
    e = np.array([np.sqrt(np.mean(wav[i:i + fr] ** 2)) for i in range(0, len(wav) - fr, fr)])
    on = np.where(e > e.max() * 0.01)[0]
    if not len(on):
        return wav
    a, b = max(0, on[0] * fr - int(0.03 * SR)), min(len(wav), (on[-1] + 1) * fr + int(0.03 * SR))
    y = wav[a:b].copy()
    f = int(0.012 * SR); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
    return y


pieces = []
for n, line in enumerate(lines):
    best = None
    for k in range(TAKES + (2 if len(line["say"].split()) <= 5 else 0)):     # short lines misfire more
        torch.manual_seed(100 * n + k)
        w = tts.generate(line["say"], language_id="fr", audio_prompt_path=ref,
                         exaggeration=EXAG, cfg_weight=CFG).squeeze(0).numpy()
        ta.save(str(takes_dir / f"{line['id']}_{k}.wav"), torch.from_numpy(w)[None], SR)
        score, end, heard = judge(w, line["say"])
        print(f"  {line['id']} take {k}: {score:.2f}  «{heard}»", flush=True)
        if best is None or score > best[0] + 1e-6:
            best = (score, w[:int(end * SR)])
    x = trim(best[1])
    x = x * (0.1 / max(1e-6, float(np.sqrt(np.mean(x[np.abs(x) > 0.02] ** 2)))))   # same level for every line
    pieces.append(x)
    if n + 1 < len(lines):
        pieces.append(np.zeros(int((PAUSE_SECTION if lines[n + 1].get("section") else PAUSE_LINE) * SR), np.float32))
    print(f"{line['id']:9s} {len(x) / SR:.2f}s  (score {best[0]:.2f})", flush=True)
y = np.concatenate(pieces).astype(np.float32)
y = y / max(1.0, float(np.abs(y).max()) / 0.95)
ta.save(str(out), torch.from_numpy(y)[None], SR)
print(f"{out}: {len(y) / SR:.2f}s")
