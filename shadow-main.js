// Redact Mono Everywhere: runs in the page's own world, before its scripts.
// The content script can't see a shadow root being attached, or its list of styles being replaced, which
// drops the one we added. Lit, for one, sets that list right after attaching. So say when either happens.
(() => {
  const GUARD = Symbol.for("__redact_mono_shadow_hook__");
  if (window[GUARD]) return;
  window[GUARD] = true;

  const { dispatchEvent } = EventTarget.prototype; // a component may have one of its own
  const tell = (host) => dispatchEvent.call(host, new CustomEvent("redact-shadow", { bubbles: true, composed: true }));

  const { attachShadow } = Element.prototype;
  Element.prototype.attachShadow = function (init) {
    const root = attachShadow.call(this, init);
    tell(this);
    return root;
  };

  const styles = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, "adoptedStyleSheets");
  Object.defineProperty(ShadowRoot.prototype, "adoptedStyleSheets", {
    ...styles,
    set(list) {
      styles.set.call(this, list);
      tell(this.host);
    },
  });
})();
