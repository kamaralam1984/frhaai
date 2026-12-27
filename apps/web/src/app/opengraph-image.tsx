import { ImageResponse } from "next/og";

export const alt = "Frha AI — use your computer with your eyes, face, hands and voice";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#f7f8fa", padding: 72, fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="9" fill="#1769aa" />
            <path d="M5.5 16c2.8-4.6 6.3-6.9 10.5-6.9s7.7 2.3 10.5 6.9c-2.8 4.6-6.3 6.9-10.5 6.9S8.3 20.6 5.5 16Z" fill="none" stroke="#fff" strokeWidth="2" />
            <circle cx="16" cy="16" r="3.4" fill="#fff" />
          </svg>
          <div style={{ fontSize: 36, fontWeight: 700, color: "#17202a" }}>Frha AI</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 68, fontWeight: 700, color: "#17202a", lineHeight: 1.08, letterSpacing: -2, maxWidth: 980 }}>
            Use your computer with your eyes, face, hands and voice.
          </div>
          <div style={{ marginTop: 28, fontSize: 30, color: "#687385" }}>
            Free for individuals · Private by design · Hindi + English
          </div>
        </div>
      </div>
    ),
    size,
  );
}
