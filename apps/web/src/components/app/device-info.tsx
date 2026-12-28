"use client";

import { useEffect, useState } from "react";

interface Info {
  browser: string;
  platform: string;
  screen: string;
  viewport: string;
  pixelRatio: string;
  cores: string;
  language: string;
  touch: string;
}

function detectBrowser(ua: string): string {
  const uaData = (navigator as Navigator & { userAgentData?: { brands?: { brand: string; version: string }[] } }).userAgentData;
  const brand = uaData?.brands?.find((b) => !/Not.?A.?Brand|Chromium/i.test(b.brand));
  if (brand) return `${brand.brand} ${brand.version}`;
  const m =
    ua.match(/Edg\/(\d+)/) ? `Edge ${ua.match(/Edg\/(\d+)/)![1]}` :
    ua.match(/Firefox\/(\d+)/) ? `Firefox ${ua.match(/Firefox\/(\d+)/)![1]}` :
    ua.match(/Chrome\/(\d+)/) ? `Chrome ${ua.match(/Chrome\/(\d+)/)![1]}` :
    ua.match(/Version\/(\d+).*Safari/) ? `Safari ${ua.match(/Version\/(\d+)/)![1]}` : "Unknown browser";
  return m;
}

function detectPlatform(ua: string): string {
  if (/Android/i.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "iOS / iPadOS";
  if (/Mac OS X/i.test(ua)) return navigator.maxTouchPoints > 1 ? "iPadOS" : "macOS";
  if (/Windows/i.test(ua)) return "Windows";
  if (/Linux/i.test(ua)) return "Linux";
  return "Unknown";
}

export function DeviceInfo() {
  const [info, setInfo] = useState<Info | null>(null);

  useEffect(() => {
    const read = () => {
      const ua = navigator.userAgent;
      setInfo({
        browser: detectBrowser(ua),
        platform: detectPlatform(ua),
        screen: `${screen.width} × ${screen.height}`,
        viewport: `${window.innerWidth} × ${window.innerHeight}`,
        pixelRatio: `${window.devicePixelRatio}x`,
        cores: navigator.hardwareConcurrency ? String(navigator.hardwareConcurrency) : "Not reported",
        language: navigator.language,
        touch: navigator.maxTouchPoints > 0 ? "Yes" : "No",
      });
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);

  const rows: [string, keyof Info][] = [
    ["Browser", "browser"],
    ["Operating system", "platform"],
    ["Screen", "screen"],
    ["Window", "viewport"],
    ["Pixel ratio", "pixelRatio"],
    ["Processor cores", "cores"],
    ["Language", "language"],
    ["Touch screen", "touch"],
  ];

  return (
    <dl className="divide-y divide-line">
      {rows.map(([label, key]) => (
        <div key={key} className="flex items-center justify-between gap-4 py-2.5 text-sm">
          <dt className="text-muted">{label}</dt>
          <dd className="text-right font-medium tabular-nums text-fg">
            {info ? info[key] : <span className="inline-block h-4 w-20 animate-pulse rounded bg-surface-2"><span className="sr-only">Loading</span></span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
