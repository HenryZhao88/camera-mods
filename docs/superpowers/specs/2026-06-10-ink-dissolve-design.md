# Ink dissolve v3 — shader-driven domain bleed

**Date:** 2026-06-10
**Status:** Approved by user
**Goal:** Replace the scaling blot-sprite masks with a noise-threshold dissolve
shader so the domain transition reads as pen ink wicking through paper: an
irregular creeping front with tendrils and islands, a dark wet-ink rim on the
advancing edge, reversed on collapse.

## Design

- **`src/fx/inkDissolve.ts`** — `createInkDissolveFilter(noiseTexture)` returns a
  Pixi v8 `Filter` (WebGL `GlProgram`, default filter vertex; construction
  pattern mirrored from installed pixi-filters source) plus a tiny setter API:
  `setProgress(p)`, `setOrigin(x, y)` (normalized frame coords), `setAspect(a)`.
- **Fragment logic:** `m = dist(uv→origin, aspect-corrected) + (noise(uv·scale) − 0.5) · 0.6`;
  threshold `th = mix(-0.35, 1.75, progress)`; alpha
  `1 − smoothstep(th − 0.05, th + 0.05, m)`; wet-ink rim where `m` is just
  inside `th` (band ~0.10 wide) darkens the content toward near-black crimson.
  Output premultiplied. Noise sampled with `repeat` addressing, tiled ~2.5×.
- **Noise texture:** `noiseTexture()` in `proceduralTextures.ts` — 256² fractal
  value noise (4 octaves of nearest-upscaled random grids composited at
  decreasing amplitude, slight final blur). Added to `FxTextures.noise`.
- **DomainExpansion:** both `backdropGroup` and `bleedGroup` get their own
  filter instance (uniforms updated together per frame from `core.progress` and
  `castMid`). Blot-sprite masks, blot containers, and per-set `layoutBlots` are
  removed.
- **Cleanup:** `FxTextures.inkBlots` + `inkBlotTexture` + `src/fx/inkBlot.ts` +
  its test are deleted (nothing else consumes them).
- The dissolve drives both directions: cast (0→1, ink spreads from the sign) and
  collapse (1→0, ink retreats).
- Verification: typecheck, suite (drops to 165 with the 3 inkBlot tests gone),
  build, headless boot screenshot; ink look verified live by the user. Inline
  implementation + review pass at the end.
