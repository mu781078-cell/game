@echo off
cd /d "%~dp0"
echo Starting Vanguard Zero: Dropzone MOBILE_BUILD (Offline PWA / Mobile Web)...
start "" "http://127.0.0.1:4174/"
node server.mjs
