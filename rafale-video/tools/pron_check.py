"""Pronunciation check of the voice-over, word by word.

A phoneme recogniser (wav2vec2 xlsr-53 espeak, trained to output eSpeak IPA) listens to
each audio/vo_<id>.wav; eSpeak NG gives the expected French pronunciation of each word of
the line's "say" text. The two phone strings are aligned and every word whose phones do not
match well enough is reported, with what was heard, so a mispronounced word can be
respelled in "say" (or the line taken again).
Near-identical phones (e/ɛ, o/ɔ, ø/œ/ə, a/ɑ, r/ʁ) count as a match.

usage: PROJ=macon python tools/pron_check.py [take_dir] [id ...]   (needs espeak-ng, transformers)
  with take_dir, checks <take_dir>/vo_<id>.wav instead of <PROJ>/audio/vo_<id>.wav
prints one line per flagged word; writes <PROJ>/audio/pron.json {id: score 0..1}
"""
import json, os, re, subprocess, sys, unicodedata
from pathlib import Path

import numpy as np
import torch
from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor

root = Path(__file__).resolve().parent.parent
proj = root / os.environ["PROJ"]
args = sys.argv[1:]
take_dir = Path(args.pop(0)) if args and Path(args[0]).is_dir() else proj / "audio"
only = set(args)
lines = json.loads((proj / "narration.json").read_text())
MODEL = "facebook/wav2vec2-xlsr-53-espeak-cv-ft"
proc = Wav2Vec2Processor.from_pretrained(MODEL)
model = Wav2Vec2ForCTC.from_pretrained(MODEL).eval()
SAME = [set("eɛ"), set("oɔ"), set("øœə"), set("aɑ"), set("rʁʀ"), set("iɪ"), set("uʊ")]


def phones(ipa):
    """IPA string -> list of phones (base letter + combining marks), stress and length dropped"""
    ipa = re.sub(r"\([a-z]+\)", "", ipa)
    ipa = re.sub(r"[ˈˌː\-_‿ ̪.,;:!?…«»\"'0-9]", "", ipa)
    out = []
    for ch in unicodedata.normalize("NFD", ipa):
        if ch.isspace():
            continue
        if unicodedata.category(ch) == "Mn" and out:
            out[-1] += ch
        else:
            out.append(ch)
    return [unicodedata.normalize("NFC", p) for p in out]


def espeak(word):
    r = subprocess.run(["espeak-ng", "-v", "fr", "-q", "--ipa", word], capture_output=True, text=True).stdout
    return phones(r)


def heard(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                         capture_output=True, check=True).stdout
    a = np.frombuffer(raw, dtype=np.float32).copy()
    x = proc(a, sampling_rate=16000, return_tensors="pt").input_values
    with torch.no_grad():
        ids = model(x).logits.argmax(-1)[0]
    return phones(proc.decode(ids))


def cost(a, b):
    if a == b or any(a in s and b in s for s in SAME):
        return 0
    if a[0] == b[0]:            # same letter, other diacritic
        return 0.5
    return 1


def align(exp, got):
    n, m = len(exp), len(got)
    D = np.zeros((n + 1, m + 1)); D[:, 0] = np.arange(n + 1); D[0, :] = np.arange(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            D[i, j] = min(D[i - 1, j] + 1, D[i, j - 1] + 1, D[i - 1, j - 1] + cost(exp[i - 1], got[j - 1]))
    i, j, err, match = n, m, [0.0] * n, [None] * n
    while i > 0 or j > 0:
        if i > 0 and j > 0 and D[i, j] == D[i - 1, j - 1] + cost(exp[i - 1], got[j - 1]):
            err[i - 1] += cost(exp[i - 1], got[j - 1]); match[i - 1] = got[j - 1]; i -= 1; j -= 1
        elif i > 0 and D[i, j] == D[i - 1, j] + 1:
            err[i - 1] += 1; i -= 1
        else:
            if i > 0:
                err[i - 1] += 0.5       # inserted phone, blamed on the word it falls in
            j -= 1
    return err, match


scores = {}
for line in lines:
    if only and line["id"] not in only:
        continue
    words = [w for w in re.split(r"[\s,.;:!?…«»]+", line["say"].replace("’", "'")) if w]
    exp, owner = [], []
    for k, w in enumerate(words):
        p = espeak(w)
        exp += p; owner += [k] * len(p)
    got = heard(take_dir / f"vo_{line['id']}.wav")
    err, match = align(exp, got)
    bad = []
    for k, w in enumerate(words):
        idx = [i for i, o in enumerate(owner) if o == k]
        if not idx:
            continue
        e = sum(err[i] for i in idx) / len(idx)
        if e >= 0.34 and len(idx) >= 2:
            bad.append((w, e, "".join(exp[i] for i in idx), "".join(match[i] or "_" for i in idx)))
    scores[line["id"]] = round(1 - sum(err) / max(1, len(exp)), 3)
    print(f"{line['id']:9s} {scores[line['id']]:.2f}  heard: {''.join(got)}")
    for w, e, a, b in bad:
        print(f"    ! {w:16s} expected /{a}/  heard /{b}/  ({e:.0%} off)")
(proj / "audio" / "pron.json").write_text(json.dumps(scores, indent=2))
