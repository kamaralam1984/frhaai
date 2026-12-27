export const siteConfig = {
  name: "Frha AI",
  shortName: "Frha",
  tagline: "Control your digital world without touching it.",
  description:
    "Frha AI is free, privacy-first assistive software that lets people use a computer with their eyes, blinks, face, hand gestures and voice, using an ordinary webcam. Hindi and English.",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim() || null,
  locale: "en_IN",
  keywords: [
    "eye tracking software",
    "webcam eye tracking",
    "hands-free computer control",
    "assistive technology",
    "eye controlled keyboard",
    "AAC communication board",
    "blink to click",
    "accessibility software India",
    "Hindi voice commands",
    "ALS computer access",
  ],
} as const;

export const mainNav = [
  { href: "/features", label: "Features" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/accessibility", label: "Accessibility" },
  { href: "/pricing", label: "Pricing" },
  { href: "/about", label: "About" },
] as const;

export const footerNav = {
  Product: [
    { href: "/features", label: "Features" },
    { href: "/how-it-works", label: "How it works" },
    { href: "/pricing", label: "Pricing" },
    { href: "/control-studio", label: "Device check" },
  ],
  Accessibility: [
    { href: "/accessibility", label: "Accessibility settings" },
    { href: "/accessibility#statement", label: "Accessibility statement" },
  ],
  Company: [
    { href: "/about", label: "About" },
    { href: "/contact", label: "Contact" },
  ],
  Legal: [
    { href: "/privacy", label: "Privacy" },
    { href: "/terms", label: "Terms" },
  ],
} as const;
