# Database schema

PostgreSQL via Prisma 7 (`apps/web/prisma/schema.prisma`, migrations in `prisma/migrations`).

**Privacy rules built into the schema:** no tables for video, audio, images, landmarks or biometric templates. Calibration (`CalibrationProfile.model`) is numeric regression coefficients only and is stored only when the user ticks "sync my calibration"; unticking deletes it.

| Model | Purpose |
|---|---|
| `User` | Better Auth user + `role` (user/admin), `banned` |
| `Session`, `Account`, `Verification` | Better Auth sessions, credentials (hashed password), email verification / reset tokens |
| `UserProfile` | Display name, preferred language, who manages the account (self/caregiver) |
| `UserPreference` | Synced settings JSON (validated), calibration-sync consent |
| `Device` | Optional device labels for per-device calibration |
| `CalibrationProfile` | Numeric calibration model per screen size (consent only) |
| `GestureProfile`, `GestureMapping` | Named gesture→action sets (unique per source+gesture) |
| `Subscription` | personal (free) / organisation plan |
| `ProviderConfiguration` | Optional AI providers: encrypted key, model, base URL, priority, monthly limit, price per 1k tokens, last test |
| `UsageRecord` | Provider calls: tokens, estimated cost, success |
| `AuditLog` | Admin and account events (non-sensitive metadata) |
| `AacTile` | Synced custom communication tiles |
| `SosContact` | Caregiver contacts for future alert delivery |
| `CaregiverLink` | Caregiver↔patient link (patient must accept) |
| `FeatureFlag` | Admin feature availability switches |
| `AppSetting` | Server settings (processing mode FREE/PAID/AUTO) |

Local development uses an embedded PostgreSQL (`pnpm db:dev`, port 54419, data in `apps/web/.data/pg`). Tests use a separate throwaway instance (port 54439).
