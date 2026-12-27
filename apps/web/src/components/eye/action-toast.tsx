"use client";

import { useEffect, useState } from "react";
import { useTracking } from "@/lib/engines/tracking-provider";

/** Brief, polite announcement of the last hands-free action (visual + screen reader). */
export function ActionToast() {
  const { lastAction } = useTracking();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!lastAction) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- show feedback when a new action arrives
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 2200);
    return () => clearTimeout(t);
  }, [lastAction]);
  return (
    <div aria-live="polite" role="status" data-gaze-ignore className="pointer-events-none fixed inset-x-0 bottom-20 z-[94] flex justify-center px-4">
      {visible && lastAction && (
        <p className="rounded-full bg-fg px-4 py-2 text-sm font-medium text-bg shadow-float">{lastAction.text}</p>
      )}
    </div>
  );
}
