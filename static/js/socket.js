(function (global) {
  let ws = null;
  let reconnectTimer = null;
  const listeners = new Set();

  function statusEl() {
    return document.getElementById("connStatus");
  }

  function setStatus(connected) {
    const el = statusEl();
    if (!el) return;
    el.textContent = connected ? "Connected" : "Disconnected";
    el.classList.toggle("connected", connected);
    el.classList.toggle("disconnected", !connected);
  }

  function emit(msg) {
    listeners.forEach((fn) => {
      try {
        fn(msg);
      } catch (err) {
        console.error(err);
      }
    });
  }

  function connect() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    const proto = location.protocol === "https:" ? "wss:" : "ws:";
    ws = new WebSocket(`${proto}//${location.host}/ws`);

    ws.addEventListener("open", () => setStatus(true));
    ws.addEventListener("message", (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      emit(msg);
    });
    ws.addEventListener("close", () => {
      setStatus(false);
      reconnectTimer = setTimeout(connect, 1200);
    });
    ws.addEventListener("error", () => ws.close());
  }

  function send(payload) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(payload));
    return true;
  }

  function onMessage(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  global.EditorSocket = { connect, send, onMessage };
})(window);
