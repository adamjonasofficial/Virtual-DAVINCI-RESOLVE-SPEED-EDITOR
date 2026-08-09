(function () {
  const HOLD_MS = 220;
  const DOUBLE_MS = 260;
  const JOG_EMIT_MS = 16;
  const PANEL_ASPECT = 2.18;
  const HOLD_JOG_PRIORITY = [
    "trim_in", "trim_out", "roll", "slip_src", "slip_dest", "trans_dur",
    "audio_level", "close_up", "trans", "split", "snap",
  ];
  // Visual feel on the dial. Server keymap threshold controls Resolve step size.
  const FEELS = {
    precise: {
      jog: { mult: 1.0, deadzone: 0.2, inertia: 0.02 },
      scrl: { mult: 1.2, deadzone: 0.15, inertia: 0.1 },
      shtl: { mult: 1.35, deadzone: 0.35, inertia: 0.82 },
    },
    normal: {
      jog: { mult: 1.45, deadzone: 0.1, inertia: 0.04 },
      scrl: { mult: 1.8, deadzone: 0.08, inertia: 0.16 },
      shtl: { mult: 2.0, deadzone: 0.25, inertia: 0.88 },
    },
    fast: {
      jog: { mult: 2.0, deadzone: 0.06, inertia: 0.06 },
      scrl: { mult: 2.5, deadzone: 0.05, inertia: 0.28 },
      shtl: { mult: 2.7, deadzone: 0.2, inertia: 0.92 },
    },
  };

  const state = {
    jogMode: "jog",
    leds: {
      snap: false,
      source: false,
      timeline: true,
      shtl: false,
      jog: true,
      scrl: false,
      live_owr: false,
      video_only: false,
      audio_only: false,
    },
    activeCam: null,
    heldKeys: new Set(),
    wheelAngle: 40,
    jogAccum: 0,
    lastJogEmit: 0,
    sendToOs: true,
    autoFocusResolve: localStorage.getItem("speedEditor.autoFocus") === "1",
    jogFeel: localStorage.getItem("speedEditor.jogFeel") || "normal",
    wheelPointers: new Map(),
    velocity: 0,
    inertiaRaf: 0,
  };

  const camKeys = [
    "cam_1", "cam_2", "cam_3", "cam_4", "cam_5",
    "cam_6", "cam_7", "cam_8", "cam_9",
  ];

  function feelCfg() {
    return FEELS[state.jogFeel] || FEELS.normal;
  }

  function modeFeel() {
    return feelCfg()[state.jogMode] || feelCfg().jog;
  }

  function isTouchUi() {
    return document.documentElement.classList.contains("touch-mode");
  }

  function primaryHeld() {
    for (const id of HOLD_JOG_PRIORITY) {
      if (state.heldKeys.has(id)) return id;
    }
    for (const id of state.heldKeys) return id;
    return null;
  }

  function enableTouchMode() {
    document.documentElement.classList.add("touch-mode");
  }

  function ledKeyFor(id) {
    return document.querySelector(`[data-led="${id}"]`);
  }

  function applyLeds() {
    Object.entries(state.leds).forEach(([id, on]) => {
      const el = ledKeyFor(id);
      if (el) el.classList.toggle("led-on", !!on);
    });
    camKeys.forEach((id) => {
      const el = ledKeyFor(id);
      if (el) el.classList.toggle("led-on", state.activeCam === id);
    });
    document.querySelectorAll(".key[data-key]").forEach((btn) => {
      btn.classList.toggle("is-held", state.heldKeys.has(btn.dataset.key));
    });
  }

  function applyLedState(payload) {
    if (!payload) return;
    if (payload.leds) state.leds = { ...state.leds, ...payload.leds };
    if (payload.jogMode) state.jogMode = payload.jogMode;
    if ("activeCam" in payload) state.activeCam = payload.activeCam;
    if (Array.isArray(payload.held)) {
      state.heldKeys = new Set(payload.held);
    }
    applyLeds();
  }

  function sendKey(id, action) {
    EditorSocket.send({ type: "key", id, action });
  }

  function sendJog(delta) {
    if (!delta) return;
    EditorSocket.send({
      type: "jog",
      delta,
      mode: state.jogMode,
      held: primaryHeld(),
    });
  }

  function bindKeys() {
    const keys = document.querySelectorAll(".key[data-key]");
    keys.forEach((btn) => {
      const id = btn.dataset.key;
      let holdTimer = null;
      let lastPressAt = 0;
      let downPointer = null;
      let holdSent = false;

      const clearHold = () => {
        if (holdTimer) {
          clearTimeout(holdTimer);
          holdTimer = null;
        }
      };

      const onDown = (ev) => {
        if (ev.pointerType === "mouse" && ev.button !== 0) return;
        if (ev.pointerType === "touch") enableTouchMode();
        ev.preventDefault();
        if (downPointer != null) return;
        downPointer = ev.pointerId;
        holdSent = false;
        btn.classList.add("is-pressed");

        // Mouse: capture ok. Touch: no capture — allows second finger on wheel.
        if (ev.pointerType !== "touch") {
          try {
            btn.setPointerCapture(ev.pointerId);
          } catch (_) {
            /* ignore */
          }
        }

        if (window.ClickSound) ClickSound.playClick();

        const now = performance.now();
        const isDouble = now - lastPressAt < DOUBLE_MS;
        lastPressAt = now;
        sendKey(id, isDouble ? "double" : "press");

        holdTimer = setTimeout(() => {
          holdSent = true;
          state.heldKeys.add(id);
          btn.classList.add("is-held");
          sendKey(id, "hold_start");
        }, HOLD_MS);
      };

      const finish = (ev) => {
        if (downPointer == null) return;
        if (ev && ev.pointerId != null && ev.pointerId !== downPointer) return;
        downPointer = null;
        btn.classList.remove("is-pressed");
        clearHold();
        if (ev && ev.pointerType !== "touch") {
          try {
            btn.releasePointerCapture(ev.pointerId);
          } catch (_) {
            /* ignore */
          }
        }
        if (holdSent) {
          state.heldKeys.delete(id);
          btn.classList.remove("is-held");
          sendKey(id, "hold_end");
          holdSent = false;
        }
      };

      btn.addEventListener("pointerdown", onDown);
      btn.addEventListener("pointerup", finish);
      btn.addEventListener("pointercancel", finish);
    });
  }

  function bindWheel() {
    const wheel = document.getElementById("jogWheel");
    const face = document.getElementById("wheelFace");
    if (!wheel || !face) {
      console.error("jog wheel elements missing");
      return;
    }

    let soundCarry = 0;

    const setAngle = (deg) => {
      state.wheelAngle = deg;
      face.style.setProperty("--wheel-angle", `${deg}deg`);
      wheel.setAttribute("aria-valuenow", String(Math.round(deg) % 360));
    };
    setAngle(state.wheelAngle);

    const angleFromPoint = (clientX, clientY) => {
      const rect = wheel.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
    };

    const emitAccum = (force) => {
      const now = performance.now();
      if (!force && now - state.lastJogEmit < JOG_EMIT_MS) return;
      const send = Math.round(state.jogAccum);
      if (!send) {
        if (force) state.jogAccum = 0;
        return;
      }
      state.jogAccum -= send;
      state.lastJogEmit = now;
      sendJog(send);
    };

    const applyDelta = (raw, fromInertia) => {
      if (!raw) return;
      const mf = modeFeel();
      const touchBoost = isTouchUi() ? 1.35 : 1;
      const d = raw * mf.mult * touchBoost;
      setAngle(state.wheelAngle + d);
      state.jogAccum += d;
      if (!fromInertia) {
        state.velocity = d;
        soundCarry += Math.abs(d);
        if (soundCarry >= 14) {
          soundCarry = 0;
          try {
            if (window.ClickSound) ClickSound.playJogTick();
          } catch (_) {
            /* ignore */
          }
        }
      }
      emitAccum(false);
    };

    const stopInertia = () => {
      if (state.inertiaRaf) {
        cancelAnimationFrame(state.inertiaRaf);
        state.inertiaRaf = 0;
      }
    };

    const startInertia = () => {
      stopInertia();
      const mf = modeFeel();
      if (mf.inertia < 0.05 || Math.abs(state.velocity) < 0.55) {
        state.velocity = 0;
        emitAccum(true);
        return;
      }
      const decay = 0.9 - (1 - mf.inertia) * 0.06;
      const step = () => {
        state.velocity *= decay;
        if (Math.abs(state.velocity) < 0.2) {
          state.velocity = 0;
          emitAccum(true);
          state.inertiaRaf = 0;
          return;
        }
        const div = mf.mult * (isTouchUi() ? 1.35 : 1) || 1;
        applyDelta(state.velocity / div, true);
        state.inertiaRaf = requestAnimationFrame(step);
      };
      state.inertiaRaf = requestAnimationFrame(step);
    };

    const onPointerDown = (ev) => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      if (ev.pointerType === "touch" || ev.pointerType === "pen") enableTouchMode();
      ev.preventDefault();
      stopInertia();
      state.velocity = 0;
      wheel.classList.add("is-dragging");
      state.wheelPointers.set(ev.pointerId, {
        angle: angleFromPoint(ev.clientX, ev.clientY),
        x: ev.clientX,
        y: ev.clientY,
      });
      try {
        wheel.setPointerCapture(ev.pointerId);
      } catch (_) {
        /* ignore */
      }
    };

    const onPointerMove = (ev) => {
      const ptr = state.wheelPointers.get(ev.pointerId);
      if (!ptr) return;
      ev.preventDefault();

      const a = angleFromPoint(ev.clientX, ev.clientY);
      let ang = a - ptr.angle;
      if (ang > 180) ang -= 360;
      if (ang < -180) ang += 360;
      ptr.angle = a;

      const dx = ev.clientX - ptr.x;
      const dy = ev.clientY - ptr.y;
      ptr.x = ev.clientX;
      ptr.y = ev.clientY;
      const linearGain = isTouchUi() ? 0.55 : 0.35;
      const linear = (dx - dy) * linearGain;

      let d = ang;
      if (Math.abs(ang) < 0.15 && Math.abs(linear) > 0.12) d = linear;
      else if (Math.abs(linear) > 0.01) d = ang * 0.72 + linear * 0.28;

      const mf = modeFeel();
      if (Math.abs(d) < mf.deadzone * 0.1) return;
      applyDelta(d, false);
    };

    const onPointerUp = (ev) => {
      if (!state.wheelPointers.has(ev.pointerId)) return;
      state.wheelPointers.delete(ev.pointerId);
      try {
        if (wheel.hasPointerCapture && wheel.hasPointerCapture(ev.pointerId)) {
          wheel.releasePointerCapture(ev.pointerId);
        }
      } catch (_) {
        /* ignore */
      }
      if (state.wheelPointers.size === 0) {
        wheel.classList.remove("is-dragging");
        emitAccum(true);
        startInertia();
      }
    };

    wheel.addEventListener("pointerdown", onPointerDown);
    wheel.addEventListener("pointermove", onPointerMove);
    wheel.addEventListener("pointerup", onPointerUp);
    wheel.addEventListener("pointercancel", onPointerUp);
    wheel.addEventListener("lostpointercapture", onPointerUp);

    // Fallback only when Pointer Events are unavailable (avoids double-firing on tablets).
    if (!window.PointerEvent) {
      let touchId = null;
      wheel.addEventListener(
        "touchstart",
        (ev) => {
          if (state.wheelPointers.size) return;
          if (!ev.changedTouches.length) return;
          enableTouchMode();
          const t = ev.changedTouches[0];
          touchId = t.identifier;
          stopInertia();
          state.velocity = 0;
          wheel.classList.add("is-dragging");
          state.wheelPointers.set(`touch-${touchId}`, {
            angle: angleFromPoint(t.clientX, t.clientY),
            x: t.clientX,
            y: t.clientY,
          });
          ev.preventDefault();
        },
        { passive: false }
      );

      wheel.addEventListener(
        "touchmove",
        (ev) => {
          if (touchId == null) return;
          let t = null;
          for (let i = 0; i < ev.changedTouches.length; i++) {
            if (ev.changedTouches[i].identifier === touchId) {
              t = ev.changedTouches[i];
              break;
            }
          }
          if (!t) return;
          const ptr = state.wheelPointers.get(`touch-${touchId}`);
          if (!ptr) return;
          ev.preventDefault();

          const a = angleFromPoint(t.clientX, t.clientY);
          let ang = a - ptr.angle;
          if (ang > 180) ang -= 360;
          if (ang < -180) ang += 360;
          ptr.angle = a;
          const dx = t.clientX - ptr.x;
          const dy = t.clientY - ptr.y;
          ptr.x = t.clientX;
          ptr.y = t.clientY;
          const linear = (dx - dy) * 0.55;
          let d =
            Math.abs(ang) < 0.15 && Math.abs(linear) > 0.12
              ? linear
              : ang * 0.72 + linear * 0.28;
          if (Math.abs(d) < 0.01) return;
          applyDelta(d, false);
        },
        { passive: false }
      );

      const endTouch = (ev) => {
        if (touchId == null) return;
        let ended = false;
        for (let i = 0; i < ev.changedTouches.length; i++) {
          if (ev.changedTouches[i].identifier === touchId) ended = true;
        }
        if (!ended) return;
        state.wheelPointers.delete(`touch-${touchId}`);
        touchId = null;
        if (state.wheelPointers.size === 0) {
          wheel.classList.remove("is-dragging");
          emitAccum(true);
          startInertia();
        }
      };
      wheel.addEventListener("touchend", endTouch, { passive: false });
      wheel.addEventListener("touchcancel", endTouch, { passive: false });
    }
    const onWheel = (ev) => {
      ev.preventDefault();
      stopInertia();
      const mf = modeFeel();
      let dy = ev.deltaY;
      let dx = ev.deltaX;
      if (ev.deltaMode === 1) {
        dy *= 16;
        dx *= 16;
      }
      const raw = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      applyDelta((raw > 0 ? 1 : -1) * (6 * mf.mult), false);
      emitAccum(true);
    };

    wheel.addEventListener("wheel", onWheel, { passive: false });
    const stage = document.getElementById("stage");
    if (stage) stage.addEventListener("wheel", onWheel, { passive: false });
  }

  function fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement;
  }

  async function enterFullscreen() {
    const app = document.getElementById("app");
    if (!app || fullscreenElement()) return;
    try {
      if (app.requestFullscreen) await app.requestFullscreen();
      else if (app.webkitRequestFullscreen) app.webkitRequestFullscreen();
    } catch (err) {
      console.warn("Fullscreen failed", err);
    }
  }

  async function exitFullscreen() {
    try {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch (_) {
      /* ignore */
    }
  }

  async function toggleFullscreen() {
    if (fullscreenElement()) await exitFullscreen();
    else await enterFullscreen();
  }

  async function lockLayout() {
    await enterFullscreen();
    document.documentElement.classList.add("layout-locked");
    try {
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock("landscape");
      }
    } catch (_) {
      /* iOS / unsupported */
    }
    updateOrientationBanner();
    updateFullscreenBtn();
    fitPanelScale();
  }

  function updateFullscreenBtn() {
    const btn = document.getElementById("fullscreenBtn");
    if (btn) btn.textContent = fullscreenElement() ? "Exit fullscreen" : "Fullscreen";
    const lockBtn = document.getElementById("lockLayoutBtn");
    if (lockBtn) {
      lockBtn.textContent = document.documentElement.classList.contains("layout-locked")
        ? "Unlock layout"
        : "Lock layout";
    }
  }

  function updateOrientationBanner() {
    const banner = document.getElementById("orientBanner");
    if (!banner) return;
    const portrait = window.matchMedia("(orientation: portrait)").matches;
    banner.hidden = !portrait;
  }

  function sizeWheelCircle() {
    const area = document.querySelector(".wheel-area");
    const wheel = document.getElementById("jogWheel");
    if (!area || !wheel) return;
    const r = area.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return;
    const s = Math.floor(Math.min(r.width, r.height) * 0.9);
    wheel.style.width = `${s}px`;
    wheel.style.height = `${s}px`;
    wheel.style.maxWidth = "none";
    wheel.style.maxHeight = "none";
  }

  function fitPanelScale() {
    const stage = document.getElementById("stage");
    const panel = document.getElementById("panel");
    if (!stage || !panel) return;

    const sw = stage.clientWidth;
    const sh = stage.clientHeight;
    if (sw <= 0 || sh <= 0) return;

    const locked =
      document.documentElement.classList.contains("layout-locked") ||
      !!fullscreenElement();

    if (locked) {
      // Fill screen, but keep wheel circular via sizeWheelCircle()
      panel.style.width = "100%";
      panel.style.height = "100%";
    } else {
      // Windowed: keep hardware aspect so nothing stretches (fixes oval wheel)
      const margin = Math.min(12, Math.round(Math.min(sw, sh) * 0.015));
      const aw = sw - margin * 2;
      const ah = sh - margin * 2;
      let w = aw;
      let h = w / PANEL_ASPECT;
      if (h > ah) {
        h = ah;
        w = h * PANEL_ASPECT;
      }
      panel.style.width = `${Math.floor(w)}px`;
      panel.style.height = `${Math.floor(h)}px`;
    }

    panel.style.maxWidth = "none";
    panel.style.maxHeight = "none";
    // After layout, force perfect circle
    requestAnimationFrame(sizeWheelCircle);
  }

  function setFocusStatus(text, ok) {
    const el = document.getElementById("focusStatus");
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("ok", !!ok);
    el.classList.toggle("bad", ok === false);
  }

  function bindToolbar() {
    const toolbar = document.getElementById("toolbar");
    const toolbarToggle = document.getElementById("toolbarToggle");
    const toggle = document.getElementById("sendToOs");
    const autoFocusToggle = document.getElementById("autoFocusResolve");
    const soundToggle = document.getElementById("soundToggle");
    const fsBtn = document.getElementById("fullscreenBtn");
    const lockBtn = document.getElementById("lockLayoutBtn");
    const focusBtn = document.getElementById("focusResolveBtn");
    const feelSelect = document.getElementById("jogFeel");

    if (toolbarToggle && toolbar) {
      toolbarToggle.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const open = toolbar.classList.toggle("is-open");
        toolbarToggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
      document.addEventListener("pointerdown", (ev) => {
        if (!toolbar.classList.contains("is-open")) return;
        if (toolbar.contains(ev.target)) return;
        toolbar.classList.remove("is-open");
        toolbarToggle.setAttribute("aria-expanded", "false");
      });
    }

    if (toggle) {
      toggle.checked = state.sendToOs;
      toggle.addEventListener("change", () => {
        state.sendToOs = toggle.checked;
        EditorSocket.send({ type: "set_send_to_os", enabled: state.sendToOs });
      });
    }

    if (autoFocusToggle) {
      autoFocusToggle.checked = state.autoFocusResolve;
      autoFocusToggle.addEventListener("change", () => {
        state.autoFocusResolve = autoFocusToggle.checked;
        localStorage.setItem(
          "speedEditor.autoFocus",
          state.autoFocusResolve ? "1" : "0"
        );
        EditorSocket.send({
          type: "set_auto_focus",
          enabled: state.autoFocusResolve,
        });
      });
    }

    if (soundToggle && window.ClickSound) {
      soundToggle.checked = ClickSound.isEnabled();
      soundToggle.addEventListener("change", () => {
        ClickSound.setEnabled(soundToggle.checked);
        if (soundToggle.checked) ClickSound.ensureCtx();
      });
      soundToggle.addEventListener("pointerdown", () => {
        if (window.ClickSound) ClickSound.ensureCtx();
      });
    }

    if (feelSelect) {
      feelSelect.value = state.jogFeel;
      feelSelect.addEventListener("change", () => {
        state.jogFeel = feelSelect.value;
        localStorage.setItem("speedEditor.jogFeel", state.jogFeel);
      });
    }

    if (fsBtn) fsBtn.addEventListener("click", toggleFullscreen);
    if (lockBtn) {
      lockBtn.addEventListener("click", async () => {
        if (document.documentElement.classList.contains("layout-locked") && fullscreenElement()) {
          document.documentElement.classList.remove("layout-locked");
          await exitFullscreen();
        } else {
          await lockLayout();
        }
        updateFullscreenBtn();
      });
    }

    if (focusBtn) {
      focusBtn.addEventListener("click", () => {
        EditorSocket.send({ type: "focus_resolve" });
        setFocusStatus("Focusing…", null);
      });
    }

    document.addEventListener("fullscreenchange", () => {
      if (!fullscreenElement()) document.documentElement.classList.remove("layout-locked");
      updateFullscreenBtn();
      fitPanelScale();
    });
    document.addEventListener("webkitfullscreenchange", () => {
      if (!fullscreenElement()) document.documentElement.classList.remove("layout-locked");
      updateFullscreenBtn();
      fitPanelScale();
    });

    window.addEventListener("resize", () => {
      fitPanelScale();
      updateOrientationBanner();
    });
    window.addEventListener("orientationchange", () => {
      setTimeout(() => {
        fitPanelScale();
        updateOrientationBanner();
      }, 200);
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "f" || ev.key === "F") {
        if (ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
        ev.preventDefault();
        toggleFullscreen();
      }
    });

    if (window.matchMedia("(pointer: coarse)").matches) enableTouchMode();
    window.addEventListener("touchstart", enableTouchMode, { once: true, passive: true });

    EditorSocket.onMessage((msg) => {
      if (msg.type === "hello" || msg.type === "status") {
        if (typeof msg.send_to_os === "boolean") {
          state.sendToOs = msg.send_to_os;
          if (toggle) toggle.checked = msg.send_to_os;
        }
        if (typeof msg.auto_focus_resolve === "boolean") {
          // Prefer local preference; push it to server on hello
          const local = localStorage.getItem("speedEditor.autoFocus") === "1";
          state.autoFocusResolve = local;
          if (autoFocusToggle) autoFocusToggle.checked = local;
          if (msg.type === "hello" && local !== msg.auto_focus_resolve) {
            EditorSocket.send({ type: "set_auto_focus", enabled: local });
          } else if (msg.type === "status") {
            state.autoFocusResolve = msg.auto_focus_resolve;
            if (autoFocusToggle) autoFocusToggle.checked = msg.auto_focus_resolve;
            localStorage.setItem(
              "speedEditor.autoFocus",
              msg.auto_focus_resolve ? "1" : "0"
            );
          }
        }
      }
      if (msg.type === "hello" && msg.led_state) applyLedState(msg.led_state);
      if (msg.type === "led_state") applyLedState(msg);
      if (msg.type === "focus_result") {
        if (msg.ok) setFocusStatus("Resolve focused", true);
        else setFocusStatus(msg.reason === "not_found" ? "Resolve not found" : "Focus failed", false);
      }
      if (msg.type === "ack" && msg.inject && msg.inject.focus) {
        const f = msg.inject.focus;
        if (f.ok && !f.throttled) setFocusStatus("Resolve focused", true);
        else if (f.reason === "not_found") setFocusStatus("Resolve not found", false);
      }
    });
  }

  async function init() {
    applyLeds();
    bindKeys();
    bindWheel();
    bindToolbar();
    if (window.CheatSheet) await CheatSheet.init();
    fitPanelScale();
    updateOrientationBanner();
    EditorSocket.connect();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
