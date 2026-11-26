#!/usr/bin/env bash
set -euo pipefail
ffmpeg -re -stream_loop -1 -i "$(dirname "$0")/../media/traffic.mp4" \
  -an -c:v libx264 -preset veryfast -tune zerolatency -pix_fmt yuv420p -g 50 \
  -f rtsp -rtsp_transport tcp rtsp://localhost:8554/traffic
