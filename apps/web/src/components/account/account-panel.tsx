"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CloudDownload, CloudUpload, Download, LogOut, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { loadCalibration } from "@/lib/engines/calibration-store";
import { useTracking } from "@/lib/engines/tracking-provider";
import { loadCustomTiles, saveCustomTiles, type AacTile } from "@/lib/aac";
import { readA11yPrefs, saveA11yPrefs, applyA11yPrefs, type A11yPrefs } from "@/lib/a11y-prefs";

interface Props {
  user: { name: string; email: string; role?: string | null };
}

const reason = async (res: Response, what: string) =>
  ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `Couldn't ${what} (${res.status}).`;

/** Settings sync, data export and account deletion. Camera data is never synced. */
export function AccountPanel({ user }: Props) {
  const router = useRouter();
  const t = useTracking();
  const [syncCal, setSyncCal] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState("");

  const upload = async () => {
    setBusy("up");
    setMsg(null);
    // The face code never leaves the device; the server drops it too.
    const cal = syncCal ? loadCalibration() : null;
    const res = await fetch("/api/sync", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        settings: { inputs: t.inputs, eye: t.settings, a11y: readA11yPrefs(), aacTiles: loadCustomTiles() },
        syncCalibration: syncCal,
        calibration: cal ? { screenW: cal.screen.width, screenH: cal.screen.height, model: { ...cal, owner: undefined }, rating: cal.validation?.rating, meanErrorPx: cal.validation?.meanErrorPx } : undefined,
      }),
    });
    setBusy(null);
    setMsg(res.ok ? "Settings saved to your account." : await reason(res, "save"));
  };

  const download = async () => {
    setBusy("down");
    setMsg(null);
    const res = await fetch("/api/sync");
    setBusy(null);
    if (!res.ok) return setMsg(await reason(res, "load"));
    const j = (await res.json()) as { settings: { inputs?: typeof t.inputs; eye?: typeof t.settings; a11y?: A11yPrefs; aacTiles?: AacTile[] } | null };
    if (!j.settings) return setMsg("No saved settings in your account yet.");
    if (j.settings.inputs) t.updateInputs(() => j.settings!.inputs!);
    if (j.settings.eye) t.updateSettings(j.settings.eye);
    if (j.settings.a11y) {
      saveA11yPrefs(j.settings.a11y);
      applyA11yPrefs(j.settings.a11y);
    }
    if (j.settings.aacTiles) saveCustomTiles(j.settings.aacTiles);
    setMsg("Settings loaded onto this device.");
  };

  return (
    <div className="grid gap-6">
      <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-fg">{user.name}</h2>
            <p className="text-muted">{user.email}</p>
          </div>
          <div className="flex items-center gap-2">
            {user.role === "admin" && <Badge tone="accent">Admin</Badge>}
            <Button variant="secondary" onClick={async () => { await authClient.signOut(); router.push("/dashboard"); router.refresh(); }}><LogOut /> Sign out</Button>
          </div>
        </div>
      </section>

      <section aria-labelledby="sync" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 id="sync" className="font-display font-semibold text-fg">Sync settings</h2>
        <p className="mt-1 text-sm text-muted">Gesture mappings, eye-control settings, display preferences and your communication tiles. Camera video, audio and face data are never uploaded.</p>
        <label className="mt-4 flex items-start gap-3 rounded-lg border border-line p-3">
          <input type="checkbox" className="mt-1 size-4 accent-[var(--accent)]" checked={syncCal} onChange={(e) => setSyncCal(e.target.checked)} />
          <span><span className="font-medium text-fg">Also sync my eye calibration</span><span className="block text-sm text-muted">Stored as a few numbers (not images). Unticking and saving deletes any calibration stored in your account.</span></span>
        </label>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button onClick={() => void upload()} loading={busy === "up"}><CloudUpload /> Save this device&apos;s settings</Button>
          <Button variant="secondary" onClick={() => void download()} loading={busy === "down"}><CloudDownload /> Load my settings here</Button>
        </div>
        {msg && <p role="status" className="mt-3 text-sm text-fg">{msg}</p>}
      </section>

      <section aria-labelledby="data" className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 id="data" className="font-display font-semibold text-fg">Your data</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button asChild variant="secondary"><a href="/api/account/export"><Download /> Download my data</a></Button>
        </div>
        <div className="mt-6 rounded-lg border border-error/30 bg-error-soft p-4">
          <h3 className="font-semibold text-fg">Delete account</h3>
          <p className="mt-1 text-sm text-muted">Permanently deletes your account and everything stored with it. Settings on this device stay until you clear them.</p>
          <label className="mt-3 grid gap-1 text-sm text-fg">
            Type DELETE to confirm
            <input value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} className="h-10 max-w-60 rounded-[var(--radius-control)] border border-line-strong bg-surface px-3" />
          </label>
          <Button
            variant="danger"
            className="mt-3"
            disabled={confirmDelete !== "DELETE"}
            loading={busy === "del"}
            onClick={async () => {
              setBusy("del");
              const res = await fetch("/api/account", { method: "DELETE" });
              setBusy(null);
              if (res.ok) {
                await authClient.signOut().catch(() => {});
                router.push("/dashboard");
                router.refresh();
              } else setMsg(`Couldn't delete (${res.status}).`);
            }}
          >
            <Trash2 /> Delete my account
          </Button>
        </div>
      </section>
    </div>
  );
}
