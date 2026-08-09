(function (global) {
  let ctx = null;
  let enabled = true;
  const LS_KEY = "speedEditor.clickSound";

  function loadPref() {
    const v = localStorage.getItem(LS_KEY);
    if (v === null) return true;
    return v === "1";
  }

  function savePref(on) {
    localStorage.setItem(LS_KEY, on ? "1" : "0");
  }

  function ensureCtx() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    return ctx;
  }

  function setEnabled(on) {
    enabled = !!on;
    savePref(enabled);
  }

  function isEnabled() {
    return enabled;
  }

  function playClick(intensity) {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    if (ac.state === "suspended") {
      ac.resume().catch(() => {});
    }

    const t = ac.currentTime;
    const gain = ac.createGain();
    const osc = ac.createOscillator();
    const level = Math.max(0.02, Math.min(0.18, intensity == null ? 0.08 : intensity));

    osc.type = "square";
    osc.frequency.setValueAtTime(180 + level * 400, t);
    osc.frequency.exponentialRampToValueAtTime(60, t + 0.03);
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t);
    osc.stop(t + 0.045);

    if (navigator.vibrate) {
      try {
        navigator.vibrate(intensity && intensity < 0.05 ? 6 : 10);
      } catch (_) {
        /* ignore */
      }
    }
  }

  function playJogTick() {
    playClick(0.035);
  }

  enabled = loadPref();

  global.ClickSound = {
    playClick,
    playJogTick,
    setEnabled,
    isEnabled,
    ensureCtx,
  };
})(window);
