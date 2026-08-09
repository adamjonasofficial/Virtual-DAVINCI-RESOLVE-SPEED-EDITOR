# Virtual Speed Editor

<p align="center">
  <img src="assets/ico.png" alt="Virtual Speed Editor" width="220" />
</p>

<p align="center">
  <strong>Control DaVinci Resolve from a tablet</strong><br/>
  A virtual Speed Editor panel — jog wheel, multi-touch, and Windows shortcut injection.
</p>

<p align="center">
  <a href="https://github.com/adamjonasofficial/Virtual-DAVINCI-RESOLVE-SPEED-EDITOR/releases/latest"><strong>⬇ Download Setup (Windows)</strong></a>
  &nbsp;·&nbsp;
  <a href="#how-to-install">Install guide</a>
  &nbsp;·&nbsp;
  <a href="#tablet-setup">Tablet</a>
</p>

> **Just want to use it?** You do **not** need to clone this repository or install Python.  
> Download the Windows installer from **[Releases](https://github.com/adamjonasofficial/Virtual-DAVINCI-RESOLVE-SPEED-EDITOR/releases/latest)** and run it.

---

## What it is

**Virtual Speed Editor** runs on your Windows PC and shows a hardware-style Speed Editor panel in the browser (on the PC or a tablet on the same Wi‑Fi). Buttons and the jog wheel send normal keyboard shortcuts so **DaVinci Resolve** can react when it has focus.

This is **not** an official USB Speed Editor and not a HID device. Resolve will not see a hardware Speed Editor — only keystrokes.

### Highlights

- Full Speed Editor-style layout (LEDs, SHTL / JOG / SCRL)
- Touch-friendly: hold a key with one finger, turn the wheel with another
- Lives in the **system tray** (hidden icons)
- **QR code** to open the panel on a tablet
- Optional desktop shortcut and start with Windows

## How to install

### 1. Download the Setup

Go to **[Releases](https://github.com/adamjonasofficial/Virtual-DAVINCI-RESOLVE-SPEED-EDITOR/releases/latest)** and download:

**`VirtualSpeedEditor-Setup-*.exe`**

### 2. Run the installer

1. Open the downloaded Setup file.
2. Optionally enable:
   - **Create a desktop shortcut**
   - **Start when I sign in to Windows**
3. Finish the wizard.

### 3. First launch

1. Open **Virtual Speed Editor** (desktop shortcut or Start menu).
2. Find the icon in the **system tray** (click **^** near the clock if it is hidden).
3. Right-click the icon → **Show QR for tablet…**
4. On your tablet (same Wi‑Fi), scan the QR code.
5. Open **DaVinci Resolve** on the PC and edit from the tablet panel.

If the tablet cannot connect, allow inbound TCP **8765** in Windows Firewall.

| Requirement | |
|---|---|
| OS | Windows 10 / 11 |
| Editor | DaVinci Resolve (for shortcut control) |
| Network | Same Wi‑Fi / LAN for tablet ↔ PC |

## Tablet setup

1. PC and tablet on the **same network**.
2. Tray → **Show QR for tablet…** (or open `http://<your-pc-ip>:8765` in the tablet browser).
3. Use landscape + fullscreen / **Lock** on the panel for the best layout.
4. Keep **Send to OS** enabled. Use **Focus Resolve** if keys go to the wrong window.

## Tray menu

| Action | Description |
|--------|-------------|
| **Open panel** | Opens the panel on this PC |
| **Show QR for tablet…** | Shows QR + LAN URL for the tablet |
| **Start with Windows** | Toggle autostart at sign-in |
| **Quit** | Stop the app |

---

## For developers (optional)

Only needed if you want to **run or change the source code**. Everyday users should use the Setup from Releases above — there is nothing to “upload to GitHub” to use the app.

```bash
git clone https://github.com/adamjonasofficial/Virtual-DAVINCI-RESOLVE-SPEED-EDITOR.git
cd Virtual-DAVINCI-RESOLVE-SPEED-EDITOR
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
python main.py
```

Console server only (no tray): `python server.py` → http://127.0.0.1:8765

Shortcut map: [`keymap.json`](keymap.json) · Help texts: [`static/cheatsheet.json`](static/cheatsheet.json)

Packaging notes for maintainers: see [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Credits

- Cheat-sheet ideas adapted from [derwok/SpeedEditorCheatSheet](https://github.com/derwok/SpeedEditorCheatSheet) (CC BY-SA 4.0)
- Layout inspiration from community DIY projects such as [shaise/DiSE](https://github.com/shaise/DiSE)

## License & trademarks

MIT — see [`LICENSE`](LICENSE).

**Blackmagic Design**, **DaVinci Resolve**, and **Speed Editor** are trademarks of Blackmagic Design Pty Ltd. This project is unofficial and not affiliated with or endorsed by Blackmagic Design.
