# Open Climb — Interactive 3D Bouldering Wall & Route Setter

Scan a QR code at the gym wall, browse routes sorted by Japanese **Kyū / Dan** (`8級` → `1級` → `初段` → `四段`) across **Custom** and **Gym Tape** tabs, log **Zone** & **Top** sends, claim **First Ascent (`FA`)** credit, and create new boulders in seconds — with **100% optional Google Sign-In** (Firebase Spark free tier) and full offline Guest mode.

## Features

- **QR-Scan-First Mobile UX:** Lands straight into an Apple/Material-inspired 3-detent bottom sheet (`Peek` / `Half` / `Full`) showing the live 3D climbing wall above and the route list right under your thumb. Built-in QR generator creates both a printable **Gym Entrance QR** and per-route scannable QR links (`#r=...`).
- **Two Route Tabs:**
  - **Custom** (default) — Community & personal boulders ranked from `8級` (`8-Kyu`) → `1級` (`1-Kyu`) → `初段` (`Shodan`) → `二段` (`2-Dan`) → `三段` (`3-Dan`) → `四段` (`4-Dan`).
  - **Gym Tape** — Established wall sets denoted by physical colored tape (`Green #6`, `Blue #5`, `Red #3`, etc.).
- **Simplified Route Builder (`Hold · Start ▾ · Top · More ▾`):** Default tap marks holds as Hand & Foot OK (`Hold`), with quick Start variants (`Regular S`, `Left L`, `Right R`, `Match S2`), `Top (G)`, and progressive-disclosure options (`Zone Z`, `Foot Only F`, `Hand Only H`, `Erase`, `Hide Ghost`), plus **Lock Cam** and **Undo**.
- **Optional Google Cloud Integration (\$0 Spark Free Tier):** Works completely as a **Guest** (saved in browser cache with custom nickname, Zones, Tops, setter & FA credits). Add your free Firebase Spark config to `firebase-config.js` (see [FIREBASE_SETUP.md](./FIREBASE_SETUP.md)) to enable optional Google Sign-In, cross-device logbook sync, and mathematically replay-proof Firestore First Ascent tracking (`firestore.rules`).
