@echo off
cd /d "%~dp0"
echo Starting Vanguard Zero: Dropzone (100%% Offline)...
start "" "http://127.0.0.1:4173/"
node server.mjs
