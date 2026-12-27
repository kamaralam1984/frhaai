import Image, { type StaticImageData } from "next/image";
import { Reveal } from "@/components/reveal";
import { statusLabel, type BuildStatus } from "@/content/site-content";

export interface MethodCard {
  id: string;
  name: string;
  line: string;
  image: StaticImageData;
  alt: string;
  status: BuildStatus;
  position?: string;
}

/** Photo cards for the five control methods. Grid on desktop, swipeable row on phones. */
export function MethodCards({ items }: { items: MethodCard[] }) {
  return (
    <ul
      tabIndex={0}
      aria-label="Control methods"
      className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-5">
      {items.map((m, i) => (
        <Reveal
          as="li"
          key={m.id}
          delay={i * 0.08}
          className="group relative w-[72vw] shrink-0 snap-start overflow-hidden rounded-[20px] bg-surface-2 shadow-card sm:w-auto"
        >
          <div className="relative aspect-[3/4]">
            <Image
              src={m.image}
              alt={m.alt}
              fill
              placeholder="blur"
              sizes="(min-width:1024px) 230px, (min-width:640px) 45vw, 72vw"
              className={`object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06] ${m.position ?? ""}`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
            <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
              {statusLabel[m.status]}
            </span>
            <div className="absolute inset-x-0 bottom-0 p-5 text-white">
              <span className="font-display text-sm font-semibold tabular-nums text-white/80">0{i + 1}</span>
              <h3 className="mt-1 text-xl font-semibold">{m.name}</h3>
              <p className="mt-1 text-sm text-white/90">{m.line}</p>
            </div>
          </div>
        </Reveal>
      ))}
    </ul>
  );
}
