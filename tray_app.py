"""System tray UI: QR connect window, Open panel, Start with Windows."""

from __future__ import annotations

import logging
import sys
import threading
import webbrowser
from pathlib import Path
from typing import Callable

from app_paths import APP_ID, APP_NAME, DEFAULT_PORT, install_root, resource_path

log = logging.getLogger("speed-editor.tray")

RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"


def _icon_path() -> Path:
    for candidate in (
        resource_path("assets", "app.ico"),
        install_root() / "assets" / "app.ico",
        resource_path("assets", "ico.png"),
        install_root() / "assets" / "ico.png",
    ):
        if candidate.is_file():
            return candidate
    return resource_path("assets", "app.ico")


def load_tray_image():
    from PIL import Image

    path = _icon_path()
    if path.is_file():
        return Image.open(path).convert("RGBA")
    # Fallback solid icon
    img = Image.new("RGBA", (64, 64), (40, 40, 48, 255))
    return img


def exe_path_for_autostart() -> str:
    if getattr(sys, "frozen", False):
        return str(Path(sys.executable).resolve())
    # Dev: start via pythonw/python -m style
    py = sys.executable
    main = Path(__file__).resolve().parent / "main.py"
    return f'"{py}" "{main}"'


def is_start_with_windows() -> bool:
    try:
        import winreg

        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as key:
            winreg.QueryValueEx(key, APP_ID)
            return True
    except OSError:
        return False


def set_start_with_windows(enabled: bool) -> None:
    import winreg

    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
        if enabled:
            winreg.SetValueEx(key, APP_ID, 0, winreg.REG_SZ, exe_path_for_autostart())
        else:
            try:
                winreg.DeleteValue(key, APP_ID)
            except FileNotFoundError:
                pass


def lan_url(port: int = DEFAULT_PORT) -> str:
    from server import panel_urls

    urls = panel_urls(port)
    # Prefer first non-localhost
    for u in urls:
        if "127.0.0.1" not in u and "localhost" not in u:
            return u
    return urls[0] if urls else f"http://127.0.0.1:{port}"


def make_qr_image(url: str, box_size: int = 8):
    import qrcode
    from PIL import Image

    qr = qrcode.QRCode(version=None, box_size=box_size, border=2)
    qr.add_data(url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    if not isinstance(img, Image.Image):
        img = img.get_image()
    return img.convert("RGB")


def show_qr_window(port: int = DEFAULT_PORT) -> None:
    """Show a Tk window with QR + URL (must run on main / UI thread or via after)."""
    import tkinter as tk
    from tkinter import ttk

    from PIL import ImageTk

    url = lan_url(port)
    qr_img = make_qr_image(url, box_size=9)

    root = tk.Tk()
    root.title(f"{APP_NAME} — Connect")
    root.resizable(False, False)
    try:
        root.iconbitmap(str(_icon_path()))
    except Exception:
        pass

    frame = ttk.Frame(root, padding=16)
    frame.grid(row=0, column=0)

    ttk.Label(frame, text="Scan with your tablet", font=("Segoe UI", 12, "bold")).grid(
        row=0, column=0, pady=(0, 8)
    )

    photo = ImageTk.PhotoImage(qr_img)
    lbl = ttk.Label(frame, image=photo)
    lbl.image = photo  # type: ignore[attr-defined]
    lbl.grid(row=1, column=0, pady=4)

    url_var = tk.StringVar(value=url)
    entry = ttk.Entry(frame, textvariable=url_var, width=42, justify="center")
    entry.grid(row=2, column=0, pady=(10, 4), sticky="ew")

    def copy_url() -> None:
        root.clipboard_clear()
        root.clipboard_append(url)
        status.config(text="URL copied")

    def open_browser() -> None:
        webbrowser.open(url)

    btns = ttk.Frame(frame)
    btns.grid(row=3, column=0, pady=8)
    ttk.Button(btns, text="Copy URL", command=copy_url).grid(row=0, column=0, padx=4)
    ttk.Button(btns, text="Open in browser", command=open_browser).grid(row=0, column=1, padx=4)
    ttk.Button(btns, text="Close", command=root.destroy).grid(row=0, column=2, padx=4)

    status = ttk.Label(frame, text="Same Wi‑Fi as this PC", foreground="#666")
    status.grid(row=4, column=0, pady=(4, 0))

    root.attributes("-topmost", True)
    root.after(200, lambda: root.attributes("-topmost", False))
    root.mainloop()


def open_panel(port: int = DEFAULT_PORT) -> None:
    webbrowser.open(f"http://127.0.0.1:{port}")


class TrayApp:
    def __init__(
        self,
        *,
        port: int = DEFAULT_PORT,
        on_quit: Callable[[], None] | None = None,
    ) -> None:
        self.port = port
        self.on_quit = on_quit
        self._icon = None
        self._qr_thread: threading.Thread | None = None

    def _run_qr(self) -> None:
        try:
            show_qr_window(self.port)
        except Exception:
            log.exception("Failed to show QR window")

    def show_qr(self, _icon=None, _item=None) -> None:
        # Tk needs its own thread if pystray owns the main loop
        if self._qr_thread and self._qr_thread.is_alive():
            return
        self._qr_thread = threading.Thread(target=self._run_qr, daemon=True)
        self._qr_thread.start()

    def open_local(self, _icon=None, _item=None) -> None:
        open_panel(self.port)

    def toggle_autostart(self, icon, item) -> None:
        set_start_with_windows(not is_start_with_windows())
        icon.update_menu()

    def quit_app(self, icon, _item=None) -> None:
        icon.stop()
        if self.on_quit:
            self.on_quit()

    def build_menu(self):
        import pystray

        return pystray.Menu(
            pystray.MenuItem("Open panel", self.open_local, default=True),
            pystray.MenuItem("Show QR for tablet…", self.show_qr),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem(
                "Start with Windows",
                self.toggle_autostart,
                checked=lambda _item: is_start_with_windows(),
            ),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Quit", self.quit_app),
        )

    def run(self) -> None:
        import pystray

        image = load_tray_image()
        self._icon = pystray.Icon(APP_ID, image, APP_NAME, self.build_menu())
        log.info("Tray icon started")
        self._icon.run()
