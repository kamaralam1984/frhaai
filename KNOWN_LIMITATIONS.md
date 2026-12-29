# Known Limitations

## Product (by design / platform)
- Webcam gaze estimation is less precise than infrared eye trackers; button-level accuracy is the target.
- Head movement, low light and glasses reflections reduce accuracy until recalibration.
- A website cannot control other websites or the operating system. Other sites need the browser extension (Phase 11); desktop apps need the desktop app (Phase 12).
- Browser speech recognition in Chrome/Edge is cloud-processed and is unavailable in Firefox.
- Hindi text-to-speech depends on voices installed on the user's device.
- iOS Safari has stricter camera, performance and speech limits.

## Current build (all phases)
- **Not yet tested with real users** with motor disabilities, or on real Android/iPhone devices, Safari or Firefox. Automated tests run in Google Chrome (web) and Playwright's Chromium (extension).
- Camera tests use a fake camera playing a **still photo of a real face**: they prove detection, landmarks, calibration flow, extension pipeline and cleanup, but not gaze accuracy, blink, gesture or head-movement detection with a moving person. Those detectors are covered by unit tests with synthetic signals.
- **Hand gestures and voice weren't tested live** (no hands or microphone in automation). Voice UI is tested with typed commands.
- **Webcam gaze accuracy** depends on lighting, head stillness and camera placement; still photos correctly score “poor”. A real-user accuracy study is pending.
- **Offline voice** (Vosk) adapter exists, but `vosk-browser` and models aren't installed; selecting it reports “model missing”. WebLLM (in-browser LLM) isn't implemented; the local AI assistant uses Ollama only.
- Browser speech recognition (Chrome/Edge) is cloud-processed by the browser vendor (labelled “Cloud”).
- **SOS** alarms locally only; caregiver phone/SMS alerts aren't wired yet (contacts table exists).
- **Extension:** works in Chromium-based browsers; not published to the Chrome Web Store; can't run on browser-internal pages; tracking ran at ~11 fps in headless tests (real GPU should be faster).
- **Desktop app:** Electron (not Tauri). Tested in dry-run mode only — the real cursor wasn't moved in automation, and clicking other apps on macOS needs the user to grant Accessibility permission. Not code-signed. Calibrate in full screen for the pointer to match the whole screen; multi-monitor setups use the primary display only.
- **Deployment:** Docker files are written but weren't built on the dev machine (no Docker there). Real SMTP delivery not tested (file-log mode used in tests).
- Billing for organisation plans isn't integrated (plan is set manually by admins).
- The Content-Security-Policy still allows inline scripts (needed by Next.js static pages); rate limiting is in-memory (single instance).
- Calibration is per screen size. Small changes (a phone's address bar) keep it; rotating the phone or resizing the window a lot needs a calibration for that size.
- The calibration improvements of 2026-12-28 (head-movement tolerance, automatic regularisation, per-person eyelid level, 13 points, head-movement step, new smoothing) were verified with synthetic data and a simulated eye only, not with real eyes. Calibrations saved before then should be redone.
- The pointer fixes of 1.7.0 (2026-12-29) were measured on a simulated person who turns the head, not yet with real eyes. A calibration belongs to one display; using the browser on another display needs its own.
- The blink and head improvements of 2026-12-29 were verified with synthetic signals only, not with real people.
- **Only my face:** keeps other people from moving the pointer; it is not a password. A good photo of the owner may pass, close relatives were not tested, and anyone at the computer can calibrate again or switch it off. Voice and hand gestures are not limited to the owner. Measured on 127 photos of 34 people (LFW): no stranger accepted in 1163 comparisons, the owner recognised in 96% of single photos. Not yet measured with webcams, glasses put on later or very dark rooms.
- **Eye tools:** tested with made-up gaze points on a test page, not with real eyes or on Google, YouTube or WhatsApp. Clicks, drags and key presses come from script, so sites that accept only real input ignore them. The browser's own right-click menu can't be opened; Frha AI shows its own. Tools don't reach into embedded frames from other sites.
- On-device translation depends on Chrome having its language pack; otherwise Google Translate is offered after a confirmation.
- App chrome is English; tiles, keyboard and voice are bilingual.
- Privacy and Terms are drafts pending legal review.
- The project path contains spaces; all scripts quote paths.
