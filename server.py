"""Virtual DaVinci Resolve Speed Editor — local FastAPI server."""

from __future__ import annotations

import json
import logging
import socket
import sys
import time
from pathlib import Path
from typing import Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app_paths import DEFAULT_HOST, DEFAULT_PORT, app_root, resource_path

try:
    from pynput.keyboard import Controller, Key
except ImportError:  # pragma: no cover
    Controller = None  # type: ignore
    Key = None  # type: ignore

ROOT = app_root()
STATIC = resource_path("static")
KEYMAP_PATH = resource_path("keymap.json")

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("speed-editor")

app = FastAPI(title="Virtual Speed Editor")
app.mount("/static", StaticFiles(directory=str(STATIC)), name="static")

# Shared state
send_to_os = True
auto_focus_resolve = False
keymap: dict[str, Any] = {}
clients: set[WebSocket] = set()
keyboard = Controller() if Controller else None
_last_focus_at = 0.0
FOCUS_THROTTLE_S = 0.8

CAM_KEYS = {f"cam_{i}" for i in range(1, 10)}

led_state: dict[str, Any] = {
    "leds": {
        "snap": False,
        "source": False,
        "timeline": True,
        "shtl": False,
        "jog": True,
        "scrl": False,
        "live_owr": False,
        "video_only": False,
        "audio_only": False,
    },
    "jogMode": "jog",
    "activeCam": None,
    "held": [],
}

SPECIAL_KEYS = {
    "escape": "esc",
    "esc": "esc",
    "space": "space",
    "enter": "enter",
    "return": "enter",
    "tab": "tab",
    "backspace": "backspace",
    "delete": "delete",
    "insert": "insert",
    "home": "home",
    "end": "end",
    "pageup": "page_up",
    "pagedown": "page_down",
    "up": "up",
    "down": "down",
    "left": "left",
    "right": "right",
    "ctrl": "ctrl",
    "control": "ctrl",
    "alt": "alt",
    "shift": "shift",
    "cmd": "cmd",
    "win": "cmd",
    "meta": "cmd",
    "comma": ",",
    "period": ".",
    "minus": "-",
    "equals": "=",
    "plus": "+",
}

for i in range(1, 13):
    SPECIAL_KEYS[f"f{i}"] = f"f{i}"


def load_keymap() -> dict[str, Any]:
    with KEYMAP_PATH.open(encoding="utf-8") as f:
        return json.load(f)


def resolve_key(token: str):
    """Map a keymap token to a pynput key."""
    t = token.strip().lower()
    if t in SPECIAL_KEYS:
        name = SPECIAL_KEYS[t]
        if name in (",", ".", "-", "=", "+"):
            return name
        return getattr(Key, name)
    if len(t) == 1:
        return t
    raise ValueError(f"Unknown key token: {token}")


def focus_resolve_window() -> dict[str, Any]:
    """Bring DaVinci Resolve to the foreground (Windows)."""
    if sys.platform != "win32":
        return {"ok": False, "reason": "unsupported_os"}

    import ctypes
    from ctypes import wintypes

    user32 = ctypes.windll.user32
    found: list[int] = []

    EnumWindowsProc = ctypes.WINFUNCTYPE(ctypes.c_bool, wintypes.HWND, wintypes.LPARAM)

    def _enum(hwnd: int, _lparam: int) -> bool:
        if not user32.IsWindowVisible(hwnd):
            return True
        length = user32.GetWindowTextLengthW(hwnd)
        if length <= 0:
            return True
        buf = ctypes.create_unicode_buffer(length + 1)
        user32.GetWindowTextW(hwnd, buf, length + 1)
        title = buf.value
        if "DaVinci Resolve" in title and "Speed Editor" not in title:
            found.append(hwnd)
        return True

    user32.EnumWindows(EnumWindowsProc(_enum), 0)
    if not found:
        return {"ok": False, "reason": "not_found"}

    hwnd = found[0]
    SW_RESTORE = 9
    user32.ShowWindow(hwnd, SW_RESTORE)
    # Allow SetForegroundWindow from background process
    try:
        user32.AllowSetForegroundWindow(-1)
    except Exception:
        pass
    ok = bool(user32.SetForegroundWindow(hwnd))
    if not ok:
        # Fallback: attach thread input
        try:
            foreground = user32.GetForegroundWindow()
            current_thread = ctypes.windll.kernel32.GetCurrentThreadId()
            fg_thread = user32.GetWindowThreadProcessId(foreground, None)
            target_thread = user32.GetWindowThreadProcessId(hwnd, None)
            user32.AttachThreadInput(current_thread, fg_thread, True)
            user32.AttachThreadInput(current_thread, target_thread, True)
            user32.BringWindowToTop(hwnd)
            user32.SetForegroundWindow(hwnd)
            user32.AttachThreadInput(current_thread, fg_thread, False)
            user32.AttachThreadInput(current_thread, target_thread, False)
            ok = True
        except Exception as exc:
            return {"ok": False, "reason": str(exc)}

    return {"ok": True, "focused": ok}


