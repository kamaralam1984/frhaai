/** Acting on the page: mouse gestures and typing, from script. */

const TEXT_TYPES = new Set(["text", "search", "url", "tel", "email", "number", ""]);

/** Fields the eye keyboard may type into. Passwords and card details are always left to the person. */
export function isTextField(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement) || el.closest("[data-no-gaze-keyboard]")) return false;
  if (/cc-|password|one-time-code/.test(el.getAttribute("autocomplete") ?? "")) return false;
  if (/card|cvv|cvc|passw|\bpin\b|otp/i.test(`${el.getAttribute("name") ?? ""} ${el.id}`)) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) return TEXT_TYPES.has(el.getAttribute("type")?.toLowerCase() ?? "") && !el.readOnly && !el.disabled;
  return el.isContentEditable;
}

type Field = HTMLInputElement | HTMLTextAreaElement;
const isField = (el: Element): el is Field => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;

export const fieldText = (el: HTMLElement) => (isField(el) ? el.value : (el.textContent ?? ""));

/** Set the value the way frameworks like React notice. */
function setValue(el: Field, v: string) {
  const proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, v);
  el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText" }));
}

function focus(el: HTMLElement) {
  if (document.activeElement !== el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
}

export function typeText(el: HTMLElement, text: string) {
  focus(el);
  const before = fieldText(el);
  // The editing command goes through the page's own handlers, which chat apps and editors rely on.
  const ok = document.execCommand("insertText", false, text);
  if (!ok && isField(el) && el.value === before) setValue(el, before + text);
}

export function backspace(el: HTMLElement, count = 1) {
  focus(el);
  for (let i = 0; i < count; i++) {
    const before = fieldText(el);
    const ok = document.execCommand("delete");
    if (!ok && isField(el) && el.value === before) setValue(el, Array.from(before).slice(0, -1).join(""));
  }
}

/** Enter: the page decides first (chat apps send), then new line or submit. Returns a button to press for forms. */
export function pressEnter(el: HTMLElement): HTMLElement | null {
  focus(el);
  const opts = { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true };
  const go = el.dispatchEvent(new KeyboardEvent("keydown", opts));
  el.dispatchEvent(new KeyboardEvent("keyup", opts));
  if (!go) return null;
  if (!(el instanceof HTMLInputElement)) {
    document.execCommand(el instanceof HTMLTextAreaElement ? "insertText" : "insertParagraph", false, "\n");
    return null;
  }
  const form = el.form;
  if (!form) return null;
  const button = form.querySelector<HTMLElement>('button[type="submit"], input[type="submit"], button:not([type])');
  if (!button) form.requestSubmit();
  return button;
}

const at = (x: number, y: number): MouseEventInit => ({ bubbles: true, cancelable: true, composed: true, view: null, clientX: x, clientY: y, screenX: x, screenY: y });
const pointer = (el: Element, type: string, x: number, y: number, extra: MouseEventInit = {}) =>
  el.dispatchEvent(new PointerEvent(type, { ...at(x, y), pointerId: 1, pointerType: "mouse", isPrimary: true, ...extra }));
const mouse = (el: Element, type: string, x: number, y: number, extra: MouseEventInit = {}) => el.dispatchEvent(new MouseEvent(type, { ...at(x, y), ...extra }));

export function doubleClick(el: HTMLElement, x: number, y: number) {
  for (const detail of [1, 2]) {
    pointer(el, "pointerdown", x, y, { buttons: 1 });
    mouse(el, "mousedown", x, y, { buttons: 1, detail });
    pointer(el, "pointerup", x, y);
    mouse(el, "mouseup", x, y, { detail });
    mouse(el, "click", x, y, { detail });
  }
  mouse(el, "dblclick", x, y, { detail: 2 });
}

/** True when the page showed its own menu. The browser's own menu can't be opened by script. */
export function rightClick(el: Element, x: number, y: number) {
  pointer(el, "pointerdown", x, y, { button: 2, buttons: 2 });
  mouse(el, "mousedown", x, y, { button: 2, buttons: 2 });
  const handled = !mouse(el, "contextmenu", x, y, { button: 2 });
  pointer(el, "pointerup", x, y, { button: 2 });
  mouse(el, "mouseup", x, y, { button: 2 });
  return handled;
}

/** Drag from one point to another: sliders, HTML drag and drop, and pointer-based boards. */
export async function drag(src: Element, from: { x: number; y: number }, to: { x: number; y: number }) {
  if (src instanceof HTMLInputElement && src.type === "range") {
    const r = src.getBoundingClientRect();
    const lo = Number(src.min || 0), hi = Number(src.max || 100);
    setValue(src, String(lo + (hi - lo) * Math.min(1, Math.max(0, (to.x - r.left) / r.width))));
    src.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  const item = src.closest('[draggable="true"], a[href], img');
  const native = item && (item as HTMLElement).draggable ? item : null;
  const data = native ? new DataTransfer() : null;
  const dnd = (el: Element, type: string, x: number, y: number) => el.dispatchEvent(new DragEvent(type, { ...at(x, y), dataTransfer: data }));
  const under = (x: number, y: number) => document.elementFromPoint(x, y) ?? document.body;

  pointer(src, "pointerdown", from.x, from.y, { buttons: 1 });
  mouse(src, "mousedown", from.x, from.y, { buttons: 1 });
  if (native) dnd(native, "dragstart", from.x, from.y);
  let over: Element | null = null;
  let accepts = false;
  for (let i = 1; i <= 12; i++) {
    const x = from.x + ((to.x - from.x) * i) / 12;
    const y = from.y + ((to.y - from.y) * i) / 12;
    const el = under(x, y);
    if (native) {
      if (el !== over) {
        dnd(el, "dragenter", x, y);
        if (over) dnd(over, "dragleave", x, y);
      }
      accepts = !dnd(el, "dragover", x, y);
    } else {
      pointer(el, "pointermove", x, y, { buttons: 1 });
      mouse(el, "mousemove", x, y, { buttons: 1 });
    }
    over = el;
    await new Promise((r) => setTimeout(r, 16)); // boards measure between moves
  }
  const end = under(to.x, to.y);
  if (native) {
    if (accepts) dnd(end, "drop", to.x, to.y);
    dnd(native, "dragend", to.x, to.y);
  } else {
    pointer(end, "pointerup", to.x, to.y);
    mouse(end, "mouseup", to.x, to.y);
  }
}
