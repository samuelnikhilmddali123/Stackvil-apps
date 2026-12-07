@echo off
setlocal EnableExtensions
cd /d "%~dp0"

echo ============================================
echo   Starting Software Hub (Local + Tunnel)
echo ============================================

if not exist "%~dp0frontend\dist\index.html" (
  echo [build] Building frontend bundle...
  call npm.cmd run build:local
  if errorlevel 1 (
    echo [error] Frontend build failed.
    pause
    exit /b 1
  )
)

set "APP_PORT=6700"
set "CLOUDFLARE_TUNNEL_TOKEN="
call :load_env "%~dp0.env"
call :load_env "%~dp0backend\.env"

where node.exe >nul 2>&1
if errorlevel 1 (
  echo [error] node.exe not found in PATH.
  pause
  exit /b 1
)

set "SERVER_ENTRY=%~dp0backend\src\index.js"
set "SERVER_RUNNING=0"

netstat -ano | findstr /C:":%APP_PORT% " | findstr "LISTENING" >nul 2>&1
if not errorlevel 1 set "SERVER_RUNNING=1"

if "%SERVER_RUNNING%"=="0" (
  powershell -NoProfile -Command "if (Get-CimInstance Win32_Process -Filter 'name=''node.exe''' | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($env:SERVER_ENTRY, [System.StringComparison]::OrdinalIgnoreCase) -ge 0 }) { exit 0 } else { exit 1 }" >nul 2>&1
  if not errorlevel 1 set "SERVER_RUNNING=1"
)

if "%SERVER_RUNNING%"=="1" (
  echo [server] Software Hub is already running ^(port %APP_PORT%^).
  goto :check_tunnel
)
echo [server] Launching Software Hub on http://localhost:%APP_PORT% ...
start "Software Hub Server (%APP_PORT%)" /D "%~dp0backend" cmd /k "node "%SERVER_ENTRY%""

:check_tunnel
set "CLOUDFLARED_EXE="
if exist "%LOCALAPPDATA%\cloudflared\cloudflared.exe" set "CLOUDFLARED_EXE=%LOCALAPPDATA%\cloudflared\cloudflared.exe"
if not defined CLOUDFLARED_EXE (
  for /f "delims=" %%P in ('where cloudflared.exe 2^>nul') do (
    if not defined CLOUDFLARED_EXE if exist "%%~P" set "CLOUDFLARED_EXE=%%~P"
  )
)
if not defined CLOUDFLARED_EXE if exist "%ProgramFiles(x86)%\cloudflared\cloudflared.exe" set "CLOUDFLARED_EXE=%ProgramFiles(x86)%\cloudflared\cloudflared.exe"
if not defined CLOUDFLARED_EXE if exist "%ProgramFiles%\cloudflared\cloudflared.exe" set "CLOUDFLARED_EXE=%ProgramFiles%\cloudflared\cloudflared.exe"

if not defined CLOUDFLARED_EXE (
  echo [warn] cloudflared.exe not found in PATH or standard install folders.
  echo        Skipping tunnel startup. Server is available at http://localhost:%APP_PORT%
  goto :done
)

if "%CLOUDFLARE_TUNNEL_TOKEN%"=="" (
  echo [warn] CLOUDFLARE_TUNNEL_TOKEN is not set in .env
  echo        Skipping tunnel startup. Server is available at http://localhost:%APP_PORT%
  goto :done
)

set "TUNNEL_RUNNING=0"
powershell -NoProfile -Command "if (Get-CimInstance Win32_Process -Filter 'name=''cloudflared.exe''' | Where-Object { $_.CommandLine -and $_.CommandLine.Contains($env:CLOUDFLARE_TUNNEL_TOKEN) }) { exit 0 } else { exit 1 }" >nul 2>&1
if not errorlevel 1 set "TUNNEL_RUNNING=1"

if "%TUNNEL_RUNNING%"=="1" (
  echo [tunnel] Software Hub tunnel is already running.
  goto :done
)
echo [tunnel] Launching Cloudflare Tunnel for https://software.stackvil.com ...
start "Cloudflare Tunnel (software.stackvil.com)" cmd /k ""%CLOUDFLARED_EXE%" tunnel run --token "%CLOUDFLARE_TUNNEL_TOKEN%""

:done
echo.
echo Local URL:  http://localhost:%APP_PORT%
echo Public URL: https://software.stackvil.com
echo.
ping -n 4 127.0.0.1 >nul
endlocal
exit /b 0

:load_env
if not exist "%~1" exit /b 0
for /f "usebackq eol=# tokens=1,* delims==" %%A in ("%~1") do (
  if "%%~A"=="PORT" if not "%%~B"=="" set "APP_PORT=%%~B"
  if "%%~A"=="CLOUDFLARE_TUNNEL_TOKEN" if not "%%~B"=="" set "CLOUDFLARE_TUNNEL_TOKEN=%%~B"
)
exit /b 0
