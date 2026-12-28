/**
 * Smart actions: one gesture, the right thing on each site.
 * "Like" presses YouTube's thumbs-up, Instagram's heart, X's heart, Facebook's Like…
 * Reactions with no matching button on a site are shown on screen only (and say so).
 * Works in the page (web app) and in a content script (extension); DOM only, no page-world access.
 */

// No "skip ad": YouTube ignores script clicks on its Skip button, so we don't offer a button that can't work.
export type MediaAction = "play-pause" | "next-item" | "previous-item" | "volume-up" | "volume-down" | "mute" | "fullscreen";
export type ReactionAction = "like" | "love" | "react-laugh" | "react-wow" | "react-sad" | "react-angry" | "react-care" | "clap" | "fire" | "react-party" | "save";
export type PageAction = "top" | "close";
export type MeetingAction = "mic-toggle" | "camera-toggle" | "raise-hand" | "captions" | "open-chat" | "leave-call";
export type SmartAction = MediaAction | ReactionAction | PageAction | MeetingAction;

export const MEDIA_ACTIONS: readonly MediaAction[] = ["play-pause", "next-item", "previous-item", "volume-up", "volume-down", "mute", "fullscreen"];
export const REACTION_ACTIONS: readonly ReactionAction[] = ["like", "love", "react-laugh", "react-wow", "react-sad", "react-angry", "react-care", "clap", "fire", "react-party", "save"];
export const PAGE_ACTIONS: readonly PageAction[] = ["top", "close"];
export const MEETING_ACTIONS: readonly MeetingAction[] = ["mic-toggle", "camera-toggle", "raise-hand", "captions", "open-chat", "leave-call"];
export const SMART_ACTIONS: readonly SmartAction[] = [...MEDIA_ACTIONS, ...REACTION_ACTIONS, ...PAGE_ACTIONS, ...MEETING_ACTIONS];

export const REACTION_EMOJI: Record<ReactionAction, string> = {
  like: "👍",
  love: "❤️",
  "react-laugh": "😂",
  "react-wow": "😮",
  "react-sad": "😢",
  "react-angry": "😡",
  "react-care": "🤗",
  clap: "👏",
  fire: "🔥",
  "react-party": "🎉",
  save: "🔖",
};

export const SMART_ACTION_LABELS: Record<SmartAction, string> = {
  "play-pause": "▶️ Play / pause",
  "next-item": "⏭ Next video / post",
  "previous-item": "⏮ Previous video / post",
  "volume-up": "🔊 Volume up",
  "volume-down": "🔉 Volume down",
  mute: "🔇 Mute / unmute",
  fullscreen: "⛶ Full screen / theatre",
  like: "👍 Like",
  love: "❤️ Love",
  "react-laugh": "😂 Haha",
  "react-wow": "😮 Wow",
  "react-sad": "😢 Sad",
  "react-angry": "😡 Angry",
  "react-care": "🤗 Care",
  clap: "👏 Clap",
  fire: "🔥 Fire",
  "react-party": "🎉 Celebrate",
  save: "🔖 Save / bookmark",
  top: "⤒ Back to top",
  close: "✕ Close pop-up",
  "mic-toggle": "🎙 Mic on / off",
  "camera-toggle": "📷 Camera on / off",
  "raise-hand": "✋ Raise / lower hand",
  captions: "💬 Captions on / off",
  "open-chat": "🗨 Open chat",
  "leave-call": "📞 Leave call (do it twice)",
};

export function isMeetingAction(a: string): a is MeetingAction {
  return (MEETING_ACTIONS as readonly string[]).includes(a);
}

export function isSmartAction(a: string): a is SmartAction {
  return (SMART_ACTIONS as readonly string[]).includes(a);
}

export function isReaction(a: string): a is ReactionAction {
  return (REACTION_ACTIONS as readonly string[]).includes(a);
}

export type Site = "youtube" | "instagram" | "facebook" | "x" | "linkedin" | "whatsapp" | "meet" | "zoom" | "other";

