# Redact Mono Everywhere

Share your screen without sharing your keys. API keys, passwords, recovery phrases, private keys, emails, card numbers and IPv4 addresses turn into black bars on every page.

It's on as soon as you install it. **Before you share, check for the red ON badge.** Alt+Shift+R switches it off when you need to read a key, and on again.

![The same chat twice. On the left every secret is readable, on the right each one is a black bar.](store/screenshot-1.png)

A font does the covering, not a script: the extension switches pages to [Redact Mono and Redact Sans](https://github.com/edeyow/redact-mono), which draw a bar where a secret would be. The text on the page never changes.

## Install

1. Download [**redact-mono-extension.zip**](https://github.com/edeyow/redact-mono-extension/releases/latest/download/redact-mono-extension.zip) and unzip it.
2. Open `chrome://extensions` and switch on **Developer mode**.
3. Click **Load unpacked** and pick the unzipped folder.
4. Reload the tabs that were already open. They aren't covered until you do.

Works in Chrome, Edge and Brave, version 119 or later. Other Chromium browsers such as Arc should work too.

## Use

A red **ON** badge means it's working on this tab. No badge means it isn't.

| In the popup | What it does |
| --- | --- |
| **Redact Everywhere** | On from the start. The same switch as Alt+Shift+R. Click the shortcut to change it. |
| **This site** | Leaves one site alone. |
| **Whole Page / Code & Inputs** | Covers everything, or only code, terminals and the fields you type in. |
| **Sans / Mono** | The font for ordinary text. Sans keeps chats and feeds looking normal. Code is always Mono. |
| **Total Blackout** | Also hides what is normally left readable: `sk-`, `0xac09`, the last four digits of a card. |
| **Classified Tape** | Striped bars. |
| **Test Page** | A page full of fake secrets, to see it work. |

## What it can't cover

It changes how text is drawn. Anything that isn't ordinary text on a web page stays readable:

- **A key that wraps onto a second line. This is the one to watch for.** Chrome draws every line on its own, so the font loses track of the key. The rest of it shows, and with a key that has hyphens, like `sk-proj-…`, often all of it. Long keys in a chat or a narrow column wrap all the time. Before you share, widen the window or zoom out until the key fits on one line.
- **A name and a value that aren't one piece of text.** Chrome draws a bold *Password:* apart from a plain `hunter2`, and a label apart from the table cell, field or chip next to it. Then only secrets with a shape of their own are covered, like `sk-…` or an email. Bold and italics inside a code block are fine, because the extension evens them out.
- **Text that a page redraws with CSS.** In capitals, `sk-` turns into `SK-`, and the font goes by the exact letters. Passwords with a name in front, emails and cards still work there. Nothing works in small caps, in a first line with its own font, or right behind an enlarged first letter: Chrome draws those in pieces.
- **Other alphabets and emoji in a password.** Chrome draws them separately, so they stay readable, and so does what comes after. Accents like é are fine.
- **Keys on several lines,** like an SSH key or a `.pem` file. The font sees one line at a time.
- **Text in a few web components and widgets,** like the headings in some component libraries, or anything with `all: initial !important`. They can force a font on their text in ways the extension can't overrule or notice.
- **Formatted text in an editor,** like a quoted email in your reply, if it insists on its own font with `!important`. The extension changes nothing in there, because that would end up in what you send.
- **Text painted on a canvas:** Google Docs and Sheets, Figma, and the terminal in VS Code for the Web.
- **Images, videos and PDFs,** and the text in charts that bring their own font.
- **Places extensions can't enter:** Chrome's own pages and the Chrome Web Store. Incognito windows and files from your disk only work once you allow them in the extension's details.
- **Everything outside the page:** the address bar, autofill suggestions, tab titles, notifications, other apps, DevTools.
- **Symbols in a password without quotes.** The bar stops at the first space, quote, bracket, comma, semicolon, `|` or `\`, so `password: ab(cd)` shows `(cd)`. In quotes they're covered, unless the password starts with a space, another quote, or punctuation like a dot or a closing bracket.
- **Secrets it can't recognize,** like "my password is hunter2", `pw: hunter2`, `password = hunter2` with spaces and no quotes, or a random string without a name in front.
- **Copies.** Copy and paste, View Source and screen readers still get the real text.

So look over the page once before you share it. If a key was ever on screen uncovered, replace it.

## Privacy

Chrome will warn that this extension can "read and change all your data on all websites". It needs that to change the font everywhere, because you never know which tab has the key in it.

- It makes no network requests. The fonts are inside the extension.
- It collects nothing. Your settings stay in this browser (`storage`), and the popup reads the current tab's address to show the site name (`activeTab`).
- It looks at an element's text only to tell icon fonts from words, and never keeps or sends any of it.

## Development

The fonts come from [redact-mono](https://github.com/edeyow/redact-mono). With that repo cloned next to this one:

| Script | |
| --- | --- |
| `scripts\sync-font.bat` | Copies freshly built fonts into `fonts/`. |
| `scripts\package.bat` | Checks everything the store checks and builds the zip. Stops if a font is out of date. |
| `tests\leaks.bat` | Opens a real browser, looks for readable secrets pixel by pixel, and checks the shortcut, the badge and the popup. The first run downloads that browser. |

Text, images and answers for the Chrome Web Store are in [`store/`](store/LISTING.md).

## License

Code: [MIT](LICENSE). Fonts: [SIL Open Font License 1.1](fonts/OFL.txt), based on Geist and Geist Mono by Vercel.
