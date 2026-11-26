@echo off
set "SCRIPT_DIR=%~dp0"
ffmpeg -re -stream_loop -1 -i "%SCRIPT_DIR%..\media\traffic.mp4" ^
  -an -c:v libx264 -preset veryfast -tune zerolatency -pix_fmt yuv420p -g 50 ^
  -f rtsp -rtsp_transport tcp rtsp://localhost:8554/traffic