export function detectSite(host = location.hostname): Site {
  const h = host.replace(/^www\.|^m\./, "");
  if (/(^|\.)youtube\.com$|^youtu\.be$/.test(h)) return "youtube";
  if (/(^|\.)instagram\.com$/.test(h)) return "instagram";
  if (/(^|\.)facebook\.com$/.test(h)) return "facebook";
  if (/(^|\.)(x|twitter)\.com$/.test(h)) return "x";
  if (/(^|\.)linkedin\.com$/.test(h)) return "linkedin";
  if (/^web\.whatsapp\.com$/.test(h)) return "whatsapp";
  if (h === "meet.google.com") return "meet";
  if (/(^|\.)zoom\.(us|com)$/.test(h)) return "zoom";
  return "other";
}

/** What each action does per site — shown in settings so people know what to expect. */
export const SITE_GUIDE: { site: string; actions: Partial<Record<SmartAction, string>> }[] = [
  { site: "YouTube", actions: { "play-pause": "Play / pause", "next-item": "Next video (Shorts: next short)", like: "👍 Like", love: "👍 Like + ❤️ on screen", fullscreen: "Theatre / full screen", mute: "Mute" } },
  { site: "Instagram", actions: { like: "❤️ Like post or reel", love: "❤️ Like post or reel", save: "🔖 Save", "next-item": "Next post, reel or story", "previous-item": "Previous post, reel or story", "play-pause": "Play / pause reel", mute: "Reel sound on / off" } },
  { site: "Google Meet", actions: { "mic-toggle": "Mic on / off", "camera-toggle": "Camera on / off", "raise-hand": "✋ Raise / lower hand", captions: "Captions", "open-chat": "Chat", love: "💖 reaction", like: "👍 reaction", clap: "👏 reaction", "react-laugh": "😂 reaction", "react-wow": "😮 reaction", "react-party": "🎉 reaction", "leave-call": "Leave (do it twice)" } },
  { site: "Zoom (browser)", actions: { "mic-toggle": "Mute / unmute", "camera-toggle": "Start / stop video", "raise-hand": "✋ Raise hand", "open-chat": "Chat", love: "❤️ reaction", like: "👍 reaction", clap: "👏 reaction", "react-laugh": "😂 reaction", "react-wow": "😮 reaction", "react-party": "🎉 reaction", "leave-call": "Leave (do it twice)" } },
  { site: "Zoom app (Frha desktop)", actions: { "mic-toggle": "Mute / unmute (shortcut)", "camera-toggle": "Start / stop video (shortcut)", "raise-hand": "✋ Raise / lower hand (shortcut)", "open-chat": "Chat (shortcut)", "leave-call": "Leave (do it twice)" } },
  { site: "Facebook", actions: { like: "👍 Like", love: "❤️ Love", "react-laugh": "😂 Haha", "react-wow": "😮 Wow", "react-sad": "😢 Sad", "react-angry": "😡 Angry", "react-care": "🤗 Care", "next-item": "Next post" } },
  { site: "X (Twitter)", actions: { like: "❤️ Like", love: "❤️ Like", save: "🔖 Bookmark", "next-item": "Next post" } },
  { site: "LinkedIn", actions: { like: "👍 Like", love: "❤️ Love", clap: "👏 Celebrate", "react-laugh": "😂 Funny", "react-care": "🤝 Support", "next-item": "Next post" } },
  { site: "Any site with video", actions: { "play-pause": "Play / pause", "volume-up": "Volume up", "volume-down": "Volume down", mute: "Mute", "next-item": "Next post / page down" } },
];

export interface SmartResult {
  ok: boolean;
  message: string;
  /** Emoji to burst on screen (reactions) */
  emoji?: string;
}

// ---------- helpers ----------

function visible(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
  const s = getComputedStyle(el);
  return s.visibility !== "hidden" && s.display !== "none" && s.opacity !== "0";
}

/** The visible element whose centre is nearest the middle of the screen (the post you're looking at). */
function nearestCenter<T extends Element>(els: Iterable<T>): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  const cx = innerWidth / 2;
  const cy = innerHeight / 2;
  for (const el of els) {
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    const d = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
    if (d < bestD) {
      bestD = d;
      best = el;
    }
  }
  return best;
}

function $$<T extends Element = HTMLElement>(sel: string, root: ParentNode = document): T[] {
  return Array.from(root.querySelectorAll<T>(sel));
}

