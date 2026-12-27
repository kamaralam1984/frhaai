# Production readiness report

**Verdict: ready for a supervised early-access (beta) launch, not for general public release.**

## Ready
- Core product works locally in the browser with no account or paid service: camera + face tracking, eye control with honest calibration quality, blink/head/hand gestures with safe defaults, Hindi/English voice, unified dispatcher with emergency stop, eye keyboard, communication board, SOS alarm, rest mode, scanning mode, opt-in on-device learning.
- Accounts, sync, export/delete, admin panel, encrypted provider keys with spending limits — implemented and tested against PostgreSQL.
- Extension and desktop app built and passing their automated tests.
- Security basics in place (see `SECURITY.md`); privacy commitments enforced in code and schema.
- Production build passes; deployment files and instructions ready.

## Blocking before general release
1. **Real-user validation** with people with motor disabilities and caregivers (accuracy, fatigue, false clicks, usability).
2. **Real-device testing** on Android and iPhone; Safari and Firefox checks.
3. **Legal review** of Privacy Policy and Terms (India DPDP Act 2023).
4. **Deployment verification** on the VPS (Docker build, HTTPS, SMTP delivery, backups).
5. **CSP header** and dependency scanning in CI.

## Recommended soon after
Caregiver phone alerts for SOS; offline voice models; Hindi translation of app chrome; desktop code signing; Chrome Web Store publication; analytics that respect privacy (opt-in, cookieless).

See `OWNER_CHECKLIST.md` for the exact steps that need you.
