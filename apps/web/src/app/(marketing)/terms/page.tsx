import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Prose } from "@/components/prose";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "Terms for using Frha AI early-access assistive software.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <>
      <PageHeader eyebrow="Legal" title="Terms of use" description="Last updated 27 December 2026 · Early-access draft, to be reviewed by counsel before general release." />
      <Container className="py-14 sm:py-20">
        <Prose>
          <h2 className="!mt-0">Early access</h2>
          <p>
            Frha AI is in active development. Features may change, and some are not yet available. Each feature’s
            status is shown on the website.
          </p>
          <h2>Not a medical device</h2>
          <p>
            Frha AI is general-purpose assistive software. It is not a medical device and does not diagnose, treat,
            cure, monitor or prevent any disease or condition.
          </p>
          <h2>Emergency features</h2>
          <p>
            The emergency alert is a convenience feature. It depends on your device, browser, network and settings
            and can fail. It is <strong>not</strong> a replacement for emergency services or for direct supervision of a
            person who needs care.
          </p>
          <h2>Accuracy</h2>
          <p>
            Webcam-based eye tracking is less precise than dedicated hardware and is affected by lighting, camera
            position and movement. Do not use Frha AI for tasks where an incorrect selection could cause harm
            without a confirmation step.
          </p>
          <h2>Acceptable use</h2>
          <ul>
            <li>Don’t use the software to track people without their knowledge and consent.</li>
            <li>Don’t attempt to disrupt, reverse-engineer for abuse, or overload the service.</li>
          </ul>
          <h2>Liability</h2>
          <p>
            The software is provided “as is” during early access, to the extent permitted by law. Final terms will be
            published before general release.
          </p>
        </Prose>
      </Container>
    </>
  );
}
