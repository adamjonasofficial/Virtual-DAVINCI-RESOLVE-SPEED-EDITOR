"""Resolve project paths for source runs and frozen (PyInstaller) builds."""

from __future__ import annotations

import sys
from pathlib import Path


def app_root() -> Path:
    if getattr(sys, "frozen", False):
        # PyInstaller onedir / onefile extracted bundle
        meipass = getattr(sys, "_MEIPASS", None)
        if meipass:
            return Path(meipass)
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent


def install_root() -> Path:
    """Folder that contains the .exe (writable sibling for user files)."""
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent


def resource_path(*parts: str) -> Path:
    return app_root().joinpath(*parts)


APP_NAME = "Virtual Speed Editor"
APP_ID = "VirtualSpeedEditor"
DEFAULT_HOST = "0.0.0.0"
DEFAULT_PORT = 8765
