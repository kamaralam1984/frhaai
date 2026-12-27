import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.name,
    short_name: siteConfig.shortName,
    description: siteConfig.description,
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f7f8fa",
    theme_color: "#1769aa",
    lang: "en-IN",
    categories: ["accessibility", "productivity", "health"],
    orientation: "any",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
    shortcuts: [
      { name: "Communication board", short_name: "Board", url: "/communicate", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Eye keyboard", short_name: "Keyboard", url: "/eye-keyboard", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Control Studio", short_name: "Studio", url: "/control-studio", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