function clickable(el: Element | null | undefined): HTMLElement | null {
  if (!el) return null;
  return (el.closest("button, [role='button'], a") as HTMLElement | null) ?? (el as HTMLElement);
}

function press(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const opts = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  el.dispatchEvent(new PointerEvent("pointerdown", opts));
  el.dispatchEvent(new MouseEvent("mousedown", opts));
  el.dispatchEvent(new PointerEvent("pointerup", opts));
  el.dispatchEvent(new MouseEvent("mouseup", opts));
  el.click();
}

function hover(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const opts = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  for (const t of ["pointerover", "pointerenter", "mouseover", "mouseenter", "mousemove"]) {
    el.dispatchEvent(t.startsWith("pointer") ? new PointerEvent(t, opts) : new MouseEvent(t, opts));
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitFor<T>(fn: () => T | null, ms = 1500): Promise<T | null> {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    const v = fn();
    if (v) return v;
    await wait(60);
  }
  return null;
}

function mainVideo(): HTMLVideoElement | null {
  const vids = $$<HTMLVideoElement>("video").filter((v) => visible(v) && v.readyState > 0);
  // Prefer a playing video, then the one in the middle of the screen.
  return vids.find((v) => !v.paused) ?? nearestCenter(vids);
}

function postContainers(): HTMLElement[] {
  return $$("article, [role='article'], ytd-rich-item-renderer, ytd-reel-video-renderer, div[data-pagelet^='FeedUnit'], .feed-shared-update-v2");
}

function nextPost(dir: 1 | -1): boolean {
  const posts = postContainers().filter((p) => p.getBoundingClientRect().height > 80);
  if (posts.length) {
    const target =
      dir === 1
        ? posts.find((p) => p.getBoundingClientRect().top > 40)
        : [...posts].reverse().find((p) => p.getBoundingClientRect().top < -40);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      return true;
    }
  }
  window.scrollBy({ top: dir * Math.round(innerHeight * 0.85), behavior: "smooth" });
  return false;
}

/** Find the like-type button nearest the centre; skip ones already pressed. */
function findToggle(selectors: string[], pressedTest: (el: HTMLElement) => boolean): { el: HTMLElement | null; already: boolean } {
  const all = selectors.flatMap((s) => $$(s)).map((e) => clickable(e)).filter((e): e is HTMLElement => !!e);
  const el = nearestCenter(all);
  if (!el) return { el: null, already: false };
  return { el, already: pressedTest(el) };
}

const ariaPressed = (el: HTMLElement) => el.getAttribute("aria-pressed") === "true";

// ---------- per-site like ----------

function likeTargets(site: Site): { el: HTMLElement | null; already: boolean } {
  switch (site) {
    case "youtube":
      return findToggle(
        ["like-button-view-model button", "#segmented-like-button button", "ytd-toggle-button-renderer#like-button button", "#like-button button"],
        ariaPressed,
      );
    case "instagram": {
      const unliked = $$("svg[aria-label='Like']").map((s) => clickable(s)).filter((e): e is HTMLElement => !!e);
      const liked = $$("svg[aria-label='Unlike']").map((s) => clickable(s)).filter((e): e is HTMLElement => !!e);
      const el = nearestCenter([...unliked, ...liked]);
      return { el, already: !!el && liked.includes(el) };
    }
    case "x": {
      const un = $$("[data-testid='like']");
      const done = $$("[data-testid='unlike']");
      const el = nearestCenter([...un, ...done]);
      return { el, already: !!el && done.includes(el) };
    }
    case "facebook":
      return findToggle(["[aria-label='Like'][role='button']", "[aria-label='Remove Like'][role='button']"], (el) => el.getAttribute("aria-label") === "Remove Like");
    case "linkedin":
      return findToggle(["button[aria-label^='React Like']", "button.react-button__trigger"], ariaPressed);
    default:
      return genericLike();
  }
}

function genericLike(): { el: HTMLElement | null; already: boolean } {
  const cands = $$("button, [role='button']").filter((b) =>
    /^(like|love|heart|favou?rite)\b/i.test((b.getAttribute("aria-label") || b.getAttribute("title") || b.textContent || "").trim()),
  );
  const el = nearestCenter(cands);
  return { el, already: !!el && ariaPressed(el) };
}

