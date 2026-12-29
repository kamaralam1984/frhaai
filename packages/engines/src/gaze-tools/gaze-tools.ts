import { AimMemory, DwellSelector, TargetIndex, findSnapTarget, magnetPoint } from "../actions/gaze-pointer";
import { AttentionMap, LookAway, type AttentionData } from "./attention";
import { KEY_LAYOUTS, KEY_LAYOUT_LABELS, type KeyLayout } from "./keyboard-layouts";
import { backspace, doubleClick, drag, fieldText, isTextField, pressEnter, rightClick, typeText } from "./page-input";
import { EdgeScroller, pinnedBar, pinnedBars, scrollTarget } from "./scroll";
import { defaultGazeToolSettings, type GazeToolSettings, type ToolAction } from "./settings";
import { TextPick, copyText, translateOnDevice, translationTarget } from "./text";
import { suggestCommon } from "./words";

/** What the surrounding app (web page or extension) does for the tools. */
export interface GazeToolsHost {
  /** Click something on the page, with the app's own safety checks */
  select(el: HTMLElement): void;
  openTab(url: string): void;
  speak(text: string): void;
  /** The person is looking at the middle of the window: measure and shift the pointer. Resolves to a message. */
  recenter(): Promise<string>;
  toast(text: string): void;
  suggest?(prefix: string): string[];
  /** Show the tab and window controls, where the app has them */
  browserBar?(): void;
  loadAttention?(page: string): Promise<AttentionData | null>;
  /** null deletes what was stored for the page */
  saveAttention?(page: string, data: AttentionData | null): void;
}

export interface GazeToolsOptions {
  zIndex: number;
  dwellMs: () => number;
  /** false: looking at a button never presses it, only click() does */
  dwellClick?: () => boolean;
  snapRadius: () => number;
}

export interface ToolPointer {
  x: number;
  y: number;
  progress: number;
  /** Reading mode: don't draw the pointer */
  hidden?: boolean;
}

interface Btn {
  label: string;
  run: () => void;
  /** Leave the panel open */
  keep?: boolean;
  on?: boolean;
  grow?: number;
}

type Place = "center" | "right" | "bottom" | "top";
type Picking = { kind: "menu" | "text" | "drop"; prompt: string; done: (x: number, y: number) => void };

const CSS = `
:host{all:initial}
*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI","Noto Sans Devanagari",sans-serif}
.panel{position:fixed;background:#fff;color:#17202a;border-radius:18px;box-shadow:0 16px 48px rgba(0,0,0,.35);padding:14px;pointer-events:auto;display:flex;flex-direction:column;gap:10px;max-height:96vh}
.center{left:50%;top:50%;transform:translate(-50%,-50%);width:min(760px,96vw)}
.right{right:0;top:50%;transform:translateY(-50%);width:min(400px,92vw);border-radius:18px 0 0 18px}
.bottom{left:0;right:0;bottom:0;border-radius:18px 18px 0 0}
.top{left:0;right:0;top:0;border-radius:0 0 18px 18px}
h2{margin:0;font-size:17px;line-height:1.3;max-height:7.8em;overflow:hidden;overflow-wrap:anywhere;font-weight:600}
.row{display:flex;gap:10px}
.keys{gap:6px}.keys .row{gap:6px}
button{flex:1 1 0;min-width:0;min-height:72px;border-radius:12px;border:2px solid #cfd5dd;background:#fff;color:#17202a;font-size:17px;font-weight:600;padding:6px 10px;cursor:pointer;overflow:hidden;text-overflow:ellipsis;overflow-wrap:anywhere}
.keys button{min-height:min(60px,8.5vh);padding:0 2px;font-size:21px}
button.on{background:#1769aa;border-color:#1769aa;color:#fff}
button.hot{outline:4px solid #1769aa;outline-offset:1px;background:#e8f1f9;color:#17202a}
.tab{position:fixed;right:0;top:50%;transform:translateY(-50%);width:14px;height:96px;border-radius:10px 0 0 10px;background:rgba(23,105,170,.45)}
.prompt{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:rgba(17,24,39,.92);color:#fff;font-size:16px;font-weight:600;padding:12px 18px;border-radius:999px;max-width:92vw;text-align:center}
.arrow{position:fixed;left:50%;transform:translateX(-50%);background:rgba(23,105,170,.85);color:#fff;border-radius:999px;padding:4px 16px;font-size:18px}
.target{position:fixed;left:50%;top:50%;width:44px;height:44px;margin:-22px;border-radius:50%;border:4px solid #1769aa;background:radial-gradient(#1769aa 0 6px,#fff 7px)}
canvas{position:fixed;inset:0;width:100vw;height:100vh}
[hidden]{display:none!important}`;

