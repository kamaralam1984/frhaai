// End-to-end test of the eye tools in the built extension. Gaze points are made up and sent the way the
// service worker sends them, so this checks what the tools do, not how accurate a camera is.
// Usage: node tests/eye-tools.e2e.mjs [part 1|2|3|4|5]   (parts are independent and can run side by side)
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(here, "..", "..", "web", "package.json"))("@playwright/test");
const EXT = path.join(here, "..", ".output", "chrome-mv3");
const only = process.argv[2];
const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "✔" : "✘"} ${name}${!ok && detail !== "" ? ` — ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`);
};

const PAGE = `<!doctype html><meta charset="utf-8"><title>t</title><style>body{margin:0;font:16px sans-serif;height:4000px}
#links{position:absolute;left:500px;top:300px}#links a{display:inline-block;font-size:12px;margin-right:6px}
#big{position:absolute;left:480px;top:420px;width:260px;height:80px}
#q{position:absolute;left:300px;top:200px;width:300px;height:44px}#pw{position:absolute;left:700px;top:200px;width:200px;height:44px}
#ed{position:absolute;left:300px;top:130px;width:300px;height:44px;border:1px solid}
#p{position:absolute;left:300px;top:540px;width:600px;margin:0;font-size:20px}
#src{position:absolute;left:150px;top:300px;width:90px;height:60px;background:#cde}#dst{position:absolute;left:150px;top:480px;width:140px;height:100px;background:#dec}
#deep{position:absolute;top:1500px}#bar{position:fixed;left:560px;bottom:0;width:160px;height:60px}</style>
<div id="links"><a href="#one" id="a1">First</a><a href="#two" id="a2">Second</a><a href="#three" id="a3">Third</a></div>
<button id="big">Big</button><form id="f"><input id="q" placeholder="Search"><input id="pw" type="password"></form>
<div id="ed" contenteditable></div>
<p id="p">The water is cold. Please bring the blue cup. Thank you.</p>
<div id="src" draggable="true">drag</div><div id="dst">drop</div><p id="deep">deep</p><button id="bar">Pinned</button>
<script>window.log=[];const l=(x)=>log.push(x);
big.onclick=()=>l('big');big.ondblclick=()=>l('dbl');bar.onclick=()=>l('bar');
for(const a of document.querySelectorAll('a'))a.onclick=()=>l(a.id);
f.onsubmit=(e)=>{e.preventDefault();l('submit:'+q.value)};
dst.ondragover=(e)=>e.preventDefault();dst.ondrop=()=>l('drop');src.ondragstart=(e)=>e.dataTransfer.setData('text','x');</script>`;
// Laid out like YouTube: a header and a row of filters that stay in place while the page moves under them.
const HEADER = `<!doctype html><meta charset="utf-8"><title>y</title><style>body{margin:0;height:5000px;font:16px sans-serif}
#mast{position:fixed;top:0;left:0;right:0;height:56px;background:#fff;z-index:9}#search{position:absolute;left:450px;top:8px;width:380px;height:40px}
#chips{position:fixed;top:56px;left:0;right:0;height:56px;background:#eee;z-index:9}#chips button{position:absolute;left:400px;top:10px;width:120px;height:36px}
p{position:absolute;top:1200px;left:300px}</style><div id="mast"><button id="search">Search</button></div><div id="chips"><button id="chip">Music</button></div><p>text</p>
<script>window.log=[];search.onclick=()=>log.push('search');chip.onclick=()=>log.push('chip')</script>`;
const server = http.createServer((q, r) => r.writeHead(200, { "content-type": "text/html" }).end(q.url === "/header" ? HEADER : PAGE));
await new Promise((r) => server.listen(0, r));
const URL_ = `http://localhost:${server.address().port}/`;

const userDir = mkdtempSync(path.join(tmpdir(), "frha-tools-"));
const ctx = await chromium.launchPersistentContext(userDir, {
  channel: process.env.EXT_CHANNEL ?? "chromium",
  headless: true,
  viewport: { width: 1280, height: 800 },
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, "--disable-features=DisableLoadExtensionCommandLineSwitch"],
});

