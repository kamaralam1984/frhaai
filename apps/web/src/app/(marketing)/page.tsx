import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Languages, Lock, ShieldCheck, UserRound } from "lucide-react";
import { DeviceCheck } from "@/components/device-check";
import { DemoScenes } from "@/components/home/demo-scenes";
import { HeroCollage } from "@/components/home/hero-collage";
import { MethodCards, type MethodCard } from "@/components/home/method-cards";
import { ParallaxImage } from "@/components/home/parallax-image";
import { Steps } from "@/components/home/steps";
import { JsonLd } from "@/components/json-ld";
import { Reveal } from "@/components/reveal";
import { Faq } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { controlMethods, faqs } from "@/content/site-content";
import { siteConfig } from "@/lib/site";

import heroMain from "../../../public/images/hero-woman-laptop.jpg";
import heroTop from "../../../public/images/elder-portrait.jpg";
import heroBottom from "../../../public/images/hero-senior-tablet.jpg";
import eyeImg from "../../../public/images/method-eye.jpg";
import blinkImg from "../../../public/images/method-blink.jpg";
import faceImg from "../../../public/images/method-face.jpg";
import handImg from "../../../public/images/method-hand.jpg";
import voiceImg from "../../../public/images/method-voice.jpg";
import wheelchairImg from "../../../public/images/wheelchair-computer.jpg";
import caregiverImg from "../../../public/images/caregiver.jpg";
import familyImg from "../../../public/images/family-laptop.jpg";
import workImg from "../../../public/images/hands-free-work.jpg";

const status = Object.fromEntries(controlMethods.map((m) => [m.id, m.status])) as Record<string, MethodCard["status"]>;

const methods: MethodCard[] = [
  { id: "eye", name: "Eyes", line: "Look to point and select", image: eyeImg, alt: "Close-up of a human eye", status: status.eye! },
  { id: "blink", name: "Blink", line: "A deliberate blink clicks", image: blinkImg, alt: "A woman with her eyes closed", status: status.blink! },
  { id: "face", name: "Head", line: "Nod or turn to scroll", image: faceImg, alt: "A man turning his head", status: status.face!, position: "object-[center_25%]" },
  { id: "hand", name: "Hands", line: "Thumbs-up, palm, swipe", image: handImg, alt: "A man giving a thumbs up", status: status.hand! },
  { id: "voice", name: "Voice", line: "Speak Hindi or English", image: voiceImg, alt: "A woman speaking at her laptop", status: status.voice! },
];

const homeFaqQuestions = [
  "Do I need special hardware?",
  "Is my camera video uploaded anywhere?",
  "Will normal blinking cause accidental clicks?",
  "Does it work in Hindi?",
  "Is it ready to use today?",
];
const homeFaqs = faqs.filter((f) => homeFaqQuestions.includes(f.q));

const mosaic = [
  { img: wheelchairImg, alt: "A woman using a wheelchair works at a computer with her daughter", label: "Independence at home", cls: "h-80 lg:row-span-2 lg:h-auto", pos: "object-[center_35%]" },
  { img: caregiverImg, alt: "A caregiver smiling with an elderly woman", label: "Easier caregiving", cls: "h-64 lg:col-span-2", pos: "object-[30%_center]" },
  { img: familyImg, alt: "A grandfather and grandson at a laptop", label: "Stay connected", cls: "h-64", pos: "" },
  { img: workImg, alt: "A man working hands-free at a laptop", label: "Work hands-free", cls: "h-64", pos: "" },
  { img: heroBottom, alt: "An older man smiling with a tablet", label: "Confidence with tech", cls: "h-64 lg:col-span-2", pos: "object-[35%_center]" },
];

