import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Prose } from "@/components/prose";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Pricing — free for individuals",
  description:
    "Frha AI is free for individuals, families and caregivers. Hospitals, rehabilitation centres, schools and NGOs can get organisation plans with deployment support.",
  alternates: { canonical: "/pricing" },
};

const plans = [
  {
    name: "Personal",
    price: "Free",
    sub: "For individuals, families and caregivers. No card, no trial, no account required.",
    features: [
      "Eye tracking, blink, face, hand and voice control",
      "Eye keyboard (English and Hindi)",
      "Communication board and emergency alarm",
      "All accessibility settings",
      "Runs on your device, so your data stays private",
    ],
    cta: { href: "/control-studio", label: "Try Eye Control" },
    featured: true,
  },
  {
    name: "Organisations",
    price: "Custom",
    sub: "For hospitals, rehabilitation centres, special schools and NGOs.",
    features: [
      "Everything in Personal",
      "Deployment across many devices",
      "Caregiver and therapist tools",
      "Onboarding, training and priority support",
      "Usage reports without personal data",
    ],
    cta: { href: "/contact", label: "Talk to us" },
    featured: false,
  },
];

export default function PricingPage() {
  return (
    <>
      <PageHeader
        eyebrow="Pricing"
        title="Free for every individual. Always."
        description="People who rely on assistive technology shouldn’t have to pay to use a computer. Organisations fund development."
      />
      <Container className="py-14 sm:py-20">
        <div className="grid gap-6 md:grid-cols-2">
          {plans.map((p) => (
            <div
              key={p.name}
              className={
                p.featured
                  ? "rounded-[var(--radius-card)] border-2 border-accent bg-surface p-8 shadow-card"
                  : "rounded-[var(--radius-card)] border border-line bg-surface p-8"
              }
            >
              <h2 className="text-lg font-semibold text-fg">{p.name}</h2>
              <p className="mt-4 font-display text-4xl font-semibold text-fg">{p.price}</p>
              <p className="mt-2 text-muted">{p.sub}</p>
              <ul className="mt-6 grid gap-2.5 text-[0.9375rem] text-fg">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
                    {f}
                  </li>
                ))}
              </ul>
              <Button asChild size="lg" variant={p.featured ? "primary" : "secondary"} className="mt-8 w-full">
                <Link href={p.cta.href}>{p.cta.label}</Link>
              </Button>
            </div>
          ))}
        </div>
        <p className="mt-6 text-sm text-muted">
          Frha AI is in early access. Features roll out phase by phase; see each feature’s status on the{" "}
          <Link href="/features" className="font-medium text-accent underline-offset-4 hover:underline">features page</Link>.
        </p>
        <Prose className="mt-14">
          <h2>Will optional AI features cost money?</h2>
          <p>
            Core controls never need a paid service. Some future optional features, such as summarising a web page with
            a cloud AI model, may use paid providers. They will always be off by default, clearly labelled and
            switched on only with your permission.
          </p>
        </Prose>
      </Container>
    </>
  );
}
