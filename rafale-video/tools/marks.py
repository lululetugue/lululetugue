"""Print word timings of the voice-over files, to fill "marks" in narration.json.

usage: python tools/marks.py audio/vo_*.wav        (needs: pip install faster-whisper)
"""
import sys
import wave

import numpy as np
from faster_whisper import WhisperModel

model = WhisperModel("small", device="cpu", compute_type="int8")
for path in sys.argv[1:]:
    with wave.open(path) as w:
        sr = w.getframerate()
        audio = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    audio = audio[(np.arange(int(len(audio) * 16000 / sr)) * sr / 16000).astype(int)]  # crude resample to 16 kHz
    segments, _ = model.transcribe(audio, language="fr", word_timestamps=True)
    words = [f"{w.word.strip()}@{w.start:.2f}" for s in segments for w in s.words]
    print(path.split("/")[-1], " ".join(words))
