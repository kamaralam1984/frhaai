import { defineContentScript } from "wxt/utils/define-content-script";
import { DwellSelector, TargetIndex, activate, findSnapTarget, isSmartAction, runSmartAction, showReactionBurst } from "@frha/engines/actions";
import { getSettings, isBlocked, isRestricted, type ExtSettings, type Msg } from "../src/messages";

/**
 * Runs on every page: draws the gaze pointer, snaps to controls, dwell/blink clicks,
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
    let pending: HTMLElement | null = null;
    let highlighted: HTMLElement | null = null;
    let paused = false;
    let cornerSince: number | null = null;
    let cornerLatched = false;
    const index = new TargetIndex(400);
    const dwell = new DwellSelector({ dwellMs: 1000, requireLeave: true, cooldownMs: 600, graceMs: 220 });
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
          .card{background:#fff;color:#17202a;border-radius:14px;padding:24px;max-width:440px;width:90%;box-shadow:0 20px 40px rgba(0,0,0,.3)}
          .card h2{margin:0 0 6px;font-size:20px}
          .card p{margin:0 0 18px;color:#5e6a7b}
          .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
          .row button{min-height:72px;border-radius:12px;font:600 18px system-ui;border:2px solid #cfd5dd;background:#fff;color:#17202a;cursor:pointer}
          .row button.yes{background:#1769aa;color:#fff;border-color:#1769aa}
        </style>
        <div class="corner" part="corner">REST</div>
        <div class="dot"><svg viewBox="0 0 40 40" width="100%" height="100%"><circle cx="20" cy="20" r="16" fill="rgba(23,105,170,.18)" stroke="#fff" stroke-width="2.5"/><circle class="ring" cx="20" cy="20" r="16" fill="none" stroke="#1769aa" stroke-width="4" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 20 20)"/><circle cx="20" cy="20" r="3.5" fill="#1769aa" stroke="#fff" stroke-width="1.5"/></svg></div>
        <div class="confirm" hidden><div class="card" role="alertdialog" aria-label="Confirm action"><h2>Submit this form?</h2><p>This page may send personal or payment information. Confirm only if you meant to.</p><div class="row"><button class="yes" data-gaze-target>Yes · हाँ</button><button class="no" data-gaze-target>No · नहीं</button></div></div></div>`;
      dot = root.querySelector(".dot");
      ring = root.querySelector(".ring");
      corner = root.querySelector(".corner");
      confirmBox = root.querySelector(".confirm");
      root.querySelector(".yes")?.addEventListener("click", () => resolve(true));
      root.querySelector(".no")?.addEventListener("click", () => resolve(false));
      document.documentElement.append(host);
    }

    function hide() {
      highlighted?.style.removeProperty("outline");
      highlighted = null;
      host?.remove();
      host = dot = corner = confirmBox = null;
      ring = null;
      dwell.reset();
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
        pending = el;
        if (confirmBox) confirmBox.hidden = false;
        return;
      }
      activate(el);
    }

    function resolve(yes: boolean) {
      if (confirmBox) confirmBox.hidden = true;
      if (yes && pending) activate(pending);
      pending = null;
    }

    function onGaze(m: Extract<Msg, { type: "content:gaze" }>) {
      const s: ExtSettings = m.settings;
      if (isBlocked(location.href, s)) return hide();
      ensureUi(s.cursorSize);
      dwell.opts.dwellMs = s.dwellMs;
      const x = (m.x * innerWidth) / m.screenW;
      const y = (m.y * innerHeight) / m.screenH;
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
      if (!paused && !low && !(confirmBox && !confirmBox.hidden)) {
        const snap = findSnapTarget(index, x, y, { radius: s.snapRadius }, now);
        if (snap) {
          tx = snap.x;
          ty = snap.y;
        }
        setHighlight(snap?.el ?? null);
        const st = dwell.update(snap?.el ?? null, now);
        if (ring) ring.style.strokeDashoffset = String(C * (1 - st.progress));
        if (st.selected) select(st.selected);
      } else if (confirmBox && !confirmBox.hidden) {
        // The dialog lives in a closed shadow root, so hit-test its two buttons directly.
        setHighlight(null);
        const btns = Array.from(confirmBox.querySelectorAll<HTMLButtonElement>("button"));
        const hit = btns.find((b) => {
          const r = b.getBoundingClientRect();
          return x >= r.left - 20 && x <= r.right + 20 && y >= r.top - 20 && y <= r.bottom + 20;
        }) ?? null;
        if (hit) {
          const r = hit.getBoundingClientRect();
          tx = r.left + r.width / 2;
          ty = r.top + r.height / 2;
        }
        const st = dwell.update(hit, now);
        if (ring) ring.style.strokeDashoffset = String(C * (1 - st.progress));
        if (st.selected) st.selected.click();
      } else {
        setHighlight(null);
        dwell.reset();
        if (ring) ring.style.strokeDashoffset = String(C);
      }
      if (dot) {
        dot.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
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

    const COOLDOWN: Record<string, number> = { "volume-up": 250, "volume-down": 250 };

    async function onGesture(source: "blink" | "head", gesture: string) {
      const s = await getSettings();
      if (isRestricted(location.href) || isBlocked(location.href, s)) return;
      const action = s.gestureActions[`${source}:${gesture}`] ?? "none";
      if (action === "none") return;
      if (paused && action !== "pause-tracking") return;
      const now = performance.now();
      if (now - (lastAction.get(action) ?? 0) < (COOLDOWN[action] ?? 1200)) return; // a 2nd like would un-like
      lastAction.set(action, now);

      if (confirmBox && !confirmBox.hidden) {
        if (action === "click") resolve(true);
        return;
      }
      switch (action) {
        case "click":
          if (source === "blink" && gesture === "long-blink" && s.blinkClick === false) return;
          if (highlighted) select(highlighted);
          return;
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
      if (!isSmartAction(action)) return;
      const r = await runSmartAction(action);
      if (r.emoji) {
        const at = highlighted?.getBoundingClientRect();
        showReactionBurst(r.emoji, { root: fx(), ...(at ? { x: at.left + at.width / 2, y: at.top + at.height / 2 } : {}) });
      }
      toast(r.message);
    }

    chrome.runtime.onMessage.addListener((msg: Msg) => {
      if (msg.type === "content:gaze") onGaze(msg);
      if (msg.type === "content:hide") hide();
      if (msg.type === "content:gesture") void onGesture(msg.source, msg.gesture);
    });

    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && confirmBox && !confirmBox.hidden) resolve(false);
    });
  },
});
