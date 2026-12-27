# Known Limitations

## Product (by design / platform)
- Webcam gaze estimation is less precise than infrared eye trackers; button-level accuracy is the target.
- Head movement, low light and glasses reflections reduce accuracy until recalibration.
- A website cannot control other websites or the operating system. Other sites need the browser extension (Phase 11); desktop apps need the desktop app (Phase 12).
- Browser speech recognition in Chrome/Edge is cloud-processed and is unavailable in Firefox.
- Hindi text-to-speech depends on voices installed on the user's device.
- iOS Safari has stricter camera, performance and speech limits.

## Current build (end of Phase 8)
- **Not yet tested with real users** with motor disabilities, nor on real phones, Safari or Firefox. All E2E tests run in Google Chrome (Playwright's Chromium doesn't support macOS 13).
- Camera tests use Chrome's fake camera playing a **still photo of a real face**: this proves the pipeline (detection, landmarks, calibration flow, cleanup) but not gaze accuracy, blink detection or gestures with a moving person.
- **Hand gestures and voice could not be tested live** in automation (no hands or microphone in headless Chrome). Their logic is unit-tested; the UI is E2E-tested with typed commands.
- **Webcam gaze accuracy** depends heavily on lighting, head stillness and camera placement; still photos correctly score “poor”. A real-user accuracy study is pending.
- **Offline voice** (Vosk) adapter is implemented but the `vosk-browser` package and language models are not installed; selecting it reports “model missing”.
- **Browser speech recognition** (Chrome/Edge) sends audio to the browser vendor; labelled “Cloud” in the UI. Unavailable in Firefox.
- **SOS** only alarms locally. Caregiver notifications need accounts (Phase 10). Not a replacement for emergency services.
- Eye control works **inside the Frha AI app only**. Other websites need the extension (Phase 11).
- Calibration is per screen size; resizing the window requires recalibrating.
- Accounts are UI only; Privacy and Terms are drafts pending legal review.
- App chrome is English only; tiles, keyboard and voice are bilingual.
- PWA install/offline support not yet implemented (Phase 9).
- The project path contains spaces; all scripts quote paths.
