# UI Design System

Source of truth: `apps/web/src/app/globals.css` (tokens) and `apps/web/src/components/ui/*`.

## Principles
Calm, editorial, accessible. Real photographs, no decorative AI graphics, no heavy gradients or glassmorphism. Few, purposeful animations. Every status shown must be real.

## Color tokens
| Token | Light | Dark | Tailwind |
|---|---|---|---|
| Background | `#F7F8FA` | `#0E1217` | `bg-bg` |
| Surface | `#FFFFFF` | `#151A21` | `bg-surface` |
| Surface 2 | `#F1F3F6` | `#1B2129` | `bg-surface-2` |
| Text | `#17202A` | `#E7EBF0` | `text-fg` |
| Muted text | `#5E6A7B` (spec `#687385`, darkened for WCAG AA on surface-2) | `#9AA4B2` | `text-muted` |
| Accent | `#1769AA` | `#5AA6E6` | `bg-accent` / `text-accent` |
| Success | `#16845B` | `#3FB984` | `text-success` |
| Warning (icon) / text | `#D99022` / `#8A5A0F` | `#E8A93F` / `#F0BF6A` | `text-warning` / `text-warning-text` |
| Error / text | `#D64545` / `#B02F2F` | `#EE6B6B` / `#F28B8B` | `text-error` / `text-error-text` |
| Border / strong | `#E5E8ED` / `#CFD5DD` | `#262D36` / `#353E4A` | `border-line` / `border-line-strong` |

`#D99022` warning fails text contrast on white, so it is used for icons only; text uses `warning-text`.

High contrast mode (`html[data-contrast=high]`) darkens muted text, borders, accent and focus ring.

## Typography
- Display / headings: **Geist** (`font-display`), tracking −0.02em, balanced wrapping
- Body / UI: **Inter** (`font-sans`), with system and Noto Devanagari fallbacks for Hindi
- Scale: H1 40–56px, H2 30–36px, body 16–18px, small 14px, caption 12px
- Text size setting: 100% / 112.5% / 125% via `html[data-text-size]`

## Spacing, radius, shadow
- Tailwind 4px spacing scale; sections `py-20 sm:py-28`; container max 1200px with 16/24/32px gutters
- Radius: cards 14px, controls 10px, feature images 20px
- Shadows: `shadow-soft` (controls), `shadow-card` (cards), `shadow-float` (overlays)

## Components (`components/ui`)
| Component | Notes |
|---|---|
| `Button` | variants: primary, secondary, ghost, subtle, danger, link · sizes: sm, md, lg, icon · `loading` (spinner + `aria-busy`), disabled, focus-visible ring, active press · `asChild` for links · enlarged by "Larger buttons" setting |
| `Badge` | tones: neutral, accent, success, warning, error · optional dot |
| `StatusBadge` | Available / In development / Planned, driven by `content/site-content.ts` |
| `Field`, `Label`, `Input`, `Textarea` | 44px min height, invalid state via `aria-invalid` |
| `Faq` | Radix Accordion, heading-wrapped triggers |
| `ThemeToggle` | next-themes, hydration-safe |
| `Container`, `SectionHeading`, `PageHeader`, `Prose` | layout primitives |

## Motion
Library: `motion` (Framer Motion). Used for: mobile menu slide, scroll reveal (fade-up 14px, 450ms), device-check rows. Global `MotionConfig` follows the OS setting, and the Accessibility toggle forces reduced motion. CSS transitions are disabled under reduced motion too.

## States
Loading (skeleton rows, button spinner), empty (dashboard activity), error (device check alert, route error boundary), disabled (auth submit with reason, unavailable nav items with phase label), hover/focus/active on all controls.

## Imagery
Six Unsplash photos (Unsplash License), stored locally in `public/images`, served through `next/image` (AVIF/WebP, blur placeholder). Credits are in `src/content/photo-credits.json` and rendered on `/about#credits`. No image is repeated across pages.