async function doLike(site: Site): Promise<SmartResult> {
  const t = site === "other" ? genericLike() : likeTargets(site);
  if (!t.el) return { ok: false, message: "No like button found here" };
  if (t.already) return { ok: true, message: "Already liked — kept it" };
  press(t.el);
  return { ok: true, message: "Liked" };
}

/** Facebook / LinkedIn reaction pickers open on hover over the Like button. */
const REACTION_NAMES: Partial<Record<Site, Partial<Record<ReactionAction, string>>>> = {
  facebook: { like: "Like", love: "Love", "react-care": "Care", "react-laugh": "Haha", "react-wow": "Wow", "react-sad": "Sad", "react-angry": "Angry" },
  linkedin: { like: "Like", love: "Love", clap: "Celebrate", "react-care": "Support", "react-laugh": "Funny", "react-wow": "Insightful" },
};

async function doReaction(site: Site, action: ReactionAction): Promise<SmartResult> {
  const emoji = REACTION_EMOJI[action];
  const name = REACTION_NAMES[site]?.[action];
  if (name && name !== "Like") {
    const like = likeTargets(site).el;
    if (!like) return { ok: false, message: "No post to react to here", emoji };
    hover(like);
    const btn = await waitFor(() => nearestCenter($$(`[aria-label='${name}'][role='button'], button[aria-label='${name}'], [aria-label='${name}']`)));
    if (!btn) return { ok: false, message: `Couldn't open the reactions menu — showed ${emoji} on screen`, emoji };
    press(clickable(btn) ?? (btn as HTMLElement));
    return { ok: true, message: `Reacted ${emoji}`, emoji };
  }
  // Sites whose only reaction is a like/heart: like + show the reaction.
  if (action === "like" || action === "love" || ((site === "instagram" || site === "x") && action === "fire")) {
    const r = await doLike(site);
    return { ...r, emoji };
  }
  return { ok: true, message: `${emoji} shown on screen (this site has no such reaction)`, emoji };
}

async function doSave(site: Site): Promise<SmartResult> {
  const emoji = REACTION_EMOJI.save;
  let el: HTMLElement | null = null;
  if (site === "instagram") el = nearestCenter($$("svg[aria-label='Save']").map((s) => clickable(s)).filter((e): e is HTMLElement => !!e));
  else if (site === "x") el = nearestCenter($$("[data-testid='bookmark']"));
  else el = nearestCenter($$("button, [role='button']").filter((b) => /^(save|bookmark)\b/i.test((b.getAttribute("aria-label") || b.getAttribute("title") || "").trim())));
  if (!el) return { ok: false, message: "No save button found here", emoji };
  press(el);
  return { ok: true, message: "Saved", emoji };
}

// ---------- meetings (Google Meet, Zoom web) ----------

/** First visible button whose aria-label / title / text matches. */
function buttonByLabel(patterns: RegExp[]): HTMLElement | null {
  const btns = $$("button, [role='button'], [role='menuitem']").filter(visible);
  for (const re of patterns) {
    const hit = btns.find((b) => re.test((b.getAttribute("aria-label") || b.getAttribute("title") || b.textContent || "").trim()));
    if (hit) return hit;
  }
  return null;
}

const MEET: Record<Exclude<MeetingAction, "leave-call">, RegExp[]> = {
  "mic-toggle": [/^turn (off|on) microphone/i, /microphone/i],
  "camera-toggle": [/^turn (off|on) camera/i, /camera/i],
  "raise-hand": [/^(raise|lower) hand/i],
  captions: [/^turn (on|off) captions/i, /captions/i],
  "open-chat": [/^chat with everyone/i, /^chat/i],
};
const ZOOM: Record<Exclude<MeetingAction, "leave-call">, RegExp[]> = {
  "mic-toggle": [/^(un)?mute my microphone/i, /^(un)?mute$/i, /audio/i],
  "camera-toggle": [/^(start|stop) my video/i, /^(start|stop) video/i],
  "raise-hand": [/^(raise|lower) hand/i],
  captions: [/caption/i],
  "open-chat": [/open the chat panel/i, /^chat/i],
};

