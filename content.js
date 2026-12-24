// Redact Mono Everywhere: runs in every frame, before the page's own scripts.
// font.css does the covering. This file switches it on and off, picks the palette that shows up
// on the page, keeps icons and code in the right font, and brings the same rules into shadow roots.
(() => {
  if (window.redactLoaded) return;
  window.redactLoaded = true;

  let html = document.documentElement;
  const settings = { ...globalThis.REDACT_DEFAULTS };
  let active = true; // font.css covers the page from the first paint, until the settings say otherwise

  /* ---------------------------------------------------------------- Shadow roots */

  // The rules at the end of font.css, for places a page stylesheet can't reach. Keep them in step.
  const FIELDS = `textarea, input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="file"], [type="button"], [type="submit"], [type="reset"]), [contenteditable], [contenteditable] *`;
  const CODE = `code, code *, pre, pre *, kbd, samp, tt, .font-mono, .font-mono *, .monaco-editor, .monaco-editor *, .cm-editor, .cm-editor *, .CodeMirror, .CodeMirror *, .ace_editor, .ace_editor *, .xterm, .xterm *, .blob-code, .blob-code *, .react-code-text, .react-code-text *, [data-redact-mono]`;
  const SKIP = `[data-redact-icon], [data-redact-probe], [data-redact-probe] *, svg, svg *, math, math *, .katex, .katex *, .MathJax, .MathJax *, mjx-container, mjx-container *, .fa, .fas, .far, .fab, .fal, .fad, .fa-solid, .fa-regular, .fa-brands, .fa-light, .fa-thin, .fa-duotone, .material-icons, .material-icons-outlined, .material-icons-round, .material-icons-sharp, .material-symbols-outlined, .material-symbols-rounded, .material-symbols-sharp, .google-symbols, .codicon, .octicon, .glyphicon, .icomoon, .bi, .ti, .ri`;
  const PALETTES = ["ink", "chalk", "classified", "amber"]
    .flatMap((name, i) => ["Mono", "Sans"].map((cut) => `@font-palette-values --redact-${name} { font-family: "Redact ${cut}"; base-palette: ${i}; }`))
    .join("\n");
  const PLAIN = `
    --redact-own-weight: 400 !important;
    --redact-own-style: normal !important;
    font-weight: 400 !important;
    font-style: normal !important;`;
  const rule = (layer, target, face, more = "") => `@layer redact-${layer} { :is(${target}):not(${SKIP}) {
    --redact-own: ${face} !important;
    --redact-own-features: var(--redact-features) !important;
    --redact-own-palette: var(--redact-palette) !important;
    font-family: ${face} !important;${more}
    font-feature-settings: var(--redact-features) !important;
    font-palette: var(--redact-palette) !important;
  } }`;

  const sheet = new CSSStyleSheet();
  let sheetText = "";
  function updateSheet() {
    const text = active
      ? [PALETTES, "@layer redact-code, redact-text;", rule("text", settings.scope === "code" ? FIELDS : "*", "var(--redact-face)"), rule("code", CODE, `"Redact Mono", monospace`, PLAIN), "@layer redact-code { wbr { display: none !important } }"].join("\n")
      : "";
    if (text !== sheetText) sheet.replaceSync((sheetText = text));
  }

  const CAN_HOST = /-|^(article|aside|blockquote|body|div|footer|h[1-6]|header|main|nav|p|section|span)$/;
  function shadowOf(el) {
    if (!CAN_HOST.test(el.localName)) return null;
    try {
      return chrome.dom.openOrClosedShadowRoot(el);
    } catch {
      return el.shadowRoot ?? null; // the built-in test page runs without chrome.dom
    }
  }

  /** Cover every shadow root in this subtree right away, before it gets painted. */
  function coverShadows(node) {
    if (!active) return;
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT);
    for (let el = node.nodeType === Node.ELEMENT_NODE ? node : walker.nextNode(); el; el = walker.nextNode()) {
      const root = el instanceof HTMLElement ? shadowOf(el) : null;
      if (!root) continue;
      if (!root.adoptedStyleSheets.includes(sheet)) {
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
        for (const old of root.querySelectorAll("*")) seen.delete(old); // new styles, so check these again
      }
      watch(root);
      coverShadows(root);
      inspectSoon(...root.children);
    }
  }

  // shadow-main.js reports new roots, and roots whose list of styles was replaced. For one inside a closed
  // root the path ends at the outer host, so coverShadows() goes through all of it: once, not once per root.
  let hosts = new Set();
  window.addEventListener("redact-shadow", (event) => {
    const host = event.composedPath()[0];
    if (!(host instanceof HTMLElement)) return;
    if (!hosts.size) {
      queueMicrotask(() => {
        const batch = hosts;
        hosts = new Set();
        batch.forEach(coverShadows);
      });
    }
    hosts.add(host);
  }, true);

  /* ---------------------------------------------------------------- Icons and code */

  // An icon font draws "home" as a house, so those elements keep their font. Everything here errs on
  // the side of covering: only a short plain word, in a font that is called an icon font, counts.
  const PRIVATE_USE = /[\uE000-\uF8FF]/;
  const ICON_FONT = /icon|symbol|awesome|glyph|remix|feather|lucide|phosphor|dingbat|webdings/i;
  const ICON_NAME = /^[a-z0-9_ ]{1,40}$/;
  const MONO_FONT = /\bmonospace\b|\bmono\b|consolas|menlo|monaco|courier|fira ?code|cascadia|inconsolata|iosevka/i;
  // Editors re-render when an attribute changes inside them, and font.css knows them all by name
  const EDITORS = `[contenteditable]:not([contenteditable="false"]), .monaco-editor, .cm-editor, .CodeMirror, .ace_editor, .xterm`;

  function isIcon(el, family) {
    if (el.childElementCount) return false;
    const text = el.textContent.trim();
    if (!text) return PRIVATE_USE.test(getComputedStyle(el, "::before").content + getComputedStyle(el, "::after").content);
    if (text.length <= 4 && PRIVATE_USE.test(text)) return true;
    return ICON_NAME.test(text) && ICON_FONT.test(family.split(",")[0]);
  }

  // Everything our rules set, and the marker next to each. All of it has to win, to the letter: Chrome draws a name
  // and its value apart as soon as one of these differs.
  const MUST_WIN = [
    ["font-family", "--redact-own"],
    ["font-feature-settings", "--redact-own-features"],
    ["font-palette", "--redact-own-palette"],
    ["font-weight", "--redact-own-weight"], // these two only in code
    ["font-style", "--redact-own-style"],
  ];
  /** Does the style attribute beat our rules, with an !important of its own? */
  const insists = (el) => el instanceof HTMLElement && el.hasAttribute("style") && MUST_WIN.some(([name, own]) => el.style.getPropertyPriority(name) && !el.style.getPropertyValue(name).includes(own));
  /** What the style attribute says about the font. The rest of it can change on every frame, like in an animation. */
  const fontStyle = (el) => (el.hasAttribute("style") ? MUST_WIN.map(([name]) => el.style.getPropertyValue(name) + el.style.getPropertyPriority(name)).join("") : "");
  let fontStyles = new WeakMap(); // what that was when we last looked

  let seen = new WeakSet();
  let waiting = new Set();

  /** Once per frame: see which font the page itself gives its new elements. */
  function inspect() {
    // An element comes along with its parent, but only if the parent still has to be looked at itself
    const unseen = new Set([...waiting].filter((el) => active && el.isConnected && !seen.has(el) && !el.closest(EDITORS)));
    const batch = [...unseen].filter((el) => !unseen.has(el.parentElement));
    waiting = new Set();
    toneSoon();
    if (!batch.length) return;

    // font.css skips anything under a probe, so for a moment the page's own fonts show through.
    // It is all undone before the browser can paint.
    for (const el of batch) el.setAttribute("data-redact-probe", "");
    const marks = [];
    const contested = [];
    for (const top of batch) {
      const inShadow = top.getRootNode() !== document;
      const walker = document.createTreeWalker(top, NodeFilter.SHOW_ELEMENT, (el) => (seen.has(el) || el.matches(EDITORS) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
      for (let el = top; el; el = walker.nextNode()) {
        if (seen.has(el)) continue;
        seen.add(el);
        if (!(el instanceof HTMLElement)) continue;
        const style = getComputedStyle(el);
        const family = style.fontFamily;
        const icon = isIcon(el, family);
        // With Mono for all text, new elements inherit it from us. Then it takes real code around them to be code.
        const inherited = settings.face === "mono" && !inShadow && family.startsWith('"Redact Mono"');
        const mono = !icon && (inherited ? Boolean(el.parentElement?.closest(CODE)) : MONO_FONT.test(family));
        if (icon !== el.hasAttribute("data-redact-icon") || mono !== el.hasAttribute("data-redact-mono")) marks.push({ el, icon, mono });
        if (inShadow || insists(el)) contested.push({ el, style });
      }
    }
    for (const el of batch) el.removeAttribute("data-redact-probe");
    // While the page is still arriving, the parser can add a shadow root after it reported the element
    if (document.readyState === "loading") batch.forEach(coverShadows);
    for (const { el, icon, mono } of marks) {
      el.toggleAttribute("data-redact-icon", icon);
      el.toggleAttribute("data-redact-mono", mono);
      if (icon) iconWatch.observe(el, { attributes: true, attributeFilter: ["class", "style"], childList: true, characterData: true, subtree: true });
    }
    // Only two things can beat our rules: !important in a style attribute, and a component's own cascade layer.
    // Where that happened, put our value into the style attribute. Without our rules the markers are empty,
    // and what the page says counts again: its own !important, or else its stylesheets (revert-layer).
    for (const { el, style } of contested) {
      for (const [name, own] of MUST_WIN) {
        const ours = style.getPropertyValue(own).replaceAll(" 1", ""); // a computed "calt" 1 is just "calt"
        if (!ours || style.getPropertyValue(name) === ours) continue;
        const theirs = el.style.getPropertyPriority(name) ? el.style.getPropertyValue(name) : "revert-layer";
        if (!theirs.includes(own)) el.style.setProperty(name, `var(${own}, ${theirs})`, "important");
      }
    }
    for (const { el } of [...marks, ...contested]) fontStyles.set(el, fontStyle(el));
  }

  function inspectSoon(...elements) {
    if (!active) return;
    if (!waiting.size) requestAnimationFrame(inspect);
    for (const el of elements) waiting.add(el);
  }

  /** What is in it comes along, because it inherits the font. A name and its value have to end up in the same one. */
  function inspectAgain(el) {
    for (const each of [el, ...el.querySelectorAll("*")]) seen.delete(each);
    inspectSoon(el);
  }

  // Frameworks reuse elements. When an icon turns into something else, it has to be covered again.
  const iconWatch = new MutationObserver((records) => {
    for (const { target, attributeName } of records) {
      const el = (target instanceof Element ? target : target.parentElement)?.closest("[data-redact-icon]");
      if (!el || (attributeName === "style" && fontStyle(el) === fontStyles.get(el))) continue;
      el.removeAttribute("data-redact-icon");
      inspectAgain(el);
    }
  });

  const added = new MutationObserver((records) => {
    const fresh = new Set();
    for (const { type, target, addedNodes } of records) {
      if (type === "attributes") {
        // Pages change styles all the time. Few insist on a font, and even fewer on another one than last time.
        if (active && insists(target) && fontStyle(target) !== fontStyles.get(target) && !target.closest(EDITORS)) inspectAgain(target);
        continue;
      }
      if (target === document && document.documentElement && document.documentElement !== html) {
        html = document.documentElement; // document.write() started the page over
        apply();
      }
      for (const node of addedNodes) if (active && node.nodeType === Node.ELEMENT_NODE) fresh.add(node);
    }
    for (const el of fresh) {
      if (fresh.has(el.parentNode) && !seen.has(el.parentNode)) continue; // comes along with its parent
      coverShadows(el);
      inspectSoon(el);
    }
  });
  const watch = (root) => added.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["style"] });

  /* ---------------------------------------------------------------- The "auto" palette */

  let pixel;
  /** Brightness from 0 to 255, or null if you can see through it. */
  function brightness(color) {
    let [r, g, b, a = 1] = color.startsWith("rgb") ? color.match(/[\d.]+/g).map(Number) : [];
    if (r === undefined) {
      // oklch(), color() and friends: let a canvas work it out
      pixel ??= new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
      pixel.clearRect(0, 0, 1, 1);
      pixel.fillStyle = color;
      pixel.fillRect(0, 0, 1, 1);
      [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
      a /= 255;
    }
    return a < 0.5 ? null : 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // Looking at the page forces a layout, so wait until the browser has just finished one
  let toneTimer = 0;
  function toneSoon(delay = 500) {
    if (toneTimer && delay) return;
    clearTimeout(toneTimer);
    toneTimer = setTimeout(() => {
      toneTimer = 0;
      requestAnimationFrame(() => setTimeout(updateTone));
    }, delay);
  }

  /** Is the page dark? Black bars on a black page hide the secret, but look like a hole in the text. */
  function updateTone() {
    if (!active || settings.palette !== "auto" || !document.body) return;
    let tone = getComputedStyle(html).colorScheme.includes("dark") && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    // The first solid background behind the middle of the window, or else the page's own
    const layers = [];
    for (let el = document.elementFromPoint(innerWidth / 2, innerHeight / 2); el; el = el.parentElement) layers.push(el);
    for (const el of [...layers, document.body]) {
      const light = brightness(getComputedStyle(el).backgroundColor);
      if (light === null) continue;
      tone = light < 128 ? "dark" : "light";
      break;
    }
    if (html.getAttribute("data-redact-tone") !== tone) html.setAttribute("data-redact-tone", tone);
  }

  /* ---------------------------------------------------------------- Settings */

  /** The site in the address bar, also from inside a frame. */
  function siteKey() {
    const top = [...location.ancestorOrigins].at(-1) ?? location.origin; // "null" if that page is sandboxed
    if (top.startsWith("http")) return new URL(top).hostname;
    return location.protocol === "file:" || top.startsWith("file:") ? "local-file" : location.hostname;
  }

  function apply() {
    active = settings.enabled !== false && !settings.disabledSites?.includes(siteKey()); // in doubt, cover
    html.toggleAttribute("data-redact-off", !active);
    html.toggleAttribute("data-redact-full", settings.fullBlackout);
    html.toggleAttribute("data-redact-hatch", settings.hatchTape);
    html.setAttribute("data-redact-scope", settings.scope);
    html.setAttribute("data-redact-face", settings.face);
    html.setAttribute("data-redact-palette", settings.palette);
    if (settings.palette !== "auto") html.removeAttribute("data-redact-tone");
    toneSoon(0);
    updateSheet();
    if (active) {
      // Look at everything again: nobody did while this was off, and another scope covers other elements
      seen = new WeakSet();
      fontStyles = new WeakMap();
      coverShadows(html);
      inspectSoon(html);
    }
    report();
  }

  // A PDF, a picture or a video fills its tab with something no font can change
  const hasText = !/^(application\/pdf$|image\/|video\/|audio\/)/.test(document.contentType);

  /** The badge says ON only for a tab whose own content script says so. */
  function report() {
    if (window === window.top) chrome.runtime?.sendMessage?.({ type: "redact:state", active: active && hasText })?.catch(() => {});
  }

  chrome.runtime?.onMessage?.addListener((message, _sender, reply) => {
    if (message?.type === "redact:ask" && window === window.top) reply({ hasText });
  });
  chrome.storage.local.get(settings).then((stored) => {
    Object.assign(settings, stored);
    apply();
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    for (const [key, { newValue }] of Object.entries(changes)) {
      if (key in settings) settings[key] = newValue ?? globalThis.REDACT_DEFAULTS[key];
    }
    apply();
  });

  updateSheet();
  coverShadows(html);
  inspectSoon(html);
  watch(document);
  addEventListener("load", () => toneSoon(0));
  addEventListener("pageshow", (event) => event.persisted && report()); // back from the back/forward cache
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => toneSoon(0));
  // Theme switches usually flip a class or a style on <html> or <body>
  const theme = new MutationObserver(() => toneSoon(0));
  const themeAttributes = { attributes: true, attributeFilter: ["class", "style", "data-theme", "data-color-mode", "data-bs-theme"] };
  theme.observe(html, themeAttributes);
  document.addEventListener("DOMContentLoaded", () => {
    coverShadows(html);
    toneSoon(0);
    if (document.body) theme.observe(document.body, themeAttributes); // an SVG file has none
  });
})();
