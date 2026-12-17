"""Cut a one-take voice-over (tools/tts_kyutai.py) into the narration lines.

Whisper gives the word times; each cut is made at the quietest point between the last word
of a line and the first word of the next one, so the natural pauses of the take are kept
(half on each side) and the lines chain back to back (pause_after = 0).
If the take is longer than the music allows, silences over MAXGAP are shortened first,
then the whole take is time-stretched (Rubber Band, pitch kept) just enough to fit.

usage: PROJ=cheval HF_HUB_OFFLINE=1 python tools/split_voice.py <take.wav> [out_dir]
writes <PROJ>/audio/vo_<id>.wav, vo.json, and pause_after = 0 in narration.json
"""
import difflib, json, os, re, subprocess, sys, unicodedata
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

SR = 24000
FIT = 46.987 - 0.35 - 0.25          # final hit - margin - start of the voice (tools/timeline.py)
MAXGAP = 0.6
root = Path(__file__).resolve().parent.parent
proj = root / os.environ["PROJ"]
nar = proj / "narration.json"
lines = json.loads(nar.read_text())
OUT = Path(sys.argv[2]) if len(sys.argv) > 2 else proj / "audio"    # another folder: to compare takes
OUT.mkdir(parents=True, exist_ok=True)


def spell(s):
    """Whisper writes numbers as digits ("1250"): spell them out in French so they match the script"""
    try:
        from num2words import num2words
    except ImportError:
        return s
    return re.sub(r"\d+", lambda m: " " + num2words(int(m.group()), lang="fr") + " ", s)


def norm(s):
    s = unicodedata.normalize("NFD", spell(s).lower())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9 ]", " ", s).split()


def read(path, sr):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def env(x, fr):
    n = len(x) // fr
    return np.sqrt(np.mean(x[:n * fr].reshape(n, fr) ** 2, axis=1))


x = read(sys.argv[1], SR)
# 1. shorten long silences (10 ms frames below -45 dB of the peak)
fr = SR // 100
e = env(x, fr); quiet = e < e.max() * 10 ** (-45 / 20)
keep, i = [], 0
while i < len(quiet):
    j = i
    while j < len(quiet) and quiet[j] == quiet[i]:
        j += 1
    seg = x[i * fr:j * fr]
    if quiet[i] and 0 < i and j < len(quiet) and (j - i) * 0.01 > MAXGAP:
        seg = seg[:int(MAXGAP * SR)]
    if quiet[i] and i == 0:
        seg = seg[-int(0.05 * SR):]                     # lead-in: 50 ms
    if quiet[i] and j == len(quiet):
        seg = seg[:int(0.2 * SR)]                       # tail: 200 ms
    keep.append(seg); i = j
x = np.concatenate(keep)
# 2. time-stretch only if it still does not fit
tempo = len(x) / SR / FIT
if tempo > 1:
    tmp = proj / "audio" / ".take.f32"; x.tofile(tmp)
    x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", str(tmp),
                                      "-af", f"rubberband=tempo={tempo:.4f}:formant=preserved:pitchq=quality",
                                      "-f", "f32le", "-"], capture_output=True, check=True).stdout, dtype=np.float32).copy()
    tmp.unlink()
print(f"take {len(x) / SR:.2f}s (tempo x{max(1, tempo):.3f})")

# 3. word times
a16 = x[(np.arange(int(len(x) * 16000 / SR)) * SR / 16000).astype(int)]
segs, _ = WhisperModel("small", device="cpu", compute_type="int8").transcribe(a16, language="fr", word_timestamps=True)
words = [(t, w.start, w.end) for s in segs for w in s.words for t in norm(w.word)]
want, owner = [], []
for k, l in enumerate(lines):
    for t in norm(l["say"]):
        want.append(t); owner.append(k)
match = {}
key = lambda t: t.rstrip("stxe") or t                    # silent endings: "tous" ~ "tout", "membres" ~ "membre"
for blk in difflib.SequenceMatcher(None, [key(t) for t in want], [key(w[0]) for w in words], autojunk=False).get_matching_blocks():
    for d in range(blk.size):
        match[blk.a + d] = blk.b + d
first = {}; last = {}
for ti, wi in sorted(match.items()):
    k = owner[ti]
    first.setdefault(k, words[wi][1]); last[k] = words[wi][2]
for k in range(len(lines)):
    assert k in first, f"line {lines[k]['id']} not heard at all"

# 4. cut in the middle of the pause between two lines (100 ms of silence or more: the silence
#    of a stop consonant is shorter), or just before the next line's first word if there is none
e = env(x, fr)
silent = e < e.max() * 10 ** (-38 / 20)
cuts = [0]
for k in range(len(lines) - 1):
    a, b = int(last[k] * 100), int(first[k + 1] * 100)
    if b <= a:
        a, b = int(first[k + 1] * 100) - 20, int(first[k + 1] * 100)
    runs, i = [], a
    while i <= b + 3:
        if silent[i]:
            j = i
            while j < len(silent) and silent[j]:
                j += 1
            runs.append((i, j)); i = j
        else:
            i += 1
    runs = [r for r in runs if r[1] - r[0] >= 10]         # a real pause: 100 ms or more
    if runs:                                             # the longest; on a tie, the one nearest the next line
        r = max(runs, key=lambda r: (min(r[1] - r[0], 30), r[0]))
        cuts.append(fr * ((r[0] + r[1]) // 2))
    else:                                                # read without a pause: just before the next word
        cuts.append(fr * max(a, b - 2))
cuts.append(len(x))
dur = {}
for k, l in enumerate(lines):
    seg = x[cuts[k]:cuts[k + 1]].copy()
    f = int(0.005 * SR); seg[:f] *= np.linspace(0, 1, f); seg[-f:] *= np.linspace(1, 0, f)
    out = OUT / f"vo_{l['id']}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-c:a", "pcm_s16le", str(out)], input=seg.tobytes(), check=True)
    dur[l["id"]] = round(len(seg) / SR, 3)
    l["pause_after"] = 0
    print(f"{l['id']:9s} {cuts[k] / SR:6.2f} -> {cuts[k + 1] / SR:6.2f}")
(OUT / "vo.json").write_text(json.dumps(dur, indent=2))
if OUT == proj / "audio":
    nar.write_text(json.dumps(lines, indent=1, ensure_ascii=False) + "\n")
