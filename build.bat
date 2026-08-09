@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

title Build Virtual Speed Editor Installer
echo ============================================
echo  Virtual Speed Editor — build installer
echo ============================================
echo.

set "PY=python"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"

echo [1/5] Ensuring virtualenv + dependencies...
if not exist ".venv\Scripts\python.exe" (
  python -m venv .venv
  if errorlevel 1 goto :fail
  set "PY=.venv\Scripts\python.exe"
)
"%PY%" -m pip install --upgrade pip >nul
"%PY%" -m pip install -r requirements.txt -r requirements-build.txt
if errorlevel 1 goto :fail

echo [2/5] Building Windows icon from assets\ico.png...
"%PY%" scripts\make_icon.py
if errorlevel 1 goto :fail

echo [3/5] Cleaning previous build...
if exist "build" rmdir /s /q "build"
if exist "dist\VirtualSpeedEditor" rmdir /s /q "dist\VirtualSpeedEditor"

echo [4/5] PyInstaller ^(onedir exe^)...
"%PY%" -m PyInstaller --noconfirm VirtualSpeedEditor.spec
if errorlevel 1 goto :fail

:: Ensure icon sits next to exe for tray / shortcuts
if not exist "dist\VirtualSpeedEditor\assets" mkdir "dist\VirtualSpeedEditor\assets"
copy /Y "assets\app.ico" "dist\VirtualSpeedEditor\assets\app.ico" >nul
copy /Y "assets\ico.png" "dist\VirtualSpeedEditor\assets\ico.png" >nul

echo [5/5] Creating installer...
set "ISCC="
if exist "%LocalAppData%\Programs\Inno Setup 6\ISCC.exe" set "ISCC=%LocalAppData%\Programs\Inno Setup 6\ISCC.exe"
if exist "%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe" set "ISCC=%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"
if exist "%ProgramFiles%\Inno Setup 6\ISCC.exe" set "ISCC=%ProgramFiles%\Inno Setup 6\ISCC.exe"
where iscc >nul 2>&1 && for /f "delims=" %%I in ('where iscc') do set "ISCC=%%I"

if defined ISCC (
  echo Using Inno Setup: !ISCC!
  "!ISCC!" "installer\VirtualSpeedEditor.iss"
  if errorlevel 1 goto :fail
  echo.
  echo SUCCESS
  echo   Setup: dist\VirtualSpeedEditor-Setup-1.0.0.exe
  echo   App:   dist\VirtualSpeedEditor\VirtualSpeedEditor.exe
) else (
  echo Inno Setup 6 not found — creating portable ZIP + install.bat instead.
  echo Install Inno Setup from https://jrsoftware.org/isinfo.php for a full Setup.exe
  "%PY%" scripts\make_portable_installer.py
  if errorlevel 1 goto :fail
  echo.
  echo SUCCESS ^(portable^)
  echo   ZIP:     dist\VirtualSpeedEditor-Portable-1.0.0.zip
  echo   Install: dist\Install-VirtualSpeedEditor.bat
  echo   App:     dist\VirtualSpeedEditor\VirtualSpeedEditor.exe
)

echo.
echo Done.
exit /b 0

:fail
echo.
echo BUILD FAILED.
exit /b 1
