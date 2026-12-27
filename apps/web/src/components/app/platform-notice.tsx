"use client";

import { useEffect, useState } from "react";
import { Info } from "lucide-react";

interface Notice {
  title: string;
  body: string;
}

/** Honest, device-specific expectations (identified at runtime, not guessed from screen size). */
export function PlatformNotice() {
  const [notices, setNotices] = useState<Notice[]>([]);
  useEffect(() => {
    const ua = navigator.userAgent;
    const iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const android = /Android/.test(ua);
    const firefox = /Firefox\//.test(ua);
    const safari = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(ua);
    const out: Notice[] = [];
    if (iOS) out.push({ title: "iPhone and iPad", body: "Face and eye tracking run, but more slowly, and Safari pauses the camera when the app goes to the background. Voice commands may not be available; the keyboard, board and touch work fully." });
    else if (android) out.push({ title: "Android", body: "Use the front camera with the phone propped up at eye level. Phone screens are small, so eye-control accuracy is lower than on a laptop; large tiles and scanning mode work best." });
    if (firefox) out.push({ title: "Firefox", body: "Firefox has no built-in speech recognition, so voice commands need the offline engine. Eye, blink, head and hand control work." });
    else if (safari && !iOS) out.push({ title: "Safari", body: "Tracking works but is being tested less than Chrome and Edge. If something fails, try Chrome." });
    if (!navigator.mediaDevices?.getUserMedia) out.push({ title: "No camera access", body: "This browser can't use a camera. You can still use the communication board and keyboard with touch, a mouse, a switch (scanning mode) or voice." });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- runtime platform detection
    setNotices(out);
  }, []);
  if (!notices.length) return null;
  return (
    <div className="grid gap-2">
      {notices.map((n) => (
        <div key={n.title} role="note" className="flex gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 text-sm">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
          <p><span className="font-medium text-fg">{n.title}:</span> <span className="text-muted">{n.body}</span></p>
        </div>
      ))}
    </div>
  );
}
