import type { Metadata } from "next";
import { A11ySettingsPanel } from "@/components/a11y-settings-panel";
import { PageHeader } from "@/components/page-header";
import { Prose } from "@/components/prose";
import { StatusBadge } from "@/components/status-badge";
import { Container } from "@/components/ui/container";
import type { BuildStatus } from "@/content/site-content";

export const metadata: Metadata = {
  title: "Accessibility settings and statement",
  description:
    "Adjust text size, contrast, motion and button size. Read the Frha AI accessibility statement and see which assistive features are available and planned.",
  alternates: { canonical: "/accessibility" },
};

const center: { name: string; status: BuildStatus }[] = [
  { name: "Text size, high contrast, reduced motion, larger buttons", status: "available" },
  { name: "Full keyboard access and visible focus", status: "available" },
  { name: "Screen reader landmarks and labels", status: "available" },
  { name: "Pointer size, dwell time and smoothing for eye control", status: "available" },
  { name: "Voice assistance and read-aloud", status: "available" },
  { name: "Caregiver setup mode", status: "available" },
  { name: "Scanning mode", status: "available" },
];

export default function AccessibilityPage() {
  return (
    <>
      <PageHeader
        eyebrow="Accessibility Center"
        title="Make Frha AI comfortable for you"
        description="These settings work right now, without an account. They are stored only in this browser."
      />
      <Container className="grid gap-12 py-14 lg:grid-cols-[1.2fr_0.8fr] lg:gap-16 sm:py-20">
        <A11ySettingsPanel />
        <aside aria-labelledby="center-status">
          <h2 id="center-status" className="text-xl font-semibold text-fg">What’s in the Accessibility Center</h2>
          <ul className="mt-6 divide-y divide-line border-y border-line">
            {center.map((c) => (
              <li key={c.name} className="flex items-start justify-between gap-4 py-4">
                <span className="text-[0.9375rem] text-fg">{c.name}</span>
                <StatusBadge status={c.status} />
              </li>
            ))}
          </ul>
        </aside>
      </Container>
      <section id="statement" className="scroll-mt-24 border-t border-line bg-surface">
        <Container className="py-14 sm:py-20">
          <Prose>
            <h2 className="!mt-0">Accessibility statement</h2>
            <p>
              Frha AI exists to make computers usable without touch, so accessibility is the product itself, not an
              add-on. We aim to meet <strong>WCAG 2.2 level AA</strong> across the website and app.
            </p>
            <h3>What we do</h3>
            <ul>
              <li>Every page can be used with a keyboard alone, with a visible focus outline.</li>
              <li>Pages use proper headings, landmarks and labels for screen readers.</li>
              <li>Colours meet contrast requirements, and a high-contrast mode is available.</li>
              <li>Animations respect your system’s reduced-motion setting, and you can turn them off here.</li>
              <li>Text can be enlarged up to 125% without breaking layouts.</li>
            </ul>
            <h3>Known gaps</h3>
            <p>
              Frha AI is in early access. Automated checks run on every build, but testing with people who use
              screen readers, switch access and eye control is ongoing. Gaps we find are listed in our public known
              limitations.
            </p>
            <h3>Feedback</h3>
            <p>
              If something is hard to use, please tell us through the <a href="/contact">contact page</a>. Accessibility
              reports are treated as bugs and prioritised.
            </p>
          </Prose>
        </Container>
      </section>
    </>
  );
}
