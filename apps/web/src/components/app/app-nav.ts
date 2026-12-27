import { Accessibility, Brain, Camera, Crosshair, Eye, Gauge, Globe, Hand, Keyboard, MessageSquareText, Mic, ScanFace, Settings2, Smile, Wand2, type LucideIcon } from "lucide-react";

export interface AppNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** false = route not built yet; rendered as a non-interactive item with its phase */
  available: boolean;
  phase?: string;
}

export interface AppNavGroup {
  label: string;
  items: AppNavItem[];
}

export const appNavGroups: AppNavGroup[] = [
  {
    label: "Control",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: Gauge, available: true },
      { href: "/control-studio", label: "Control Studio", icon: Camera, available: true },
      { href: "/calibrate", label: "Calibrate", icon: Crosshair, available: true },
    ],
  },
  {
    label: "Communicate",
    items: [
      { href: "/communicate", label: "Communication", icon: MessageSquareText, available: true },
      { href: "/eye-keyboard", label: "Eye Keyboard", icon: Keyboard, available: true },
      { href: "/smart-browser", label: "Smart Browser", icon: Globe, available: true },
    ],
  },
  {
    label: "Inputs",
    items: [
      { href: "/camera-test", label: "Camera Test", icon: ScanFace, available: true },
      { href: "/blink-test", label: "Blink", icon: Eye, available: true },
      { href: "/face-test", label: "Head & Face", icon: Smile, available: true },
      { href: "/hand-test", label: "Hands", icon: Hand, available: true },
      { href: "/voice", label: "Voice", icon: Mic, available: true },
    ],
  },
  {
    label: "Settings",
    items: [
      { href: "/settings/gestures", label: "Gestures", icon: Settings2, available: true },
      { href: "/memory", label: "My AI Memory", icon: Brain, available: true },
      { href: "/setup", label: "Guided Setup", icon: Wand2, available: true },
      { href: "/settings/accessibility", label: "Accessibility", icon: Accessibility, available: true },
    ],
  },
];

/** Flat list (kept for components that need every item). */
export const appNav: AppNavItem[] = appNavGroups.flatMap((g) => g.items);
