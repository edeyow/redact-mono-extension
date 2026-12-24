@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0sync-font.ps1"
set "code=%errorlevel%"
if not defined NOPAUSE pause
exit /b %code%