let leaveArmedAt = 0;

async function doMeeting(site: Site, action: MeetingAction): Promise<SmartResult> {
  if (site !== "meet" && site !== "zoom") return { ok: false, message: "Open Google Meet or Zoom in the browser for meeting actions" };
  if (action === "leave-call") {
    // Leaving is hard to undo: the same gesture must be done twice within 4 seconds.
    const now = Date.now();
    if (now - leaveArmedAt > 4000) {
      leaveArmedAt = now;
      return { ok: true, message: "Do it again within 4 seconds to leave the call" };
    }
    leaveArmedAt = 0;
    const btn = buttonByLabel(site === "meet" ? [/^leave call/i] : [/^leave$/i, /^leave meeting/i, /^end/i]);
    if (!btn) return { ok: false, message: "Leave button not found" };
    press(btn);
    if (site === "zoom") {
      const confirm = await waitFor(() => buttonByLabel([/^leave meeting/i]), 1500);
      if (confirm) press(confirm);
    }
    return { ok: true, message: "Left the call" };
  }
  const map = site === "meet" ? MEET : ZOOM;
  let btn = buttonByLabel(map[action]);
  if (!btn && site === "zoom" && action === "raise-hand") {
    // Zoom keeps Raise Hand inside the Reactions menu.
    const menu = buttonByLabel([/^reactions/i]);
    if (menu) {
      press(menu);
      btn = await waitFor(() => buttonByLabel([/^raise hand/i, /^lower hand/i]), 1500);
    }
  }
  if (!btn) return { ok: false, message: "That control isn't on screen — move the mouse over the call once" };
  const label = (btn.getAttribute("aria-label") || btn.textContent || "").trim().replace(/\s*\(.*\)$/, "");
  press(btn);
  return { ok: true, message: label || "Done" };
}

const MEETING_EMOJI: Partial<Record<ReactionAction, { meet: RegExp[]; zoom: RegExp[] }>> = {
  love: { meet: [/💖|heart/i], zoom: [/^heart/i, /❤/] },
  like: { meet: [/👍|thumbs up/i], zoom: [/^thumbs up/i, /👍/] },
  clap: { meet: [/👏|clap/i], zoom: [/^clap/i, /👏/] },
  "react-laugh": { meet: [/😂|tears of joy|laugh/i], zoom: [/tears of joy|joy/i, /😂/] },
  "react-wow": { meet: [/😮|surprised|open mouth/i], zoom: [/open mouth/i, /😮/] },
  "react-party": { meet: [/🎉|party|celebrat/i], zoom: [/party|tada/i, /🎉/] },
  "react-sad": { meet: [/😢|crying|sad/i], zoom: [] },
};

async function doMeetingReaction(site: "meet" | "zoom", action: ReactionAction): Promise<SmartResult> {
  const emoji = REACTION_EMOJI[action];
  const pats = MEETING_EMOJI[action]?.[site];
  if (!pats?.length) return { ok: true, message: `${emoji} shown on screen (no such reaction in this call)`, emoji };
  let btn = buttonByLabel(pats);
  if (!btn) {
    const open = buttonByLabel(site === "meet" ? [/^send a reaction/i, /reaction/i] : [/^reactions/i]);
    if (open) {
      press(open);
      btn = await waitFor(() => buttonByLabel(pats), 1500);
    }
  }
  if (!btn) return { ok: false, message: `Couldn't open reactions — showed ${emoji} on screen`, emoji };
  press(btn);
  return { ok: true, message: `Sent ${emoji} to the call`, emoji };
}

// ---------- Instagram stories & reels ----------

