# Project State

**Repository:** westkitty/Staged
**Product:** THE STAGE HAS NO BACK
**Status:** Complete working instrument — demonstration, director mode, interactive choreography, recording/replay, procedural sound, adaptive quality, session continuity, and a tier-aware filmic visual finishing pass implemented.
**Last updated:** 2026-12-09

## Current state

The static template has been replaced by a self-contained Three.js theatrical instrument. The theater and all five worlds are generated procedurally. The only vendored runtime dependency is Three.js r160 (`vendor/three.module.js`), so the published site has no build step or CDN dependency.

The Director (`js/brain.js`) is a deterministic state machine. The scene, performer rigs, lighting, weather, and camera consume that state. Recording stores actions and the opening picture; replay restores the picture and re-issues actions. This architecture is what makes playback exact rather than video-like.

## Resume here

- Serve the root with `python3 -m http.server --bind 0.0.0.0 8000`.
- Open `index.html` for the instrument.
- Open `index.html?selftest=1` for live verification.
- Run `npm test` for the 26 headless system tests.
- Run `python3 -m unittest discover -s tests -v` for repository/deployment validation.
- See [QUALITY_UPLIFT.md](QUALITY_UPLIFT.md) and `quality/` for scorecards, runtime evidence, and the successful validation-workflow record.

## Current quality-uplift state

The instrument now has a procedural theatrical soundscape, validated local session resume, an interactive rehearsal/editing timeline, adaptive graphics budgets, help/settings, reduced-motion support, responsive theatre presentation, and runtime/WebGL-context recovery. Lighting presets now drive the physical key colour, and the lighthouse rotates only its beacon assembly. These refinements use the existing production state and rendering paths; they are not mockups or a separate mode.

The visual finishing pass adds a shared filmic composite, five restrained world treatments, atmospheric skies and depth layers, grounded performer contact/secondary motion, and world-specific storytelling details. High and balanced use HDR bloom; performance retains the same photographic grade with LDR, no multisampling, no bloom, and no grain. Unsupported GPUs use the direct renderer. World chapters are optional, responsive, and non-blocking.

The current adversarial quality rescore is **92/100**, with all five categories at least 18/20. The prior systems-pass score of 91 is the visual-pass baseline. These are planning scores, not claims of native-GPU, human art-direction, human-listening, or full assistive-technology certification.

## Known limits

- The scene is intentionally detailed; a hardware-accelerated browser is recommended. Auto quality can reduce pixel density, shadows, HDR/bloom, multisampling, grain, and particle budgets when frame pacing remains poor.
- Free-roam translation uses keyboard and pointer input, so it is designed primarily for desktop browsers. Touch drag-to-look and the rest of the director console remain touch-operable.
- Saved performances are JSON cue files, not video. Replay is exact because it re-performs the show. Session resume uses validated local browser storage.
- Headless tests stub the GPU/canvas boundary; live verification uses the real WebGL scene and is the authoritative visual-path check.
- The procedural audio mix and recovery paths have not been certified on every physical device/driver combination.
