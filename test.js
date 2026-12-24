// Smoke test page helper (external script to satisfy MV3 extension page CSP).
(() => {
  // When opened via chrome-extension://<id>/test.html, Chrome does not auto-inject
  // content_scripts, so load shadow-main.js & content.js directly for full live testing.
  if (location.protocol === "chrome-extension:") {
    const loadScript = (src, cb) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = cb;
      document.head.appendChild(s);
    };
    loadScript("shadow-main.js", () => {
      loadScript("defaults.js", () => loadScript("content.js", mountShadowWidgets));
    });
  } else {
    mountShadowWidgets();
  }

  function mountShadowWidgets() {
    const openHost = document.getElementById("open-shadow-host");
    if (openHost && !openHost.shadowRoot) {
      const sr = openHost.attachShadow({ mode: "open" });
      sr.innerHTML = `
        <style>
          .box {
            padding: 10px 12px;
            background: #0a0a0d;
            border: 1px solid #25252e;
            border-radius: 6px;
            color: #ececf0;
            font-size: 13px;
          }
          code { font-family: ui-monospace, monospace; }
        </style>
        <div class="box">
          <strong>Open Shadow DOM:</strong>
          <code>sk_test_shadowOpen9xK2mP</code>
        </div>
      `;
    }

    const closedHost = document.getElementById("closed-shadow-host");
    if (closedHost && !closedHost.dataset.mounted) {
      closedHost.dataset.mounted = "1";
      const sr = closedHost.attachShadow({ mode: "closed" });
      sr.innerHTML = `
        <style>
          .box {
            padding: 10px 12px;
            background: #0a0a0d;
            border: 1px solid #25252e;
            border-radius: 6px;
            color: #ececf0;
            font-size: 13px;
          }
          code { font-family: ui-monospace, monospace; }
        </style>
        <div class="box">
          <strong>Closed Shadow DOM:</strong>
          <code>ghp_shadowClosed7xK9mPq2vL4nR8tW3yZ</code>
        </div>
      `;
    }
  }
})();
