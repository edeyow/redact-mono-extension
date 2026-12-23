// Redact Mono Everywhere — MAIN world Shadow DOM hook (runs at document_start).
// Patches Element.prototype.attachShadow so newly attached open & closed shadow roots
// notify the isolated-world content script immediately with zero DOM mutation.
(() => {
  const GUARD = Symbol.for("__redact_mono_shadow_hook__");
  if (window[GUARD]) return;
  window[GUARD] = true;

  const EVENT_NAME = "__redact_mono_shadow__";
  const origAttachShadow = Element.prototype.attachShadow;
  if (typeof origAttachShadow !== "function") return;

  Element.prototype.attachShadow = function attachShadowPatched(init) {
    const root = origAttachShadow.call(this, init);
    try {
      this.dispatchEvent(
        new CustomEvent(EVENT_NAME, {
          bubbles: true,
          composed: true
        })
      );
    } catch {
      // Ignore if host cannot dispatch events in exotic custom element states.
    }
    return root;
  };
})();
