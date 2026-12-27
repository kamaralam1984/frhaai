import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { controlMethods, type BuildStatus } from "@/content/site-content";
import workImg from "../../../../public/images/hands-free-work.jpg";

export const metadata: Metadata = {
  title: "Features — eye tracking, blink, face, hand and voice control",
  description:
    "Every Frha AI feature with its real development status: webcam eye tracking, blink actions, head gestures, hand gestures, Hindi and English voice commands, eye keyboard and communication board.",
  alternates: { canonical: "/features" },
};

const tools: { name: string; body: string; status: BuildStatus }[] = [
  { name: "Device check", body: "Checks camera, microphone, speech voices, graphics acceleration and processor in your browser, with no permissions needed.", status: "available" },
  { name: "Display accessibility settings", body: "Larger text, high contrast, reduced motion and larger buttons, saved on your device.", status: "available" },
  { name: "Light and dark theme", body: "Follows your system setting, or choose one yourself.", status: "available" },
  { name: "Live Control Studio", body: "Camera preview, calibration, sensitivity, start/stop and an emergency stop in one place.", status: "available" },
  { name: "Eye keyboard", body: "Type by looking. English and Hindi layouts, numbers, symbols, word predictions and read-aloud.", status: "available" },
  { name: "Communication board", body: "Picture tiles for everyday needs, spoken aloud in Hindi or English. Works offline.", status: "available" },
  { name: "Emergency alert", body: "A confirmed gesture or tile sounds a loud alarm on the device. Caregiver phone alerts arrive with accounts.", status: "available" },
  { name: "Scanning mode", body: "Options highlight one at a time; a blink, switch or voice command selects.", status: "available" },
  { name: "Gesture settings", body: "Map any gesture to any action, set thresholds, duration and cooldown. Conflicts are prevented.", status: "available" },
  { name: "Browser extension", body: "The same hands-free controls on other websites such as search, video and email.", status: "planned" },
  { name: "Learning assistant", body: "Learns your routines and vocabulary on your device. You can see, edit and delete everything it learns.", status: "planned" },
];

export default function FeaturesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Features"
        title="Everything Frha AI does, and what’s still being built"
        description="We label every feature with its real status. Nothing on this page is a mock-up presented as working software."
      />

      <section aria-labelledby="methods" className="py-16 sm:py-24">
        <Container>
          <SectionHeading id="methods" title="Five control methods" />
          <div className="mt-12 grid gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line md:grid-cols-2">
            {controlMethods.map((m) => (
              <article key={m.id} className="bg-surface p-7 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-xl font-semibold text-fg">{m.name}</h3>
                  <StatusBadge status={m.status} />
                </div>
                <p className="mt-3 leading-relaxed text-muted">{m.detail}</p>
                <p className="mt-4 text-sm text-fg">
                  <span className="text-muted">Best for:</span> {m.goodFor}
                </p>
              </article>
            ))}
            <div className="relative hidden min-h-64 bg-surface-2 md:block">
              <Image src={workImg} alt="A man wearing headphones working on a laptop at home" fill placeholder="blur" sizes="600px" className="object-cover" />
            </div>
          </div>
        </Container>
      </section>

      <section aria-labelledby="tools" className="border-t border-line bg-surface py-16 sm:py-24">
        <Container>
          <SectionHeading id="tools" title="Tools and screens" description="Built on top of the control methods." />
          <ul className="mt-12 divide-y divide-line border-y border-line">
            {tools.map((t) => (
              <li key={t.name} className="grid gap-2 py-5 sm:grid-cols-[16rem_1fr_auto] sm:items-baseline sm:gap-6">
                <h3 className="font-semibold text-fg">{t.name}</h3>
                <p className="text-muted">{t.body}</p>
                <div><StatusBadge status={t.status} /></div>
              </li>
            ))}
          </ul>
          <Button asChild className="mt-10" size="lg">
            <Link href="/control-studio">Run the device check <ArrowRight /></Link>
          </Button>
        </Container>
      </section>
    </>
  );
}
