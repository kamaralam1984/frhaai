/** Display accessibility preferences, stored locally (Guest Mode friendly). */
export type TextSize = "default" | "large" | "xlarge";
export interface A11yPrefs {
  textSize: TextSize;
  highContrast: boolean;
  reduceMotion: boolean;
  largeTargets: boolean;
}

export const A11Y_STORAGE_KEY = "frha-a11y";

export const defaultA11yPrefs: A11yPrefs = {
  textSize: "default",
  highContrast: false,
  reduceMotion: false,
  largeTargets: false,
};

export function applyA11yPrefs(p: A11yPrefs, root: HTMLElement = document.documentElement) {
  root.dataset.textSize = p.textSize;
  if (p.highContrast) root.dataset.contrast = "high";
  else delete root.dataset.contrast;
  if (p.reduceMotion) root.dataset.motion = "reduce";
  else delete root.dataset.motion;
  if (p.largeTargets) root.dataset.targets = "large";
  else delete root.dataset.targets;
}

export function readA11yPrefs(): A11yPrefs {
  try {
    const raw = localStorage.getItem(A11Y_STORAGE_KEY);
    if (!raw) return defaultA11yPrefs;
    return { ...defaultA11yPrefs, ...(JSON.parse(raw) as Partial<A11yPrefs>) };
  } catch {
    return defaultA11yPrefs;
  }
}

export function saveA11yPrefs(p: A11yPrefs) {
  try {
    localStorage.setItem(A11Y_STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable (private mode) — settings still apply for this visit */
  }
}

/** Inline script run before first paint so saved preferences don’t flash. */
/**
 * Inline script run before first paint:
 * 1. applies saved display preferences (no flash),
 * 2. marks <html class="js"> and drives [data-reveal] scroll animations with plain JS,
 *    so content is visible even if the React bundle fails to load.
 */
export const a11yBootScript = `(function(){var r=document.documentElement;try{var p=JSON.parse(localStorage.getItem("${A11Y_STORAGE_KEY}")||"{}");if(p.textSize)r.dataset.textSize=p.textSize;if(p.highContrast)r.dataset.contrast="high";if(p.reduceMotion)r.dataset.motion="reduce";if(p.largeTargets)r.dataset.targets="large";}catch(e){}
if(!("IntersectionObserver" in window))return;r.classList.add("js");
function show(el){el.setAttribute("data-revealed","")}
function start(){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){show(e.target);io.unobserve(e.target)}})},{rootMargin:"0px 0px -40px 0px"});
function scan(){document.querySelectorAll("[data-reveal]:not([data-revealed])").forEach(function(el){io.observe(el)})}
scan();new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});
setTimeout(function(){document.querySelectorAll("[data-reveal]:not([data-revealed])").forEach(function(el){var b=el.getBoundingClientRect();if(b.top<innerHeight)show(el)})},2500)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();})();`;
