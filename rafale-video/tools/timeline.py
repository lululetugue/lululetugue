"""Place the voice-over lines on the beat grid of the music the video is cut to.

The music itself is NOT in the video (it is added on TikTok); only its tempo and the
position of its bars are used here, so cuts land on downbeats and lines on half-bars.

Reads narration.json + audio/vo.json, writes audio/timeline.json and src/timeline.js.
With PROJ=<dir>: reads/writes <dir>/narration.json, <dir>/audio/, <dir>/timeline.js.
"""
import json
import os
from pathlib import Path

# beat grid measured on the reference music (librosa): 144.9 BPM, first beat 0.205 s,
# downbeats on beats 1, 5, 9... ; the music ends at ~47.35 s with a last hit on 46.99 s
BEAT = 0.414
PHASE = 0.205
DOWN = 1            # beat index of the first downbeat
FINAL_HIT = 46.987
TOTAL = 47.45
LEAD = 0.06         # voice starts just after the cut
GAP = 0.1

root = Path(__file__).resolve().parent.parent
proj = root / os.environ["PROJ"] if os.environ.get("PROJ") else root   # PROJ=durif: another video
lines = json.loads((proj / "narration.json").read_text())
dur = json.loads((proj / "audio" / "vo.json").read_text())
beat = lambda i: PHASE + BEAT * i


def next_grid(t, step):
    """first beat index >= t that is on the downbeat grid with the given step (in beats)"""
    i = DOWN
    while beat(i) < t - 1e-6:
        i += step
    return i


out, t, cuts = {}, 0.0, []
for line in lines:
    d = dur[line["id"]]
    if "beat" in line:              # pinned to a beat of the music (the picture is cut around it)
        i = line["beat"]
        assert beat(i) + LEAD >= t, f"{line['id']} would overlap the previous line ({t:.2f}s)"
    elif line["id"] == "intro":
        i = DOWN
    else:
        i = next_grid(t + GAP - LEAD, 2 if line["section"] else 1)
    start = beat(i) + LEAD
    if line["section"]:
        cuts.append(round(beat(i), 3))
    out[line["id"]] = {"start": round(start, 3), "dur": d, "end": round(start + d, 3), "beat": i, "cut": round(beat(i), 3),
                       "marks": {k: round(start + v, 3) for k, v in line["marks"].items()}}
    if "clip" in line:              # an interview clip: its subtitles and source go to the page
        out[line["id"]]["clip"] = {k: line["clip"][k] for k in ("source", "subs")}
    t = start + d
assert t < FINAL_HIT - 0.12, f"voice ends at {t:.2f}s, after the final hit"
tl = {"lines": out, "total": TOTAL, "voiceEnd": round(t, 3), "beat": BEAT, "phase": PHASE, "down": DOWN,
      "finalHit": FINAL_HIT, "cuts": cuts}
(proj / "audio" / "timeline.json").write_text(json.dumps(tl, indent=2))
(proj / "timeline.js" if proj != root else root / "src" / "timeline.js").write_text("window.TL=" + json.dumps(tl) + ";\n")
for k, v in out.items():
    print(f"{k:8s} beat {v['beat']:3d}  {v['start']:6.2f} -> {v['end']:6.2f}")
print("voice end", round(t, 2), " final hit", FINAL_HIT, " total", TOTAL)
