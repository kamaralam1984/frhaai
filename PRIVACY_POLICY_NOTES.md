# Privacy Policy Notes (internal)

Engineering commitments that the public privacy page (`/privacy`) relies on. Any change here must update that page.

1. Camera frames are processed in the browser only and never uploaded by default.
2. No video, audio, face images or landmarks are stored, locally or on servers. If the user chooses "Only my face can control", a biometric face code (128 numbers) is stored on their device with the calibration. It is made only after that choice, is never sent to a server (account sync removes it on both sides) and goes away when they calibrate without it. Counsel should review this (biometric data, e.g. DPDP Act, GDPR Art. 9).
3. Calibration is stored as numeric model coefficients only, in the browser (IndexedDB) and synced only with explicit consent.
4. Browser speech recognition (Chrome/Edge) is cloud-processed by the browser vendor. The UI must label it "Cloud (browser)". Offline engines are labelled "Offline".
5. Guest Mode: every core feature works without an account.
6. No advertising trackers. Any analytics must be privacy-preserving, cookieless and opt-in.
7. AI memory (Phase 13): opt-in, local, fully viewable, editable and deletable; never records on blocklisted, banking or password pages; records actions, not screen content.
8. Optional paid AI providers: off by default; send text only, never camera video; labelled clearly.
9. Legal review is required before general release (India DPDP Act 2023 and GDPR, if serving EU users).

Currently stored in the browser (Phase 1): `frha-a11y` (display preferences) and `theme` (next-themes).
