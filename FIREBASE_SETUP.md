# Optional Google Cloud / Firebase Setup (100% Free Spark Tier)

Open Climb 3D works **100% out of the box without Firebase** — guests can browse, create boulders, log **Zone** & **Top** sends, earn local First Ascent badges, and share routes via QR codes or `#r=...` links stored in browser cache.

When you're ready to enable **optional Google Sign-In**, shared gym routes, and multi-climber First Ascent (`FA`) leaderboards at **\$0/month forever** (no credit card required), follow these 4 quick steps:

## Free Tier Limits (Firebase Spark Plan — Cardless)
- **Google Sign-In (Firebase Auth):** 50,000 Monthly Active Users free.
- **Cloud Firestore (Standard Edition):** 1 GiB storage, 50,000 reads/day, 20,000 writes/day, 20,000 deletes/day.
- Because Open Climb batches route reads once per visit (not noisy live listeners), even **1,000+ gym visits per day** stay well inside the free Spark tier — and Spark never charges overages.

---

## 3-Minute Setup

1. **Create a Free Spark Project**
   - Go to [Firebase Console](https://console.firebase.google.com/) → **Create a project** (leave it on the default **Spark / Free** plan; no billing account needed).

2. **Enable Google Sign-In**
   - In the left menu: **Build → Authentication → Get started**.
   - Click **Sign-in method → Google → Enable**, pick your support email, and click **Save**.
   - Under **Authentication → Settings → Authorized domains**, click **Add domain** and add your GitHub Pages domain (e.g. `<your-username>.github.io` — do *not* include `https://` or `/open-climb-3d`). `localhost` and `127.0.0.1` are authorized for local testing.

3. **Create Cloud Firestore (Standard Edition) & Paste Security Rules**
   - Go to **Build → Firestore Database → Create database** → choose **Standard edition** and the region closest to your gym (e.g. `asia-northeast1` Tokyo).
   - Open the **Rules** tab, paste the contents of `firestore.rules` from this repo, and click **Publish** (or deploy via `npx -y firebase-tools@latest deploy --only firestore:rules`).

4. **Paste Your Web Config**
   - Go to **Project Settings (gear icon) → Your apps → Web (`</>`) → Register app**.
   - Copy the `firebaseConfig` object into `firebase-config.js` (or test it live first inside the app under **Account → Connect Google Cloud**).
   - Commit/re-run `publish_to_github.py` — Google Sign-In & live cloud sync activate immediately!
