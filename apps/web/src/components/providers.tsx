"use client";

import { ThemeProvider } from "next-themes";
import { MotionConfig } from "motion/react";
import { A11yPrefsProvider, useA11yPrefs } from "@/components/a11y-prefs-provider";

function MotionGate({ children }: { children: React.ReactNode }) {
  const { prefs } = useA11yPrefs();
  // "user" follows the OS setting; our own toggle forces reduced motion.
  return <MotionConfig reducedMotion={prefs.reduceMotion ? "always" : "user"}>{children}</MotionConfig>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="data-theme" defaultTheme="system" enableSystem disableTransitionOnChange>
      <A11yPrefsProvider>
        <MotionGate>{children}</MotionGate>
      </A11yPrefsProvider>
    </ThemeProvider>
  );
}