def maybe_focus_before_inject() -> dict[str, Any] | None:
    global _last_focus_at
    if not send_to_os:
        return None
    now = time.monotonic()
    if now - _last_focus_at < FOCUS_THROTTLE_S:
        return {"ok": True, "throttled": True}
    _last_focus_at = now
    return focus_resolve_window()


def inject_shortcut(combo: str | None, *, do_focus: bool | None = None) -> dict[str, Any]:
    """Press a shortcut like 'ctrl+shift+t' or 'f9'."""
    if not combo:
        return {"ok": False, "reason": "unmapped"}
    if not send_to_os:
        return {"ok": True, "injected": False, "reason": "send_to_os_off"}
    if keyboard is None:
        return {"ok": False, "reason": "pynput_unavailable"}

    should_focus = auto_focus_resolve if do_focus is None else do_focus
    focus_info = maybe_focus_before_inject() if should_focus else None

    parts = [p for p in combo.lower().split("+") if p]
    if not parts:
        return {"ok": False, "reason": "empty"}

    try:
        keys = [resolve_key(p) for p in parts]
    except ValueError as exc:
        log.warning("%s", exc)
        return {"ok": False, "reason": str(exc)}

    modifiers = keys[:-1]
    main = keys[-1]
    try:
        for mod in modifiers:
            keyboard.press(mod)
        keyboard.press(main)
        keyboard.release(main)
        for mod in reversed(modifiers):
            keyboard.release(mod)
        result = {"ok": True, "injected": True, "shortcut": combo}
        if focus_info is not None:
            result["focus"] = focus_info
        return result
    except Exception as exc:  # pragma: no cover
        log.exception("Key inject failed")
        return {"ok": False, "reason": str(exc)}


async def broadcast(payload: dict[str, Any]) -> None:
    dead: list[WebSocket] = []
    data = json.dumps(payload)
    for ws in clients:
        try:
            await ws.send_text(data)
        except Exception:
            dead.append(ws)
    for ws in dead:
        clients.discard(ws)


def led_payload() -> dict[str, Any]:
    return {"type": "led_state", **led_state}


def apply_led_from_key(key_id: str, action: str) -> bool:
    """Update canonical LED state. Returns True if state changed."""
    if action not in ("press", "double", "hold_start", "hold_end"):
        return False

    changed = False
    leds = led_state["leds"]

    if action == "hold_start":
        held = list(led_state.get("held") or [])
        if key_id not in held:
            held.append(key_id)
            led_state["held"] = held
            changed = True
        return changed

    if action == "hold_end":
        held = [k for k in (led_state.get("held") or []) if k != key_id]
        if held != led_state.get("held"):
            led_state["held"] = held
            changed = True
        return changed

    if key_id in ("shtl", "jog", "scrl"):
        led_state["jogMode"] = key_id
        leds["shtl"] = key_id == "shtl"
        leds["jog"] = key_id == "jog"
        leds["scrl"] = key_id == "scrl"
        return True

    if key_id == "source":
        leds["source"] = True
        leds["timeline"] = False
        return True

    if key_id == "timeline":
        leds["timeline"] = True
        leds["source"] = False
        return True

    if key_id == "snap":
        leds["snap"] = not leds["snap"]
        return True

    if key_id == "live_owr":
        leds["live_owr"] = not leds["live_owr"]
        return True

    if key_id == "video_only":
        leds["video_only"] = not leds["video_only"]
        if leds["video_only"]:
            leds["audio_only"] = False
        return True

    if key_id == "audio_only":
        leds["audio_only"] = not leds["audio_only"]
        if leds["audio_only"]:
            leds["video_only"] = False
        return True

    if key_id in CAM_KEYS:
        led_state["activeCam"] = None if led_state.get("activeCam") == key_id else key_id
        return True

    return changed


async def handle_key_event(msg: dict[str, Any]) -> dict[str, Any]:
    key_id = msg.get("id", "")
    action = msg.get("action", "press")
    keys_cfg = keymap.get("keys", {})
    entry = keys_cfg.get(key_id, {})

    result: dict[str, Any] = {
        "type": "ack",
        "event": "key",
        "id": key_id,
        "action": action,
    }

    if apply_led_from_key(key_id, action):
        await broadcast(led_payload())

    if action in ("hold_start", "hold_end"):
        result["inject"] = {"ok": True, "injected": False, "reason": "hold_only"}
        return result

    shortcut = None
    if action == "double":
        shortcut = entry.get("double") or entry.get("press")
    else:
        shortcut = entry.get("press")

    result["inject"] = inject_shortcut(shortcut)
    result["shortcut"] = shortcut
    return result


