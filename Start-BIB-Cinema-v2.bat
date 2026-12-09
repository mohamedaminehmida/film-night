@echo off
cd /d "%~dp0"
title BIB Cinema v2
rem Copie seulement les fichiers qui manquent (musiques, images) depuis la v1, sans rien ecraser
if exist "..\BIB-Cinema\assets" robocopy "..\BIB-Cinema\assets" "assets" /XC /XN /XO /NFL /NDL /NJH /NJS /NP >nul
set "PY=python"
where py >nul 2>nul && set "PY=py -3"
%PY% cinema_server.py --open-screen
pause
