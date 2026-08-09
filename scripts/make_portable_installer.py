"""Create portable zip + Install-VirtualSpeedEditor.bat when Inno Setup is missing."""

from __future__ import annotations

import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
APP_DIR = DIST / "VirtualSpeedEditor"
VERSION = "1.0.0"
ZIP_PATH = DIST / f"VirtualSpeedEditor-Portable-{VERSION}.zip"
INSTALL_BAT = DIST / "Install-VirtualSpeedEditor.bat"

INSTALL_BAT_TEMPLATE = r"""@echo off
setlocal EnableExtensions
title Install Virtual Speed Editor

set "SRC=%~dp0VirtualSpeedEditor"
if not exist "%SRC%\VirtualSpeedEditor.exe" (
  echo Unpack VirtualSpeedEditor-Portable-*.zip next to this script first,
  echo or run this from the dist folder after build.bat.
  pause
  exit /b 1
)

set "DEST=%LOCALAPPDATA%\Programs\VirtualSpeedEditor"
echo Installing to:
echo   %DEST%
echo.

if exist "%DEST%" rmdir /s /q "%DEST%"
mkdir "%DEST%" 2>nul
xcopy /E /I /Y "%SRC%\*" "%DEST%\" >nul
if errorlevel 1 (
  echo Copy failed.
  pause
  exit /b 1
)

set "EXE=%DEST%\VirtualSpeedEditor.exe"
set "ICO=%DEST%\assets\app.ico"

echo Creating desktop shortcut...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\Virtual Speed Editor.lnk'); $s.TargetPath = '%EXE%'; $s.IconLocation = '%ICO%'; $s.WorkingDirectory = '%DEST%'; $s.Save()"

echo Adding Start Menu shortcut...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$dir = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'; $ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut((Join-Path $dir 'Virtual Speed Editor.lnk')); $s.TargetPath = '%EXE%'; $s.IconLocation = '%ICO%'; $s.WorkingDirectory = '%DEST%'; $s.Save()"

echo Enabling Start with Windows...
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v VirtualSpeedEditor /t REG_SZ /d "\"%EXE%\"" /f >nul

echo.
echo Installed. Launching...
start "" "%EXE%"
echo.
echo Tip: look in the system tray ^(hidden icons^). Right-click -^> Show QR for tablet.
pause
"""


def main() -> None:
    if not (APP_DIR / "VirtualSpeedEditor.exe").is_file():
        raise SystemExit(f"Missing built app at {APP_DIR}")

    if ZIP_PATH.exists():
        ZIP_PATH.unlink()

    with zipfile.ZipFile(ZIP_PATH, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for path in APP_DIR.rglob("*"):
            if path.is_file():
                zf.write(path, Path("VirtualSpeedEditor") / path.relative_to(APP_DIR))

    INSTALL_BAT.write_text(INSTALL_BAT_TEMPLATE, encoding="utf-8")
    # Also drop install.bat inside zip-friendly sibling already written to dist/
    print(f"Wrote {ZIP_PATH}")
    print(f"Wrote {INSTALL_BAT}")


if __name__ == "__main__":
    main()
