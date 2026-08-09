@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

title Publish Virtual Speed Editor to GitHub
echo ============================================
echo  Publish to GitHub
echo  adamjonasofficial/Virtual-DAVINCI-RESOLVE-SPEED-EDITOR
echo ============================================
echo.

set "REPO_URL=https://github.com/adamjonasofficial/Virtual-DAVINCI-RESOLVE-SPEED-EDITOR.git"
set "BRANCH=main"
set "VERSION=1.0.0"
set "SETUP=dist\VirtualSpeedEditor-Setup-%VERSION%.exe"

:: ----- git available? -----
where git >nul 2>&1
if errorlevel 1 (
  echo ERROR: git is not on PATH.
  pause
  exit /b 1
)

:: ----- init repo if needed -----
if not exist ".git" (
  echo Initializing git repository...
  git init -b %BRANCH%
  if errorlevel 1 goto :fail
)

:: ----- remote origin -----
git remote get-url origin >nul 2>&1
if errorlevel 1 (
  echo Adding remote origin...
  git remote add origin "%REPO_URL%"
) else (
  for /f "delims=" %%U in ('git remote get-url origin') do set "CUR_REMOTE=%%U"
  if /I not "!CUR_REMOTE!"=="%REPO_URL%" (
    echo Updating origin URL to:
    echo   %REPO_URL%
    git remote set-url origin "%REPO_URL%"
  )
)

:: ----- stage -----
echo.
echo [1/4] Staging files...
git add -A
if errorlevel 1 goto :fail

:: nothing to commit?
git diff --cached --quiet
if not errorlevel 1 (
  echo No new changes to commit.
  set "SKIP_COMMIT=1"
) else (
  set "SKIP_COMMIT=0"
)

:: ----- commit message -----
if "%SKIP_COMMIT%"=="0" (
  echo.
  set "MSG="
  set /p "MSG=Commit message [Update Virtual Speed Editor]: "
  if "!MSG!"=="" set "MSG=Update Virtual Speed Editor"

  echo [2/4] Committing...
  git commit -m "!MSG!"
  if errorlevel 1 goto :fail
) else (
  echo [2/4] Skip commit.
)

:: ----- push -----
echo.
echo [3/4] Pushing to origin/%BRANCH%...
git branch -M %BRANCH%
git push -u origin %BRANCH%
if errorlevel 1 (
  echo.
  echo Push failed. If GitHub asks for login, sign in via Git Credential Manager
  echo or run:  gh auth login
  goto :fail
)

:: ----- optional release -----
echo.
echo [4/4] GitHub Release...
where gh >nul 2>&1
if errorlevel 1 (
  echo gh CLI not found — skipping release upload.
  echo Install: https://cli.github.com/   then run: gh auth login
  goto :done
)

gh auth status >nul 2>&1
if errorlevel 1 (
  echo gh is not logged in — skipping release.
  echo Run:  gh auth login
  goto :done
)

if not exist "%SETUP%" (
  echo Setup exe not found: %SETUP%
  echo Run build.bat first if you want to attach the installer to the release.
  set /p "BUILDNOW=Build installer now with build.bat? [y/N]: "
  if /I "!BUILDNOW!"=="y" (
    call build.bat
    if errorlevel 1 goto :fail
  )
)

if not exist "%SETUP%" (
  echo Still no installer — code was pushed, release skipped.
  goto :done
)

set "TAG=v%VERSION%"
set /p "REL=Create/update GitHub release %TAG% and upload Setup.exe? [Y/n]: "
if /I "!REL!"=="n" goto :done

gh release view "%TAG%" >nul 2>&1
if errorlevel 1 (
  echo Creating release %TAG%...
  gh release create "%TAG%" "%SETUP%" --title "Virtual Speed Editor %TAG%" --notes "Windows installer for Virtual Speed Editor.^

1. Install VirtualSpeedEditor-Setup-%VERSION%.exe
2. System tray ^(hidden icons^) -^> Show QR for tablet
3. Allow TCP 8765 in Windows Firewall if needed."
) else (
  echo Release %TAG% exists — uploading/replacing asset...
  gh release upload "%TAG%" "%SETUP%" --clobber
)

if errorlevel 1 (
  echo Release step failed.
  goto :fail
)

echo Release OK: %REPO_URL%/releases/tag/%TAG%

:done
echo.
echo ============================================
echo  Done — repo: %REPO_URL%
echo ============================================
echo.
pause
exit /b 0

:fail
echo.
echo FAILED.
pause
exit /b 1
