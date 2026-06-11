# Domain v2 — video backdrop + professional slashes

**Date:** 2026-06-10
**Status:** Approved by user
**Goal:** Replace the procedural domain backdrop with the user's looping video
(`domain-expansion-vid.mp4`, Malevolent-Shrine scene) bled in behind the person
cutout, and rebuild the dismantle slashes to a professional tapered-blade look.

## 1. Video backdrop

- File moves to `public/domain-expansion-vid.mp4` (Vite serves it in dev and
  copies it into `dist/` for builds). Referenced as `/domain-expansion-vid.mp4`.
- `DomainExpansion` owns a lazily created `HTMLVideoElement`: `muted`,
  `loop`, `playsInline`, `preload: 'auto'`, src set on init. `Texture.from(video)`
  with per-frame `source.update()` while the domain is non-idle (same backstop
  pattern as the camera sprite).
- Playback lifecycle: `video.play()` when the domain leaves idle (arming is fine —
  warms decode before the cast); `video.pause(); video.currentTime = 0` on return
  to idle / reset.
- **Cover-fit:** scale uniformly so the video covers the full frame (crop the
  overflow), centered. Not mirrored (it's a world, not the camera).
- **Bleed-in:** the backdrop group gets its OWN ink-blot mask container — a second
  set of 5 blot sprites driven by the same `core.progress` and the same
  anchors/delays as the screen-layer blots (one shared helper positions both
  sets). Reality is replaced through the ink, not faded. The dark wash sprite is
  removed; the crimson grade on the screen layer still applies over everything.
- **Fallback:** if the video errors (missing file / decode failure), keep the
  current procedural shrine + dark wash path. The choice is made once at first
  successful `loadeddata` (flag), with `onerror` flipping to fallback. The
  procedural shrine texture stays in FxTextures.
- The person cutout (segmentation) renders above the video, unchanged.

## 2. Slashes v2

- New procedural texture `slashTexture()` (512×32): a tapered blade — lens-shaped
  white core that tapers to sharp points at both ends (quadratic edges), with a
  soft 1-2 px falloff. Replaces the generic capsule streak FOR SLASHES ONLY
  (other effects keep `streak`).
- Each slash = three sprites: white-hot core (slash texture, thin), tight crimson
  edge (slash texture, ~2.2× thicker, tint #ff2030, additive), wide soft bloom
  (existing glow/streak texture stretched, tint #b3122a, low alpha).
- **Animation (two phases):**
  - *Rip* (~0.05 s): scale-x eases out from 0.15 → 1 (the cut tears open along
    its length); alpha 1.
  - *Fade* (~0.22 s): core scale-y thins toward 0.3×, edge/bloom alpha decay;
    ease-out.
- Big slashes (8%, full-frame): thicker, plus `shake.kick(2)`.
- Lifetime total ~0.27 s (was 0.14) — reads better. Cap stays 12; pool of sprite
  trios; scheduler unchanged.

## 3. Testing / verification

- No new pure logic worth unit-testing (presenter + texture changes); suite must
  stay green (168). Typecheck + build + headless boot screenshot (textures build,
  non-black). Live look verified by the user.
- Implementation is inline (small change, ~3 files) with a code-review pass at
  the end.
