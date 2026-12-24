// Settings shared by the background worker, the content script and the popup.
globalThis.REDACT_DEFAULTS = {
  enabled: true,
  scope: "all",        // "all" | "code"
  face: "sans",        // "sans" | "mono". Code is always set in Mono
  palette: "auto",     // "auto" | "ink" | "chalk" | "classified" | "amber"
  fullBlackout: false, // OpenType ss01
  hatchTape: false,    // OpenType ss02
  disabledSites: []
};
