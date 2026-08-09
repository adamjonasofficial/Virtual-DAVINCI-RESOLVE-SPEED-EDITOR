# Contributing

## Dev run

```bat
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
python main.py
```

## Release build

1. Bump version in `installer\VirtualSpeedEditor.iss` (`#define MyAppVersion`) and `scripts\make_portable_installer.py` if needed.
2. Run `build.bat`.
3. Upload `dist\VirtualSpeedEditor-Setup-1.0.0.exe` to a GitHub Release (and optionally the portable ZIP).

## Notes

- Prefer editing `keymap.json` / `static/` rather than hard-coding shortcuts in Python.
- Tray + QR UI live in `tray_app.py`; HTTP API in `server.py`.
