# Owner checklist — things only you can do

Everything below is prepared in code; these steps need your accounts, devices or decisions.

## Launch the website (Phase 10)
- [ ] Buy/point a domain to your VPS (A record).
- [ ] On the VPS: install Docker, copy the repo, fill `deploy/.env` (see `DEPLOYMENT.md`), run `docker compose … up -d --build`.
- [ ] Set up SMTP (e.g. Amazon SES, Brevo, Zoho, Gmail SMTP with app password) and put it in `SMTP_URL` / `EMAIL_FROM`.
- [ ] Put your email in `ADMIN_EMAILS`, register, verify, and open `/admin`.
- [ ] Back up `SECRETS_KEY` somewhere safe (without it saved API keys can't be decrypted).
- [ ] Schedule daily database backups.

## Optional paid AI (whenever you want)
- [ ] `/admin/providers` → Add provider → paste API key, set a monthly limit and the price per 1,000 tokens → Test.
- [ ] Switch mode to Paid or Auto, and turn on "Optional cloud AI features" in `/admin/settings`.

## Real-device testing (Phase 9)
- [ ] Android phone (Chrome): open the site, Add to Home screen, try camera test, calibration, board, keyboard.
- [ ] iPhone (Safari): same; note what works (voice may not).
- [ ] Laptop webcam + external webcam: run calibration and note the accuracy shown.
- [ ] Report anything odd — screenshots help.

## Browser extension (Phase 11)
- [ ] Register a Chrome Web Store developer account (one-time US$5).
- [ ] `cd apps/extension && pnpm zip`, upload the zip, add screenshots and the privacy policy URL.
- [ ] Until published: chrome://extensions → Developer mode → Load unpacked → `apps/extension/.output/chrome-mv3`.

## Desktop app (Phase 12)
- [ ] `cd apps/desktop && FRHA_URL=https://<your-domain>/control-studio pnpm start`.
- [ ] macOS: System Settings → Privacy & Security → Accessibility → allow Frha AI (needed for clicking other apps).
- [ ] For distribution: Apple Developer account for signing/notarisation; Windows code-signing certificate.

## Optional offline voice
- [ ] `pnpm add vosk-browser` in `packages/engines` and place models at `apps/web/public/models/vosk/{hi,en}/model.tar.gz` (Vosk small Hindi/English models).

## Optional local AI
- [ ] Install Ollama, `ollama pull llama3.2:3b`, start with `OLLAMA_ORIGINS=https://<your-domain>`.

## Before public launch
- [ ] Legal review of Privacy and Terms (India DPDP Act 2023).
- [ ] Pilot with NGOs / rehab centres and people with motor disabilities.
- [ ] Contact email in `NEXT_PUBLIC_CONTACT_EMAIL`.
