"""Cut the interview clips listed in <PROJ>/narration.json (lines with a "clip" key).

For each clip line: <PROJ>/clips/<id>.mp4 (4:5, 864x1080, 30 fps, with sound, kept in git),
<PROJ>/audio/vo_<id>.wav (its sound, placed on the timeline like a voice-over line, duration in vo.json)
and out/<PROJ>_frames/<id>/0001.jpg... (frames read by the page at render time).
usage: PROJ=durif python tools/clipcut.py <dir with the downloaded source videos>
"""
import json, os, subprocess, sys, wave

TAIL = 1.0   # extra seconds of picture after the words, so the image never freezes before the next cut
from pathlib import Path

root = Path(__file__).resolve().parent.parent
P = os.environ["PROJ"]
proj = root / P
src_dir = Path(sys.argv[1])
lines = json.loads((proj / "narration.json").read_text())
vo_path = proj / "audio" / "vo.json"
vo = json.loads(vo_path.read_text())
(proj / "clips").mkdir(exist_ok=True)
for line in lines:
    c = line.get("clip")
    if not c:
        continue
    k, a, b = line["id"], c["from"], c["to"]
    d = b - a
    mp4 = proj / "clips" / f"{k}.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(a), "-i", str(src_dir / c["src"]), "-t", f"{d + TAIL:.3f}",
                    "-vf", f"crop={c['crop']},scale=864:1080:flags=lanczos,unsharp=5:5:0.6,fps=30",
                    "-af", f"afade=t=in:d=0.03,afade=t=out:st={d - 0.05:.3f}:d=0.05,volume=enable='gt(t,{d:.3f})':volume=0",
                    "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", str(mp4)], check=True)
    wav = proj / "audio" / f"vo_{k}.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(mp4), "-t", f"{d:.3f}", "-ac", "1", "-ar", "22050",
                    "-af", "highpass=f=90", str(wav)], check=True)
    fr = root / "out" / f"{P}_frames" / k
    fr.mkdir(parents=True, exist_ok=True)
    for old in fr.glob("*.jpg"):
        old.unlink()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(mp4), "-q:v", "3", str(fr / "%04d.jpg")], check=True)
    with wave.open(str(wav)) as w:
        vo[k] = round(w.getnframes() / w.getframerate(), 3)
    print(f"{k:12s} {vo[k]:.2f}s  {len(list(fr.glob('*.jpg')))} frames")
vo_path.write_text(json.dumps(vo, indent=2))
