"""Build the soundtrack: synthesised music + sound effects + the voice-over.

Everything is generated here with numpy/scipy (no samples), so the audio is original.
Reads  audio/timeline.json, audio/cues.json (written by tools/render.mjs), audio/vo_*.wav
Writes out/soundtrack.wav
"""
import json
import subprocess
from pathlib import Path

import numpy as np
from scipy import signal

SR = 48000
root = Path(__file__).resolve().parent.parent
TL = json.loads((root / "audio" / "timeline.json").read_text())
CUES = json.loads((root / "audio" / "cues.json").read_text())
L = TL["lines"]
TOTAL = TL["total"]
N = int(TOTAL * SR) + SR
rng = np.random.default_rng(7)


def tt(d):
    return np.arange(int(d * SR)) / SR


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def lp(x, fc, order=2):
    return signal.sosfilt(signal.butter(order, fc, "low", fs=SR, output="sos"), x, axis=0)


def hp(x, fc, order=2):
    return signal.sosfilt(signal.butter(order, fc, "high", fs=SR, output="sos"), x, axis=0)


def bp(x, lo, hi):
    return signal.sosfilt(signal.butter(2, [lo, hi], "band", fs=SR, output="sos"), x, axis=0)


def add(buf, sig, t, gain=1.0, pan=0.0):
    """Mix a mono (n,) or stereo (n,2) signal into the stereo buffer at time t (s)."""
    i = int(round(t * SR))
    if i < 0:
        sig, i = sig[-i:], 0
    n = min(len(sig), len(buf) - i)
    if n <= 0:
        return
    if sig.ndim == 1:
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        buf[i:i + n, 0] += sig[:n] * gain * l * 1.414
        buf[i:i + n, 1] += sig[:n] * gain * r * 1.414
    else:
        buf[i:i + n] += sig[:n] * gain


def saw(f, t, ph=0.0):
    return 2 * ((f * t + ph) % 1) - 1


# ---------------------------------------------------------------- music
BEAT = 0.6  # 100 BPM
CHORDS = [  # (bass, pad notes) — i, VI, III, VII in D minor
    (38, [50, 53, 57, 62]),
    (34, [46, 50, 53, 58]),
    (41, [48, 53, 57, 60]),
    (36, [48, 52, 55, 60]),
]


def kick():
    t = tt(0.5)
    f = 44 + 120 * np.exp(-t * 36)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 8.5)
    click = hp(rng.standard_normal(len(t)), 3000) * np.exp(-t * 400) * 0.25
    return body + click


def hat(open_=False):
    t = tt(0.2 if open_ else 0.06)
    return hp(rng.standard_normal(len(t)), 7500, 4) * np.exp(-t * (22 if open_ else 95))


def bass_note(m, d=0.3):
    t = tt(d)
    f = midi(m)
    x = saw(f, t) * 0.7 + np.sign(np.sin(2 * np.pi * f * t)) * 0.35 + np.sin(2 * np.pi * f / 2 * t) * 0.5
    env = np.minimum(t / 0.004, 1) * np.exp(-t * 6.5)
    return x * env


def pluck(m, d=0.35):
    t = tt(d)
    f = midi(m)
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) + 0.12 * np.sin(2 * np.pi * 3 * f * t)
    return x * np.minimum(t / 0.003, 1) * np.exp(-t * 13)


def pad_chord(notes, d, atk=1.0, rel=1.6):
    t = tt(d + rel)
    out = np.zeros((len(t), 2))
    for n in notes:
        for det, pan in ((-0.07, -0.7), (0.0, 0.0), (0.08, 0.7)):
            f = midi(n + det)
            x = saw(f, t, rng.random())
            out[:, 0] += x * np.cos((pan + 1) * np.pi / 4)
            out[:, 1] += x * np.sin((pan + 1) * np.pi / 4)
    env = np.minimum(t / atk, 1) * np.where(t > d, np.exp(-(t - d) * 3 / rel), 1)
    return out * env[:, None] / (len(notes) * 2)


