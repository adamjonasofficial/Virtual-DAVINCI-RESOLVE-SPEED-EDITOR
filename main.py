"""Virtual Speed Editor — tray host + embedded HTTP server."""

from __future__ import annotations

import logging
import sys
import threading
import time

from app_paths import APP_NAME, DEFAULT_HOST, DEFAULT_PORT

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("speed-editor.main")


def main() -> int:
    # Avoid console flash when frozen as windowed app; still log if console attached
    port = DEFAULT_PORT
    host = DEFAULT_HOST

    stop = threading.Event()

    def run_http() -> None:
        from server import run_server

        try:
            run_server(host=host, port=port)
        except Exception:
            log.exception("Server crashed")
            stop.set()

    server_thread = threading.Thread(target=run_http, name="http-server", daemon=True)
    server_thread.start()

    # Give uvicorn a moment to bind
    time.sleep(0.6)

    from tray_app import TrayApp

    def on_quit() -> None:
        stop.set()
        # Daemon server thread dies with process
        log.info("Exiting %s", APP_NAME)

    tray = TrayApp(port=port, on_quit=on_quit)
    try:
        tray.run()
    except KeyboardInterrupt:
        on_quit()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
