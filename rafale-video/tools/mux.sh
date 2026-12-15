#!/usr/bin/env bash
# Mux the silent render with the soundtrack -> out/rafale.mp4 (+ out/soundtrack.m4a for the HTML player)
set -euo pipefail
cd "$(dirname "$0")/.."
ffmpeg -v error -y -i out/video.mp4 -i out/soundtrack.wav \
  -map 0:v -map 1:a -c:v copy \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11" -ar 48000 -c:a aac -b:a 192k \
  -movflags +faststart -shortest out/rafale.mp4
ffmpeg -v error -y -i out/rafale.mp4 -vn -c:a copy out/soundtrack.m4a
ls -la out/rafale.mp4
