"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { LiveCameraPanel } from "@/components/camera/live-camera-panel";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { loadCustomTiles, saveCustomTiles, type AacTile } from "@/lib/aac";
import { useTracking } from "@/lib/engines/tracking-provider";
import { cn } from "@/lib/utils";

const steps = ["Who", "Camera", "Controls", "People", "Safety", "Done"] as const;

/** Guided setup for the user or a caregiver/therapist setting up on their behalf. */
export function SetupWizard() {
  const t = useTracking();
  const [step, setStep] = useState(0);
  const [who, setWho] = useState<"self" | "caregiver">("self");
  const [names, setNames] = useState<string[]>(["", "", ""]);
  const [savedNames, setSavedNames] = useState(false);
  const you = who === "self" ? "you" : "they";

  const controls = [
    { key: "eye", label: "Eyes (gaze pointer)", desc: "Needs calibration. Best for people who can move their eyes reliably." },
    { key: "blink", label: "Blink gestures", desc: "Close both eyes twice to click. Normal blinks are ignored." },
    { key: "face", label: "Head movements", desc: "Nod to scroll, turn to go back." },
    { key: "hand", label: "Hand gestures", desc: "For people with some hand movement." },
    { key: "voice", label: "Voice (Hindi/English)", desc: "Uses the browser's speech service (cloud) unless offline voice is installed." },
  ] as const;
  const enabled = { eye: !!t.calibration, blink: t.inputs.blink.enabled, face: t.inputs.face.enabled, hand: t.inputs.hand.enabled, voice: t.inputs.voice.enabled };

  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface shadow-card">
      <ol tabIndex={0} className="flex overflow-x-auto border-b border-line" aria-label="Setup steps">
        {steps.map((s, i) => (
          <li key={s} className={cn("flex min-w-28 flex-1 items-center gap-2 px-4 py-3 text-sm", i === step ? "font-semibold text-accent" : i < step ? "text-fg" : "text-muted")} aria-current={i === step ? "step" : undefined}>
            <span className={cn("inline-flex size-6 items-center justify-center rounded-full text-xs", i < step ? "bg-success text-white" : i === step ? "bg-accent text-on-accent" : "bg-surface-2")}>{i < step ? <Check className="size-3.5" /> : i + 1}</span>
            {s}
          </li>
        ))}
      </ol>

      <div className="p-6 sm:p-8">
        {step === 0 && (
          <div className="grid gap-4">
            <h2 className="text-xl font-semibold text-fg">Who is setting up Frha AI?</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { v: "self" as const, t: "I'm setting up for myself", d: "We'll guide you step by step." },
                { v: "caregiver" as const, t: "I'm helping someone else", d: "For family members, nurses and therapists." },
              ].map((o) => (
                <button key={o.v} type="button" onClick={() => setWho(o.v)} aria-pressed={who === o.v} className={cn("rounded-xl border-2 p-5 text-left", who === o.v ? "border-accent bg-accent-soft" : "border-line hover:border-line-strong")}>
                  <span className="block text-lg font-semibold text-fg">{o.t}</span>
                  <span className="text-sm text-muted">{o.d}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
            <LiveCameraPanel showOverlayToggle={false} />
            <div>
              <h2 className="text-xl font-semibold text-fg">Place the camera</h2>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-muted">
                <li>Camera at eye level, about an arm&apos;s length away.</li>
                <li>Light in front of {you === "you" ? "your" : "their"} face, not a window behind.</li>
                <li>For someone lying down, mount the screen above the bed so the face is fully visible.</li>
                <li>Wait for “Face detected” to turn green.</li>
              </ul>
            </div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 className="text-xl font-semibold text-fg">Choose how {you} will control the computer</h2>
            <p className="mt-1 text-muted">Start with one or two. You can change this anytime in Gesture settings.</p>
            <ul className="mt-5 grid gap-3">
              {controls.map((c) => (
                <li key={c.key} className="flex items-start justify-between gap-4 rounded-xl border border-line p-4">
                  <div>
                    <p className="font-medium text-fg">{c.label}</p>
                    <p className="text-sm text-muted">{c.desc}</p>
                  </div>
                  {c.key === "eye" ? (
                    <Button asChild size="sm" variant={enabled.eye ? "secondary" : "primary"}><Link href="/calibrate">{enabled.eye ? "Recalibrate" : "Calibrate"}</Link></Button>
                  ) : (
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={enabled[c.key]} onChange={(e) => t.updateInputs((p) => ({ ...p, [c.key]: { ...p[c.key], enabled: e.target.checked } }))} />
                      Use
                    </label>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 3 && (
          <div>
            <h2 className="text-xl font-semibold text-fg">Add important people</h2>
            <p className="mt-1 text-muted">Each name becomes a “Call …” tile on the communication board.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {names.map((n, i) => (
                <Field key={i} label={`Name ${i + 1}`} htmlFor={`name-${i}`}>
                  <Input id={`name-${i}`} value={n} onChange={(e) => setNames((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))} placeholder={["Rahul", "Priya", "Dr. Mehta"][i]} />
                </Field>
              ))}
            </div>
            <Button
              className="mt-5"
              variant="secondary"
              disabled={!names.some((n) => n.trim())}
              onClick={() => {
                const existing = loadCustomTiles();
                const add: AacTile[] = names.filter((n) => n.trim()).map((n, i) => ({ id: `p-${Date.now()}-${i}`, en: `Call ${n.trim()}`, hi: `${n.trim()} को बुलाओ`, icon: "UserRound", category: "people", custom: true }));
                saveCustomTiles([...existing, ...add]);
                setSavedNames(true);
              }}
            >
              {savedNames ? "Saved to the board" : "Add to communication board"}
            </Button>
          </div>
        )}

        {step === 4 && (
          <div>
            <h2 className="text-xl font-semibold text-fg">Emergency alert</h2>
            <p className="mt-1 max-w-2xl text-muted">
              The communication board always has an Emergency tile. You can also let a very long eye closure (2.5 s) raise the alert. It always asks for confirmation first, then sounds a loud alarm on this device.
            </p>
            <label className="mt-5 flex items-start gap-3 rounded-xl border border-line p-4">
              <input
                type="checkbox"
                className="mt-1 size-5 accent-[var(--accent)]"
                checked={t.inputs.blink.enabled && t.inputs.blink.mapping["very-long-closure"] === "sos"}
                onChange={(e) => t.updateInputs((p) => ({ ...p, blink: { ...p.blink, enabled: e.target.checked ? true : p.blink.enabled, mapping: { ...p.blink.mapping, "very-long-closure": e.target.checked ? "sos" : "none" } } }))}
              />
              <span><span className="font-medium text-fg">Very long eye closure raises the emergency alert</span><span className="block text-sm text-muted">Not a replacement for emergency services or supervision. In danger, call 112.</span></span>
            </label>
            <p className="mt-4 text-sm text-muted">Sending alerts to a caregiver&apos;s phone needs an account and arrives in a later update.</p>
          </div>
        )}

        {step === 5 && (
          <div>
            <h2 className="text-xl font-semibold text-fg">All set</h2>
            <p className="mt-1 text-muted">Settings are saved in this browser. Good next steps:</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link href="/communicate">Open the communication board</Link></Button>
              <Button asChild size="lg" variant="secondary"><Link href="/control-studio">Practise eye control</Link></Button>
              <Button asChild size="lg" variant="secondary"><Link href="/eye-keyboard">Try the eye keyboard</Link></Button>
            </div>
          </div>
        )}

        <div className="mt-8 flex justify-between gap-3 border-t border-line pt-5">
          <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}><ArrowLeft /> Back</Button>
          {step < steps.length - 1 && <Button onClick={() => setStep((s) => s + 1)}>Next <ArrowRight /></Button>}
        </div>
      </div>
    </div>
  );
}
