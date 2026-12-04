# Open Climb 3D — Interactive Home Gym Route Setter (Beta)

An interactive 3D & 2D climbing wall map and boulder route setter reconstructed directly from gym wall captures, with **1,654 segmented holds and 47 volumes** (`1,701` clickable masks) across **10 climbing panels** (`Walls A–F`, `B→C Cheek`, `D-Left`, `D-Right`).

## Beta Tester Quick Guide

- **Move in 3D:** 1-finger drag to orbit, 2-finger pinch to zoom & pan, double-tap any wall to zoom straight in, or tap any wall chip (`B · 30°`, `B→C`, `C · 41.5°`, `D · 54°/20°`, etc.) at the top.
- **Set a Boulder:** Tap **Set Route** in the bottom dock, then tap holds on any wall (in **3D** or unfolded **2D** view) to paint **Start / Hand / Foot / Zone / Top**. Toggle **Lock Cam** when rapidly tapping small footholds on a phone, and use **Undo** (`↩`) anytime.
- **Share Routes with Friends (No Sign-Up Needed):** Tap the **Share** icon to copy a compact `#r=...` link (or use native iOS/Android Share). Opening a shared link automatically highlights the boulder and flies the camera straight to that wall.
- **Add to Phone Home Screen:** Open the live link in Safari (`Share → Add to Home Screen`) or Chrome (`Install App`) for full-screen gym use.

## Calibrated Wall Geometry

| Wall | Overhang Angle | Height |
| :--- | :---: | :---: |
| **Wall A** | `0°` vertical | `3.92 m` |
| **Wall B** | `30.0°` overhang | `3.92 m` |
| **B→C Cheek** | `90°` vertical side wall | `4.05 m` |
| **Wall C** | `41.5°` overhang | `4.05 m` |
| **D-Left / D-Right** | `90°` vertical cheeks | `4.15 m` |
| **Wall D Lower / Upper** | `54.0°` prow / `20.0°` headwall | `2.60 m / 4.15 m` |
| **Wall E** | `22.0°` overhang | `3.85 m` |
| **Wall F** | `0°` vertical | `3.85 m` |

## Credits & Licensing

- **3D Rendering:** Three.js (`MIT`)
- **Offline Hold Segmentation Pipeline:** Generated offline with `yolov8n-freeclimbs-detect-2` (`AGPL-3.0`), `samolego/yolo-holds` (`AGPL-3.0`), and Meta `SAM 2.1 Base` (`Apache-2.0`). No ML weights are bundled at runtime — the web app is 100% static HTML/CSS/JS + WebP textures (`~4.9 MB`).
