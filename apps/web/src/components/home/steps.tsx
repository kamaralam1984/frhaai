import { Camera, Crosshair, MousePointerClick, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { Reveal } from "@/components/reveal";

const steps: { icon: LucideIcon; title: string; line: string }[] = [
  { icon: Camera, title: "Allow camera", line: "Stays on your device" },
  { icon: Crosshair, title: "Calibrate", line: "Look at a few dots" },
  { icon: SlidersHorizontal, title: "Pick controls", line: "Eyes, face, hands, voice" },
  { icon: MousePointerClick, title: "Go hands-free", line: "Type, talk, browse" },
];

/** Four steps joined by a line that draws itself on scroll. */
export function Steps() {
  return (
    <div className="relative">
      <Reveal variant="line" className="absolute left-[12.5%] right-[12.5%] top-8 hidden h-0.5 bg-accent/30 lg:block" />
      <ol className="relative grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
        {steps.map(({ icon: Icon, title, line }, i) => (
          <Reveal as="li" key={title} delay={0.2 + i * 0.18} className="flex flex-col items-center text-center">
            <span className="relative inline-flex size-16 items-center justify-center rounded-2xl border border-line bg-surface text-accent shadow-card">
              <Icon aria-hidden className="size-7" />
              <span className="absolute -right-2 -top-2 inline-flex size-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-on-accent">
                {i + 1}
              </span>
            </span>
            <h3 className="mt-4 text-lg font-semibold text-fg">{title}</h3>
            <p className="mt-1 text-[0.9375rem] text-muted">{line}</p>
          </Reveal>
        ))}
      </ol>
    </div>
  );
}
