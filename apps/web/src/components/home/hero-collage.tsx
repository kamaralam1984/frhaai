import Image, { type StaticImageData } from "next/image";
import { Eye, Hand, Mic, ScanFace } from "lucide-react";
import { Reveal } from "@/components/reveal";

const chips = [
  { icon: Eye, label: "Eyes", className: "left-0 top-[14%]", dur: "5s" },
  { icon: Mic, label: "Voice · हिंदी", className: "right-0 top-[38%] lg:right-[-2%]", dur: "6s" },
  { icon: Hand, label: "Gestures", className: "right-[10%] bottom-[30%]", dur: "7s" },
  { icon: ScanFace, label: "Face", className: "left-[2%] bottom-[6%]", dur: "5.5s" },
];

function float(dur: string, dist = "-6px") {
  return { "--float-dur": dur, "--float-dist": dist } as React.CSSProperties;
}

/** Hero photo collage: staggered entrance, gentle float, label chips (decorative, not live data). */
export function HeroCollage({ main, top, bottom }: { main: StaticImageData; top: StaticImageData; bottom: StaticImageData }) {
  return (
    <div className="mx-auto w-full max-w-[560px]" aria-hidden>
    <div className="relative aspect-square w-full">
      <Reveal variant="zoom" delay={0.05} className="absolute inset-y-[6%] left-[8%] right-[22%]">
        <div className="frha-float relative h-full overflow-hidden rounded-[28px] bg-surface-2 shadow-float" style={float("9s", "-8px")}>
          <Image src={main} alt="" fill priority placeholder="blur" sizes="(min-width:1024px) 420px, 75vw" className="object-cover object-[center_30%]" />
        </div>
      </Reveal>

      <Reveal variant="zoom" delay={0.3} className="absolute right-0 top-[2%] w-[36%]">
        <div className="frha-float relative aspect-[4/5] overflow-hidden rounded-[22px] border-4 border-bg bg-surface-2 shadow-card" style={float("7s")}>
          <Image src={top} alt="" fill priority placeholder="blur" sizes="220px" className="object-cover" />
        </div>
      </Reveal>

      <Reveal variant="zoom" delay={0.5} className="absolute bottom-[2%] right-[4%] w-[44%]">
        <div className="frha-float relative aspect-[16/11] overflow-hidden rounded-[22px] border-4 border-bg bg-surface-2 shadow-card" style={float("8s", "-5px")}>
          <Image src={bottom} alt="" fill placeholder="blur" sizes="260px" className="object-cover object-[35%_center]" />
        </div>
      </Reveal>

      {chips.map(({ icon: Icon, label, className, dur }, i) => (
        <Reveal key={label} variant="zoom" delay={0.75 + i * 0.15} className={`absolute hidden sm:block ${className}`}>
          <div
            className="frha-float flex items-center gap-2 rounded-full border border-line bg-surface/95 px-3.5 py-2 text-sm font-medium text-fg shadow-card backdrop-blur"
            style={float(dur, "-5px")}
          >
            <span className="inline-flex size-6 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Icon className="size-3.5" />
            </span>
            {label}
          </div>
        </Reveal>
      ))}
    </div>
    {/* Phones: labels sit in a tidy row under the photos instead of floating over them. */}
    <ul className="mt-5 flex flex-wrap justify-center gap-2 sm:hidden">
      {chips.map(({ icon: Icon, label }) => (
        <li key={label} className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium text-fg shadow-soft">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Icon className="size-3.5" />
          </span>
          {label}
        </li>
      ))}
    </ul>
    </div>
  );
}
