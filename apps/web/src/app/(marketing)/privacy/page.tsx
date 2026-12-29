import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { Prose } from "@/components/prose";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How Frha AI handles your data: camera and microphone processing stays on your device, no video, audio or face images are stored.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <>
      <PageHeader eyebrow="Legal" title="Privacy policy" description="Last updated 29 December 2026 · Early-access draft, to be reviewed by counsel before general release." />
      <Container className="py-14 sm:py-20">
        <Prose>
          <h2 className="!mt-0">The short version</h2>
          <ul>
            <li>Camera video is processed <strong>on your device</strong>, inside your browser. It is never uploaded to our servers.</li>
            <li>We do <strong>not</strong> receive or store video, audio recordings, face images or face data on our servers.</li>
            <li>If you choose “Only my face can control”, a face code is saved <strong>on your device only</strong> (see below).</li>
            <li>You can use the core product <strong>without an account</strong>. Settings are saved in your browser.</li>
            <li>We do not sell personal data, and we do not use advertising trackers.</li>
          </ul>
          <h2>Camera</h2>
          <p>
            When you start tracking, your browser asks for camera permission. Frames are analysed in memory by an
            on-device model to find face, eye and hand positions, then discarded. You can stop the camera at any time,
            and the emergency stop releases it immediately.
          </p>
          <h2>Only my face can control (optional)</h2>
          <p>
            When you calibrate you can choose that only your face controls the pointer. Your device then turns your face into
            a code of 128 numbers and saves it with your calibration, in your browser or the extension. This is biometric
            data. It is used only to compare the face in front of the camera with yours, is never sent to us or anyone else,
            and contains no picture. If you choose “Anyone can control”, no face code is made. Calibrate again without it, or
            clear your browser data (or remove the extension), to delete it.
          </p>
          <h2>Microphone and speech</h2>
          <p>
            Voice commands use a speech recognition engine. If you use your browser’s built-in engine (for example in
            Chrome or Edge), your browser vendor processes the audio on its servers under its own privacy policy. The
            app labels this as “Cloud (browser)”. Where an offline engine is available, audio stays on your device and
            the app labels it “Offline”. We do not record or store audio.
          </p>
          <h2>Data stored in your browser</h2>
          <p>
            Display settings (such as text size and contrast) and, in later versions, calibration values, gesture
            mappings and communication-board tiles are stored locally in your browser. Calibration is stored as a
            small set of numbers, not as images. Clearing your browser data removes them.
          </p>
          <h2>Optional accounts</h2>
          <p>
            Accounts are planned for syncing settings between devices. If you create one, we will store your email
            address, a securely hashed password and the settings you choose to sync. You will be able to export and
            delete your data at any time.
          </p>
          <h2>Optional AI features</h2>
          <p>
            Future optional features may send text (never camera video) to a third-party AI provider. These will be off
            by default, labelled clearly and used only after you turn them on.
          </p>
          <h2>Children</h2>
          <p>Children should use Frha AI with a parent, guardian or caregiver.</p>
          <h2>Changes and contact</h2>
          <p>
            We will update this page when our practices change and note the date at the top. Questions can be sent
            through the <a href="/contact">contact page</a>.
          </p>
        </Prose>
      </Container>
    </>
  );
}
