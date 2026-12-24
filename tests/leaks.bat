@echo off
cd /d "%~dp0"
if not exist node_modules\playwright call npm install --no-package-lock --no-audit --no-fund
call npx playwright install chromium
node leaks.mjs
set "code=%errorlevel%"
if not defined NOPAUSE pause
exit /b %code%
