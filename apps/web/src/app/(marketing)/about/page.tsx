import type { Metadata } from "next";
import Image from "next/image";
import { PageHeader } from "@/components/page-header";
import { Prose } from "@/components/prose";
import { Container } from "@/components/ui/container";
import credits from "@/content/photo-credits.json";
import caregiverImg from "../../../../public/images/caregiver.jpg";

export const metadata: Metadata = {
  title: "About",
  description:
    "Why we are building Frha AI: free, private, Hindi and English assistive software that lets anyone use a computer without touch.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About"
        title="A computer for everyone, even without hands"
        description="Frha AI started from a simple question: why does hands-free computer access still cost as much as a used car?"
      />
      <Container className="grid gap-12 py-14 sm:py-20 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16">
        <Prose>
          <h2 className="!mt-0">Why we exist</h2>
          <p>
            Dedicated eye-tracking systems can cost lakhs of rupees, and many are not available in Indian languages.
            Meanwhile, nearly every laptop already has a webcam. We are building software that makes the most of that
            camera: honest about its limits, designed for the people who need it most, and free for individuals.
          </p>
          <h2>What we believe</h2>
          <ul>
            <li><strong>Real over impressive.</strong> We never show simulated tracking or invented numbers. Every feature carries its true status.</li>
            <li><strong>Privacy is not optional.</strong> Camera processing happens on your device. We do not collect video, audio or face data.</li>
            <li><strong>Language is access.</strong> Hindi and English from the start, with more Indian languages to follow.</li>
            <li><strong>Built with users.</strong> We test with people with motor disabilities, their families and therapists, and we change course when they tell us to.</li>
            <li><strong>Not a medical device.</strong> Frha AI is assistive software. It does not diagnose or treat any condition.</li>
          </ul>
          <h2>Where we are</h2>
          <p>
            Frha AI is in early access and is being built in public, phase by phase. The device check and accessibility
            settings work today. Camera tracking, calibration and the other controls are next.
          </p>
        </Prose>
        <div className="relative aspect-[4/5] overflow-hidden rounded-[20px] bg-surface-2 lg:sticky lg:top-24 lg:self-start">
          <Image src={caregiverImg} alt="A smiling caregiver sitting beside an elderly woman" fill placeholder="blur" sizes="(min-width:1024px) 420px, 100vw" className="object-cover object-[30%_center]" />
        </div>
      </Container>
      <section id="credits" className="scroll-mt-24 border-t border-line bg-surface">
        <Container className="py-14">
          <h2 className="text-xl font-semibold text-fg">Photo credits</h2>
          <p className="mt-2 text-sm text-muted">
            Photographs are used under the{" "}
            <a href="https://unsplash.com/license" className="text-accent underline underline-offset-4" rel="noopener noreferrer" target="_blank">Unsplash License</a>.
            Thank you to these photographers.
          </p>
          <ul className="mt-6 grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {credits.map((c) => (
              <li key={c.file} className="text-muted">
                <a href={c.photoUrl} className="block font-medium text-fg underline-offset-4 hover:underline" rel="noopener noreferrer" target="_blank">
                  {c.alt ? c.alt.charAt(0).toUpperCase() + c.alt.slice(1) : "Photo"}
                </a>
                <span>
                  by{" "}
                  <a href={c.authorUrl} className="underline-offset-4 hover:underline" rel="noopener noreferrer" target="_blank">{c.author}</a>
                </span>
              </li>
            ))}
          </ul>
        </Container>
      </section>
    </>
  );
}
