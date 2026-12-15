"""Lay the voice-over lines out on a timeline.

Reads narration.json + audio/vo.json, writes audio/timeline.json and src/timeline.js.
Every animation and sound cue keys off these start times, so the video stays in sync
if the voice is regenerated.
"""
import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
lines = json.loads((root / "narration.json").read_text())
dur = json.loads((root / "audio" / "vo.json").read_text())
END_CARD = 3.9

t = 0.0
out = {}
for line in lines:
    t += line["pre"]
    d = dur[line["id"]]
    out[line["id"]] = {"start": round(t, 3), "dur": d, "end": round(t + d, 3),
                       "marks": {k: round(t + v, 3) for k, v in line["marks"].items()}}
    t += d
total = round(t + END_CARD, 3)
tl = {"lines": out, "total": total, "voiceEnd": round(t, 3)}
(root / "audio" / "timeline.json").write_text(json.dumps(tl, indent=2))
(root / "src" / "timeline.js").write_text("window.TL=" + json.dumps(tl) + ";\n")
for k, v in out.items():
    print(f"{k:8s} {v['start']:6.2f} -> {v['end']:6.2f}")
print("total", total)
