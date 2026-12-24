// Redact Mono Everywhere — Popup Controller
// Binds popup UI controls to chrome.storage.local and keeps the live Redact Mono preview synced.

const DEFAULTS = globalThis.REDACT_DEFAULTS;
const STORES = /^(chromewebstore\.google|microsoftedge\.microsoft)\.com$/;

let state = { ...DEFAULTS };
let answer = null; // what the tab's own content script says, or null if there is none
let currentSiteKey = "";
let currentSiteLabel = "";

const elStatusDot = document.getElementById("status-dot");
const elStatusLabel = document.getElementById("status-label");
const elHotkeyBadge = document.getElementById("hotkey-badge");
const elToggleGlobal = document.getElementById("toggle-global");
const elSiteRow = document.getElementById("site-row");
const elSiteHostname = document.getElementById("site-hostname");
const elToggleSite = document.getElementById("toggle-site");
const elToggleFull = document.getElementById("toggle-full");
const elToggleHatch = document.getElementById("toggle-hatch");
const elPreviewBox = document.getElementById("preview-box");
const elBtnTestPage = document.getElementById("btn-test-page");
const elBtnShortcuts = document.getElementById("btn-shortcuts");
const scopeButtons = Array.from(document.querySelectorAll("button[data-scope]"));
const paletteButtons = Array.from(document.querySelectorAll("button[data-palette]"));
const faceButtons = Array.from(document.querySelectorAll("button[data-face]"));

function parseSiteFromUrl(urlStr) {
  if (!urlStr) return { key: "", label: "Browser page" };
  try {
    const url = new URL(urlStr);
    if (url.protocol === "file:") {
      return { key: "local-file", label: "Local file (file://)" };
    }
    if (url.protocol === "http:" || url.protocol === "https:") {
      const host = url.hostname.toLowerCase();
      return { key: host, label: host };
    }
    if (url.protocol === "chrome-extension:") {
      return { key: "", label: "Extension page" };
    }
    return { key: "", label: "Browser page" };
  } catch {
    return { key: "", label: "Browser page" };
  }
}

function render() {
  const disabledSites = Array.isArray(state.disabledSites) ? state.disabledSites : [];
  const siteSupported = currentSiteKey !== "";
  const sitePaused = siteSupported && disabledSites.includes(currentSiteKey);
  const effectivelyActive = Boolean(state.enabled) && !sitePaused && Boolean(answer?.hasText);

  // Global & status banner
  document.body.classList.toggle("is-armed", effectivelyActive);
  document.body.classList.toggle("is-global-off", !state.enabled);

  if (elStatusDot) {
    elStatusDot.classList.toggle("is-active", effectivelyActive);
  }
  if (elStatusLabel) {
    if (!state.enabled) {
      elStatusLabel.textContent = "STANDBY";
    } else if (answer ? !answer.hasText : !siteSupported) {
      elStatusLabel.textContent = "CAN'T COVER THIS PAGE";
    } else if (sitePaused) {
      elStatusLabel.textContent = "PAUSED ON THIS SITE";
    } else if (!answer) {
      elStatusLabel.textContent = "RELOAD TAB TO COVER IT";
    } else {
      elStatusLabel.textContent = "ARMED";
    }
  }
  if (elToggleGlobal) {
    elToggleGlobal.checked = Boolean(state.enabled);
  }

  // Per-site row
  if (elSiteHostname) {
    elSiteHostname.textContent = currentSiteLabel || "Browser page";
    elSiteHostname.title = currentSiteLabel || "";
  }
  if (elToggleSite) {
    elToggleSite.disabled = !siteSupported || !state.enabled;
    elToggleSite.checked = siteSupported ? !sitePaused : false;
  }
  if (elSiteRow) {
    elSiteRow.classList.toggle("is-disabled", !siteSupported || !state.enabled);
  }

  // Scope segmented buttons
  for (const btn of scopeButtons) {
    const selected = btn.dataset.scope === state.scope;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-pressed", selected ? "true" : "false");
  }

  // Palette buttons
  for (const btn of paletteButtons) {
    const selected = btn.dataset.palette === state.palette;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-pressed", selected ? "true" : "false");
  }

  // Typeface buttons
  for (const btn of faceButtons) {
    const selected = btn.dataset.face === state.face;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-pressed", selected ? "true" : "false");
  }

  // Feature toggles (ss01 / ss02)
  if (elToggleFull) {
    elToggleFull.checked = Boolean(state.fullBlackout);
  }
  if (elToggleHatch) {
    elToggleHatch.checked = Boolean(state.hatchTape);
  }

  // Live Mini Preview rendered in Redact Mono right inside the popup
  if (elPreviewBox) {
    if (state.enabled) {
      elPreviewBox.removeAttribute("data-preview-off");
    } else {
      elPreviewBox.setAttribute("data-preview-off", "1");
    }

    elPreviewBox.setAttribute("data-palette", state.palette || "auto");
    elPreviewBox.setAttribute("data-face", state.face);
    elPreviewBox.classList.toggle("is-light-surface", state.palette === "ink");

    if (state.fullBlackout) {
      elPreviewBox.setAttribute("data-full", "1");
    } else {
      elPreviewBox.removeAttribute("data-full");
    }

    if (state.hatchTape) {
      elPreviewBox.setAttribute("data-hatch", "1");
    } else {
      elPreviewBox.removeAttribute("data-hatch");
    }
  }
}

