@echo off
title BIB Cinema Server
cd /d "%~dp0"
where py >nul 2>nul && (
  py cinema_server.py --open-screen
) || (
  python cinema_server.py --open-screen
)
if errorlevel 9009 (
  echo.
  echo [!] Python is not installed or not in PATH.
  echo     Install Python 3 from https://www.python.org/downloads/ and check "Add python.exe to PATH".
  pause
)
pause
