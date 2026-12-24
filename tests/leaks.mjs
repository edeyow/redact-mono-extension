// Opens real pages in Chromium with the extension loaded and looks for readable secrets.
// Text is painted pure red and the bars are not, so red pixels where a secret sits mean it can be read.
//
//   cd tests
//   npm install --no-package-lock
//   npx playwright install chromium
//   npm test
import http from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { PNG } from "pngjs";

const extension = fileURLToPath(new URL("..", import.meta.url));

// Fake secrets, put together here so no secret scanner trips over this file. S marks what must be hidden.
const S = (text) => `<span class="s">${text}</span>`;
const key = `${"sk"}-${S("proj-9xK2mPq8vL4nR7tW3yZ1")}`;
const token = `${"gh"}p_${S("7xK9mPq2vL4nR8tW3yZ1aB5c")}`;
const page = (body, style = "") =>
  `<!doctype html><meta charset="utf-8"><style>* { color: #f00 } body { font: 15px/22px Arial; background: #fff; ${style} }</style><body>${body}`;
const component = `<style>p { font-family: Arial }</style><p>${token}</p>`; // real components set their own font

const PAGES = {
  "a sentence": page(`<p>my key is ${key} lol</p>`),
  "a link and bold text": page(`<p>mail <a href="#">${S("sam@acme.dev")}</a></p><p><b>${S("founder@startup.io")}</b></p>`),
  "tight letter-spacing": page(`<p style="letter-spacing: -.02em">${token}</p>`),
  "text-rendering: optimizeSpeed": page(`<p style="text-rendering: optimizeSpeed">${token}</p>`),
  "a code block": page(`<pre>DB_PASSWORD=${S("hunter2hunter2")}\nMNEMONIC="${S("abandon ability able about")}"</pre>`),
  "an editor with no-break spaces": page(`<div class="monaco-editor"><span>password:&nbsp;</span>${S("hunter2hunter2")}</div>`),
  "an input and a textarea": page(`<input size="40" value="${"gh"}p_7xK9mPq2vL4nR8tW3yZ1"><br><textarea cols="40" rows="1">${"gh"}p_7xK9mPq2vL4nR8tW3yZ1</textarea>`),
  "an open shadow root": page(`<div id="h"></div><script>h.attachShadow({ mode: "open" }).innerHTML = \`${component}\`</script>`),
  "a closed shadow root": page(`<div id="h"></div><script>(window.closed_ = h.attachShadow({ mode: "closed" })).innerHTML = \`${component}\`</script>`),
  "a late shadow root inside two closed ones": page(`<div id="h"></div><script>const attach = (host) => { const root = host.attachShadow({ mode: "closed" }); root.innerHTML = "<div></div>"; return root; }; const inner = attach(attach(h).firstChild); setTimeout(() => ((window.closed_ = attach(inner.firstChild)).innerHTML = \`${component}\`), 300)</script>`),
  "a component that brings its own styles, like Lit does": page(`<script>const [plain, theme] = ["p { font-family: Arial }", "@layer own { p { font-family: Arial !important } }"].map((css) => { const own = new CSSStyleSheet(); own.replaceSync("* { color: #f00 }" + css); return own; }); customElements.define("x-key", class extends HTMLElement { connectedCallback() { const root = this.attachShadow({ mode: "open" }); root.adoptedStyleSheets = [plain]; queueMicrotask(() => (root.innerHTML = '<p>${token}</p>')); if (this.id) setTimeout(() => (root.adoptedStyleSheets = [theme]), 300); } })</script><x-key></x-key><x-key id="themed"></x-key>`),
  "text that arrives while its surroundings change": page(`<div id="a"><b></b></div><div id="z"></div><div id="h"></div><script>const root = (window.closed_ = h.attachShadow({ mode: "closed" })); root.innerHTML = "<style>@layer own { p { font-family: Arial !important } }</style><div></div>"; setTimeout(() => { a.insertAdjacentHTML("beforeend", '<p style="font-family: Arial !important">${token}</p>'); z.append(a); root.querySelector("div").innerHTML = '<p>${token}</p>'; root.adoptedStyleSheets = [...root.adoptedStyleSheets]; }, 300)</script>`),
  "styles a page insists on, set later": page(`<p id="a">${token}</p><p id="b">${token}</p><script>setTimeout(() => { a.style.setProperty("font-family", "Arial", "important"); b.style.setProperty("font-feature-settings", '"calt" 0', "important"); }, 300)</script>`),
  "a parent whose font changes later": page(`<p id="a">PASSWORD=<i style="font-style: normal">hunt${S("er2hunter2")}</i></p><p id="b" style="font-family: monospace">PASSWORD=<span>hunt${S("er2hunter2")}</span></p><script>setTimeout(() => { a.style.setProperty("font-family", "monospace", "important"); b.style.setProperty("font-family", "Arial", "important"); }, 300)</script>`),
  "a quoted password with accents and brackets": page(`<p>PASSWORD="${S("(café) d'or – 50€")}"</p>`),
  "page styles marked !important": page(`<style>@layer page { p { font-family: Arial !important } }</style><p>${token}</p><p style='font-feature-settings: "calt", "tnum" !important; font-palette: normal !important'>${token}</p><p>${"gh"}p_<span class="s" style="font-family: Arial !important">7xK9mPq2vL4nR8tW3yZ1</span></p>`),
  "break points inside a long word, like Gmail adds": page(`<p>${"gh"}p_${S("7xK9mPq2vL4n")}<wbr>${S("R8tW3yZ1aB5c")}</p>`),
  "a bold key name in a code block": page(`<pre><b>"password"</b>: "${S("hunter2hunter2")}"\n<b style="font-weight: 700 !important">"password"</b>: "${S("hunter2hunter2")}"</pre>`),
  "monospace set by an id": page(`<style>#log { font-family: monospace }</style><div>words</div><div id="log">${token}</div>`),
  "the end of a 12,000-element page": page(`<div style="height: 60px; overflow: hidden">${"<i>x</i>".repeat(12000)}</div><div><template shadowrootmode="open">${component}</template></div>`),
  "an icon that turned into text": page(`<style>@font-face { font-family: "My Icons"; src: local("Arial") } b { font-family: "My Icons" }</style><b id="b">home</b><script>setTimeout(() => (b.innerHTML = '${S("sam@acme.dev")}'), 300)</script>`),
  "an email body (srcdoc frame)": page(`<iframe width="500" height="60" srcdoc='${page(key).replaceAll("'", "&#39;")}'></iframe>`),
  "a frame written by a script": page(`<iframe id="f" width="500" height="60"></iframe><script>f.contentDocument.write(\`${page(key)}\`); f.contentDocument.close()</script>`),
  "a blob: frame": page(`<iframe id="f" width="500" height="60"></iframe><script>f.src = URL.createObjectURL(new Blob([\`${page(key)}\`], { type: "text/html" }))</script>`),
  "a frame from another site": page(`<iframe width="500" height="60" src="http://localhost:PORT/${encodeURIComponent("a sentence")}"></iframe>`),
  "a page that blocks other fonts": page(`<p>${key}</p>`),
};
// With Total Blackout on
const card = `4242-4242-4242-${S("4242")}`;
const BLACKOUT = {
  "Total Blackout: the last four digits of a card": page(`<p>${card}</p>`),
  "Total Blackout: the same, where the page insists on its own font features": page(`<p style='font-feature-settings: "calt" 1 !important'>${card}</p><p id="a">${card}</p><script>setTimeout(() => a.style.setProperty("font-feature-settings", '"calt" 1, "ss01" 0', "important"), 300)</script>`),
};
const LIMITS = {
  "a bold name in front of a plain value": page(`<p><b>Password:</b> ${S("hunter2hunter2")}</p>`),
  "a password in the next table cell": page(`<table><td>Password:</td><td>${S("hunter2hunter2")}</td></table>`),
  "a password in a field, next to its label": page(`<label>Password: <input value="a-hunter2hunter2hunter2" size="40"></label>`),
  "a key that wraps": page(`<p style="width: 170px; overflow-wrap: anywhere">${token}</p>`),
  "text in a slot, in a font the component forces on it": page(`<x-card><p>${token}</p></x-card><script>setTimeout(() => { const own = new CSSStyleSheet(); own.replaceSync("@layer own { ::slotted(p) { font-family: Arial !important } }"); customElements.define("x-card", class extends HTMLElement { connectedCallback() { const root = this.attachShadow({ mode: "open" }); root.adoptedStyleSheets = [own]; setTimeout(() => (root.innerHTML = "<slot></slot>"), 100); } }); }, 200)</script>`),
  "a component that puts other styles first later": page(`<x-late></x-late><script>customElements.define("x-late", class extends HTMLElement { connectedCallback() { const root = this.attachShadow({ mode: "open" }); root.innerHTML = '${component}'; const own = new CSSStyleSheet(); own.replaceSync("@layer own { p { font-family: Arial !important } }"); setTimeout(() => root.adoptedStyleSheets.unshift(own), 300); } })</script>`),
  "text in an editor that insists on its own font": page(`<div contenteditable="true"><p style="font-family: Arial !important">${token}</p></div>`),
  "an element that resets everything": page(`<p style="all: initial !important; color: #f00 !important">${token}</p>`),
  "a key in small caps": page(`<p style="font-variant: small-caps">${token}</p>`),
  "a first line in its own font": page(`<style>p::first-line { font-family: Arial }</style><p>${token}</p>`),
  "a key behind an enlarged first letter": page(`<style>p::first-letter { font-size: 24px }</style><p>${token}</p>`),
  "a key in CSS capitals": page(`<p style="text-transform: uppercase">${key}</p>`),
  "another alphabet in a password": page(`<p>PASSWORD="${S("пароль 123")}"</p>`),
  "text on a canvas": page(`<canvas id="c" class="s" width="400" height="30"></canvas><script>const x = c.getContext("2d"); x.fillStyle = "#f00"; x.font = "16px Arial"; x.fillText("a secret", 4, 20)</script>`),
};

