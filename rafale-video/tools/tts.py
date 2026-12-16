"""Generate the voice-over, one WAV per line, with Piper TTS.

usage: python tools/tts.py <voice.onnx> [length_scale] [speaker_id] [--only id1,id2]
(Piper adds random variation: re-run --only on a line to get another take)
writes audio/vo_<id>.wav and audio/vo.json (durations in seconds)
"""
import json, os, subprocess, sys, wave
ONLY = None
if "--only" in sys.argv:
    k = sys.argv.index("--only"); ONLY = set(sys.argv[k + 1].split(",")); del sys.argv[k:k + 2]
from pathlib import Path
from piper import PiperVoice, SynthesisConfig

root = Path(__file__).resolve().parent.parent
root = root / os.environ["PROJ"] if os.environ.get("PROJ") else root   # PROJ=durif: another video
voice = PiperVoice.load(sys.argv[1])
scale = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
speaker = int(sys.argv[3]) if len(sys.argv) > 3 and sys.argv[3] != "-" else None
lines = json.loads((root / "narration.json").read_text())
out = root / "audio"
out.mkdir(exist_ok=True)
vo = out / "vo.json"
durations = json.loads(vo.read_text()) if ONLY and vo.exists() else {}
for line in lines:
    if (ONLY and line["id"] not in ONLY) or "clip" in line:   # clips: tools/clipcut.py
        continue
    path = out / f"vo_{line['id']}.wav"
    with wave.open(str(path), "wb") as w:
        voice.synthesize_wav(line.get("say", line["text"]), w,
                             syn_config=SynthesisConfig(speaker_id=speaker, length_scale=scale, noise_scale=0.5, noise_w_scale=0.6))
    # trim leading/trailing silence so lines can be placed tightly on the beat grid
    tmp = path.with_suffix(".tmp.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(path), "-af",
                    "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
                    "silenceremove=start_periods=1:start_threshold=-45dB,areverse,apad=pad_dur=0.04",
                    str(tmp)], check=True)
    tmp.replace(path)
    with wave.open(str(path)) as w:
        durations[line["id"]] = round(w.getnframes() / w.getframerate(), 3)
    print(f"{line['id']:8s} {durations[line['id']]:.2f}s")
(out / "vo.json").write_text(json.dumps(durations, indent=2))
print("total", round(sum(durations.values()), 2))