export default function HomePage() {
  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: siteConfig.name,
            applicationCategory: "AccessibilityApplication",
            operatingSystem: "Web browser",
            description: siteConfig.description,
            url: siteConfig.url,
            inLanguage: ["en", "hi"],
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
          },
        ]}
      />

      {/* HERO — short promise + animated photo collage */}
      <section className="relative overflow-hidden">
        <Container className="grid items-center gap-10 pb-16 pt-8 sm:pt-12 lg:grid-cols-2 lg:gap-12 lg:pb-24 lg:pt-16">
          <Reveal>
            <Badge tone="accent" className="mb-6">Early access</Badge>
            <h1 className="text-[2.6rem] font-semibold leading-[1.04] text-fg sm:text-6xl lg:text-[4rem]">
              Use your computer <span className="text-accent">without touching it.</span>
            </h1>
            <p className="mt-6 max-w-md text-lg text-muted sm:text-xl">Eyes, blinks, head, hands and voice, with any webcam.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link href="/control-studio">Try Eye Control <ArrowRight /></Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link href="#demo">See how it works</Link>
              </Button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[0.9375rem] text-muted">
              {["Free", "Private", "हिंदी + English", "No sign-up"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <Check aria-hidden className="size-4 text-success" /> {t}
                </li>
              ))}
            </ul>
          </Reveal>
          <HeroCollage main={heroMain} top={heroTop} bottom={heroBottom} />
        </Container>
      </section>

      {/* ANIMATED DEMO — shows what the product does, without reading */}
      <section id="demo" aria-labelledby="demo-title" className="scroll-mt-20 border-y border-line bg-surface py-20 sm:py-24">
        <Container>
          <Reveal className="mx-auto mb-10 max-w-2xl text-center">
            <h2 id="demo-title" className="text-3xl font-semibold text-fg sm:text-[2.5rem]">See it in action</h2>
            <p className="mt-3 text-lg text-muted">Five natural ways to control the screen.</p>
          </Reveal>
          <DemoScenes photos={{ eye: eyeImg, blink: blinkImg, face: faceImg, hand: handImg, voice: voiceImg }} />
        </Container>
      </section>

      {/* FIVE METHODS — photo cards */}
      <section aria-labelledby="methods-title" className="py-20 sm:py-28">
        <Container>
          <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <h2 id="methods-title" className="text-3xl font-semibold text-fg sm:text-[2.5rem]">Five ways to control</h2>
            <Link href="/features" className="inline-flex items-center gap-1.5 font-medium text-accent underline-offset-4 hover:underline">
              All features <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
          <MethodCards items={methods} />
        </Container>
      </section>

      {/* HOW IT WORKS — 4 icon steps */}
      <section aria-labelledby="how-title" className="border-t border-line bg-surface py-20 sm:py-24">
        <Container>
          <Reveal className="mb-14 text-center">
            <h2 id="how-title" className="text-3xl font-semibold text-fg sm:text-[2.5rem]">Ready in a minute</h2>
          </Reveal>
          <Steps />
        </Container>
      </section>

      {/* WHO IT'S FOR — photo mosaic */}
      <section aria-labelledby="who-title" className="py-20 sm:py-28">
        <Container>
          <Reveal className="mb-10 max-w-2xl">
            <h2 id="who-title" className="text-3xl font-semibold text-fg sm:text-[2.5rem]">Made for real lives</h2>
            <p className="mt-3 text-lg text-muted">People with limited movement, older adults, families and caregivers.</p>
          </Reveal>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-[16rem_16rem]">
            {mosaic.map((t, i) => (
              <Reveal key={t.label} delay={i * 0.06} className={`group relative overflow-hidden rounded-[20px] bg-surface-2 ${t.cls}`}>
                <Image src={t.img} alt={t.alt} fill placeholder="blur" sizes="(min-width:1024px) 50vw, 100vw" className={`object-cover transition-transform duration-700 group-hover:scale-105 ${t.pos}`} />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                <p className="absolute bottom-4 left-5 text-lg font-semibold text-white">{t.label}</p>
              </Reveal>
            ))}
          </div>
        </Container>
      </section>

      {/* LIVE DEVICE CHECK — real, interactive */}
      <section aria-labelledby="check-title" className="border-y border-line bg-surface py-20 sm:py-24">
        <Container className="grid items-center gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <Reveal>
            <h2 id="check-title" className="text-3xl font-semibold text-fg sm:text-[2.5rem]">Is your device ready?</h2>
            <p className="mt-3 text-lg text-muted">A live check, right now, in your browser. Nothing is sent.</p>
            <Button asChild variant="secondary" className="mt-6">
              <Link href="/control-studio">Full device report</Link>
            </Button>
          </Reveal>
          <Reveal delay={0.05}>
            <DeviceCheck compact />
          </Reveal>
        </Container>
      </section>

      {/* PRIVACY — full-bleed parallax photo */}
      <section aria-labelledby="privacy-title" className="relative">
        <ParallaxImage src={familyImg} alt="" sizes="100vw" className="h-[520px] sm:h-[480px]" imgClassName="object-[center_40%]" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/20" />
        <Container className="absolute inset-0 flex items-center">
          <Reveal className="max-w-lg text-white">
            <h2 id="privacy-title" className="text-3xl font-semibold sm:text-[2.5rem]">Your camera stays yours</h2>
            <ul className="mt-8 grid gap-4 text-lg">
              {[
                { icon: ShieldCheck, t: "Processed on your device" },
                { icon: Lock, t: "Video and face data stay on your device" },
                { icon: UserRound, t: "No account needed" },
                { icon: Languages, t: "Hindi and English" },
              ].map(({ icon: Icon, t }) => (
                <li key={t} className="flex items-center gap-3">
                  <span className="inline-flex size-9 items-center justify-center rounded-full bg-white/15 backdrop-blur">
                    <Icon aria-hidden className="size-[18px]" />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </Reveal>
        </Container>
      </section>

      {/* PRICING — compact */}
      <section aria-labelledby="pricing-title" className="py-20 sm:py-24">
        <Container>
          <Reveal className="mx-auto max-w-3xl rounded-[24px] border border-line bg-surface p-8 text-center shadow-card sm:p-12">
            <h2 id="pricing-title" className="text-3xl font-semibold text-fg sm:text-[2.5rem]">Free for every individual</h2>
            <p className="mt-3 text-lg text-muted">Hospitals, schools and NGOs fund development.</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button asChild size="lg"><Link href="/control-studio">Start free</Link></Button>
              <Button asChild size="lg" variant="secondary"><Link href="/pricing">For organisations</Link></Button>
            </div>
          </Reveal>
        </Container>
      </section>

      {/* FAQ */}
      <section aria-labelledby="faq-title" className="border-t border-line bg-surface py-20 sm:py-24">
        <Container className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20">
          <div>
            <h2 id="faq-title" className="text-3xl font-semibold text-fg sm:text-[2.5rem]">Questions</h2>
            <Link href="/features" className="mt-4 inline-flex items-center gap-1.5 font-medium text-accent underline-offset-4 hover:underline">
              Feature status <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>
          <Faq items={homeFaqs} />
        </Container>
      </section>

      {/* CLOSING CTA — photo background */}
      <section className="relative">
        <ParallaxImage src={wheelchairImg} alt="" sizes="100vw" className="h-[420px]" imgClassName="object-[center_30%]" strength={30} />
        <div className="absolute inset-0 bg-black/65" />
        <Container className="absolute inset-0 flex flex-col items-center justify-center text-center text-white">
          <h2 className="max-w-2xl text-3xl font-semibold leading-tight sm:text-5xl">Control your digital world without touching it.</h2>
          <Button asChild size="lg" className="mt-8 bg-white text-[#17202a] hover:bg-white/90">
            <Link href="/control-studio">Try Eye Control <ArrowRight /></Link>
          </Button>
        </Container>
      </section>
    </>
  );
}