const FILES = {
  "file.pdf": ["application/pdf", "JVBERi0xLjEKMSAwIG9iago8PC9UeXBlL0NhdGFsb2cvUGFnZXMgMiAwIFI+PgplbmRvYmoKMiAwIG9iago8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PgplbmRvYmoKMyAwIG9iago8PC9UeXBlL1BhZ2UvUGFyZW50IDIgMCBSL01lZGlhQm94WzAgMCAyMDAgMjAwXT4+CmVuZG9iagp0cmFpbGVyCjw8L1Jvb3QgMSAwIFI+Pgo="],
  "image.gif": ["image/gif", "R0lGODlhAQABAAAAACw="],
};

const server = http.createServer((request, response) => {
  const name = decodeURIComponent(request.url.slice(1));
  if (FILES[name]) return response.writeHead(200, { "content-type": FILES[name][0] }).end(Buffer.from(FILES[name][1], "base64"));
  const headers = { "content-type": "text/html; charset=utf-8" };
  if (name.includes("blocks other fonts")) headers["content-security-policy"] = "default-src 'none'; style-src 'unsafe-inline'; font-src 'none'";
  response.writeHead(200, headers).end((PAGES[name] ?? BLACKOUT[name] ?? LIMITS[name] ?? "").replace("PORT", server.address().port));
});
await new Promise((ready) => server.listen(0, ready));