function instagramStep(dir: 1 | -1): string | null {
  if (location.pathname.startsWith("/stories")) {
    const b = buttonByLabel(dir === 1 ? [/^next$/i] : [/^(go back|previous)$/i]);
    if (b) {
      press(b);
      return dir === 1 ? "Next story" : "Previous story";
    }
  }
  if (location.pathname.startsWith("/reels") || location.pathname.startsWith("/reel/")) {
    // Reels scroll inside their own container, one screen per reel.
    const v = mainVideo();
    let el: HTMLElement | null = v?.parentElement ?? null;
    while (el && !(el.scrollHeight > el.clientHeight + 20 && /(auto|scroll)/.test(getComputedStyle(el).overflowY))) el = el.parentElement;
    if (el) {
      el.scrollBy({ top: dir * el.clientHeight, behavior: "smooth" });
      return dir === 1 ? "Next reel" : "Previous reel";
    }
  }
  return null;
}

// ---------- media ----------

async function doMedia(site: Site, action: MediaAction): Promise<SmartResult> {
  const v = mainVideo();
  const shorts = site === "youtube" && location.pathname.startsWith("/shorts");
  switch (action) {
    case "play-pause": {
      const yt = site === "youtube" && !shorts ? document.querySelector<HTMLElement>(".ytp-play-button") : null;
      if (yt && visible(yt) && v) {
        const before = v.paused;
        press(yt);
        await wait(350);
        if (v.paused !== before) return { ok: true, message: v.paused ? "Paused" : "Playing" };
        // The player ignored the click (e.g. during an ad): use the video element directly.
      }
      if (!v) return { ok: false, message: "No video playing here" };
      if (v.paused) {
        await v.play().catch(() => {});
        return { ok: !v.paused, message: v.paused ? "The site blocked autoplay — click the video once" : "Playing" };
      }
      v.pause();
      return { ok: true, message: "Paused" };
    }
    case "next-item": {
      if (site === "instagram") {
        const m = instagramStep(1);
        if (m) return { ok: true, message: m };
      }
      if (site === "youtube") {
        const btn = shorts ? document.querySelector<HTMLElement>("#navigation-button-down button") : document.querySelector<HTMLElement>(".ytp-next-button");
        if (btn && visible(btn)) {
          press(btn);
          return { ok: true, message: shorts ? "Next short" : "Next video" };
        }
      }
      nextPost(1);
      return { ok: true, message: "Next" };
    }
    case "previous-item": {
      if (site === "instagram") {
        const m = instagramStep(-1);
        if (m) return { ok: true, message: m };
      }
      if (site === "youtube" && shorts) {
        const btn = document.querySelector<HTMLElement>("#navigation-button-up button");
        if (btn && visible(btn)) {
          press(btn);
          return { ok: true, message: "Previous short" };
        }
      }
      if (site === "youtube" && location.pathname === "/watch") {
        history.back();
        return { ok: true, message: "Previous video" };
      }
      nextPost(-1);
      return { ok: true, message: "Previous" };
    }
    case "volume-up":
    case "volume-down": {
      if (!v) return { ok: false, message: "No video playing here" };
      v.muted = false;
      v.volume = Math.max(0, Math.min(1, Math.round((v.volume + (action === "volume-up" ? 0.1 : -0.1)) * 10) / 10));
      return { ok: true, message: `Volume ${Math.round(v.volume * 100)}%` };
    }
    case "mute": {
      if (site === "instagram") {
        const ig = buttonByLabel([/^toggle audio/i, /audio is (muted|playing)/i]) ?? clickable(nearestCenter($$("svg[aria-label^='Audio is']")));
        if (ig) {
          press(ig);
          return { ok: true, message: "Sound on / off" };
        }
      }
      const yt = site === "youtube" ? document.querySelector<HTMLElement>(".ytp-mute-button") : null;
      if (yt && visible(yt)) {
        press(yt);
        return { ok: true, message: "Mute / unmute" };
      }
      if (!v) return { ok: false, message: "No video playing here" };
      v.muted = !v.muted;
      return { ok: true, message: v.muted ? "Muted" : "Unmuted" };
    }
    case "fullscreen": {
      if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
        return { ok: true, message: "Left full screen" };
      }
      const target = (site === "youtube" ? document.querySelector<HTMLElement>("#movie_player") : null) ?? v;
      if (target) {
        try {
          await target.requestFullscreen();
          return { ok: true, message: "Full screen" };
        } catch {
          // Browsers only allow full screen right after a real click/key; fall back to theatre mode.
        }
      }
      const theatre = site === "youtube" ? document.querySelector<HTMLElement>(".ytp-size-button") : null;
      if (theatre && visible(theatre)) {
        press(theatre);
        return { ok: true, message: "Theatre mode (the browser only allows full screen after a real click)" };
      }
      return { ok: false, message: "The browser only allows full screen after a real click" };
    }
  }
}

