"""Generate the voice-over, one WAV per line, with Piper TTS.

usage: python tools/tts.py <voice.onnx> [length_scale]
writes audio/vo_<id>.wav and audio/vo.json (durations in seconds)
"""
import json, sys, wave
from pathlib import Path
from piper import PiperVoice, SynthesisConfig

root = Path(__file__).resolve().parent.parent
voice = PiperVoice.load(sys.argv[1])
scale = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
lines = json.loads((root / "narration.json").read_text())
out = root / "audio"
out.mkdir(exist_ok=True)
durations = {}
for line in lines:
    path = out / f"vo_{line['id']}.wav"
    with wave.open(str(path), "wb") as w:
        voice.synthesize_wav(line.get("say", line["text"]), w,
                             syn_config=SynthesisConfig(length_scale=scale, noise_scale=0.6, noise_w_scale=0.7))
    with wave.open(str(path)) as w:
        durations[line["id"]] = round(w.getnframes() / w.getframerate(), 3)
    print(f"{line['id']:8s} {durations[line['id']]:.2f}s")
(out / "vo.json").write_text(json.dumps(durations, indent=2))
print("total", round(sum(durations.values()), 2))
