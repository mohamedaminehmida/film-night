@echo off
title BIB Cinema - Allow Firewall Port 8090
echo Adding Windows Firewall rule for TCP port 8090 (run as Administrator)...
netsh advfirewall firewall delete rule name="BIB Cinema Server" >nul 2>nul
netsh advfirewall firewall add rule name="BIB Cinema Server" dir=in action=allow protocol=TCP localport=8090 profile=any
if %errorlevel%==0 (
  echo.
  echo [OK] Port 8090 is now open in Windows Firewall!
) else (
  echo.
  echo [!] Right-click this file and choose "Run as administrator".
)
pause
