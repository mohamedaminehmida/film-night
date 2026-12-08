@echo off
title BIB Cinema - Convert MKV to Browser-Ready MP4
cd /d "%~dp0"
if "%~1"=="" (
  echo Drag and drop your movie .mkv file onto this .bat file!
  echo It will copy video losslessly and convert audio to AAC MP4 so Chrome plays it cleanly.
  pause
  exit /b
)
set "OUT=%~dp0film.mp4"
ffmpeg -y -i "%~1" -map 0:v:0 -map 0:a:0 -c:v copy -c:a aac -b:a 256k -movflags +faststart "%OUT%"
if %errorlevel%==0 (
  echo.
  echo [OK] Created %OUT% ready for Chrome!
) else (
  echo.
  echo [!] ffmpeg failed or is not installed.
)
pause
