export type TextScope = "word" | "sentence" | "paragraph";

/** Bounds of the word or sentence around a position. Works for Hindi and English. */
export function pieceAt(text: string, at: number, scope: TextScope): [number, number] {
  if (scope === "paragraph") return [0, text.length];
  const seg = new Intl.Segmenter(/[\u0900-\u097f]/.test(text) ? "hi" : "en", { granularity: scope });
  let last: [number, number] = [0, text.length];
  for (const s of seg.segment(text)) {
    if (!s.segment.trim() || (scope === "word" && !s.isWordLike)) continue;
    last = [s.index, s.index + s.segment.trimEnd().length];
    if (at < s.index + s.segment.length) return last;
  }
  return last;
}

const BLOCKS = "p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th,figcaption,pre,dd,dt,article,section,div,main,body";

/** A paragraph on the page, with the selection the person is adjusting. */
export class TextPick {
  private nodes: { node: Text; from: number }[] = [];
  text = "";
  private at = 0;
  scope: TextScope = "sentence";
  range: [number, number] = [0, 0];

  private constructor(private block: Element) {}

  static at(x: number, y: number): TextPick | null {
    const hit = document.elementFromPoint(x, y);
    // Text people type (and passwords) is never picked up here.
    if (!hit || hit.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])")) return null;
    const caret = document.caretRangeFromPoint?.(x, y);
    const start = caret?.startContainer instanceof Text && hit.contains(caret.startContainer) ? caret.startContainer.parentElement! : hit;
    const block = start.closest(BLOCKS);
    if (!block || !block.textContent?.trim() || block.textContent.length > 6000) return null;
    const t = new TextPick(block);
    const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement?.closest("script,style,noscript") || !n.parentElement?.getClientRects().length ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      t.nodes.push({ node: n, from: t.text.length });
      if (n === caret?.startContainer) t.at = t.text.length + (caret?.startOffset ?? 0);
      t.text += n.data;
    }
    if (!t.text.trim()) return null;
    t.setScope("sentence");
    return t;
  }

  setScope(s: TextScope) {
    this.scope = s;
    this.range = pieceAt(this.text, this.at, s);
    this.show();
  }

  /** Next (1) or previous (-1) word or sentence; at the end of a paragraph, the neighbouring one. */
  move(dir: 1 | -1): TextPick {
    const [a, b] = this.range;
    const rest = dir > 0 ? this.text.slice(b).search(/\S/) : this.text.slice(0, a).trimEnd().length - 1;
    if (this.scope !== "paragraph" && rest >= 0) {
      this.at = dir > 0 ? b + rest : rest;
      this.setScope(this.scope);
      return this;
    }
    const all = [...document.querySelectorAll("p,li,h1,h2,h3,h4,h5,h6,blockquote,td,dd")].filter((e) => e.textContent?.trim() && e.getClientRects().length);
    const i = all.indexOf(this.block);
    const next = i < 0 ? undefined : all[i + dir];
    if (!next) return this;
    next.scrollIntoView({ block: "nearest" });
    const r = next.getBoundingClientRect();
    const p = TextPick.at(r.left + Math.min(20, r.width / 2), r.top + Math.min(12, r.height / 2));
    if (!p) return this;
    if (dir < 0) p.at = p.text.trimEnd().length - 1;
    p.setScope(this.scope);
    return p;
  }

  get value() {
    return this.text.slice(...this.range).replace(/\s+/g, " ").trim();
  }

  private point(offset: number): [Text, number] {
    const n = this.nodes.findLast((q) => q.from <= offset) ?? this.nodes[0]!;
    return [n.node, Math.min(offset - n.from, n.node.data.length)];
  }

  private show() {
    const r = document.createRange();
    r.setStart(...this.point(this.range[0]));
    r.setEnd(...this.point(this.range[1]));
    const sel = getSelection();
    sel?.removeAllRanges();
    sel?.addRange(r);
  }

  clear() {
    getSelection()?.removeAllRanges();
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // http pages have no clipboard API; the old command works for extensions.
    const prev = document.activeElement;
    const t = document.createElement("textarea");
    t.value = text;
    t.style.cssText = "position:fixed;opacity:0";
    t.setAttribute("data-gaze-ignore", "");
    document.body.append(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    if (prev instanceof HTMLElement) prev.focus({ preventScroll: true });
    return ok;
  }
}

interface TranslatorApi {
  availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
  create(o: { sourceLanguage: string; targetLanguage: string }): Promise<{ translate(t: string): Promise<string>; destroy?(): void }>;
}

export const translationTarget = (text: string) => (/[\u0900-\u097f]/.test(text) ? { from: "hi", to: "en" } : { from: "en", to: "hi" });

/** Chrome's built-in translator, on this device. Null when it isn't ready: nothing is sent anywhere. */
export async function translateOnDevice(text: string): Promise<string | null> {
  const api = (globalThis as { Translator?: TranslatorApi }).Translator;
  if (!api) return null;
  const { from, to } = translationTarget(text);
  try {
    const pair = { sourceLanguage: from, targetLanguage: to };
    if ((await api.availability(pair)) !== "available") return null;
    const t = await api.create(pair);
    const out = await t.translate(text);
    t.destroy?.();
    return out;
  } catch {
    return null;
  }
}
