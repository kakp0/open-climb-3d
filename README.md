# Open Climb 3D — Interactive Bouldering Wall & Route Setter

Scan a QR code at the gym wall to browse official **Gym Tape** (`テープ課題`) and **Custom** (`オリジナル課題`) boulders in interactive 3D or unfolded 2D, sorted by Japanese **Kyū / Dan** (`8級` → `1級` → `初段` → `四段`) with full Japanese & English localization.

## Highlights

- **Zero-Login Walk-In Experience:** Scan a wall QR code, browse every climb, log local **Zone** & **Top** ascents, track your grade pyramid and session calendar, and share scannable QR / Story Cards — with **zero sign-in required**.
- **Verified Google Cloud Sync (\$0 Firebase Spark Tier):** Sign in with Google when you want cross-device sync, public **First Ascent (`★ FA`)** podiums and chronological leaderboards, beta tips/videos, or publishing new custom boulders.
- **Privacy & Safety First:** Google profile photos are **off by default** (custom OKLCH gradient & 24-icon climber badges), with **Private Logbook** mode and one-tap in-app **Delete Account & Public Data**.
- **Admin Studio:** Verified gym admins manage official tape circuits, wall × grade route balance, batch printable QR placards & tape stickers, broken-hold reports, soft-hiding, and user moderation (`/banned/{uid}`).
- **Basement-Gym Offline PWA:** Pre-caches the app shell and all 11 WebP wall textures so browsing and local logging stay responsive even in B1F gyms with weak reception.

## Deployment

- **Recommended (Full HTTP Security Headers):** Firebase Hosting (`firebase deploy --only hosting` using `firebase.json` in `gym-3d/`).
- **Static Mirror:** GitHub Pages via `scripts/publish_to_github.py` (strict runtime file allowlist).
