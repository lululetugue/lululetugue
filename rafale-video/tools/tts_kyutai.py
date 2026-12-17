"""Voice-over in one take with Kyutai TTS 1.6B (CC BY 4.0), so the whole story is read with
one continuous intonation; tools/split_voice.py then cuts it into the narration lines.

The voice is one of Kyutai's permissively licensed voices (kyutai/tts-voices), e.g.
cml-tts/fr/1770_1028_000036-0002_enhanced.wav (CML-TTS, CC BY 4.0).

usage: PROJ=cheval python tools/tts_kyutai.py <voice> <out.wav> [temp]     (pip install moshi sphn)
"""
import json, os, sys, time
from pathlib import Path

import numpy as np
import sphn
import torch
from moshi.models.loaders import CheckpointInfo
from moshi.models.tts import TTSModel, DEFAULT_DSM_TTS_REPO

root = Path(__file__).resolve().parent.parent
lines = json.loads((root / os.environ["PROJ"] / "narration.json").read_text())
text = " ".join(l["say"] for l in lines)
voice, out = sys.argv[1], sys.argv[2]
temp = float(sys.argv[3]) if len(sys.argv) > 3 else 0.6
torch.set_num_threads(os.cpu_count())
tts = TTSModel.from_checkpoint_info(CheckpointInfo.from_hf_repo(DEFAULT_DSM_TTS_REPO), n_q=32, temp=temp,
                                    device=torch.device("cuda" if torch.cuda.is_available() else "cpu"), dtype=torch.float32)
t = time.time()
entries = tts.prepare_script([text], padding_between=1)
cond = tts.make_condition_attributes([tts.get_voice_path(voice)], cfg_coef=2.0)
pcms = []
def on_frame(frame):
    if (frame != -1).all():
        pcms.append(np.clip(tts.mimi.decode(frame[:, 1:, :]).cpu().numpy()[0, 0], -1, 1))
with tts.mimi.streaming(1):
    tts.generate([entries], [cond], on_frame=on_frame)
a = np.concatenate(pcms, axis=-1)
sphn.write_wav(out, a, tts.mimi.sample_rate)
print(f"{out}: {a.shape[-1] / tts.mimi.sample_rate:.2f}s in {time.time() - t:.0f}s")
