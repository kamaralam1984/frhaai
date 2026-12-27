# Known Limitations

## Product (by design / platform)
- Webcam gaze estimation is less precise than infrared eye trackers; button-level accuracy is the target.
- Head movement, low light and glasses reflections reduce accuracy until recalibration.
- A website cannot control other websites or the operating system. Other sites need the browser extension (Phase 11); desktop apps need the desktop app (Phase 12).
- Browser speech recognition in Chrome/Edge is cloud-processed and is unavailable in Firefox.
- Hindi text-to-speech depends on voices installed on the user's device.
- iOS Safari has stricter camera, performance and speech limits.

## Current build (Phase 1)
- No tracking engines yet: camera, face, eye, blink, face movement, hand and voice are not implemented. The UI says so everywhere.
- Accounts are UI only; submit buttons are disabled with an explanation.
- The contact page shows no email until `NEXT_PUBLIC_CONTACT_EMAIL` is configured.
- English UI only; Hindi UI translation is planned (next-intl).
- PWA manifest exists but there is no service worker / offline support yet (Phase 9). Icon is SVG only; PNG icons for older platforms are pending.
- Privacy and Terms pages are drafts pending legal review.
- E2E tests run on Google Chrome only (Playwright's Chromium doesn't support macOS 13). Safari, Firefox and real phones are not tested yet.
- The project path contains spaces; all scripts quote paths.