const pageKey = () => location.origin + location.pathname;
const nameOf = (el: HTMLElement) =>
  (el.getAttribute("aria-label") || el.innerText?.trim() || el.title || el.querySelector("img")?.alt || (el as HTMLInputElement).placeholder || (el as HTMLAnchorElement).href || "Button").replace(/\s+/g, " ").slice(0, 60);

/**
 * Tools drawn on top of the page and used with the eyes only. The app calls update() with every gaze
 * point before its own snapping: a result means the tools are using the gaze, null means carry on.
 */
export class GazeTools {
  settings: GazeToolSettings = { ...defaultGazeToolSettings };
  reading = false;
  private box = document.createElement("div");
  private root: ShadowRoot;
  private panel: HTMLElement | null = null;
  private kind = "";
  private actions = new Map<HTMLElement, Btn>();
  private hot: HTMLElement | null = null;
  private aim = new AimMemory<HTMLElement>();
  private dwell = new DwellSelector({ dwellMs: 1000, requireLeave: true, cooldownMs: 450, graceMs: 250 });
  /** Panels that close by themselves when the eyes leave */
  private closesOnLeave = false;
  private lastOver = 0;
  private picking: Picking | null = null;
  private steady: { x: number; y: number; since: number } | null = null;
  private edgeSince: number | null = null;
  private scroller = new EdgeScroller();
  private velocity = 0;
  private scrollPoint = { x: 0, y: 0 };
  private carry = 0;
  private lastFrame = 0;
  private index = new TargetIndex(300);
  private away = new LookAway();
  private map = new AttentionMap();
  private mapPage = "";
  /** Page whose map was deleted: don't start a new one behind the person's back */
  private mapStopped = "";
  private mapShown = false;
  private mapSaved = 0;
  private lastGaze = 0;
  private busyRecenter = false;
  private tab: HTMLElement;
  private prompt: HTMLElement;
  private arrow: HTMLElement;
  private canvas: HTMLCanvasElement;
  private field: HTMLElement | null = null;
  private layout: KeyLayout = "en";
  private shift = false;
  /** Key typed last: looking on at it repeats it, but more slowly than typing it the first time */
  private lastKey = "";

