@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "OFFICE_NODE=node.exe"
node.exe scripts\node-security.mjs >nul 2>&1
if not errorlevel 1 goto ready

rem The pinned portable Windows x64 build is also used by the local refresh.
set "OFFICE_NODE=%CD%\.tools\security-node\node-v24.22.1-win-x64\node.exe"
if not exist "%OFFICE_NODE%" goto missing
powershell.exe -NoProfile -NonInteractive -Command "$ErrorActionPreference='Stop'; $file=[IO.File]::OpenRead($env:OFFICE_NODE); try { $hash=[Security.Cryptography.SHA256]::Create().ComputeHash($file) } finally { $file.Dispose() }; if ([BitConverter]::ToString($hash).Replace('-','') -ne 'D702DAA815EABBFF763C7D3808E235CF031CF2CA70211B56847BC72F51E240E5') { exit 1 }"
if errorlevel 1 goto missing

:ready
"%OFFICE_NODE%" scripts\node-security.mjs || exit /b 1
if /i "%~1"=="--check" exit /b 0
if /i "%~1"=="--test" goto test
if not "%~1"=="" exit /b 2
echo Keep this window open. Visit http://127.0.0.1:4173/ once Office starts.
"%OFFICE_NODE%" scripts\serve.mjs
exit /b %errorlevel%

:test
"%OFFICE_NODE%" scripts\serve.mjs --port 4174
exit /b %errorlevel%

:missing
echo Install Node.js 24 LTS version 24.22.1 or a newer 24.x release and try again.
exit /b 1