async function persist(patch) {
  state = { ...state, ...patch };
  render();
  await chrome.storage.local.set(patch);
}

async function init() {
  const [stored, tabs] = await Promise.all([
    chrome.storage.local.get(Object.keys(DEFAULTS)),
    chrome.tabs.query({ active: true, currentWindow: true })
  ]);

  state = {
    ...DEFAULTS,
    ...(stored || {}),
    disabledSites: Array.isArray(stored?.disabledSites) ? stored.disabledSites : []
  };

  const activeTab = tabs && tabs[0];
  const parsed = parseSiteFromUrl(activeTab?.url);
  currentSiteLabel = parsed.label;

  // No answer means nothing on this tab is covered. Mostly because it was open before the install, and then a reload
  // helps. But the browser never lets extensions into its store, and into local files only if you allow it.
  answer = await chrome.tabs.sendMessage(activeTab?.id ?? -1, { type: "redact:ask" }, { frameId: 0 }).catch(() => null);
  const shutOut = !answer && (parsed.key === "local-file" ? !(await chrome.extension.isAllowedFileSchemeAccess()) : STORES.test(parsed.key));
  currentSiteKey = shutOut ? "" : parsed.key;
  render();

  // Another extension may have taken Alt+Shift+R, or the user picked something else
  const [shortcut] = (await chrome.commands.getAll()).filter((command) => command.name === "toggle-redact");
  elHotkeyBadge.textContent = shortcut?.shortcut || "Set shortcut";

  // Keep popup synced if user hits Alt+Shift+R while popup is open
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    for (const [k, { newValue }] of Object.entries(changes)) {
      if (k in DEFAULTS) {
        state[k] = newValue === undefined ? DEFAULTS[k] : newValue;
      }
    }
    if (!Array.isArray(state.disabledSites)) {
      state.disabledSites = [];
    }
    render();
  });

  // Event bindings
  elToggleGlobal?.addEventListener("change", () => {
    persist({ enabled: elToggleGlobal.checked });
  });

  elToggleSite?.addEventListener("change", () => {
    if (!currentSiteKey) return;
    const set = new Set(state.disabledSites || []);
    if (elToggleSite.checked) {
      set.delete(currentSiteKey);
    } else {
      set.add(currentSiteKey);
    }
    persist({ disabledSites: Array.from(set) });
  });

  for (const btn of scopeButtons) {
    btn.addEventListener("click", () => {
      const scope = btn.dataset.scope;
      if (scope === "all" || scope === "code") {
        persist({ scope });
      }
    });
  }

  for (const btn of paletteButtons) {
    btn.addEventListener("click", () => {
      const palette = btn.dataset.palette;
      if (palette) {
        persist({ palette });
      }
    });
  }

  for (const btn of faceButtons) {
    btn.addEventListener("click", () => persist({ face: btn.dataset.face }));
  }

  elToggleFull?.addEventListener("change", () => {
    persist({ fullBlackout: elToggleFull.checked });
  });

  elToggleHatch?.addEventListener("change", () => {
    persist({ hatchTape: elToggleHatch.checked });
  });

  elBtnTestPage?.addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("test.html") });
  });

  const openShortcuts = () => {
    chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  };
  elBtnShortcuts?.addEventListener("click", openShortcuts);
  elHotkeyBadge?.addEventListener("click", openShortcuts);
}

init();
