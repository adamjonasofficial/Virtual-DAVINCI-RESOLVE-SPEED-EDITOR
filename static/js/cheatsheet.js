(function (global) {
  const KIND_CLASS = {
    "1x": "hint-1x",
    "2x": "hint-2x",
    "1xH": "hint-1xh",
    "2xH": "hint-2xh",
  };

  let data = null;
  let on = false;
  const LS_KEY = "speedEditor.helpOn";

  function loadPref() {
    return localStorage.getItem(LS_KEY) === "1";
  }

  function savePref(v) {
    localStorage.setItem(LS_KEY, v ? "1" : "0");
  }

  async function load() {
    const res = await fetch("/static/cheatsheet.json");
    data = await res.json();
    return data;
  }

  function renderHints() {
    if (!data) return;
    document.querySelectorAll(".key[data-key]").forEach((btn) => {
      const id = btn.dataset.key;
      let wrap = btn.querySelector(".hint-stack");
      if (!wrap) {
        wrap = document.createElement("div");
        wrap.className = "hint-stack";
        btn.appendChild(wrap);
      }
      wrap.innerHTML = "";
      const entry = data.keys[id];
      if (!entry || !entry.hints) return;
      entry.hints.forEach((h) => {
        const badge = document.createElement("span");
        badge.className = `hint ${KIND_CLASS[h.kind] || ""}`;
        badge.title = h.text || "";
        const kind = document.createElement("b");
        kind.textContent = h.kind;
        const txt = document.createElement("i");
        txt.textContent = h.text || "";
        badge.append(kind, txt);
        wrap.appendChild(badge);
      });
    });
  }

  function setHelp(enabled) {
    on = !!enabled;
    savePref(on);
    document.documentElement.classList.toggle("help-on", on);
    const toggle = document.getElementById("helpToggle");
    if (toggle) toggle.checked = on;
  }

  function isOn() {
    return on;
  }

  async function init() {
    try {
      await load();
      renderHints();
    } catch (err) {
      console.warn("Cheat sheet load failed", err);
    }
    setHelp(loadPref());
    const toggle = document.getElementById("helpToggle");
    if (toggle) {
      toggle.addEventListener("change", () => setHelp(toggle.checked));
    }
  }

  global.CheatSheet = { init, setHelp, isOn };
})(window);
