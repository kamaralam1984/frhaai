import type { NextConfig } from "next";

// Cloudflare adds its Web Analytics beacon to pages; it is switched on or off in the Cloudflare dashboard.
// Next.js and the no-flash script are inline; MediaPipe compiles WebAssembly; the optional local AI is Ollama on this computer.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://static.cloudflareinsights.com${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  `connect-src 'self' data: blob: http://localhost:11434 https://cloudflareinsights.com${process.env.NODE_ENV === "development" ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  // Camera + microphone allowed only for this origin (needed from Phase 2 onward).
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The app is opened at 127.0.0.1:4317 because localhost:3000–3500 belong to other local projects.
  allowedDevOrigins: ["127.0.0.1"],
  reactStrictMode: true,
  // Engines ship as TypeScript source from the monorepo.
  transpilePackages: ["@frha/engines"],
  images: { formats: ["image/avif", "image/webp"] },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Large, rarely changed vision files: let browsers keep them (Cloudflare needs a cache rule for these file types).
      ...["/models/:path*", "/mediapipe/:path*"].map((source) => ({ source, headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] })),
      // The service worker must never be cached by the browser, or updates won't reach users.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

export default nextConfig;
