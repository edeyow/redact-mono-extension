# Redact Mono Everywhere

**One-click & `Alt+Shift+R` Chrome extension that applies [Redact Mono](https://github.com/edeyow/redact-mono) to any webpage before screen-sharing, recording a Loom, or livestreaming — black-barring API keys, JWTs, `.env` secrets, `0x` private keys, emails, credit cards, SSNs, and IP addresses with zero DOM mutation.**

No regex scraping. No content rewriting. No backend. Just a 43 KB OpenType `GSUB` + `COLR`/`CPAL` color font toggled at the CSS layer, instant across tabs, iframes, and open/closed Shadow DOM.

---

## Install (30 Seconds)

1. **Download the latest release zip:**
   [**`redact-mono-extension.zip`**](https://github.com/edeyow/redact-mono-extension/releases/latest/download/redact-mono-extension.zip) and unzip it anywhere on your machine.
   *(Or clone this repo directly — `manifest.json` lives at the repo root.)*
2. Open **`chrome://extensions`** in Chrome, Brave, Arc, Edge, or Chromium (119+).
3. Toggle **Developer mode** ON (top right).
4. Click **Load unpacked** and select the unzipped `redact-mono-extension` folder.
5. Pin **Redact Mono Everywhere** to your toolbar so you can always see the red **`ON`** badge before sharing your screen.

---

## Panic Hotkey (`Alt+Shift+R`)

- Press **`Alt+Shift+R`** on any tab to arm or disarm redaction globally in one keystroke — no page reload required.
- When armed, the toolbar icon displays a bold red **`ON`** badge so you always know you are safe to screen-share. When disarmed (or paused on the current site), the badge clears immediately.
- Want a different shortcut? Click the **`Alt+Shift+R`** pill inside the popup (or visit `chrome://extensions/shortcuts`).

---

## Features

- **Two Smart Scopes**
  - **Whole Page** — Redacts secrets everywhere (dashboards, emails, logs, docs, code blocks, inputs) while preserving icon fonts (Font Awesome, Material Symbols, Codicons, PUA glyphs), SVGs, and KaTeX/MathJax.
  - **Code & Inputs** — Applies Redact Mono *only* to `<code>`, `<pre>`, `<input>`, `<textarea>`, `[contenteditable]`, Monaco/VS Code Web, Ace, CodeMirror, xterm web terminals, GitHub code views, and computed-monospace UI elements so normal page prose keeps its original typography.
- **Per-Site Pause** — Pause redaction on a single hostname without disarming the rest of your browser. Works across nested iframes via `ancestorOrigins`.
- **OpenType Modes (`GSUB`)**
  - **Smart Prefix (`calt`, default)** — Keeps recognizable prefixes (`sk-`, `ghp_`, `0xac09`, `postgres://`) and the last 4 card/SSN digits readable while black-barring the secret payload.
  - **Total Blackout (`ss01`)** — Blacks out prefixes, separators, and trailing card/SSN digits too.
  - **Classified Tape (`ss02`)** — Replaces solid bars with seamlessly tiling 45° diagonal security-hatch stripes.
- **Built-in `CPAL` Color Palettes** — Switch live between **Auto** (light/dark aware), **CIA Ink** (`#0D0D0D`), **Terminal Chalk** (`#ECECE8`), **Classified Red** (`#C81E1E`), and **Stealth Amber** (`#16161A` + `#F59E0B` hazard rails) — complete with a live Redact Mono preview strip right inside the popup.
- **Open & Closed Shadow DOM Support** — Patches `Element.prototype.attachShadow` at `document_start` and adopts a synced `CSSStyleSheet` across Shadow DOM components (AWS, Vercel, Cloudflare, GitHub, Reddit, Discord).
- **Built-in Smoke Test** — Click **Test Page** in the popup to verify every secret pattern, Shadow DOM widget, icon-font guard, and negative control live.

---

## Privacy Guarantee

- **Zero network requests** — The `RedactMono-Regular.woff2` font is bundled locally inside `fonts/`. The extension never phones home or loads remote assets.
- **Zero DOM text mutation** — Your page text, form inputs, and `.env` editors are never read, rewritten, or sent anywhere. Redaction happens purely inside Chromium's HarfBuzz font shaper.
- **Zero telemetry** — Settings live strictly in local browser storage (`chrome.storage.local`).
- **Minimal permissions** — Requests only `storage` (save your toggle/palette preferences) and `activeTab` (show the current site's hostname in the popup).

---

## Honest Threat Model

Redact Mono Everywhere is a **visual protection layer** for live screen-shares, Looms, demos, screenshots, and shoulder-surfing:

| Protects Against (Visual Layer) | Does NOT Protect Against (Data Layer) |
| --- | --- |
| Zoom, Google Meet, Discord, Twitch & OBS screen-shares | **Clipboard copy-paste** — copying redacted text still copies the real secret |
| Accidental `.env`, Stripe/AWS console, or log leaks on camera | **DevTools / View Source / DOM inspection** — underlying text nodes are untouched |
| PNG / JPEG screenshots & MP4 recordings | **Vector PDF exports & screen readers** — underlying Unicode remains intact |
| Coffee-shop & conference shoulder-surfing | **Hard line-wraps mid-secret** — OpenType shaping resets across line breaks |

Always rotate exposed credentials and use proper secret managers for data-layer security.

---

## Development & Syncing the Font

The compiled font lives in [`fonts/RedactMono-Regular.woff2`](./fonts/RedactMono-Regular.woff2), built from the upstream [**Redact Mono**](https://github.com/edeyow/redact-mono) repository ([live interactive playground](https://edeyow.github.io/redact-mono/)).

If you have both repos checked out side by side:

```powershell
# Copy the freshly built WOFF2 + OFL.txt from ../redact-mono/dist
.\scripts\sync-font.ps1
```

---

## License

- Extension source code: **MIT License** (see [`LICENSE`](./LICENSE)).
- Bundled font (`fonts/RedactMono-Regular.woff2`): **SIL Open Font License 1.1** (see [`fonts/OFL.txt`](./fonts/OFL.txt)), based on Geist Mono by Vercel.
