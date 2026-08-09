# Virtual Speed Editor

<p align="center">
  <img src="assets/ico.png" alt="Virtual Speed Editor" width="220" />
</p>

<p align="center">
  <strong>Control DaVinci Resolve from a tablet</strong><br/>
  A virtual Speed Editor panel in the browser — jog wheel, multi-touch, and Windows shortcut injection.
</p>

<p align="center">
  <a href="#install-windows">Install</a> ·
  <a href="#quick-start-developers">Developers</a> ·
  <a href="#tablet-setup">Tablet</a> ·
  <a href="#building-the-installer">Build installer</a>
</p>

---

## What it is

**Virtual Speed Editor** is a local Windows app that hosts a hardware-faithful web panel (PC or tablet on your LAN). Button presses and jog turns are sent as normal keyboard shortcuts into the OS — so DaVinci Resolve reacts when it has focus.

> This is **not** a USB HID / official Speed Editor emulator. Resolve will not list a hardware Speed Editor device.

### Highlights

- Full Speed Editor-style layout with LEDs and jog modes (SHTL / JOG / SCRL)
- Touch-first: hold a trim key with one finger, spin the wheel with another
- System tray app with **Show QR for tablet** connect dialog
- Optional **desktop shortcut** and **Start with Windows**
- Editable shortcut map (`keymap.json`)

## Requirements

| | |
|---|---|
| OS | Windows 10 / 11 |
| Editor | DaVinci Resolve (optional — only needed for shortcut control) |
| Network | Same Wi‑Fi/LAN for tablet ↔ PC |
| Dev | Python 3.10+ (only if running from source) |

## Install (Windows)

### Option A — Setup installer (recommended)

1. Download **`VirtualSpeedEditor-Setup-*.exe`** from [Releases](https://github.com/adamjonasofficial/Virtual-DAVINCI-RESOLVE-SPEED-EDITOR/releases).
2. Run the installer.
3. Tick:
   - **Create a desktop shortcut**
   - **Start when I sign in to Windows** (optional)
4. Finish — the app appears in the **system tray** (hidden icons area near the clock).

### Option B — Portable ZIP

1. Download **`VirtualSpeedEditor-Portable-*.zip`**.
2. Unzip, then run **`Install-VirtualSpeedEditor.bat`** (creates shortcuts + autostart under `%LOCALAPPDATA%\Programs\VirtualSpeedEditor`).

### First launch

1. Find **Virtual Speed Editor** in the tray (click the ^ chevron if needed).
2. Right-click the icon → **Show QR for tablet…**
3. Scan the QR on your tablet (same Wi‑Fi).
4. Open DaVinci Resolve, click **Open panel** or use the tablet UI, and edit.

Allow inbound TCP **8765** in Windows Firewall if the tablet cannot connect.

## Tablet setup

1. PC and tablet on the **same network**.
2. Tray → **Show QR for tablet…** (or open `http://<pc-ip>:8765` manually).
3. Prefer landscape + fullscreen / **Lock** on the panel for a hardware-like fit.
4. Keep **Send to OS** enabled. Use **Focus Resolve** if shortcuts go to the wrong window.

## Tray menu

| Action | Description |
|--------|-------------|
| **Open panel** | Opens the editor UI on this PC |
| **Show QR for tablet…** | QR + LAN URL to scan from a phone/tablet |
| **Start with Windows** | Toggle sign-in autostart |
| **Quit** | Stop the local server and exit |

## Quick start (developers)

```bash
git clone https://github.com/adamjonasofficial/Virtual-DAVINCI-RESOLVE-SPEED-EDITOR.git
cd Virtual-DAVINCI-RESOLVE-SPEED-EDITOR
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
python main.py
```

Console-only server (no tray):

```bash
python server.py
```

- Local: http://127.0.0.1:8765  
- LAN: printed at startup / shown in the QR window  

## Building the installer

```bat
build.bat
```

This will:

1. Install runtime + build dependencies  
2. Generate `assets/app.ico` from `assets/ico.png`  
3. Build `dist\VirtualSpeedEditor\VirtualSpeedEditor.exe` with PyInstaller  
4. If [Inno Setup 6](https://jrsoftware.org/isinfo.php) is installed → `dist\VirtualSpeedEditor-Setup-1.0.0.exe`  
5. Otherwise → portable ZIP + `Install-VirtualSpeedEditor.bat`

Optional Inno paths checked automatically under Program Files / `iscc` on `PATH`.

## Publish to GitHub

```bat
publish.bat
```

Stages changes, commits (asks for a message), pushes to `main`, and optionally uploads `VirtualSpeedEditor-Setup-*.exe` as a GitHub Release (`gh` must be installed and logged in via `gh auth login`).

## Project layout

```
main.py                 Tray host + embedded server
server.py               FastAPI + WebSocket + key injection
tray_app.py             System tray + QR window
keymap.json             Shortcut map
static/                 Web panel (HTML/CSS/JS)
assets/ico.png          App artwork / icon source
installer/*.iss         Inno Setup script
build.bat               One-click Windows build
```

## Customize shortcuts

Edit [`keymap.json`](keymap.json) and restart the app. Help overlay texts live in [`static/cheatsheet.json`](static/cheatsheet.json).

## Credits

- Cheat-sheet ideas adapted from [derwok/SpeedEditorCheatSheet](https://github.com/derwok/SpeedEditorCheatSheet) (CC BY-SA 4.0)
- Layout inspiration from community DIY Speed Editor projects such as [shaise/DiSE](https://github.com/shaise/DiSE)

## License & trademark notice

This project is provided for personal / interoperability use.

**Blackmagic Design**, **DaVinci Resolve**, and **Speed Editor** are trademarks of Blackmagic Design Pty Ltd. This project is unofficial and not affiliated with or endorsed by Blackmagic Design.
