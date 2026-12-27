import type { Metadata } from "next";
import { Mail } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { siteConfig } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Contact the Frha AI team about accessibility feedback, organisation plans, partnerships or pilot testing.",
  alternates: { canonical: "/contact" },
};

const reasons = [
  { t: "Accessibility feedback", d: "Something hard to use? Accessibility reports are treated as bugs." },
  { t: "Organisations", d: "Hospitals, rehabilitation centres, schools and NGOs interested in deployment." },
  { t: "Pilot testing", d: "People with motor disabilities, caregivers and therapists who want to help shape the product." },
];

export default function ContactPage() {
  const email = siteConfig.contactEmail;
  return (
    <>
      <PageHeader eyebrow="Contact" title="Talk to us" description="We read every message. Tell us who you are and how we can help." />
      <Container className="grid gap-12 py-14 sm:py-20 lg:grid-cols-2 lg:gap-16">
        <ul className="grid gap-6">
          {reasons.map((r) => (
            <li key={r.t} className="border-l-2 border-accent/30 pl-4">
              <h2 className="font-semibold text-fg">{r.t}</h2>
              <p className="mt-1 text-muted">{r.d}</p>
            </li>
          ))}
        </ul>
        <div className="rounded-[var(--radius-card)] border border-line bg-surface p-8 shadow-card">
          <Mail aria-hidden className="size-6 text-accent" />
          {email ? (
            <>
              <h2 className="mt-4 text-xl font-semibold text-fg">Email us</h2>
              <p className="mt-2 text-muted">We usually reply within two working days.</p>
              <Button asChild size="lg" className="mt-6">
                <a href={`mailto:${email}`}>{email}</a>
              </Button>
            </>
          ) : (
            <>
              <h2 className="mt-4 text-xl font-semibold text-fg">Contact channel opening soon</h2>
              <p className="mt-2 leading-relaxed text-muted">
                Our support inbox isn’t live yet, so we’re not showing an address that nobody reads. It will appear
                here as soon as it opens.
              </p>
            </>
          )}
        </div>
      </Container>
    </>
  );
}
