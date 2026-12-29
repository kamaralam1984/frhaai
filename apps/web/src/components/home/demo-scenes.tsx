"use client";

import Image, { type StaticImageData } from "next/image";
import { AnimatePresence, motion, useInView, useReducedMotionConfig } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Check, Droplet, Eye, Hand, HeartPulse, Mic, Pill, ScanFace, Soup, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Animated ILLUSTRATION of how each control method works.
 * Clearly labelled on screen as an illustration — it is not live tracking.
 */
type SceneId = "eye" | "blink" | "face" | "hand" | "voice";

interface Scene {
  id: SceneId;
  tab: string;
  icon: typeof Eye;
  photo: StaticImageData;
  photoAlt: string;
  photoPos?: string;
  caption: string;
}

const tiles = [
  { label: "Pani", sub: "पानी", icon: Droplet },
  { label: "Khana", sub: "खाना", icon: Soup },
  { label: "Dawai", sub: "दवाई", icon: Pill },
  { label: "Help", sub: "मदद", icon: HeartPulse },
];

const DURATION = 5200;

function MockScreen({ scene, playKey, reduce }: { scene: SceneId; playKey: number; reduce: boolean }) {
  // Cursor + interaction timeline per scene (percent positions inside the tile grid)
  const target = scene === "eye" ? 0 : scene === "blink" ? 2 : scene === "hand" ? 3 : 1;
  const tilePos = [
    { x: "25%", y: "30%" },
    { x: "75%", y: "30%" },
    { x: "25%", y: "74%" },
    { x: "75%", y: "74%" },
  ][target]!;
  const scrolls = scene === "face" || scene === "voice";

  return (
    <div className="relative overflow-hidden rounded-[18px] border border-line bg-surface shadow-float">
      {/* window chrome */}
      <div className="flex items-center gap-1.5 border-b border-line bg-surface-2 px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-error/70" />
        <span className="size-2.5 rounded-full bg-warning/70" />
        <span className="size-2.5 rounded-full bg-success/70" />
        <span className="ml-3 text-xs font-medium text-muted">Communication board</span>
      </div>

      <div className="relative h-[300px] overflow-hidden sm:h-[340px]">
        <motion.div
          key={`content-${playKey}`}
          className="absolute inset-x-0 top-0 p-4"
          initial={{ y: 0 }}
          animate={reduce || !scrolls ? { y: 0 } : { y: [0, 0, -150, -150] }}
          transition={{ duration: DURATION / 1000, times: [0, 0.45, 0.7, 1], ease: "easeInOut" }}
        >
          <div className="grid grid-cols-2 gap-3">
            {tiles.map((t, i) => {
              const Icon = t.icon;
              const isTarget = i === target && !scrolls;
              return (
                <motion.div
                  key={t.label}
                  className="relative flex h-[118px] flex-col items-center justify-center overflow-hidden rounded-xl border border-line bg-bg sm:h-[136px]"
                  animate={isTarget && !reduce ? { scale: [1, 1, 1.04, 1] } : {}}
                  transition={{ duration: DURATION / 1000, times: [0, 0.55, 0.62, 0.72] }}
                >
                  {isTarget && (
                    <motion.span
                      aria-hidden
                      className="absolute inset-0 rounded-xl bg-accent-soft ring-2 ring-inset ring-accent"
                      initial={{ opacity: reduce ? 1 : 0 }}
                      animate={reduce ? { opacity: 1 } : { opacity: [0, 0, 1, 1] }}
                      transition={{ duration: DURATION / 1000, times: [0, 0.55, 0.6, 1] }}
                    />
                  )}
                  <Icon aria-hidden className="relative size-7 text-accent" />
                  <span className="relative mt-2 font-semibold text-fg">{t.label}</span>
                  <span className="relative text-sm text-muted">{t.sub}</span>
                </motion.div>
              );
            })}
          </div>
          <div className="mt-3 grid gap-2">
            {["Call family", "Watch TV", "Read news", "Music"].map((r) => (
              <div key={r} className="rounded-lg border border-line bg-bg px-4 py-3 text-sm font-medium text-fg">
                {r}
              </div>
            ))}
          </div>
        </motion.div>

        {/* Gaze cursor with dwell ring (eye / blink / hand scenes) */}
        {!scrolls && (
          <motion.div
            key={`cursor-${playKey}`}
            className="pointer-events-none absolute z-10 -ml-5 -mt-5 size-10"
            initial={{ left: "50%", top: "95%", opacity: 0 }}
            animate={
              reduce
                ? { left: tilePos.x, top: tilePos.y, opacity: 1 }
                : { left: ["50%", "60%", tilePos.x, tilePos.x], top: ["95%", "60%", tilePos.y, tilePos.y], opacity: [0, 1, 1, 1] }
            }
            transition={{ duration: DURATION / 1000 * 0.5, times: [0, 0.3, 0.8, 1], ease: "easeInOut" }}
          >
            <span className="absolute inset-0 rounded-full bg-accent/20 ring-2 ring-accent" />
            <span className="absolute left-1/2 top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent" />
            {scene === "eye" && !reduce && (
              <svg className="absolute -inset-1.5 size-[52px] -rotate-90" viewBox="0 0 52 52">
                <motion.circle
                  cx="26" cy="26" r="23" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: [0, 0, 1, 1] }}
                  transition={{ duration: DURATION / 1000, times: [0, 0.4, 0.58, 1] }}
                />
              </svg>
            )}
            {(scene === "blink" || scene === "hand") && !reduce && (
              <motion.span
                className="absolute inset-0 rounded-full border-2 border-accent"
                initial={{ scale: 1, opacity: 0 }}
                animate={{ scale: [1, 1, 2.4], opacity: [0, 0.9, 0] }}
                transition={{ duration: 0.7, delay: DURATION / 1000 * 0.56 }}
              />
            )}
          </motion.div>
        )}

        {/* Result toast */}
        <motion.div
          key={`toast-${playKey}`}
          className="absolute inset-x-4 bottom-4 z-20 flex items-center gap-2.5 rounded-xl bg-fg px-4 py-3 text-sm font-medium text-bg shadow-float"
          initial={{ opacity: 0, y: 16 }}
          animate={reduce ? { opacity: 1, y: 0 } : { opacity: [0, 0, 1, 1, 0], y: [16, 16, 0, 0, 8] }}
          transition={reduce ? { duration: 0 } : { duration: DURATION / 1000, times: [0, 0.64, 0.7, 0.94, 1] }}
        >
          {scene === "eye" && (<><Volume2 aria-hidden className="size-4" /> Speaking: “Pani chahiye”</>)}
          {scene === "blink" && (<><Check aria-hidden className="size-4" /> Selected with a double blink: Dawai</>)}
          {scene === "face" && (<><ScanFace aria-hidden className="size-4" /> Head nod: scrolled down</>)}
          {scene === "hand" && (<><Check aria-hidden className="size-4" /> Thumbs-up: Help request confirmed</>)}
          {scene === "voice" && (<><Mic aria-hidden className="size-4" /> “Neeche scroll karo”: scrolled down</>)}
        </motion.div>
      </div>
    </div>
  );
}

