@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Decor Tap - Local testing
pushd "%~dp0" || exit /b 1
echo This runs a local test site. Use Publish-Decor-Tap.cmd for the public website.
if not exist "start.mjs" goto incomplete
if not exist "dist\index.html" goto incomplete
node.exe -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)" >nul 2>&1
if errorlevel 1 goto runtime
node.exe "start.mjs"
if errorlevel 1 goto failed
popd
exit /b 0
:runtime
echo Install Node.js 24 LTS or newer from https://nodejs.org/en/download
echo Close this window after installation and reopen Start-Decor-Tap.cmd.
goto failed
:incomplete
echo Use Extract All on the ZIP and run this file from the extracted folder.
:failed
popd
pause
exit /b 1
