import { defineContentScript } from "wxt/utils/define-content-script";
import { AimMemory, DwellSelector, GlidePointer, SteadyTarget, TargetIndex, activate, findSnapTarget, magnetPoint, isSmartAction, runSmartAction, showReactionBurst } from "@frha/engines/actions";
import { movePlace, viewportPlace, type ViewportPlace } from "@frha/engines/eye-tracking";
import { GazeTools, defaultGazeToolSettings, isToolAction, scrollTarget } from "@frha/engines/gaze-tools";
import { BROWSER_ACTIONS, BROWSER_ACTION_LABELS, getSettings, isBlocked, isBrowserAction, isRestricted, loadAttention, saveAttention, type BrowserAction, type ExtSettings, type Msg } from "../src/messages";

/**
 * Runs on every page: draws the gaze pointer, snaps to controls, clicks on a deliberate blink (or dwell),
 * asks before risky clicks (forms with passwords or payments), and offers a rest corner.
 * The pointer lives in a closed shadow root so pages can't restyle or read it.
 */
export default defineContentScript({
  matches: ["<all_urls>"],
  runAt: "document_idle",
  main() {
    let host: HTMLDivElement | null = null;
    let dot: HTMLDivElement | null = null;
    let ring: SVGCircleElement | null = null;
    let corner: HTMLDivElement | null = null;
    let confirmBox: HTMLDivElement | null = null;
    let pending: (() => void) | null = null;
    let bar: HTMLDivElement | null = null;
    let barEdgeSince: number | null = null;
    let barLastUsed = 0;
    /** Button of ours (dialog or browser bar) currently under the gaze. */
    let hotButton: HTMLButtonElement | null = null;
    const glide = new GlidePointer({ smoothMs: 140, slack: 12 });
    let glideTarget = { x: innerWidth / 2, y: innerHeight / 2 };
    let raf = 0;
    let tools: GazeTools | null = null;
    let live: ExtSettings | null = null;
    /** The calibrated window and this one, when the calibration recorded it */
    let places: { from: ViewportPlace; to: ViewportPlace } | null = null;
    let highlighted: HTMLElement | null = null;
    let paused = false;
    let cornerSince: number | null = null;
    let cornerLatched = false;
    const index = new TargetIndex(400);
    const dwell = new DwellSelector({ dwellMs: 1000, requireLeave: true, cooldownMs: 600, graceMs: 220 });
    const steady = new SteadyTarget();
    /** What was aimed at (a control on the page or a button of ours), for blinks */
    const aim = new AimMemory<HTMLElement>();
    let flashUntil = 0;
    const C = 2 * Math.PI * 16;

    const invalidate = () => index.invalidate();
    addEventListener("scroll", invalidate, { passive: true, capture: true });
    addEventListener("resize", invalidate);

    function ensureUi(size: number) {
      if (host) return;
      host = document.createElement("div");
      host.setAttribute("data-gaze-ignore", "");
      host.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483646;";
      const root = host.attachShadow({ mode: "closed" });
      root.innerHTML = `
        <style>
          .dot{position:fixed;left:0;top:0;width:${size}px;height:${size}px;margin:-${size / 2}px 0 0 -${size / 2}px;transition:opacity .15s}
          .dot[data-low=true]{opacity:.4}
          .dot[data-paused=true]{opacity:.3;filter:grayscale(1)}
          .corner{position:fixed;left:0;top:0;width:90px;height:90px;border-bottom-right-radius:90px;background:rgba(23,105,170,.1);font:600 10px system-ui;color:#1769aa;padding:6px;box-sizing:border-box;letter-spacing:.05em}
          .confirm{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5);pointer-events:auto;font:16px system-ui}
          .confirm[hidden]{display:none} /* display:flex above would otherwise beat the hidden attribute */
          .bar{position:fixed;left:50%;top:0;transform:translateX(-50%);display:flex;gap:12px;padding:14px;background:#fff;border-radius:0 0 18px 18px;box-shadow:0 12px 32px rgba(0,0,0,.35);pointer-events:auto;max-width:calc(100vw - 200px);box-sizing:border-box}
          .bar[hidden]{display:none}
          .bar button{min-height:76px;min-width:0;flex:1 1 150px;padding:0 14px;border-radius:12px;font:600 16px system-ui;border:2px solid #cfd5dd;background:#fff;color:#17202a;cursor:pointer}
          button[data-hot]{outline:4px solid #1769aa;outline-offset:2px}
          .card{background:#fff;color:#17202a;border-radius:14px;padding:24px;max-width:440px;width:90%;box-shadow:0 20px 40px rgba(0,0,0,.3)}
          .card h2{margin:0 0 6px;font-size:20px}
          .card p{margin:0 0 18px;color:#5e6a7b}
          .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
          .row button{min-height:72px;border-radius:12px;font:600 18px system-ui;border:2px solid #cfd5dd;background:#fff;color:#17202a;cursor:pointer}
          .row button.yes{background:#1769aa;color:#fff;border-color:#1769aa}
        </style>
        <div class="corner" part="corner">REST</div>
        <div class="bar" role="toolbar" aria-label="Browser controls" hidden>${BROWSER_ACTIONS.map((a) => `<button data-action="${a}">${BROWSER_ACTION_LABELS[a]}</button>`).join("")}</div>
        <div class="dot"><svg viewBox="0 0 40 40" width="100%" height="100%"><circle cx="20" cy="20" r="16" fill="rgba(23,105,170,.18)" stroke="#fff" stroke-width="2.5"/><circle class="ring" cx="20" cy="20" r="16" fill="none" stroke="#1769aa" stroke-width="4" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 20 20)"/><circle cx="20" cy="20" r="3.5" fill="#1769aa" stroke="#fff" stroke-width="1.5"/></svg></div>
        <div class="confirm" hidden><div class="card" role="alertdialog" aria-label="Confirm action"><h2>Submit this form?</h2><p>This page may send personal or payment information. Confirm only if you meant to.</p><div class="row"><button class="yes" data-gaze-target>Yes · हाँ</button><button class="no" data-gaze-target>No · नहीं</button></div></div></div>`;
      dot = root.querySelector(".dot");
      ring = root.querySelector(".ring");
      corner = root.querySelector(".corner");
      confirmBox = root.querySelector(".confirm");
      bar = root.querySelector(".bar");
      bar?.querySelectorAll<HTMLButtonElement>("button").forEach((b) => b.addEventListener("click", () => browser(b.dataset.action as BrowserAction)));
      root.querySelector(".yes")?.addEventListener("click", () => resolve(true));
      root.querySelector(".no")?.addEventListener("click", () => resolve(false));
      document.documentElement.append(host);
      const loop = () => {
        const now = performance.now();
        tools?.frame(now);
        const p = glide.step(glideTarget, now);
        if (dot) dot.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      const send = (m: Msg) => chrome.runtime.sendMessage(m);
      tools = new GazeTools(
        {
          select,
          openTab: (url) => void send({ type: "content:open-tab", url }).catch(() => {}),
          speak: (text) => void send({ type: "content:speak", text }).catch(() => {}),
          recenter: async () => ((await send({ type: "content:recenter", at: places ? movePlace({ x: innerWidth / 2, y: innerHeight / 2 }, places.to, places.from) : undefined })) as { message: string } | undefined)?.message ?? "Start eye control first.",
          toast,
          browserBar: () => showBar(performance.now(), 1500), // time for the eyes to travel up from the tools
          loadAttention,
          saveAttention: (page, data) => void saveAttention(page, data).catch(() => {}),
        },
        { zIndex: 2147483645, dwellMs: () => live?.dwellMs ?? 1000, dwellClick: () => live?.dwellClick ?? false, snapRadius: () => live?.snapRadius ?? 80 },
      );
    }

    function hide() {
      cancelAnimationFrame(raf);
      tools?.pause();
      tools?.destroy();
      tools = null;
      glide.reset();
      setHighlight(null);
      hotButton = null;
      pending = null;
      barEdgeSince = null;
      host?.remove();
      host = dot = corner = confirmBox = bar = null;
      ring = null;
      dwell.reset();
      steady.reset();
      aim.clear();
    }

    function setHighlight(el: HTMLElement | null) {
      if (highlighted === el) return;
      if (highlighted) {
        highlighted.style.removeProperty("outline");
        highlighted.style.removeProperty("outline-offset");
      }
      if (el) {
        el.style.setProperty("outline", "3px solid #1769aa", "important");
        el.style.setProperty("outline-offset", "3px", "important");
      }
      highlighted = el;
    }

    /** Clicks that may submit personal/payment data need confirmation. */
    function isRisky(el: HTMLElement) {
      const form = el.closest("form");
      if (!form) return false;
      const submits = el.matches('button[type="submit"], input[type="submit"], button:not([type])');
      return submits && !!form.querySelector('input[type="password"], input[autocomplete*="cc-"], input[name*="card" i], input[name*="cvv" i]');
    }

    function select(el: HTMLElement) {
      if (el.matches('input[type="password"]')) return; // never auto-interact with password fields
      if (isRisky(el)) {
        ask("Submit this form?", "This page may send personal or payment information. Confirm only if you meant to.", () => activate(el));
        return;
      }
      activate(el);
    }

    function ask(title: string, text: string, onYes: () => void) {
      if (!confirmBox) return;
      confirmBox.querySelector("h2")!.textContent = title;
      confirmBox.querySelector("p")!.textContent = text;
      pending = onYes;
      confirmBox.hidden = false;
    }

    function resolve(yes: boolean) {
      if (confirmBox) confirmBox.hidden = true;
      const run = pending;
      pending = null;
      if (yes) run?.();
    }

    /** Tab and window controls. The real buttons are outside the page, so the service worker does the work. */
    function browser(action: BrowserAction) {
      if (bar) bar.hidden = true;
      const go = () => void chrome.runtime.sendMessage({ type: "content:browser", action } satisfies Msg).catch(() => {});
      if (action === "close-tab") return ask("Close this tab?", "Anything you typed on this page and didn't save will be lost.", go);
      if (action === "minimize") return ask("Minimize the window?", "To bring it back, close your eyes for 2 seconds.", go);
      go();
    }

    /** Our own buttons live in a closed shadow root, so hit-test them directly. */
    function updateButtons(box: HTMLElement, x: number, y: number, now: number) {
      setHighlight(null);
      let hit: HTMLButtonElement | null = null;
      let best = 20;
      for (const b of box.querySelectorAll<HTMLButtonElement>("button")) {
        const r = b.getBoundingClientRect();
        const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) - (b === hotButton ? 15 : 0);
        if (d <= best) {
          best = d;
          hit = b;
        }
      }
      setHot(hit);
      aim.note(hit, x, y, now);
      const r = hit?.getBoundingClientRect();
      if (!live?.dwellClick && ring) ring.style.strokeDashoffset = String(C);
      if (!live?.dwellClick) return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x, y };
      const st = dwell.update(hit, now);
      if (ring) ring.style.strokeDashoffset = String(C * (1 - st.progress));
      if (st.selected) st.selected.click();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x, y };
    }

    function setHot(b: HTMLButtonElement | null) {
      if (hotButton === b) return;
      hotButton?.removeAttribute("data-hot");
      b?.setAttribute("data-hot", "");
      hotButton = b;
    }

    /** Looking at (or above) the top edge for a moment opens the browser bar; looking away closes it. */
    function updateBar(x: number, y: number, now: number, active: boolean) {
      if (!bar) return;
      if (!active) {
        bar.hidden = true;
        barEdgeSince = null;
        return;
      }
      if (!bar.hidden) {
        const r = bar.getBoundingClientRect();
        if (y < r.bottom + 70 && x > r.left - 70 && x < r.right + 70) barLastUsed = now;
        else if (now - barLastUsed > 900) bar.hidden = true;
        return;
      }
      if (y <= Math.max(16, innerHeight * 0.025) && x > 100) {
        barEdgeSince ??= now;
        if (now - barEdgeSince > 600) {
          showBar(now);
        }
      } else barEdgeSince = null;
    }

    function showBar(now: number, grace = 0) {
      if (!bar) return;
      bar.hidden = false;
      barLastUsed = now + grace;
      barEdgeSince = null;
      dwell.reset();
    }

    /** A control was chosen with the eyes at (x, y). */
    function choose(el: HTMLElement, x: number, y: number) {
      if (tools!.intercept(el, x, y, performance.now())) return;
      learn(el, x, y);
      select(el);
    }

    /** Click what was aimed at before the blink began; without a blink (head gesture), what is aimed at now. */
    function blinkClick(began: number | undefined) {
      if (tools?.click(began) || tools?.reading) return;
      const at = began === undefined ? null : aim.before(began);
      const el = began === undefined ? (hotButton ?? highlighted) : at?.on;
      aim.clear();
      if (!el?.isConnected) return began === undefined ? undefined : toast("👀 Blink seen. Look at a button first · पहले बटन को देखें");
      flashUntil = performance.now() + 250;
      const button = el.getRootNode() !== document; // our dialog and browser bar live in a shadow root
      const asking = !!confirmBox && !confirmBox.hidden;
      if (asking || button) {
        if (button && !el.closest("[hidden]")) el.click();
        return;
      }
      const r = el.getBoundingClientRect();
      choose(el, at?.x ?? r.left + r.width / 2, at?.y ?? r.top + r.height / 2);
    }

    /** Small controls show where the person really looked. */
    function learn(el: HTMLElement, x: number, y: number) {
      const r = el.getBoundingClientRect();
      if (r.width > 160 || r.height > 120) return;
      const k = places ? places.to.zoom / places.from.zoom : 1;
      void chrome.runtime.sendMessage({ type: "content:confirmed", dx: (r.left + r.width / 2 - x) * k, dy: (r.top + r.height / 2 - y) * k } satisfies Msg).catch(() => {});
    }

    function onGaze(m: Extract<Msg, { type: "content:gaze" }>) {
      const s: ExtSettings = m.settings;
      if (isBlocked(location.href, s)) return hide();
      live = s;
      ensureUi(s.cursorSize);
      tools!.settings = { ...defaultGazeToolSettings, ...s.tools };
      dwell.opts.dwellMs = s.dwellMs;
      places = m.place ? { from: m.place, to: viewportPlace(m.zoom ?? 1) } : null;
      const at = places ? movePlace(m, places.from, places.to) : { x: (m.x * innerWidth) / m.screenW, y: (m.y * innerHeight) / m.screenH };
      const x = Math.min(Math.max(at.x, 0), innerWidth);
      const y = Math.min(Math.max(at.y, 0), innerHeight);
      const now = performance.now();
      const low = m.confidence < 0.35;

      // Rest corner
      if (corner) corner.style.display = s.restCorner ? "block" : "none";
      if (s.restCorner && !low && x < 90 && y < 90) {
        cornerSince ??= now;
        const p = Math.min((now - cornerSince) / 1500, 1);
        if (corner) corner.style.boxShadow = `inset 0 0 0 ${p * 6}px #1769aa`;
        if (p >= 1 && !cornerLatched) {
          cornerLatched = true;
          paused = !paused;
          if (corner) corner.textContent = paused ? "RESUME" : "REST";
        }
      } else {
        cornerSince = null;
        cornerLatched = false;
        if (corner) corner.style.boxShadow = "none";
      }

      let tx = x, ty = y;
      const asking = !!confirmBox && !confirmBox.hidden;
      // The top edge scrolls up first; once the page is at its top, it opens the browser bar.
      const canGoUp = tools!.settings.edgeScroll && !!scrollTarget(Math.min(Math.max(x, 1), innerWidth - 2), innerHeight / 2, -1);
      if (!low || paused) updateBar(x, y, now, !paused && !asking && !tools!.busy && !tools!.reading && !(canGoUp && bar?.hidden));
      const free = !paused && !asking && !(bar && !bar.hidden);
      if (paused && tools!.busy) tools!.cancel();
      const used = free ? tools!.update(x, y, low, now) : null;
      if (confirmBox && asking && !low) {
        ({ x: tx, y: ty } = updateButtons(confirmBox, x, y, now));
      } else if (used) {
        setHot(null);
        setHighlight(null);
        dwell.reset();
        tx = used.x;
        ty = used.y;
        if (ring) ring.style.strokeDashoffset = String(C * (1 - used.progress));
      } else if (bar && !bar.hidden && !low) {
        ({ x: tx, y: ty } = updateButtons(bar, x, y, now));
      } else if (!paused && !low && !asking) {
        setHot(null);
        const el = steady.update(findSnapTarget(index, x, y, { radius: s.snapRadius, current: highlighted }, now)?.el ?? null, now);
        if (el && s.snapRadius > 0) ({ x: tx, y: ty } = magnetPoint(x, y, el.getBoundingClientRect(), s.snapRadius));
        setHighlight(el);
        aim.note(el, x, y, now);
        const st = s.dwellClick ? dwell.update(el, now) : null;
        if (ring) ring.style.strokeDashoffset = String(st || now > flashUntil ? C * (1 - (st?.progress ?? 0)) : 0);
        if (st?.selected) choose(st.selected, x, y);
      } else {
        setHot(null);
        setHighlight(null);
        dwell.reset();
        if (ring) ring.style.strokeDashoffset = String(C);
      }
      glideTarget = { x: tx, y: ty };
      if (dot) {
        dot.style.visibility = used?.hidden ? "hidden" : "visible";
        dot.dataset.low = String(low);
        dot.dataset.paused = String(paused);
      }
    }

    // ---------- gestures → actions (adapt to the site) ----------
    let fxHost: HTMLDivElement | null = null;
    let fxRoot: ShadowRoot | null = null;
    let toastTimer = 0;
    const lastAction = new Map<string, number>();

    function fx() {
      if (!fxHost || !fxHost.isConnected) {
        fxHost = document.createElement("div");
        fxHost.setAttribute("data-gaze-ignore", "");
        fxHost.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
        fxRoot = fxHost.attachShadow({ mode: "closed" });
        fxRoot.innerHTML = `<style>.toast{position:fixed;left:50%;bottom:28px;transform:translateX(-50%) translateY(20px);opacity:0;transition:all .25s ease;background:rgba(17,24,39,.92);color:#fff;font:600 15px system-ui;padding:10px 16px;border-radius:999px;box-shadow:0 10px 30px rgba(0,0,0,.3);white-space:nowrap;max-width:90vw;overflow:hidden;text-overflow:ellipsis}.toast.show{opacity:1;transform:translateX(-50%) translateY(0)}.toast b{color:#7cc4ff;margin-right:6px}</style><div class="toast" role="status"></div>`;
        document.documentElement.append(fxHost);
      }
      return fxRoot!;
    }

    function toast(text: string) {
      const el = fx().querySelector<HTMLDivElement>(".toast");
      if (!el) return;
      el.innerHTML = "";
      const b = document.createElement("b");
      b.textContent = "Frha AI";
      el.append(b, document.createTextNode(text));
      el.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => el.classList.remove("show"), 1800);
    }

    const COOLDOWN: Record<string, number> = { click: 500, "volume-up": 250, "volume-down": 250 };

    async function onGesture(source: "blink" | "head", gesture: string, ago?: number) {
      const began = ago === undefined ? undefined : performance.now() - ago;
      const s = await getSettings();
      if (isRestricted(location.href) || isBlocked(location.href, s)) return;
      const action = s.gestureActions[`${source}:${gesture}`] ?? "none";
      if (action === "none") return;
      if (paused && action !== "pause-tracking") return;
      const now = performance.now();
      if (now - (lastAction.get(action) ?? 0) < (COOLDOWN[action] ?? 1200)) return; // a 2nd like would un-like
      lastAction.set(action, now);

      if (confirmBox && !confirmBox.hidden) {
        if (action === "click" && !(source === "blink" && !s.blinkClick)) blinkClick(began); // only the answer being looked at
        return;
      }
      switch (action) {
        case "click":
          if (source === "blink" && s.blinkClick === false) return;
          return blinkClick(began);
        case "back":
          history.back();
          return toast("⬅ Back");
        case "forward":
          history.forward();
          return toast("➡ Forward");
        case "scroll-down":
          window.scrollBy({ top: Math.round(innerHeight * 0.6), behavior: "smooth" });
          return;
        case "scroll-up":
          window.scrollBy({ top: -Math.round(innerHeight * 0.6), behavior: "smooth" });
          return;
        case "pause-tracking":
          paused = !paused;
          if (corner) corner.textContent = paused ? "RESUME" : "REST";
          return toast(paused ? "⏸ Paused — do it again to resume" : "▶ Resumed");
      }
      if (isToolAction(action)) return tools ? tools.run(action) : toast("Start eye control first");
      if (isBrowserAction(action)) return browser(action);
      if (!isSmartAction(action)) return;
      const r = await runSmartAction(action);
      if (r.emoji) {
        const at = highlighted?.getBoundingClientRect();
        showReactionBurst(r.emoji, { root: fx(), ...(at ? { x: at.left + at.width / 2, y: at.top + at.height / 2 } : {}) });
      }
      toast(r.message);
    }

    chrome.runtime.onMessage.addListener((msg: Msg, _sender, reply) => {
      if (msg.type === "content:gaze") onGaze(msg);
      if (msg.type === "content:hide") hide();
      if (msg.type === "content:stranger") toast("🔒 Only the person who calibrated can control this");
      if (msg.type === "content:start-recenter") {
        const ready = !!tools && !paused;
        if (tools && (ready || !msg.auto)) tools.run("recenter");
        else if (!msg.auto) toast("Start eye control first");
        reply(ready);
      }
      if (msg.type === "content:gesture") void onGesture(msg.source, msg.gesture, msg.ago);
    });

    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && confirmBox && !confirmBox.hidden) resolve(false);
    });
  },
});
