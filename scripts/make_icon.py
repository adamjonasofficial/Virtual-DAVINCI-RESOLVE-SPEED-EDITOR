"""Convert assets/ico.png into a multi-resolution Windows .ico."""

from __future__ import annotations

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "ico.png"
DST = ROOT / "assets" / "app.ico"
SIZES = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]


def main() -> None:
    if not SRC.is_file():
        raise SystemExit(f"Missing {SRC}")
    img = Image.open(SRC).convert("RGBA")
    DST.parent.mkdir(parents=True, exist_ok=True)
    # Pillow writes multiple sizes when `sizes=` is provided
    img.save(DST, format="ICO", sizes=SIZES)
    print(f"Wrote {DST} ({DST.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
