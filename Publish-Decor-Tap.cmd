@echo off
setlocal EnableExtensions DisableDelayedExpansion
title Decor Tap - Publish to Cloudflare
pushd "%~dp0" || goto folderError
echo.
echo    Decor Tap   /   Publish to Cloudflare
echo.
if not exist "publish.mjs" goto incomplete
if not exist "dist\index.html" goto incomplete
if not exist "server\api.mjs" goto incomplete
if not exist "tools\release.mjs" goto incomplete
if not exist "drizzle\0007_roles.sql" goto incomplete
node.exe -e "process.exit(Number(process.versions.node.split('.')[0])>=24?0:1)" >nul 2>&1
if errorlevel 1 goto runtime
call npm.cmd --version >nul 2>&1
if errorlevel 1 goto runtime
echo    Node.js and npm are ready.
echo    If you have published before on another computer, first read
echo    the transfer instructions in WINDOWS-SETUP.html.
echo.
node.exe "publish.mjs"
if errorlevel 1 goto failed
popd
echo.
echo Open Website-links.txt in the extracted folder to find your links.
pause
exit /b 0

:runtime
echo Install the Windows Installer for Node.js 24 LTS or newer, with npm.
echo https://nodejs.org/en/download
echo Close this window after installation and open Publish-Decor-Tap.cmd again.
goto failed

:incomplete
echo Some files are missing. Right-click the original ZIP and choose Extract All.
echo Open the extracted folder before running Publish-Decor-Tap.cmd.
goto failed

:failed
echo.
echo Publication was not verified. Check the message above.
echo See WINDOWS-SETUP.html for help. Use this same Windows account to retry.
popd
pause
exit /b 1

:folderError
echo Extract the complete ZIP into a local folder you can write to and try again.
pause
exit /b 1
