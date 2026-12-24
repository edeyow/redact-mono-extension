// Redact Mono Everywhere: the keyboard shortcut and the toolbar badge.
importScripts("defaults.js");

chrome.action.setBadgeBackgroundColor({ color: "#E11D48" });
chrome.action.setBadgeTextColor({ color: "#FFFFFF" });

// ON is a promise, so a tab only gets it when its own content script says the page is covered.
// Tabs that were open before the install, and Chrome's own pages, stay without a badge.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== "redact:state" || !sender.tab) return;
  chrome.action.setBadgeText({ tabId: sender.tab.id, text: message.active ? "ON" : "" }).catch(() => {}); // the tab may be gone by now
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-redact") return;
  const { enabled } = await chrome.storage.local.get(globalThis.REDACT_DEFAULTS);
  await chrome.storage.local.set({ enabled: !enabled });
});
