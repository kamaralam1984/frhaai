import { Accessibility, Camera, Crosshair, Eye, Gauge, Hand, Keyboard, MessageSquareText, ScanFace, type LucideIcon } from "lucide-react";

export interface AppNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** false = route not built yet; rendered as a non-interactive item with its phase */
  available: boolean;
  phase?: string;
}

export const appNav: AppNavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: Gauge, available: true },
  { href: "/control-studio", label: "Control Studio", icon: Camera, available: true },
  { href: "/camera-test", label: "Camera Test", icon: ScanFace, available: true },
  { href: "/calibrate", label: "Calibrate", icon: Crosshair, available: true },
  { href: "/blink-test", label: "Blink Test", icon: Eye, available: true },
  { href: "/eye-keyboard", label: "Eye Keyboard", icon: Keyboard, available: false, phase: "Phase 8" },
  { href: "/communicate", label: "Communication", icon: MessageSquareText, available: false, phase: "Phase 8" },
  { href: "/settings/gestures", label: "Gestures", icon: Hand, available: false, phase: "Phase 8" },
  { href: "/accessibility", label: "Accessibility", icon: Accessibility, available: true },
];