def handle_jog_event(msg: dict[str, Any]) -> dict[str, Any]:
    """delta = signed degrees of wheel motion from the client."""
    delta = int(round(float(msg.get("delta") or 0)))
    mode = msg.get("mode") or led_state.get("jogMode") or "jog"
    held = msg.get("held")

    result: dict[str, Any] = {
        "type": "ack",
        "event": "jog",
        "delta": delta,
        "mode": mode,
        "held": held,
    }

    if delta == 0:
        result["inject"] = {"ok": True, "injected": False, "reason": "zero_delta"}
        return result

    direction = "right" if delta > 0 else "left"

    if held and held in keymap.get("hold_jog", {}):
        cfg = keymap["hold_jog"][held]
    else:
        cfg = keymap.get("jog", {}).get(mode, {})

    if not cfg:
        result["inject"] = {"ok": False, "reason": f"unknown_mode:{mode}"}
        return result

    threshold = max(1, int(cfg.get("threshold") or 4))
    max_steps = max(1, int(cfg.get("max_steps") or 3))
    steps = abs(delta) // threshold
    if steps == 0:
        result["inject"] = {"ok": True, "injected": False, "reason": "below_threshold"}
        return result

    steps = min(steps, max_steps)
    combo = cfg.get(direction)
    injects = []
    for _ in range(steps):
        injects.append(inject_shortcut(combo))

    result["inject"] = injects[-1] if injects else {"ok": True, "injected": False}
    result["steps"] = steps
    result["shortcut"] = combo
    return result


@app.on_event("startup")
def on_startup() -> None:
    global keymap
    keymap = load_keymap()
    log.info("Keymap loaded from %s (%d keys)", KEYMAP_PATH, len(keymap.get("keys", {})))
    if keyboard is None:
        log.warning("pynput not available — OS injection disabled")


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(STATIC / "index.html")


@app.get("/api/keymap")
async def get_keymap() -> dict[str, Any]:
    return keymap


@app.get("/api/status")
async def get_status() -> dict[str, Any]:
    return {
        "send_to_os": send_to_os,
        "auto_focus_resolve": auto_focus_resolve,
        "pynput": keyboard is not None,
        "clients": len(clients),
        "led_state": led_state,
    }


@app.post("/api/focus-resolve")
async def api_focus_resolve() -> JSONResponse:
    global _last_focus_at
    _last_focus_at = time.monotonic()
    result = focus_resolve_window()
    return JSONResponse(result)


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket) -> None:
    global send_to_os, auto_focus_resolve, keymap, _last_focus_at

    await ws.accept()
    clients.add(ws)
    await ws.send_text(
        json.dumps(
            {
                "type": "hello",
                "send_to_os": send_to_os,
                "auto_focus_resolve": auto_focus_resolve,
                "pynput": keyboard is not None,
                "keymap": keymap,
                "led_state": led_state,
            }
        )
    )
    try:
        while True:
            raw = await ws.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                await ws.send_text(json.dumps({"type": "error", "reason": "invalid_json"}))
                continue

            mtype = msg.get("type")
            reply: dict[str, Any]

            if mtype == "set_send_to_os":
                send_to_os = bool(msg.get("enabled"))
                reply = {
                    "type": "status",
                    "send_to_os": send_to_os,
                    "auto_focus_resolve": auto_focus_resolve,
                }
                await broadcast(reply)
                continue

            if mtype == "set_auto_focus":
                auto_focus_resolve = bool(msg.get("enabled"))
                reply = {
                    "type": "status",
                    "send_to_os": send_to_os,
                    "auto_focus_resolve": auto_focus_resolve,
                }
                await broadcast(reply)
                continue

            if mtype == "focus_resolve":
                _last_focus_at = time.monotonic()
                reply = {"type": "focus_result", **focus_resolve_window()}
                await ws.send_text(json.dumps(reply))
                continue

            if mtype == "key":
                reply = await handle_key_event(msg)
            elif mtype == "jog":
                reply = handle_jog_event(msg)
            elif mtype == "ping":
                reply = {"type": "pong"}
            elif mtype == "reload_keymap":
                keymap = load_keymap()
                reply = {"type": "keymap", "keymap": keymap}
            else:
                reply = {"type": "error", "reason": f"unknown_type:{mtype}"}

            await ws.send_text(json.dumps(reply))
    except WebSocketDisconnect:
        pass
    finally:
        clients.discard(ws)


def local_ips() -> list[str]:
    ips: list[str] = []
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and ip not in ips:
                ips.append(ip)
    except OSError:
        pass
    if not ips:
        try:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.connect(("8.8.8.8", 80))
            ips.append(s.getsockname()[0])
            s.close()
        except OSError:
            pass
    return ips


def panel_urls(port: int = DEFAULT_PORT) -> list[str]:
    urls = [f"http://127.0.0.1:{port}"]
    for ip in local_ips():
        urls.append(f"http://{ip}:{port}")
    return urls


def run_server(host: str = DEFAULT_HOST, port: int = DEFAULT_PORT) -> None:
    import uvicorn

    log.info("Listening on http://127.0.0.1:%s", port)
    for ip in local_ips():
        log.info("LAN:       http://%s:%s", ip, port)
    # Pass app object (works when frozen; string import may fail in PyInstaller)
    uvicorn.run(app, host=host, port=port, reload=False, log_level="info")


if __name__ == "__main__":
    run_server()