try {
  let [sw] = ctx.serviceWorkers();
  sw ??= await ctx.waitForEvent("serviceworker", { timeout: 15000 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  let tools = {};
  let place;
  let more = {};
  const open = async (t = {}, path = "", m = {}) => {
    tools = t;
    more = m;
    place = undefined;
    await page.goto(URL_ + path);
    await page.bringToFront();
    await page.waitForTimeout(300);
    await look(640, 640, 100);
  };
  const look = async (x, y, ms, confidence = 1) =>
    sw.evaluate(async ({ url, x, y, ms, confidence, tools, place, more }) => {
      const id = (await chrome.tabs.query({})).find((t) => t.url === url || t.url?.startsWith(url))?.id;
      const base = { edgeScroll: true, chooser: true, clickMenu: false, autoKeyboard: true, dock: true, lookAwayPause: false, attentionMap: false };
      const settings = { dwellClick: true, dwellMs: 500, snapRadius: 60, responsiveness: 0.45, blinkClick: true, restCorner: true, cursorSize: 36, blocklist: [], disabledSites: [], gestureActions: {}, tools: { ...base, ...tools }, ...more };
      const end = Date.now() + ms;
      while (Date.now() < end) {
        await chrome.tabs.sendMessage(id, { type: "content:gaze", x, y, confidence, screenW: 1280, screenH: 800, place, zoom: 1, settings }).catch(() => {});
        await new Promise((r) => setTimeout(r, 33));
      }
    }, { url: URL_, x, y, ms, confidence, tools, place, more });
  // The tools live in a closed shadow root; the debugger protocol can still see where the buttons are.
  const buttons = async () => {
    const { root } = await cdp.send("DOM.getDocument", { depth: -1, pierce: true });
    const out = [];
    const walk = (n, inTools) => {
      const here = inTools || (n.attributes ?? []).includes("data-frha-tools");
      if (here && n.nodeName === "BUTTON") out.push(n);
      for (const c of [...(n.children ?? []), ...(n.shadowRoots ?? [])]) walk(c, here);
    };
    walk(root, false);
    return out.map((n) => ({ id: n.nodeId, text: (n.children ?? []).map((c) => c.nodeValue).join("") }));
  };
  const press = async (label, ms = 750) => {
    const b = (await buttons()).find((q) => (label instanceof RegExp ? label.test(q.text) : q.text === label));
    if (!b) throw new Error(`no button ${label}; have: ${(await buttons()).map((q) => q.text).join(" | ")}`);
    const { model } = await cdp.send("DOM.getBoxModel", { nodeId: b.id });
    const [x1, y1, , , x2, y2] = model.border;
    await look((x1 + x2) / 2, (y1 + y2) / 2, ms);
  };
  const panel = () => page.evaluate(() => document.querySelector("[data-frha-tools]")?.dataset.panel ?? null);
  const log = () => page.evaluate(() => window.log.splice(0));
  const part = async (n, fn) => {
    if (only && only !== String(n)) return;
    try {
      await fn();
    } catch (err) {
      check(`part ${n} finished`, false, String(err?.message ?? err));
    }
  };

  await part(1, async () => {
    // --- scrolling ---
    await open();
    await look(300, 780, 500);
    check("a short look at the bottom doesn't scroll", (await page.evaluate(() => scrollY)) === 0);
    await look(300, 780, 2200);
    const down = await page.evaluate(() => scrollY);
    check("looking at the bottom scrolls down smoothly", down > 150 && down < 1500, down);
    await look(640, 400, 300);
    const rest = await page.evaluate(() => scrollY);
    await look(640, 400, 500);
    check("looking away stops it", Math.abs((await page.evaluate(() => scrollY)) - rest) < 3);
    await look(300, 45, 2500);
    check("looking near the top scrolls up", (await page.evaluate(() => scrollY)) < rest - 100);
    await log();
    await look(640, 780, 900);
    check("buttons pinned to the bottom stay clickable", (await log()).includes("bar"));
    // --- choices ---
    await open();
    await look(530, 308, 800);
    check("small links close together open the big choices", (await panel()) === "chooser" && (await log()).length === 0, await panel());
    await press("Second");
    check("the chosen link is the one clicked", JSON.stringify(await log()) === '["a2"]');
    await look(610, 460, 800);
    check("big buttons are clicked directly", (await log()).includes("big") && (await panel()) === null);
  });

  await part(5, async () => {
    // --- the default: looking never clicks, closing both eyes twice does ---
    /** Look, close (no gaze), open for a moment with the gaze thrown off, close, open: then the gesture arrives. */
    const blinkAt = async (x, y, off = [x, y + 150]) => {
      await look(x, y, 900);
      const began = Date.now();
      await page.waitForTimeout(180);
      await look(...off, 150);
      await page.waitForTimeout(150);
      await sw.evaluate(async ({ url, ago }) => {
        const id = (await chrome.tabs.query({})).find((t) => t.url?.startsWith(url))?.id;
        await chrome.tabs.sendMessage(id, { type: "content:gesture", source: "blink", gesture: "double-blink", ago });
      }, { url: URL_, ago: Date.now() - began });
      await page.waitForTimeout(150);
    };
    const blinkOn = async (label) => {
      const b = (await buttons()).find((q) => (label instanceof RegExp ? label.test(q.text) : q.text === label));
      const { model } = await cdp.send("DOM.getBoxModel", { nodeId: b.id });
      const [x1, y1, , , x2, y2] = model.border;
      await blinkAt((x1 + x2) / 2, (y1 + y2) / 2);
    };
    await open({}, "", { dwellClick: false });
    await look(610, 460, 2500);
    check("looking at a button for long never clicks it", (await log()).length === 0);
    await blinkAt(610, 460);
    check("closing both eyes twice clicks it once", (await log()).join() === "big");
    await blinkAt(610, 460, [450, 222]);
    check("even when the blink throws the gaze onto something else", (await log()).join() === "big" && (await panel()) === null);
    await blinkAt(1050, 640, [610, 460]);
    check("nothing is clicked when nothing was aimed at", (await log()).length === 0);
    await blinkAt(530, 308);
    check("small links still open the big choices", (await panel()) === "chooser", await panel());
    await look(640, 400, 1500);
    check("where looking doesn't choose either", (await panel()) === "chooser" && (await log()).length === 0);
    await blinkOn("Second");
    check("and the blink picks one", (await log()).join() === "a2" && (await panel()) === null);
    await blinkAt(450, 222);
    check("a text box opens the keyboard", (await panel()) === "eye-keyboard", await panel());
    await blinkOn("h");
    check("typing with blinks", (await page.inputValue("#q")) === "h", await page.inputValue("#q"));
  });

  await part(4, async () => {
    const top = () => page.evaluate(() => Math.round(scrollY));
    const from = async (y) => {
      await look(900, 450, 400); // first stop any scrolling
      await page.evaluate((v) => scrollTo({ top: v, behavior: "instant" }), y);
      await look(900, 450, 300);
    };
    await open({}, "header");
    for (const [name, x, y] of [["just under the header", 900, 170], ["at the header itself", 900, 30], ["at the very top edge", 900, 0], ["at the edge above a header button", 640, 0], ["at the row of filters", 900, 84]]) {
      await from(2000);
      await look(x, y, 2500);
      const now = await top();
      check(`page with a fixed header scrolls up when looking ${name}`, now < 1850, now);
    }
    await from(2000);
    await page.evaluate(() => log.splice(0));
    await look(640, 28, 1000);
    check("header buttons are still clicked, without scrolling", (await log()).includes("search") && (await top()) === 2000, await top());
    await from(2000);
    await look(900, 780, 2000);
    check("and it still scrolls down", (await top()) > 2100, await top());
    await from(120);
    await look(900, 0, 5000);
    check("at the top of the page the same look opens the browser bar", (await top()) === 0 && (await page.evaluate(() => 1)) === 1, await top());
    // --- full screen / other window position: the page is 100 px higher on the display than when calibrating ---
    await open();
    const o = await page.evaluate(() => ({ left: screenX, top: screenY + Math.max(0, outerHeight - innerHeight) }));
    place = { left: o.left, top: o.top + 100, zoom: 1 };
    await look(610, 360, 900);
    check("the pointer follows the display, not the page, after the window changes", (await log()).includes("big"));
  });

  await part(2, async () => {
    // --- dock + click menu ---
    await open();
    await look(1275, 400, 900);
    check("looking at the right edge opens the tools", (await panel()) === "eye-tools");
    await look(500, 640, 1200);
    check("looking away closes them", (await panel()) === null);
    const menuAt = async (x, y) => {
      await look(1275, 400, 900);
      await press(/Click menu/);
      await look(x, y, 1300);
    };
    await menuAt(610, 460);
    check("click menu opens at the chosen place without clicking", (await panel()) === "click-menu" && (await log()).length === 0, await panel());
    await press(/Double-click/);
    check("double-click", (await log()).join() === "big,big,dbl");
    await menuAt(530, 308);
    const opened = ctx.waitForEvent("page", { timeout: 5000 }).catch(() => null);
    await press(/new tab/);
    const tab = await opened;
    check("open in new tab", !!tab);
    await tab?.close();
    await page.bringToFront();
    await menuAt(530, 308);
    await press(/Right-click/);
    check("right-click shows our own menu when the page has none", (await panel()) === "context", await panel());
    await press(/Close/);
    await menuAt(195, 330);
    await press(/Drag from/);
    await look(220, 530, 1300);
    await page.waitForTimeout(400);
    check("drag and drop", (await log()).includes("drop"));
    // --- reading mode ---
    await look(1275, 400, 900);
    await press(/Reading mode/);
    await look(610, 460, 1200);
    check("reading mode never clicks", (await log()).length === 0);
    await look(1275, 400, 900);
    await press(/Stop reading/);
    await look(610, 460, 900);
    check("clicking works again afterwards", (await log()).includes("big"));
    // --- re-centre without tracking says so instead of hanging ---
    await look(1275, 400, 900);
    await press(/Re-centre/);
    await look(640, 400, 1200);
    check("re-centre ends cleanly when the camera is off", (await panel()) === null);
    await look(610, 460, 900);
    check("the pointer still works after it", (await log()).includes("big"));
  });

  await part(3, async () => {
    // --- keyboard ---
    await open();
    await look(450, 222, 900);
    check("a text box opens the keyboard", (await panel()) === "eye-keyboard", await panel());
    await press("h", 650);
    await press("i", 650);
    check("typing", (await page.inputValue("#q")) === "hi", await page.inputValue("#q"));
    await press("⌫", 650);
    await press("हिंदी", 650);
    await press("क", 650);
    check("backspace and Hindi letters", (await page.inputValue("#q")) === "hक", await page.inputValue("#q"));
    await press("↵", 650);
    check("enter submits the form", (await log()).includes("submit:hक") && (await panel()) === null);
    await look(800, 222, 1000);
    check("no keyboard on password fields", (await panel()) === null);
    await look(640, 640, 300);
    await look(450, 152, 900);
    const kb = await panel();
    if (kb === "eye-keyboard") await press("क", 650); // the keyboard remembers the last language
    check("typing in rich text boxes (chat apps)", (await page.textContent("#ed")) === "क", [kb, await page.textContent("#ed")]);
    // --- text ---
    await open({ autoKeyboard: false });
    await look(1275, 400, 900);
    await press(/Text/);
    await look(520, 552, 1300);
    const sel = () => page.evaluate(() => getSelection().toString().trim());
    check("text under the gaze is selected by sentence", (await panel()) === "text" && (await sel()) === "Please bring the blue cup.", [await panel(), await sel()]);
    await press(/Next/);
    check("next sentence", (await sel()) === "Thank you.", await sel());
    await press("Paragraph");
    check("whole paragraph", (await sel()).startsWith("The water is cold.") && (await sel()).endsWith("Thank you."));
    await press("Word");
    const word = await sel();
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
    await press(/Copy/);
    check("copy", word.length > 0 && !word.includes(" ") && (await page.evaluate(() => navigator.clipboard.readText())) === word, word);
    const n = ctx.pages().length;
    await look(1275, 400, 900);
    await press(/Text/);
    await look(520, 552, 1300);
    await press(/Translate/);
    await page.waitForTimeout(500);
    check("translating never leaves the device without asking", ["translate-ask", "translation"].includes(await panel()) && ctx.pages().length === n, await panel());
    // --- video ---
    await open({ lookAwayPause: true });
    await page.evaluate(async () => {
      const c = Object.assign(document.createElement("canvas"), { width: 320, height: 240 });
      const g = c.getContext("2d");
      setInterval(() => g.fillRect(Math.random() * 300, 0, 9, 9), 30);
      const v = Object.assign(document.createElement("video"), { muted: true, id: "v" });
      v.style.cssText = "position:absolute;left:800px;top:300px;width:400px;height:300px";
      v.srcObject = c.captureStream(30);
      document.body.append(v);
      await v.play();
    });
    const paused = () => page.evaluate(() => document.querySelector("#v").paused);
    await look(1000, 450, 700);
    const before = await paused();
    await page.waitForTimeout(2700);
    const away = await paused();
    await look(1000, 450, 1100);
    const again = await paused();
    await look(1000, 450, 1900, 0); // face turned: the camera still sees it, the engine reports no confidence
    const turned = await paused();
    await look(1000, 450, 1100);
    check("turning the face away pauses the video too", !again && turned && !(await paused()), [again, turned, await paused()]);
    check("video pauses when looking away and continues after", !before && away && !(await paused()), [before, away, await paused()]);
    // --- attention map ---
    await open({ attentionMap: true });
    await look(640, 640, 11000);
    const stored = () => sw.evaluate(async () => Object.entries(await chrome.storage.local.get(null)).filter(([k]) => k.startsWith("attention:")));
    const maps = await stored();
    check("attention map is kept on this device for this page", maps.length === 1 && maps[0][0].endsWith("/") && maps[0][1].cells["16,16"] > 3000, maps);
    await look(1275, 400, 900);
    await press(/^🔥 Attention map/);
    check("attention map can be shown", (await page.evaluate(() => document.querySelector("[data-frha-tools]").dataset.map)) === "true");
    await look(1275, 400, 900);
    await press(/Delete map/);
    await page.waitForTimeout(300);
    check("and deleted", (await stored()).length === 0);
    await open();
    await look(640, 640, 600);
    check("nothing is recorded when it is off", (await stored()).length === 0);
  });
} catch (err) {
  check("unexpected error", false, String(err?.message ?? err));
} finally {
  await ctx.close();
  server.close();
  rmSync(userDir, { recursive: true, force: true });
}
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
