# Contributing

## Dev run

```bash
python -m venv .venv
# Windows:
.\.venv\Scripts\activate
pip install -r requirements.txt
python main.py
```

## Release build

1. Bump version in `installer/VirtualSpeedEditor.iss` (`#define MyAppVersion`) and `scripts/make_portable_installer.py` if needed.
2. `pip install -r requirements.txt -r requirements-build.txt`
3. `python scripts/make_icon.py`
4. `python -m PyInstaller --noconfirm VirtualSpeedEditor.spec`
5. Compile `installer/VirtualSpeedEditor.iss` with Inno Setup (ISCC), or run `python scripts/make_portable_installer.py`
6. Upload `dist/VirtualSpeedEditor-Setup-*.exe` to a GitHub Release

## Notes

- Prefer editing `keymap.json` / `static/` rather than hard-coding shortcuts in Python.
- Tray + QR UI live in `tray_app.py`; HTTP API in `server.py`.
- Local `*.bat` helper scripts are intentionally not tracked in git.