def section(music, t0, t1, *, pad=0.6, cut=700, bass=0.0, bass_div=2, kick_on=(), hats=0.0, arp=0.0, chord0=0):
    """One musical section; the beat grid restarts at t0."""
    d = t1 - t0
    n = int((d + 3) * SR)
    padb, bassb, drum, arpb = np.zeros((n, 2)), np.zeros(n), np.zeros((n, 2)), np.zeros((n, 2))
    beats = int(np.ceil(d / BEAT))
    k, h, ho = kick(), hat(), hat(True)
    for b in range(0, beats, 8):
        bass_m, notes = CHORDS[(chord0 + b // 8) % 4]
        cd = min(8 * BEAT, d - b * BEAT)
        if pad:
            add(padb, pad_chord(notes, cd), b * BEAT)
        for s in range(int(round(cd / BEAT * 4))):  # sixteenth steps
            ts = b * BEAT + s * BEAT / 4
            if ts >= d:
                break
            if bass and s % (4 // bass_div) == 0:
                seg = bass_note(bass_m + (12 if (s // (4 // bass_div)) % 4 == 3 else 0))
                i = int(ts * SR)
                bassb[i:i + len(seg)] += seg[: n - i] * (1.0 if s % 4 == 0 else 0.7)
            if (s % 4 == 0) and ((s // 4) % 4 in kick_on):
                add(drum, k, ts, 1.0)
            if hats and s % 2 == 0:
                off = s % 4 == 2
                add(drum, ho if (off and (s // 4) % 2 == 1) else h, ts, hats * (1.0 if off else 0.55), pan=0.25 if off else -0.2)
            if arp:
                note = notes[[0, 2, 1, 3, 2, 1, 3, 2][s % 8]] + 12
                add(arpb, pluck(note), ts, arp * (1.0 if s % 4 == 0 else 0.7), pan=0.6 if s % 2 else -0.6)
    padb = lp(padb, cut) * pad
    bassb = lp(bassb, 320) * bass
    # ping-pong echo on the arpeggio
    if arp:
        dl = int(0.45 * SR)
        echo = np.zeros_like(arpb)
        echo[dl:, 0] += arpb[:-dl, 1] * 0.4
        echo[dl:, 1] += arpb[:-dl, 0] * 0.4
        echo[2 * dl:] += arpb[:-2 * dl] * 0.18
        arpb = arpb + echo
    sec = padb + drum + arpb
    sec[:, 0] += bassb
    sec[:, 1] += bassb
    # fades: quick in, tail out after the section end
    env = np.ones(n)
    fi = int(0.25 * SR)
    env[:fi] = np.linspace(0, 1, fi)
    i1 = int(d * SR)
    env[i1:] = np.exp(-np.arange(n - i1) / SR * 2.2)
    add(music, sec * env[:, None], t0)


music = np.zeros((N, 2))
X = 0.4
t_eu, t_gr, t_lib = L["equipe"]["start"] - X, L["gripen"]["start"] - X, L["libre"]["start"] - X
t_exp, t_com, t_out = L["export"]["start"] - X, L["combat"]["start"] - X, L["outro"]["start"] - X
section(music, 0.0, L["moteur"]["start"] - 0.3, pad=0.75, cut=600)
section(music, L["moteur"]["start"] - 0.3, t_eu, pad=0.6, cut=750, bass=0.55, bass_div=2, hats=0.12, chord0=1)
section(music, t_eu, t_gr, pad=0.55, cut=850, bass=0.6, bass_div=2, kick_on=(0, 2), hats=0.16)
section(music, t_gr, t_lib, pad=0.6, cut=650, bass=0.5, bass_div=1, kick_on=(0,), hats=0.08, chord0=1)
section(music, t_lib, t_exp, pad=0.6, cut=1000, bass=0.6, bass_div=2, kick_on=(0, 2), hats=0.16, arp=0.1, chord0=2)
section(music, t_exp, t_out, pad=0.55, cut=1300, bass=0.65, bass_div=2, kick_on=(0, 1, 2, 3), hats=0.22, arp=0.2)
section(music, t_out, TOTAL - 0.2, pad=0.85, cut=900, chord0=0)
# low drone under the intro and the finale
for a, b in ((0.0, L["moteur"]["start"]), (t_out, TOTAL)):
    t = tt(b - a)
    dr = (np.sin(2 * np.pi * midi(26) * t) * 0.5 + np.sin(2 * np.pi * midi(38) * t) * 0.25) * np.minimum(t / 1.5, 1) * np.minimum((b - a - t) / 1.0, 1)
    add(music, dr, a, 0.5)

# ---------------------------------------------------------------- sound effects
def whoosh(d=0.7):
    t = tt(d)
    n = rng.standard_normal(len(t))
    env = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2
    lo = bp(n, 250, 1400) * env
    hi = bp(n, 1500, 6000) * np.roll(env, int(0.08 * SR)) * 0.6
    x = lo + hi
    st = np.stack([x * np.linspace(1, 0.35, len(t)), x * np.linspace(0.35, 1, len(t))], 1)  # left → right
    return st


def hit(big=False):
    d = 1.6 if big else 0.7
    t = tt(d)
    f = (30 if big else 40) + (70 if big else 60) * np.exp(-t * 14)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * (2.6 if big else 6))
    crack = lp(rng.standard_normal(len(t)), 2500) * np.exp(-t * 28) * 0.5
    tail = lp(rng.standard_normal(len(t)), 500) * np.exp(-t * (2.2 if big else 7)) * 0.4
    return body + crack + tail


def riser(d=1.4):
    t = tt(d)
    n = rng.standard_normal(len(t))
    x = hp(n, 1200) * (t / d) ** 2.2 * 0.6 + np.sin(2 * np.pi * np.cumsum(180 + 700 * (t / d) ** 2) / SR) * (t / d) ** 2 * 0.25
    return x * np.minimum((d - t) / 0.02, 1)


def blip():
    t = tt(0.16)
    return (np.sin(2 * np.pi * 1320 * t) + 0.5 * np.sin(2 * np.pi * 1980 * t)) * np.exp(-t * 38) * np.minimum(t / 0.002, 1)


def tick():
    t = tt(0.03)
    return np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 220)


def lock():
    t = tt(0.22)
    a = bp(rng.standard_normal(len(t)), 600, 2400) * np.exp(-t * 70)
    b = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * 0.8
    c = np.roll(bp(rng.standard_normal(len(t)), 1200, 4000) * np.exp(-t * 110), int(0.07 * SR)) * 0.7
    return a + b + c


def crack():  # a door slamming
    t = tt(0.6)
    return lp(rng.standard_normal(len(t)), 1500) * np.exp(-t * 26) + np.sin(2 * np.pi * (55 + 50 * np.exp(-t * 30)) * t) * np.exp(-t * 9) * 0.9


sfx = np.zeros((N, 2))
GAIN = {"whoosh": 0.42, "hit": 0.6, "hit2": 0.45, "boom": 0.85, "blip": 0.16, "tick": 0.14, "lock": 0.45, "crack": 0.7}
for c in CUES:
    k, t, g = c["type"], c["t"], c.get("gain", 1) * GAIN[c["type"]]
    if k == "whoosh":
        add(sfx, whoosh(), t - 0.15, g)
    elif k in ("hit", "hit2"):
        add(sfx, hit(), t, g)
    elif k == "boom":
        add(sfx, riser(1.2), t - 1.2, 0.35)
        add(sfx, hit(True), t, g)
    elif k == "blip":
        add(sfx, blip(), t, g, pan=0.3)
    elif k == "tick":
        add(sfx, tick(), t, g, pan=-0.2)
    elif k == "lock":
        add(sfx, lock(), t, g)
    elif k == "crack":
        add(sfx, crack(), t, g)
add(sfx, riser(1.5), t_exp - 1.5, 0.3)

# small room reverb on music + effects
ir_t = tt(1.4)
ir = rng.standard_normal((len(ir_t), 2)) * np.exp(-ir_t * 4.5)[:, None]
ir = hp(lp(ir, 5000), 250)
ir /= np.sqrt((ir ** 2).sum(0)).max()
wet_src = sfx + music * 0.35
wet = np.stack([signal.fftconvolve(wet_src[:, ch], ir[:, ch])[:N] for ch in (0, 1)], 1)

# ---------------------------------------------------------------- voice
VOICE_FX = ("highpass=f=75,equalizer=f=200:t=q:w=1:g=1.5,equalizer=f=3800:t=q:w=1.2:g=2.5,"
            "acompressor=threshold=-22dB:ratio=3.5:attack=4:release=140:makeup=5")
voice = np.zeros((N, 2))
duck = np.zeros(N)
for lid, v in L.items():
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(root / "audio" / f"vo_{lid}.wav"), "-af", VOICE_FX,
                          "-ar", str(SR), "-ac", "1", "-f", "f32le", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
    add(voice, x, v["start"])
    duck[int((v["start"] - 0.12) * SR): int((v["end"] + 0.1) * SR)] = 1
voice /= np.abs(voice).max() / 0.85
k = np.hanning(int(0.35 * SR))
duck = np.clip(signal.fftconvolve(duck, k / k.sum(), "same"), 0, 1)

# ---------------------------------------------------------------- master
music /= np.sqrt((music ** 2).mean()) / 0.075          # music bed ≈ -22 dBFS RMS
music *= (1 - 0.45 * duck)[:, None]                    # duck under the voice
mix = voice + music + sfx * 0.9 + wet * 0.16
fade = np.ones(N)
fo = int(1.6 * SR)
end = int(TOTAL * SR)
fade[end - fo:end] = np.linspace(1, 0, fo) ** 1.5
fade[end:] = 0
mix = np.tanh(mix * fade[:, None] * 0.95)[:end]
mix /= np.abs(mix).max() / 0.89

out = root / "out"
out.mkdir(exist_ok=True)
pcm = (mix * 32767).astype("<i2").tobytes()
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-", str(out / "soundtrack.wav")],
               input=pcm, check=True)
print(f"soundtrack.wav {len(mix) / SR:.2f}s  cues={len(CUES)}")
