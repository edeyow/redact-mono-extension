// Redact Mono Everywhere — Isolated-World Content Script (runs at document_start).
// Zero DOM text mutation: toggles <html> data attributes, protects icon fonts,
// detects computed-monospace regions, and penetrates open & closed Shadow DOM.
(() => {
  const GUARD = "__redact_mono_content_loaded__";
  if (window[GUARD]) return;
  window[GUARD] = true;

  const DEFAULTS = {
    enabled: true,
    scope: "all",
    palette: "auto",
    fullBlackout: false,
    hatchTape: false,
    disabledSites: []
  };

  const ICON_FONT_RE =
    /\b(font\s*awesome|fontawesome|material\s*(icons|symbols)|ionicons|icomoon|codicon|octicon|bootstrap-icons|remixicon|feather|lucide|typicons|weathericons|dashicons|elusive|foundation-icons|simple-line-icons|themify|pe-icon|et-line|dripicons|eva-icons|boxicons|tabler-icons|heroicons|phosphor|sf\s*symbols|glyphicons?|linea|icofont|fluentui|fabricmdl2|segoe\s*mdl2|segoe\s*fluent|apple\s*color\s*emoji|noto\s*color\s*emoji)\b/i;

  const MONO_FONT_RE =
    /\b(monospace|ui-monospace|sfmono|sf\s*mono|geist\s*mono|jetbrains\s*mono|fira\s*code|fira\s*mono|cascadia|consolas|menlo|monaco|dejavu\s*sans\s*mono|liberation\s*mono|ubuntu\s*mono|roboto\s*mono|source\s*code\s*pro|ibm\s*plex\s*mono|inconsolata|hack|iosevka|dank\s*mono|berkeley\s*mono|courier)\b/i;

  const PUA_RE = /[\uE000-\uF8FF]/;
  const SHADOW_EVENT = "__redact_mono_shadow__";

  const SKIP_TAGS = new Set([
    "HTML", "HEAD", "BODY", "SCRIPT", "STYLE", "LINK", "META", "NOSCRIPT",
    "TITLE", "BASE", "BR", "WBR", "HR", "IMG", "PICTURE", "SOURCE", "VIDEO",
    "AUDIO", "TRACK", "CANVAS", "IFRAME", "OBJECT", "EMBED", "SVG", "MATH"
  ]);

  let settings = { ...DEFAULTS };
  let isActive = true;
  let lastReportedActive = null;

  const patchedRoots = new WeakSet();
  const observedRoots = new WeakSet();
  const scannedElements = new WeakSet();
  const pendingScanNodes = new Set();
  let scanScheduled = false;

  const shadowSheet = typeof CSSStyleSheet === "function" ? new CSSStyleSheet() : null;
  const darkSchemeMedia = window.matchMedia("(prefers-color-scheme: dark)");

  function getSiteKey() {
    // 1. Try top-level window hostname directly (same-origin iframe or top frame)
    try {
      if (window.top && window.top.location) {
        if (window.top.location.protocol === "file:") return "local-file";
        if (window.top.location.hostname) {
          return window.top.location.hostname.toLowerCase();
        }
      }
    } catch {
      // Cross-origin iframe — fall through to ancestorOrigins.
    }

    // 2. Chromium ancestorOrigins gives the top-level origin for cross-origin iframes
    try {
      const origins = location.ancestorOrigins;
      if (origins && origins.length > 0) {
        const topOrigin = origins[origins.length - 1];
        if (topOrigin && topOrigin !== "null") {
          const url = new URL(topOrigin);
          if (url.protocol === "file:") return "local-file";
          if (url.hostname) return url.hostname.toLowerCase();
        }
      }
    } catch {
      // Ignore invalid origin strings.
    }

    // 3. Fallback to current frame location
    if (location.protocol === "file:") return "local-file";
    return (location.hostname || "").toLowerCase();
  }

  const SITE_KEY = getSiteKey();

  function computePaletteName(palette) {
    switch (palette) {
      case "ink":
        return "--redact-ink";
      case "chalk":
        return "--redact-chalk";
      case "classified":
        return "--redact-classified";
      case "amber":
        return "--redact-amber";
      case "auto":
      default:
        return darkSchemeMedia.matches ? "--redact-chalk" : "--redact-ink";
    }
  }

  function computeFeatureString(s) {
    const parts = ['"calt" 1'];
    if (s.fullBlackout) parts.push('"ss01" 1');
    if (s.hatchTape) parts.push('"ss02" 1');
    return parts.join(", ");
  }

  function buildShadowCss(active, s) {
    if (!active) return "";

    const paletteIdent = computePaletteName(s.palette);
    const features = computeFeatureString(s);

    const palettesCss = `
@font-palette-values --redact-ink { font-family: "Redact Mono"; base-palette: 0; }
@font-palette-values --redact-chalk { font-family: "Redact Mono"; base-palette: 1; }
@font-palette-values --redact-classified { font-family: "Redact Mono"; base-palette: 2; }
@font-palette-values --redact-amber { font-family: "Redact Mono"; base-palette: 3; }
`;

    if (s.scope === "code") {
      return `${palettesCss}
:is(
  code, code *, pre, pre *, kbd, samp, tt, var,
  textarea,
  input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"]):not([type="file"]):not([type="button"]):not([type="submit"]):not([type="reset"]),
  [contenteditable], [contenteditable] *,
  .monaco-editor, .monaco-editor *,
  .ace_editor, .ace_editor *,
  .xterm, .xterm *,
  .cm-editor, .cm-editor *,
  .CodeMirror, .CodeMirror *,
  [data-redact-mono], [data-redact-mono] *
):not(#_):not(#_):not(#_):not([data-redact-icon]):not(.codicon):not(.fa):not(.fas):not(.far):not(.fab):not(.material-icons):not(.material-symbols-outlined):not(svg):not(svg *) {
  font-family: "Redact Mono", monospace !important;
  font-variant-ligatures: contextual !important;
  font-feature-settings: ${features} !important;
  font-palette: ${paletteIdent} !important;
}`;
    }

    return `${palettesCss}
:host,
*:not(#_):not(#_):not(#_):not([data-redact-icon]):not(.katex):not(.katex *):not(.MathJax):not(.MathJax *):not(mjx-container):not(mjx-container *):not(svg):not(svg *):not(math):not(math *):not(.fa):not(.fas):not(.far):not(.fab):not(.fal):not(.fad):not(.fa-solid):not(.fa-regular):not(.fa-brands):not(.material-icons):not(.material-icons-outlined):not(.material-icons-round):not(.material-icons-sharp):not(.material-symbols-outlined):not(.material-symbols-rounded):not(.material-symbols-sharp):not(.codicon):not(.glyphicon):not(.icomoon) {
  font-family: "Redact Mono", monospace !important;
  font-variant-ligatures: contextual !important;
  font-feature-settings: ${features} !important;
  font-palette: ${paletteIdent} !important;
}`;
  }

  function updateShadowSheet() {
    if (!shadowSheet) return;
    try {
      shadowSheet.replaceSync(buildShadowCss(isActive, settings));
    } catch {
      // Ignore if stylesheet cannot be updated.
    }
  }

  function reportTopFrameState() {
    if (window !== window.top) return;
    if (lastReportedActive === isActive) return;
    lastReportedActive = isActive;
    try {
      chrome.runtime.sendMessage({ type: "redact:state", active: isActive }).catch(() => {});
    } catch {
      // Extension context may be invalidated on reload.
    }
  }

  function applyHtmlAttributes() {
    const html = document.documentElement;
    if (!html) return;

    const disabledSites = Array.isArray(settings.disabledSites) ? settings.disabledSites : [];
    const sitePaused = SITE_KEY !== "" && disabledSites.includes(SITE_KEY);
    const prevScope = html.getAttribute("data-redact-scope") || "all";
    isActive = Boolean(settings.enabled) && !sitePaused;

    if (isActive) {
      html.removeAttribute("data-redact-off");
    } else {
      html.setAttribute("data-redact-off", "1");
    }

    if (settings.scope === "code") {
      html.setAttribute("data-redact-scope", "code");
    } else {
      html.removeAttribute("data-redact-scope");
    }

    html.setAttribute("data-redact-palette", settings.palette || "auto");

    if (settings.fullBlackout) {
      html.setAttribute("data-redact-full", "1");
    } else {
      html.removeAttribute("data-redact-full");
    }

    if (settings.hatchTape) {
      html.setAttribute("data-redact-hatch", "1");
    } else {
      html.removeAttribute("data-redact-hatch");
    }

    updateShadowSheet();
    reportTopFrameState();

    // When switching into "code" scope, re-scan for computed-monospace elements
    // now that non-code elements have returned to their original page font-family.
    if (isActive && settings.scope === "code" && prevScope !== "code" && document.body) {
      rescanMonospace(document.body);
    }
  }

  function getShadowRoot(el) {
    if (!el || el.nodeType !== 1) return null;
    try {
      if (typeof chrome !== "undefined" && chrome.dom && chrome.dom.openOrClosedShadowRoot) {
        return chrome.dom.openOrClosedShadowRoot(el);
      }
      return el.shadowRoot || null;
    } catch {
      return el.shadowRoot || null;
    }
  }

  function attachToShadowRoot(root) {
    if (!root || patchedRoots.has(root)) return;
    patchedRoots.add(root);

    if (shadowSheet && Array.isArray(root.adoptedStyleSheets)) {
      try {
        if (!root.adoptedStyleSheets.includes(shadowSheet)) {
          root.adoptedStyleSheets = [...root.adoptedStyleSheets, shadowSheet];
        }
      } catch {
        // Fallback if adoptedStyleSheets is frozen in an exotic environment.
      }
    }

    observeRoot(root);
    enqueueScan(root);
  }

  function isIconElement(el, cs) {
    if (el.hasAttribute("data-redact-icon")) return true;

    const ff = cs.fontFamily || "";
    if (ff && !ff.includes("Redact Mono") && ICON_FONT_RE.test(ff)) {
      return true;
    }

    // Check pseudo-elements (icon fonts very commonly render glyphs via ::before / ::after)
    for (const pseudo of ["::before", "::after"]) {
      const pcs = getComputedStyle(el, pseudo);
      const content = pcs.content;
      if (content && content !== "none" && content !== '""' && content !== "normal") {
        if (PUA_RE.test(content)) return true;
        if (pcs.fontFamily && ICON_FONT_RE.test(pcs.fontFamily)) return true;
      }
    }

    // Check short leaf elements containing Private Use Area glyphs directly
    if (el.childElementCount === 0) {
      const text = el.textContent;
      if (text && text.length <= 4 && PUA_RE.test(text)) {
        return true;
      }
    }

    return false;
  }

  function inspectElement(el, forceMonoCheck) {
    if (!el || el.nodeType !== 1) return;
    if (SKIP_TAGS.has(el.tagName)) return;

    const sr = getShadowRoot(el);
    if (sr) attachToShadowRoot(sr);

    if (!forceMonoCheck && scannedElements.has(el)) return;
    scannedElements.add(el);

    let cs;
    try {
      cs = getComputedStyle(el);
    } catch {
      return;
    }

    if (isIconElement(el, cs)) {
      el.setAttribute("data-redact-icon", "1");
      return;
    }

    // Detect computed-monospace elements so "code" scope catches Tailwind `font-mono`,
    // dashboard env rows, API key tables, and custom code blocks automatically.
    const ff = cs.fontFamily || "";
    if (ff && !ff.includes("Redact Mono") && MONO_FONT_RE.test(ff)) {
      el.setAttribute("data-redact-mono", "1");
    }
  }

  function scanSubtree(root, forceMonoCheck = false) {
    if (!root) return;
    if (root.nodeType === 1) {
      inspectElement(root, forceMonoCheck);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let node = walker.nextNode();
    let count = 0;
    while (node) {
      inspectElement(node, forceMonoCheck);
      node = walker.nextNode();
      // Keep single microtask bursts bounded on huge DOMs
      if (++count > 4000) break;
    }
  }

  function rescanMonospace(root) {
    queueMicrotask(() => {
      scanSubtree(root, true);
    });
  }

  function flushPendingScans() {
    scanScheduled = false;
    const nodes = Array.from(pendingScanNodes);
    pendingScanNodes.clear();
    for (const node of nodes) {
      if (node.isConnected || node instanceof ShadowRoot) {
        scanSubtree(node, false);
      }
    }
  }

  function enqueueScan(node) {
    if (!node) return;
    pendingScanNodes.add(node);
    if (!scanScheduled) {
      scanScheduled = true;
      queueMicrotask(flushPendingScans);
    }
  }

  function observeRoot(root) {
    if (!root || observedRoots.has(root)) return;
    observedRoots.add(root);

    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const added of m.addedNodes) {
          if (added.nodeType === 1) {
            enqueueScan(added);
          }
        }
      }
    });

    try {
      mo.observe(root, { childList: true, subtree: true });
    } catch {
      // Ignore if root cannot be observed.
    }
  }

  // Listen for attachShadow events dispatched from shadow-main.js (MAIN world)
  window.addEventListener(
    SHADOW_EVENT,
    (ev) => {
      const path = typeof ev.composedPath === "function" ? ev.composedPath() : [];
      const host = path[0] || ev.target;
      const sr = getShadowRoot(host);
      if (sr) attachToShadowRoot(sr);
    },
    true
  );

  // Sync live OS dark/light changes for "auto" palette in Shadow DOM
  if (typeof darkSchemeMedia.addEventListener === "function") {
    darkSchemeMedia.addEventListener("change", () => {
      if (settings.palette === "auto") {
        updateShadowSheet();
      }
    });
  }

  // Initial load from storage (runs ASAP at document_start)
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
    chrome.storage.local.get(Object.keys(DEFAULTS), (stored) => {
      settings = {
        ...DEFAULTS,
        ...(stored || {}),
        disabledSites: Array.isArray(stored?.disabledSites) ? stored.disabledSites : []
      };
      applyHtmlAttributes();
    });

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local") return;
      for (const [k, { newValue }] of Object.entries(changes)) {
        if (k in DEFAULTS) {
          settings[k] = newValue === undefined ? DEFAULTS[k] : newValue;
        }
      }
      if (!Array.isArray(settings.disabledSites)) {
        settings.disabledSites = [];
      }
      applyHtmlAttributes();
    });
  } else {
    applyHtmlAttributes();
  }

  function initDomObservers() {
    if (document.documentElement) {
      applyHtmlAttributes();
      observeRoot(document.documentElement);
      enqueueScan(document.documentElement);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDomObservers, { once: true });
  } else {
    initDomObservers();
  }
})();