export function DemoScenes({ photos }: { photos: Record<SceneId, StaticImageData> }) {
  const scenes: Scene[] = [
    { id: "eye", tab: "Look", icon: Eye, photo: photos.eye, photoAlt: "Close-up of a human eye", caption: "Look at a tile. Hold your gaze and it selects, then speaks aloud." },
    { id: "blink", tab: "Blink", icon: Eye, photo: photos.blink, photoAlt: "A woman with her eyes gently closed", caption: "Closing both eyes twice clicks. Normal blinks are ignored." },
    { id: "face", tab: "Nod", icon: ScanFace, photo: photos.face, photoAlt: "A man turning his head to the side", photoPos: "object-[center_30%]", caption: "Nod or turn your head to scroll and go back." },
    { id: "hand", tab: "Gesture", icon: Hand, photo: photos.hand, photoAlt: "A smiling man giving two thumbs up", caption: "Thumbs-up confirms. Open palm, fist and swipes work too." },
    { id: "voice", tab: "Speak", icon: Mic, photo: photos.voice, photoAlt: "A smiling woman talking while sitting at a laptop", caption: "Say it in Hindi or English: “neeche scroll karo”." },
  ];

  const reduce = !!useReducedMotionConfig();
  const [index, setIndex] = useState(0);
  const [playKey, setPlayKey] = useState(0);
  const [auto, setAuto] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-120px" });

  useEffect(() => {
    if (!auto || reduce || !inView) return;
    const t = setTimeout(() => {
      setIndex((i) => (i + 1) % scenes.length);
      setPlayKey((k) => k + 1);
    }, DURATION + 300);
    return () => clearTimeout(t);
  }, [auto, reduce, inView, index, scenes.length]);

  const scene = scenes[index]!;

  return (
    <div ref={ref}>
      <div role="tablist" aria-label="Control methods" className="flex flex-wrap justify-center gap-2">
        {scenes.map((s, i) => {
          const Icon = s.icon;
          const active = i === index;
          return (
            <button
              key={s.id}
              role="tab"
              type="button"
              aria-selected={active}
              aria-controls="demo-panel"
              onClick={() => {
                setIndex(i);
                setPlayKey((k) => k + 1);
                setAuto(false);
              }}
              className={cn(
                "relative inline-flex min-h-11 items-center gap-2 overflow-hidden rounded-full border px-4 text-sm font-medium transition-colors",
                active ? "border-accent bg-accent text-on-accent" : "border-line bg-surface text-fg hover:border-line-strong",
              )}
            >
              <Icon aria-hidden className="size-4" />
              {s.tab}
              {active && auto && !reduce && (
                <motion.span
                  key={playKey}
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-on-accent/70"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: inView ? 1 : 0 }}
                  transition={{ duration: (DURATION + 300) / 1000, ease: "linear" }}
                />
              )}
            </button>
          );
        })}
      </div>

      <div id="demo-panel" role="tabpanel" aria-live="polite" className="mt-10 grid items-center gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10">
        <div className="relative aspect-[4/3] overflow-hidden rounded-[22px] bg-surface-2 shadow-card lg:aspect-[4/4.2]">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div
              key={scene.id}
              className="absolute inset-0"
              initial={reduce ? false : { opacity: 0, scale: 1.06 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6 }}
            >
              <Image src={scene.photo} alt={scene.photoAlt} fill placeholder="blur" sizes="(min-width:1024px) 480px, 100vw" className={cn("object-cover", scene.photoPos)} />
            </motion.div>
          </AnimatePresence>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-5 pt-16">
            <p className="text-lg font-medium leading-snug text-white">{scene.caption}</p>
          </div>
        </div>
        <div>
          <MockScreen scene={scene.id} playKey={playKey} reduce={reduce} />
          <p className="mt-3 text-center text-xs text-muted">Animated illustration, not live tracking. Try the real thing in Control Studio.</p>
        </div>
      </div>
    </div>
  );
}
