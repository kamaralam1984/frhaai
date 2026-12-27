# Privacy Policy Notes (internal)

Engineering commitments that the public privacy page (`/privacy`) relies on. Any change here must update that page.

1. Camera frames are processed in the browser only and never uploaded by default.
2. No video, audio, face images, landmarks or biometric templates are stored, locally or on servers.
3. Calibration is stored as numeric model coefficients only, in the browser (IndexedDB) and synced only with explicit consent.
4. Browser speech recognition (Chrome/Edge) is cloud-processed by the browser vendor. The UI must label it "Cloud (browser)". Offline engines are labelled "Offline".
5. Guest Mode: every core feature works without an account.
6. No advertising trackers. Any analytics must be privacy-preserving, cookieless and opt-in.
7. AI memory (Phase 13): opt-in, local, fully viewable, editable and deletable; never records on blocklisted, banking or password pages; records actions, not screen content.
8. Optional paid AI providers: off by default; send text only, never camera video; labelled clearly.
9. Legal review is required before general release (India DPDP Act 2023 and GDPR, if serving EU users).

Currently stored in the browser (Phase 1): `frha-a11y` (display preferences) and `theme` (next-themes).
