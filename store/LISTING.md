# Chrome Web Store listing

Run `scripts\package.bat`, then upload `redact-mono-extension.zip` in the [developer dashboard](https://chrome.google.com/webstore/devconsole). The name and summary come from `manifest.json`. Everything below gets pasted by hand.

## Store listing

**Category:** Privacy & Security · **Language:** English

**Description**

```
Share your screen without sharing your keys. API keys, passwords, recovery phrases, private keys, emails, card numbers and IPv4 addresses turn into black bars on every page.

It's on as soon as you install it. Before you share, check for the red ON badge. Alt+Shift+R switches it off when you need to read a key, and on again.

WHAT IT COVERS
• API keys and tokens: OpenAI, Anthropic, Stripe, GitHub, AWS, Google, Slack and more
• Values in .env files, JSON, YAML and HTTP headers
• Recovery phrases and private keys, Ethereum and Solana
• Database URLs, webhooks and bot tokens
• Emails, card numbers, US Social Security numbers and IPv4 addresses

HOW IT WORKS
A font does the covering. The extension switches pages to Redact Sans, and code to Redact Mono, which draw a bar where a secret would be. The text on the page never changes, so nothing breaks, and switching it off brings everything back without a reload.

A red ON badge tells you it's working on this tab. No badge means it isn't.

WHAT IT CAN'T COVER
• A key that wraps onto a second line. Chrome draws each line on its own, so the rest of the key shows, and sometimes all of it. Widen the window until it fits on one line before you share.
• A password that isn't one piece of text with its name, like a plain password behind a bold "Password:", or one in the table cell or field next to its label.
• Keys that a page shows in capitals, and anything in small caps, in a first line with its own font or right behind an enlarged first letter.
• Other alphabets and emoji in a password. Accents are fine.
• Keys on several lines, like an SSH key or a .pem file.
• Text in a few web components, widgets and charts, and formatted text inside an editor, if it insists on its own font.
• Text painted on a canvas, like Google Docs, and images, videos and PDFs.
• Chrome's own pages and the Chrome Web Store. Incognito windows and files from your disk only work once you allow them in the extension's details.
• Everything outside the page: the address bar, autofill suggestions, tab titles, notifications and other apps.
• The rest of a password after a space, bracket, comma or semicolon, unless the password is in quotes.
• Secrets it can't recognize, like "my password is hunter2", "pw: hunter2", "password = hunter2" with spaces and no quotes, or a random string without a name in front.
• Copy and paste, View Source and screen readers still get the real text.
So look over the page once before you share it. If a key was ever on screen uncovered, replace it.

PRIVATE BY DESIGN
No network requests, no accounts, no tracking. The fonts are inside the extension. Open source: github.com/edeyow/redact-mono-extension
```

**Images:** `store/screenshot-1.png`, `store/screenshot-2.png` (1280×800) and `store/promo-440x280.png`. The store takes the icon from the zip.

**Website:** https://edeyow.github.io/redact-mono/ · **Support:** https://github.com/edeyow/redact-mono-extension/issues

## Privacy

**Single purpose:** Hides secrets on web pages by showing the pages in a font that draws black bars over them.

**Why it needs `storage`:** To remember the settings in the popup: on or off, bar color, font, and the sites you paused.

**Why it needs `activeTab`:** So the popup can show the name of the current site next to its switch.

**Why it needs access to all sites:** The font has to be on every page before a secret shows up on it, and nobody knows in advance which page that is. The content script adds a stylesheet, marks icons and code, and notices new web components. It never collects or sends page content.

**Remote code:** No. All scripts and fonts are in the package.

**Data usage:** Leave every box in the first group empty, and tick all three statements below it.

**Privacy policy URL:** https://github.com/edeyow/redact-mono-extension#privacy

Extensions with access to all sites get a closer look, so the first review can take longer than usual.

## GitHub release

After merging to `main`, so the download links on the website and in the README get the new version:

```powershell
gh release create v1.1.0 redact-mono-extension.zip --title "Redact Mono Everywhere v1.1.0" --generate-notes
```