const profile = mkdtempSync(join(tmpdir(), "redact-"));
const browser = await chromium.launchPersistentContext(profile, {
  channel: "chromium",
  viewport: { width: 700, height: 300 },
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const worker = browser.serviceWorkers()[0] ?? (await browser.waitForEvent("serviceworker"));

/** Count red pixels where the secrets of one page are, frames and shadow roots included. */
async function readable(name) {
  const tab = await browser.newPage();
  await tab.goto(`http://127.0.0.1:${server.address().port}/${encodeURIComponent(name)}`);
  await tab.waitForTimeout(700);
  let red = 0;
  let found = 0;
  for (const frame of tab.frames()) {
    const inset = frame === tab.mainFrame() ? { x: 0, y: 0 } : await (await frame.frameElement()).boundingBox();
    const border = frame === tab.mainFrame() ? 0 : 2;
    const boxes = await frame.evaluate(() => {
      const roots = [document, window.closed_, ...[...document.querySelectorAll("*")].map((el) => el.shadowRoot)].filter(Boolean);
      const spots = roots.flatMap((root) => [...root.querySelectorAll(".s, input, textarea")]);
      return spots.flatMap((el) => {
        el.scrollIntoView({ block: "center" });
        // In a field, skip the prefix that stays readable
        const field = "value" in el;
        return [...el.getClientRects()].map((r) => ({ x: r.x + (field ? 40 : 1), y: r.y + 3, width: field ? 130 : r.width - 2, height: r.height - 6 }));
      });
    });
    for (const box of boxes) {
      found += 1;
      const clip = { ...box, x: box.x + inset.x + border, y: box.y + inset.y + border };
      const { data } = PNG.sync.read(await tab.screenshot({ clip }));
      for (let i = 0; i < data.length; i += 4) if (data[i] > 150 && data[i + 1] < 110 && data[i + 2] < 110) red += 1;
    }
  }
  await tab.close();
  return found ? red : Infinity; // a page without secrets tests nothing
}

let failed = 0;
for (const face of ["sans", "mono"]) {
  for (const [pages, fullBlackout] of [[BLACKOUT, true], [PAGES, false]]) {
    await worker.evaluate((settings) => chrome.storage.local.set(settings), { face, fullBlackout });
    const results = await Promise.all(Object.keys(pages).map(async (name) => [name, await readable(name)]));
    for (const [name, red] of results) {
      if (red > 12) failed += 1;
      console.log(`${red > 12 ? "READABLE" : "covered "}  ${face}  ${name}`);
    }
  }
}
// A fresh install is on. The shortcut switches it off and on again, and the badge says so each time.
const tab = await browser.newPage();
await tab.goto(`http://127.0.0.1:${server.address().port}/${encodeURIComponent("a sentence")}`);
for (const [step, badge, covered] of [["fresh install", "ON", true], ["shortcut", "", false], ["shortcut again", "ON", true]]) {
  if (step !== "fresh install") await worker.evaluate(() => chrome.commands.onCommand.dispatch("toggle-redact"));
  await tab.waitForTimeout(400);
  const shown = await worker.evaluate(async () => chrome.action.getBadgeText({ tabId: (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].id }));
  const works = shown === badge && (await readable("a sentence")) <= 12 === covered;
  if (!works) failed += 1;
  console.log(`${works ? "ok      " : "WRONG   "}  ${step}: badge "${shown}", ${covered ? "covered" : "readable"}`);
}
await tab.close();

// The popup has to say what the badge says, and both have to be true
const site = `http://127.0.0.1:${server.address().port}/`;
const local = join(profile, "local.html");
writeFileSync(local, "<p>words");
const PAUSED = { disabledSites: ["127.0.0.1"] };
const STATES = [
  // what, settings, address, popup, badge
  ["an ordinary page", {}, site, "ARMED", "ON"],
  ["a site you paused", PAUSED, site, "PAUSED ON THIS SITE", ""],
  ["switched off", { enabled: false }, site, "STANDBY", ""],
  ["a PDF", {}, `${site}file.pdf`, "CAN'T COVER THIS PAGE", ""],
  ["a picture", {}, `${site}image.gif`, "CAN'T COVER THIS PAGE", ""],
  ["a local file", {}, pathToFileURL(local).href, "ARMED", "ON"],
  ["one of Chrome's own pages", {}, "chrome://version/", "CAN'T COVER THIS PAGE", ""],
  // No content script answers in Chrome's own page, just like in these tabs
  ["a tab from before the install", {}, "chrome://version/", "RELOAD TAB TO COVER IT", "", site],
  ["the same on a site you paused", PAUSED, "chrome://version/", "PAUSED ON THIS SITE", "", site],
  ["the Chrome Web Store", {}, "chrome://version/", "CAN'T COVER THIS PAGE", "", "https://chromewebstore.google.com/"],
  ["a local file without access to files", {}, "chrome://version/", "CAN'T COVER THIS PAGE", "", "file:///C:/secrets.html"],
];
for (const [what, settings, address, label, badge, pretend] of STATES) {
  await worker.evaluate((next) => chrome.storage.local.set(next), { enabled: true, disabledSites: [], ...settings });
  const tab = await browser.newPage();
  await tab.goto(address).catch(() => {}); // a PDF counts as a download to Playwright
  await tab.waitForTimeout(400);
  const [id, shown] = await worker.evaluate(async () => {
    const [{ id }] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return [id, await chrome.action.getBadgeText({ tabId: id })];
  });
  // The popup, opened as a page. It asks for the active tab, and gets the one above.
  const popup = await browser.newPage();
  await popup.addInitScript((active) => {
    chrome.tabs.query = async () => [active];
    chrome.extension.isAllowedFileSchemeAccess = async () => false;
  }, { id, url: pretend ?? address });
  await popup.goto(new URL("popup.html", worker.url()).href);
  await popup.waitForTimeout(300);
  const said = await popup.locator("#status-label").textContent();
  const right = said === label && shown === badge;
  if (!right) failed += 1;
  console.log(`${right ? "ok      " : "WRONG   "}  ${what}: popup "${said}", badge "${shown}"${right ? "" : `, expected "${label}" and "${badge}"`}`);
  await popup.close();
  await tab.close();
}
await worker.evaluate(() => chrome.storage.local.set({ enabled: true, disabledSites: [] }));

// These are in the README. If one of them ever comes back covered, take it out there.
for (const name of Object.keys(LIMITS)) console.log(`${(await readable(name)) > 12 ? "known limit" : "COVERED NOW"}  ${name}`);

// Without the extension everything has to show up as readable, or this test sees nothing
await worker.evaluate(() => chrome.storage.local.set({ enabled: false }));
const blind = (await Promise.all(Object.keys({ ...PAGES, ...BLACKOUT }).map(async (name) => [name, await readable(name)]))).filter(([, red]) => red <= 12);
for (const [name] of blind) console.log(`TEST IS BLIND  ${name}`);

await browser.close();
server.close();
rmSync(profile, { recursive: true, force: true });
console.log(failed || blind.length ? "FAILED" : "Nothing to read here.");
process.exit(failed || blind.length ? 1 : 0);
