"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { applyA11yPrefs, defaultA11yPrefs, readA11yPrefs, saveA11yPrefs, type A11yPrefs } from "@/lib/a11y-prefs";

interface Ctx {
  prefs: A11yPrefs;
  ready: boolean;
  update: (patch: Partial<A11yPrefs>) => void;
  reset: () => void;
}

const A11yCtx = createContext<Ctx | null>(null);

export function A11yPrefsProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<A11yPrefs>(defaultA11yPrefs);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Sync React state with what the boot script already applied from storage.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration from localStorage
    setPrefs(readA11yPrefs());
    setReady(true);
  }, []);

  const commit = useCallback((next: A11yPrefs) => {
    setPrefs(next);
    applyA11yPrefs(next);
    saveA11yPrefs(next);
  }, []);

  const update = useCallback((patch: Partial<A11yPrefs>) => commit({ ...readA11yPrefs(), ...patch }), [commit]);
  const reset = useCallback(() => commit(defaultA11yPrefs), [commit]);

  return <A11yCtx.Provider value={{ prefs, ready, update, reset }}>{children}</A11yCtx.Provider>;
}

export function useA11yPrefs() {
  const ctx = useContext(A11yCtx);
  if (!ctx) throw new Error("useA11yPrefs must be used inside A11yPrefsProvider");
  return ctx;
}