  constructor(
    private host: GazeToolsHost,
    private opts: GazeToolsOptions,
  ) {
    this.box.setAttribute("data-gaze-ignore", "");
    this.box.setAttribute("data-frha-tools", "");
    this.box.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:${opts.zIndex};`;
    this.root = this.box.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = CSS;
    const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string) => {
      const e = document.createElement(tag);
      e.className = cls;
      e.hidden = true;
      this.root.append(e);
      return e;
    };
    this.root.append(style);
    this.canvas = make("canvas", "");
    this.tab = make("div", "tab");
    this.arrow = make("div", "arrow");
    this.prompt = make("div", "prompt");
    this.prompt.setAttribute("role", "status");
    document.documentElement.append(this.box);
  }

  destroy() {
    this.flushAttention();
    this.closePanel();
    this.box.remove();
  }

  /** A panel or a "look at…" step is open. */
  get busy() {
    return !!this.panel || !!this.picking || this.busyRecenter;
  }

  // ---------- gaze ----------

  update(x: number, y: number, low: boolean, now: number): ToolPointer | null {
    const onScreen = !low && x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight;
    if (onScreen && this.settings.lookAwayPause) this.away.looking(now);
    const dt = this.lastGaze ? now - this.lastGaze : 0;
    this.lastGaze = now;
    const dock = this.settings.dock || this.reading; // the only way out of reading mode with the eyes
    this.tab.hidden = !dock || !!this.panel;
    this.velocity = 0;
    this.arrow.hidden = true;
    if (this.busyRecenter) return { x, y, progress: 0, hidden: true };
    if (low) {
      this.steady = null;
      return this.busy ? { x, y, progress: 0 } : null;
    }
    if (this.panel) return this.overPanel(x, y, now);
    if (this.picking) return this.pick(x, y, now);
    this.remember(x, y, dt, now);

    if (dock && x >= innerWidth - Math.max(20, innerWidth * 0.025) && y > innerHeight * 0.25 && y < innerHeight * 0.75) {
      this.edgeSince ??= now;
      if (now - this.edgeSince > 650) this.openDock();
      return { x, y, progress: Math.min(1, (now - this.edgeSince) / 650) };
    }
    this.edgeSince = null;

    if (this.settings.edgeScroll) {
      const el = document.elementFromPoint(Math.min(x, innerWidth - 1), Math.min(y, innerHeight - 1));
      const cx = Math.min(Math.max(x, 1), innerWidth - 2);
      const allowed = (dir: 1 | -1) => {
        if (!scrollTarget(cx, innerHeight / 2, dir)) return false;
        // At (or past) the very edge nobody is aiming at a button.
        if (dir > 0 ? y >= innerHeight - 4 : y <= Math.max(16, innerHeight * 0.025)) return true;
        return !pinnedBar(el) || !this.onControl(x, y, now);
      };
      const v = this.scroller.speed(y, innerHeight, now, allowed, pinnedBars(cx));
      if (v) {
        this.velocity = v;
        this.scrollPoint = { x: cx, y: innerHeight / 2 };
        this.arrow.hidden = false;
        this.arrow.textContent = v > 0 ? "▼" : "▲";
        this.arrow.style.top = v > 0 ? "auto" : "12px";
        this.arrow.style.bottom = v > 0 ? "12px" : "auto";
        return { x, y, progress: 0, hidden: this.reading };
      }
    }
    return this.reading ? { x, y, progress: 0, hidden: true } : null;
  }

  /** Call once per animation frame, also when no gaze arrives. */
  frame(now: number) {
    const dt = Math.min(now - this.lastFrame, 100);
    this.lastFrame = now;
    if (this.settings.lookAwayPause && !document.hidden && this.away.check(now)) this.host.toast("⏸ Paused while you look away");
    if (this.mapShown) this.drawMap();
    if (!this.velocity || now - this.lastGaze > 300) return;
    const target = scrollTarget(this.scrollPoint.x, this.scrollPoint.y, this.velocity > 0 ? 1 : -1);
    this.carry += (this.velocity * dt) / 1000;
    const whole = Math.trunc(this.carry);
    this.carry -= whole;
    if (whole) target?.scrollBy({ top: whole, behavior: "instant" });
  }

  /** An element on the page was chosen (dwell or blink). True when the tools handle it instead of a plain click. */
  intercept(el: HTMLElement, x: number, y: number, now: number): boolean {
    if (this.settings.clickMenu) {
      this.openMenu(el, x, y);
      return true;
    }
    if (this.settings.chooser && this.offerChoices(el, x, y, now)) return true;
    return this.keyboardFor(el);
  }

  private keyboardFor(el: HTMLElement) {
    if (!this.settings.autoKeyboard || !isTextField(el)) return false;
    this.openKeyboard(el);
    return true;
  }

  private press(el: HTMLElement) {
    if (!this.keyboardFor(el)) this.host.select(el);
  }

  /**
   * A deliberate blink (or "click" by voice) while a panel is open presses the button being looked at.
   * For a blink, pass when it began. True when the tools took the click.
   */
  click(blinkStart?: number): boolean {
    const was = this.busy;
    const on = blinkStart === undefined ? this.hot : this.aim.before(blinkStart)?.on;
    this.aim.clear();
    if (on) this.fire(on);
    return was || this.busy;
  }

  run(action: ToolAction) {
    if (this.busyRecenter) return;
    if (this.panel || this.picking) {
      const was = this.kind;
      this.cancel();
      if (was === action) return; // the same gesture closes it again
    }
    if (action === "eye-tools") return this.openDock(false);
    if (action === "reading-mode") return this.toggleReading();
    if (action === "recenter") return void this.recenter();
    if (action === "click-menu") return this.pickFor("menu", "Look at the place you want to click", (x, y) => this.openMenu(this.near(x, y), x, y));
    if (action === "read-text") return this.pickText();
    const el = document.activeElement;
    if (isTextField(el)) return this.openKeyboard(el);
    this.pickFor("menu", "Look at the text box", (x, y) => {
      const f = this.near(x, y);
      if (isTextField(f)) this.openKeyboard(f);
      else this.host.toast("No text box there");
    });
  }

  cancel() {
    this.closePanel();
    this.picking = null;
    this.prompt.hidden = true;
    this.steady = null;
  }

  /** Tracking stopped or the tab was left: not the same as looking away. */
  pause() {
    this.cancel();
    this.away.reset();
    this.velocity = 0;
    this.flushAttention();
  }

  // ---------- picking a place on the page ----------

  private pickFor(kind: Picking["kind"], prompt: string, done: Picking["done"]) {
    this.picking = { kind, prompt, done };
    this.steady = null;
    this.prompt.textContent = prompt;
    this.prompt.hidden = false;
  }

  private pick(x: number, y: number, now: number): ToolPointer {
    const need = Math.max(this.opts.dwellMs() * 1.2, 900);
    if (!this.steady || Math.hypot(x - this.steady.x, y - this.steady.y) > 60) this.steady = { x, y, since: now };
    const s = this.steady;
    // The average of a steady look is a better answer than its last sample.
    s.x += (x - s.x) * 0.1;
    s.y += (y - s.y) * 0.1;
    const progress = Math.min(1, (now - s.since) / need);
    if (progress >= 1) {
      const p = this.picking!;
      this.picking = null;
      this.steady = null;
      this.prompt.hidden = true;
      p.done(s.x, s.y);
      return { x: s.x, y: s.y, progress: 0 };
    }
    return { x: s.x, y: s.y, progress };
  }

  private onControl(x: number, y: number, now: number) {
    return this.index.get({ radius: 0 }, now).some(({ rect: r }) => x > r.left - 12 && x < r.right + 12 && y > r.top - 12 && y < r.bottom + 12);
  }

  private near(x: number, y: number): HTMLElement | null {
    this.index.invalidate();
    return findSnapTarget(this.index, x, y, { radius: Math.max(24, this.opts.snapRadius() / 2) }, performance.now())?.el ?? null;
  }

  // ---------- panels ----------

  private open(kind: string, title: string, rows: Btn[][], place: Place, opts: { keys?: boolean; closesOnLeave?: boolean } = {}) {
    this.closePanel();
    const p = document.createElement("div");
    p.className = `panel ${place}${opts.keys ? " keys" : ""}`;
    p.setAttribute("role", "dialog");
    p.setAttribute("aria-label", title);
    const h = document.createElement("h2");
    h.textContent = title;
    p.append(h);
    for (const row of rows) {
      const r = document.createElement("div");
      r.className = "row";
      for (const b of row) {
        const e = document.createElement("button");
        e.type = "button";
        e.textContent = b.label;
        if (b.on) e.className = "on";
        if (b.grow) e.style.flexGrow = String(b.grow);
        // The field being typed in must keep the focus.
        e.addEventListener("mousedown", (ev) => ev.preventDefault());
        e.addEventListener("click", () => this.fire(e));
        this.actions.set(e, b);
        r.append(e);
      }
      p.append(r);
    }
    this.root.append(p);
    this.panel = p;
    this.kind = kind;
    this.box.dataset.panel = kind;
    this.closesOnLeave = !!opts.closesOnLeave;
    this.lastOver = performance.now();
    this.dwell.reset();
    this.aim.clear();
  }

  private closePanel() {
    this.panel?.remove();
    this.panel = null;
    this.kind = "";
    delete this.box.dataset.panel;
    this.hot = null;
    this.actions.clear();
    this.dwell.reset();
  }

  private fire(e: HTMLElement) {
    const b = this.actions.get(e);
    if (!b) return;
    this.lastKey = e.textContent ?? "";
    if (!b.keep) this.closePanel();
    b.run();
  }

  private overPanel(x: number, y: number, now: number): ToolPointer {
    const p = this.panel!;
    const keys = p.classList.contains("keys");
    const r = p.getBoundingClientRect();
    if (x > r.left - 70 && x < r.right + 70 && y > r.top - 70 && y < r.bottom + 70) this.lastOver = now;
    else if (now - this.lastOver > (this.closesOnLeave ? 900 : 6000)) {
      this.closePanel();
      return { x, y, progress: 0 };
    }
    let hit: HTMLElement | null = null;
    let best = 22;
    for (const e of this.actions.keys()) {
      const q = e.getBoundingClientRect();
      const d = Math.hypot(Math.max(q.left - x, 0, x - q.right), Math.max(q.top - y, 0, y - q.bottom)) - (e === this.hot ? 14 : 0);
      if (d < best) {
        best = d;
        hit = e;
      }
    }
    if (hit !== this.hot) {
      this.hot?.classList.remove("hot");
      hit?.classList.add("hot");
      this.hot = hit;
    }
    this.dwell.opts.dwellMs = this.opts.dwellMs() * (!keys ? 1 : hit?.textContent === this.lastKey ? 1.6 : 0.85);
    if (hit && hit.textContent !== this.lastKey) this.lastKey = "";
    this.dwell.opts.requireLeave = !keys; // double letters
    const st = this.dwell.update(hit, now);
    this.aim.note(hit, x, y, now);
    const at = hit ? magnetPoint(x, y, hit.getBoundingClientRect(), 40) : { x, y };
    if (this.opts.dwellClick?.() === false) return { ...at, progress: 0 };
    if (st.selected) this.fire(st.selected);
    return { ...at, progress: st.progress };
  }

  private grid(items: Btn[], cols: number): Btn[][] {
    const out: Btn[][] = [];
    for (let i = 0; i < items.length; i += cols) out.push(items.slice(i, i + cols));
    return out;
  }

  private closeButton: Btn = { label: "✕ Close · बंद", run: () => {} };

  // ---------- tools ----------

  private openDock(closesOnLeave = true) {
    this.edgeSince = null;
    const items: Btn[] = [
      { label: "🖱 Click menu", run: () => this.run("click-menu") },
      { label: "⌨ Keyboard · कीबोर्ड", run: () => this.run("eye-keyboard") },
      { label: "📖 Text · पाठ", run: () => this.run("read-text") },
      { label: this.reading ? "👓 Stop reading mode" : "👓 Reading mode · पढ़ें", on: this.reading, run: () => this.toggleReading() },
      { label: "🎯 Re-centre · ठीक करें", run: () => void this.recenter() },
    ];
    if (this.host.browserBar) items.push({ label: "🗂 Tabs and window", run: () => this.host.browserBar!() });
    if (this.settings.attentionMap) {
      items.push({ label: this.mapShown ? "🔥 Hide attention map" : "🔥 Attention map", on: this.mapShown, run: () => this.toggleMap() });
      items.push({ label: "🗑 Delete map of this page", run: () => this.deleteMap() });
    }
    items.push(this.closeButton);
    this.open("eye-tools", "Eye tools", this.grid(items, 2), "right", { closesOnLeave });
  }

  private offerChoices(el: HTMLElement, x: number, y: number, now: number): boolean {
    const own = el.getBoundingClientRect();
    if (Math.min(own.width, own.height) >= 36) return false;
    const reach = Math.max(40, this.opts.snapRadius() * 0.6);
    const near = this.index
      .get({ radius: reach }, now)
      .map(({ el: e, rect: r }) => ({ e, r, d: Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)) }))
      .filter((c) => c.d <= reach && (c.e === el || (!c.e.contains(el) && !el.contains(c.e))))
      .sort((a, b) => a.d - b.d);
    const seen = new Set<string>();
    const list = near.filter((c) => {
      const k = `${nameOf(c.e)}|${(c.e as HTMLAnchorElement).href ?? ""}`;
      return !seen.has(k) && !!seen.add(k);
    });
    if (list.length < 2) return false;
    // Keep them in page order, so the big buttons sit the way the small ones do.
    const shown = list.slice(0, 6).sort((a, b) => a.r.top - b.r.top || a.r.left - b.r.left);
    this.open("chooser", "Which one? · कौन सा?", this.grid([...shown.map((c) => ({ label: nameOf(c.e), run: () => this.press(c.e) })), this.closeButton], shown.length > 3 ? 3 : 2), "center");
    return true;
  }

  private openMenu(el: HTMLElement | null, x: number, y: number) {
    const target = el ?? (document.elementFromPoint(x, y) as HTMLElement | null) ?? document.body;
    const r = el?.getBoundingClientRect();
    const px = r ? Math.min(Math.max(x, r.left + 1), r.right - 1) : x;
    const py = r ? Math.min(Math.max(y, r.top + 1), r.bottom - 1) : y;
    const link = target.closest<HTMLAnchorElement>("a[href]");
    const items: Btn[] = [
      { label: "👆 Click · क्लिक", run: () => (el ? this.press(el) : target.click()) },
      { label: "👆👆 Double-click", run: () => doubleClick(target, px, py) },
      { label: "📋 Right-click", run: () => void (rightClick(target, px, py) || this.openContext(target, x, y)) },
    ];
    if (link && /^https?:/.test(link.href)) items.push({ label: "↗ Open in new tab", run: () => this.host.openTab(link.href) });
    items.push({ label: "✋ Drag from here", run: () => this.startDrag(target, px, py) }, { label: "📖 Text here · पाठ", run: () => this.showText(TextPick.at(x, y)) }, this.closeButton);
    this.open("click-menu", el ? nameOf(el) : "What do you want to do here?", this.grid(items, 2), "center");
  }

  /** Stands in for the browser's own right-click menu, which scripts can't open. */
  private openContext(target: HTMLElement, x: number, y: number) {
    const link = target.closest<HTMLAnchorElement>("a[href]");
    const img = target.closest("img") ?? target.querySelector("img");
    const items: Btn[] = [];
    if (link && /^https?:/.test(link.href)) {
      items.push({ label: "↗ Open link in new tab", run: () => this.host.openTab(link.href) }, { label: "🔗 Copy link", run: () => void this.copy(link.href) });
    }
    if (img && /^https?:/.test(img.src)) items.push({ label: "🖼 Open picture in new tab", run: () => this.host.openTab(img.src) });
    items.push({ label: "📖 Text here · पाठ", run: () => this.showText(TextPick.at(x, y)) }, { label: "⬅ Back · वापस", run: () => history.back() }, this.closeButton);
    this.open("context", "Right-click", this.grid(items, 2), "center");
  }

  private startDrag(src: HTMLElement, x: number, y: number) {
    this.pickFor("drop", "Look at the place to drop it", (tx, ty) => void drag(src, { x, y }, { x: tx, y: ty }).then(() => this.host.toast("Dragged")));
  }

  private toggleReading() {
    this.reading = !this.reading;
    this.box.dataset.reading = String(this.reading);
    this.host.toast(this.reading ? "👓 Reading mode: nothing is clicked. Look at the right edge to stop." : "Reading mode off");
  }

  private async recenter() {
    this.cancel();
    this.busyRecenter = true;
    const dot = document.createElement("div");
    dot.className = "target";
    this.root.append(dot);
    this.prompt.textContent = "Look at the dot · बिंदु को देखें";
    this.prompt.hidden = false;
    let message = "Couldn't re-centre. Please try again.";
    try {
      await new Promise((r) => setTimeout(r, 900));
      message = await this.host.recenter();
    } catch (err) {
      message = (err as Error).message || message;
    } finally {
      dot.remove();
      this.prompt.hidden = true;
      this.busyRecenter = false;
      this.host.toast(message);
    }
  }

  // ---------- text ----------

  private pickText() {
    this.pickFor("text", "Look at the text you want", (x, y) => this.showText(TextPick.at(x, y)));
  }

  private showText(t: TextPick | null) {
    if (!t) return this.host.toast("No text there");
    const scope = (s: "word" | "sentence" | "paragraph", label: string): Btn => ({ label, keep: true, on: t.scope === s, run: () => (t.setScope(s), this.showText(t)) });
    const r = getSelection()?.rangeCount ? getSelection()!.getRangeAt(0).getBoundingClientRect() : null;
    const done = () => t.clear();
    this.open(
      "text",
      t.value.slice(0, 220),
      [
        [{ label: "◀ Previous", keep: true, run: () => this.showText(t.move(-1)) }, scope("word", "Word"), scope("sentence", "Sentence"), scope("paragraph", "Paragraph"), { label: "Next ▶", keep: true, run: () => this.showText(t.move(1)) }],
        [
          { label: "📄 Copy · कॉपी", run: () => void this.copy(t.value).then(done) },
          { label: "🔊 Read aloud · सुनें", keep: true, run: () => this.host.speak(t.value) },
          { label: "🌐 Translate · अनुवाद", run: () => void this.translate(t.value).then(done) },
          { label: "✕ Close · बंद", run: done },
        ],
      ],
      r && r.top + r.height / 2 > innerHeight / 2 ? "top" : "bottom",
    );
  }

  private async copy(text: string) {
    this.host.toast((await copyText(text)) ? "Copied · कॉपी हो गया" : "This page doesn't allow copying");
  }

  private async translate(text: string) {
    this.host.toast("Translating…");
    const out = await translateOnDevice(text);
    if (out) {
      this.open("translation", out, [[{ label: "🔊 Read aloud · सुनें", keep: true, run: () => this.host.speak(out) }, { label: "📄 Copy · कॉपी", run: () => void this.copy(out) }, this.closeButton]], "center");
      return;
    }
    // Leaving the device is the person's decision, every time.
    this.open("translate-ask", "Translating on this device isn't available. Open Google Translate? This sends the selected text to Google.", [[
      { label: "Yes · हाँ", run: () => this.host.openTab(`https://translate.google.com/?sl=auto&tl=${translationTarget(text).to}&op=translate&text=${encodeURIComponent(text.slice(0, 1500))}`) },
      { label: "No · नहीं", run: () => {} },
    ]], "center");
  }

  // ---------- keyboard ----------

  private openKeyboard(el: HTMLElement) {
    this.field = el;
    el.focus({ preventScroll: true });
    this.drawKeyboard();
  }

  private drawKeyboard() {
    const el = this.field;
    if (!el?.isConnected) return this.closePanel();
    const text = fieldText(el);
    const word = text.split(/\s/).pop() ?? "";
    const again = () => this.drawKeyboard();
    const key = (label: string, run: () => void, extra: Partial<Btn> = {}): Btn => ({ label, keep: true, run: () => (run(), again()), ...extra });
    const upper = this.shift && this.layout === "en";
    const letters = KEY_LAYOUTS[this.layout].map((row) =>
      row.map((k) => {
        const c = upper ? k.toUpperCase() : k;
        return key(c, () => {
          this.shift = false;
          typeText(el, c);
        });
      }),
    );
    const words = (this.host.suggest ?? suggestCommon)(word).slice(0, 4);
    const hints = words.map((w) => key(w, () => (backspace(el, Array.from(word).length), typeText(el, `${w} `))));
    const r = el.getBoundingClientRect();
    const place = r.top + r.height / 2 > innerHeight / 2 ? "top" : "bottom";
    const controls: Btn[] = [
      ...(this.layout === "en" ? [key("⇧", () => (this.shift = !this.shift), { on: this.shift })] : []),
      ...(Object.keys(KEY_LAYOUTS) as KeyLayout[]).filter((l) => l !== this.layout).map((l) => key(KEY_LAYOUT_LABELS[l], () => (this.layout = l))),
      key("Space · स्पेस", () => typeText(el, " "), { grow: 2.5 }),
      key("⌫", () => backspace(el)),
      { label: "↵", keep: true, run: () => this.enter(el) },
      { label: "✕", run: () => {} },
    ];
    const over = this.lastOver;
    this.open("eye-keyboard", text ? `…${text.slice(-60)}` : "Type with your eyes · आँखों से टाइप करें", [...(hints.length ? [hints] : []), ...letters, controls], place, { keys: true });
    this.lastOver = over || performance.now();
  }

  private enter(el: HTMLElement) {
    const submit = pressEnter(el);
    if (el instanceof HTMLInputElement) {
      this.closePanel();
      if (submit) this.host.select(submit); // asks first on payment and sign-in forms
    } else setTimeout(() => this.kind === "eye-keyboard" && this.drawKeyboard(), 50);
  }

  // ---------- attention map ----------

  private remember(x: number, y: number, dt: number, now: number) {
    if (!this.settings.attentionMap) return;
    const page = pageKey();
    if (page === this.mapStopped) return;
    if (page !== this.mapPage) {
      this.flushAttention();
      this.mapPage = page;
      this.map = new AttentionMap();
      const fresh = this.map;
      void this.host.loadAttention?.(page).then((d) => {
        if (d) for (const [k, v] of Object.entries(d)) fresh.data[k] = (fresh.data[k] ?? 0) + v;
      });
    }
    this.map.add(x + scrollX, y + scrollY, dt);
    if (now - this.mapSaved > 10_000) {
      this.mapSaved = now;
      this.flushAttention();
    }
  }

  private flushAttention() {
    if (this.mapPage && Object.keys(this.map.data).length) this.host.saveAttention?.(this.mapPage, this.map.data);
  }

  private toggleMap() {
    this.mapShown = !this.mapShown;
    this.canvas.hidden = !this.mapShown;
    this.box.dataset.map = String(this.mapShown);
  }

  private deleteMap() {
    this.map = new AttentionMap();
    this.mapStopped = pageKey();
    this.host.saveAttention?.(this.mapStopped, null);
    this.host.toast("Deleted. This page isn't recorded again until you reopen it.");
  }

  private drawMap() {
    const c = this.canvas;
    if (c.width !== innerWidth || c.height !== innerHeight) {
      c.width = innerWidth;
      c.height = innerHeight;
    }
    const ctx = c.getContext("2d");
    if (ctx) this.map.draw(ctx, scrollX, scrollY, c.width, c.height);
  }
}
