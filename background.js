// Redact Mono Everywhere — MV3 Background Service Worker
// Handles Alt+Shift+R panic toggle, default state initialization, and toolbar badge rendering.

const DEFAULTS = {
  enabled: true,
  scope: "all",        // "all" | "code"
  palette: "auto",     // "auto" | "ink" | "chalk" | "classified" | "amber"
  fullBlackout: false, // OpenType ss01
  hatchTape: false,    // OpenType ss02
  disabledSites: []
};

const BADGE_BG_ACTIVE = "#E11D48";
const BADGE_TEXT_ACTIVE = "#FFFFFF";

function getSiteKeyFromUrl(urlStr) {
  if (!urlStr) return "";
  try {
    const url = new URL(urlStr);
    if (url.protocol === "file:") return "local-file";
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.hostname.toLowerCase();
    }
    return "";
  } catch {
    return "";
  }
}

async function getSettings() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULTS));
  return {
    ...DEFAULTS,
    ...stored,
    disabledSites: Array.isArray(stored.disabledSites) ? stored.disabledSites : []
  };
}

async function renderGlobalBadge(settings) {
  const active = Boolean(settings.enabled);
  await chrome.action.setBadgeBackgroundColor({ color: BADGE_BG_ACTIVE });
  if (chrome.action.setBadgeTextColor) {
    await chrome.action.setBadgeTextColor({ color: BADGE_TEXT_ACTIVE });
  }
  await chrome.action.setBadgeText({ text: active ? "ON" : "" });
  await chrome.action.setTitle({
    title: active
      ? "Redact Mono Everywhere: ACTIVE (Alt+Shift+R to toggle)"
      : "Redact Mono Everywhere: OFF (Alt+Shift+R to arm)"
  });
}

async function renderTabBadge(tabId, urlStr, settings) {
  if (typeof tabId !== "number" || tabId < 0) return;
  const siteKey = getSiteKeyFromUrl(urlStr);
  const sitePaused = siteKey !== "" && settings.disabledSites.includes(siteKey);
  const active = Boolean(settings.enabled) && !sitePaused;

  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_BG_ACTIVE });
    if (chrome.action.setBadgeTextColor) {
      await chrome.action.setBadgeTextColor({ tabId, color: BADGE_TEXT_ACTIVE });
    }
    await chrome.action.setBadgeText({ tabId, text: active ? "ON" : "" });
  } catch {
    // Tab may have closed between event and badge update.
  }
}

async function syncAllBadges() {
  const settings = await getSettings();
  await renderGlobalBadge(settings);

  try {
    const tabs = await chrome.tabs.query({ active: true });
    await Promise.all(
      tabs.map((tab) => renderTabBadge(tab.id, tab.url, settings))
    );
  } catch {
    // activeTab may not expose URL on inactive/restricted tabs; global badge covers fallback.
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(Object.keys(DEFAULTS));
  const toWrite = {};
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (existing[k] === undefined) {
      toWrite[k] = v;
    }
  }
  if (Object.keys(toWrite).length > 0) {
    await chrome.storage.local.set(toWrite);
  }
  await syncAllBadges();
});

chrome.runtime.onStartup.addListener(() => {
  syncAllBadges();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (changes.enabled || changes.disabledSites) {
    syncAllBadges();
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const [tab, settings] = await Promise.all([
      chrome.tabs.get(tabId),
      getSettings()
    ]);
    await renderTabBadge(tabId, tab.url, settings);
  } catch {
    // Ignore restricted/closed tabs.
  }
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === "loading") {
    const settings = await getSettings();
    await renderTabBadge(tabId, changeInfo.url || tab.url, settings);
  }
});

// Panic hotkey: Alt+Shift+R toggles global redaction instantly across all tabs.
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-redact") return;
  const settings = await getSettings();
  await chrome.storage.local.set({ enabled: !settings.enabled });
});

// Top-frame content script reports exact effective state (global + per-site override)
// so per-site pausing clears the toolbar badge even without broad "tabs" permission.
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (!msg || msg.type !== "redact:state") return;
  const tabId = sender?.tab?.id;
  if (typeof tabId !== "number" || tabId < 0) return;

  const active = Boolean(msg.active);
  chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_BG_ACTIVE }).catch(() => {});
  if (chrome.action.setBadgeTextColor) {
    chrome.action.setBadgeTextColor({ tabId, color: BADGE_TEXT_ACTIVE }).catch(() => {});
  }
  chrome.action.setBadgeText({ tabId, text: active ? "ON" : "" }).catch(() => {});
});

// Ensure badge reflects persisted state whenever the service worker wakes up.
syncAllBadges();
