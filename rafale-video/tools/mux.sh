#!/usr/bin/env bash
# Mux a silent render with the voice-only track.
#   tools/mux.sh                                   out/video.mp4     -> out/rafale.mp4
#   tools/mux.sh out/video_doc.mp4 out/rafale_doc.mp4   (documentary cut)
#   PROJ=durif tools/mux.sh out/video_durif.mp4 out/durif.mp4   (uses out/durif_voice.wav)
# (no music on purpose: the music is added on TikTok, the cuts follow its beat grid)
set -euo pipefail
cd "$(dirname "$0")/.."
IN=${1:-out/video.mp4}
OUTF=${2:-out/rafale.mp4}
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$IN")
python3 tools/voice.py "$DUR"
VOICE=out/${PROJ:+${PROJ}_}voice.wav
ffmpeg -v error -y -i "$IN" -i "$VOICE" \
  -map 0:v -map 1:a -c:v libx264 -preset slow -crf 24 -maxrate 12M -bufsize 24M -pix_fmt yuv420p \
  -af "loudnorm=I=-16:TP=-2:LRA=11" -ar 48000 -c:a aac -b:a 192k \
  -movflags +faststart -shortest "$OUTF"
ls -la "$OUTF"
