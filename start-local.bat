@echo off
cd /d "%~dp0"
echo Tuition Desk is running at http://localhost:8000
echo Keep this window open while you use the website. Press Ctrl+C to stop.
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:8000'"
python -m http.server 8000
pause
