@echo off
chcp 65001 >nul
title Estudio E4T 3DS
cd /d "%~dp0"

if exist "ferramentas\electron\electron.exe" goto abrir

echo.
echo  Nao encontrei o Electron em ferramentas\electron\electron.exe
echo.
echo  1. Baixe o arquivo electron-v33.2.1-win32-x64.zip em
echo     https://github.com/electron/electron/releases/tag/v33.2.1
echo  2. Extraia TODO o conteudo do zip dentro da pasta ferramentas\electron\
echo     deve ficar: ferramentas\electron\electron.exe
echo.
echo  O passo a passo completo esta no LEIA-ME.md.
echo.
pause
exit /b 1

:abrir
start "" "ferramentas\electron\electron.exe" .