function doPage(action: PageAction): SmartResult {
  if (action === "top") {
    window.scrollTo({ top: 0, behavior: "smooth" });
    return { ok: true, message: "Back to top" };
  }
  const closeBtn = nearestCenter($$("[aria-label='Close'], [aria-label='close'], button[aria-label*='Close' i], [data-testid='app-bar-close']"));
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
  if (closeBtn) press(closeBtn);
  return { ok: true, message: closeBtn ? "Closed" : "Pressed Escape" };
}

export async function runSmartAction(action: SmartAction, site: Site = detectSite()): Promise<SmartResult> {
  try {
    if ((MEDIA_ACTIONS as readonly string[]).includes(action)) return await doMedia(site, action as MediaAction);
    if (isMeetingAction(action)) return await doMeeting(site, action);
    if (action === "save") return await doSave(site);
    if (isReaction(action) && (site === "meet" || site === "zoom")) return await doMeetingReaction(site, action);
    if (isReaction(action)) return await doReaction(site, action);
    return doPage(action as PageAction);
  } catch {
    return { ok: false, message: "That didn't work on this page" };
  }
}

// ---------- on-screen effects ----------

/**
 * Reaction burst: a big emoji "fills" in the middle, and a shower of small ones floats up.
 * Respects reduced motion (single soft pop). Mount into a shadow root to stay isolated.
 */
export function showReactionBurst(emoji: string, opts: { x?: number; y?: number; root?: ParentNode & Node; count?: number } = {}) {
  const root = opts.root ?? document.body;
  const x = opts.x ?? innerWidth / 2;
  const y = opts.y ?? innerHeight / 2;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.setAttribute("data-gaze-ignore", "");
  layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;overflow:hidden;";
  root.appendChild(layer);

  const big = document.createElement("div");
  big.textContent = emoji;
  big.style.cssText = `position:absolute;left:${x}px;top:${y}px;font-size:120px;line-height:1;transform:translate(-50%,-50%) scale(0);filter:drop-shadow(0 8px 24px rgba(0,0,0,.35));`;
  layer.appendChild(big);
  big.animate(
    reduce
      ? [{ opacity: 0, transform: "translate(-50%,-50%) scale(1)" }, { opacity: 1, offset: 0.3 }, { opacity: 0, transform: "translate(-50%,-50%) scale(1)" }]
      : [
          { transform: "translate(-50%,-50%) scale(0)", opacity: 0 },
          { transform: "translate(-50%,-50%) scale(1.35)", opacity: 1, offset: 0.35 },
          { transform: "translate(-50%,-50%) scale(1)", opacity: 1, offset: 0.55 },
          { transform: "translate(-50%,-60%) scale(1.1)", opacity: 0 },
        ],
    { duration: reduce ? 900 : 1300, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" },
  );

  if (!reduce) {
    const n = opts.count ?? 18;
    for (let i = 0; i < n; i++) {
      const p = document.createElement("div");
      p.textContent = emoji;
      const size = 22 + Math.random() * 30;
      p.style.cssText = `position:absolute;left:${x}px;top:${y}px;font-size:${size}px;line-height:1;opacity:0;`;
      layer.appendChild(p);
      const dx = (Math.random() - 0.5) * Math.min(innerWidth, 700);
      const dy = -(160 + Math.random() * innerHeight * 0.6);
      const rot = (Math.random() - 0.5) * 70;
      p.animate(
        [
          { transform: "translate(-50%,-50%) scale(.4)", opacity: 0 },
          { opacity: 1, offset: 0.15 },
          { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${rot}deg) scale(1)`, opacity: 0 },
        ],
        { duration: 1200 + Math.random() * 900, delay: Math.random() * 250, easing: "cubic-bezier(.15,.7,.3,1)", fill: "forwards" },
      );
    }
  }
  setTimeout(() => layer.remove(), 2600);
}
