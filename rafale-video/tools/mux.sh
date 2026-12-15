#!/usr/bin/env bash
# Mux the silent render with the voice-only track -> out/rafale.mp4
# (no music on purpose: the music is added on TikTok, the cuts follow its beat grid)
set -euo pipefail
cd "$(dirname "$0")/.."
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 out/video.mp4)
python3 tools/voice.py "$DUR"
ffmpeg -v error -y -i out/video.mp4 -i out/voice.wav \
  -map 0:v -map 1:a -c:v libx264 -preset slow -crf 24 -maxrate 12M -bufsize 24M -pix_fmt yuv420p \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11" -ar 48000 -c:a aac -b:a 192k \
  -movflags +faststart -shortest out/rafale.mp4
ls -la out/rafale.mp4
