# Quality Uplift and Adversarial Rescore

**Date:** 2026-12-09
**Branch:** `arena/db0add8b-staged`
**Scope:** evidence-driven refinement of the existing theatrical instrument, not a rebuild.

## Visual finishing pass — current result

The second uplift begins from the previous adversarial **91/100** systems-pass result, not from the earlier unadjusted 96. Its purpose is specifically to close the remaining visual gap: display-referred finishing, atmospheric separation, grounded performers, and world-specific environmental storytelling. Mechanics and state architecture are protected rather than rebuilt.

- **First final:** 94/100.
- **Adversarial planning score:** **92/100**.
- **Evidence:** 26 headless system tests, 21/21 live browser checks, settled baseline/current image metrics, tier-parity captures, adaptive-quality descent, and production-artifact smoke tests.
- **Limit:** Chromium/SwiftShader and numerical image analysis are not a substitute for a human art review on native GPUs.

### Second-pass baseline and first-final scorecard

The baseline column is the previous adversarial state at commit `3fb7484`. Scores use the same 0–4 scale and 25 dimensions defined below. Evidence tags are **B1** (independent baseline runtime/visual capture), **T** (26 system tests), **S** (live self-test), **V** (`quality/visual-report.json`), **A** (`quality/adaptive-report.json`), **R** (runtime interaction checks), and **C** (production-code inspection).

| Category / dimension | Baseline | First final | Δ | Evidence | Confidence |
| --- | ---: | ---: | ---: | --- | --- |
| **UI — hierarchy and layout** | 4 | 4 | 0 | R: stable existing layout; world chapters are optional and non-blocking | High |
| **UI — visual cohesion** | 4 | 4 | 0 | C/V: one shared photographic instrument, world accents stay within a restrained family | Medium |
| **UI — responsive adaptation** | 4 | 4 | 0 | R: 390px world card and topbar stay inside the viewport; no document overflow | High |
| **UI — control feedback and state** | 4 | 4 | 0 | R: chapter numeral/title/accent follow the world; diagnostics now retain scene counts | High |
| **UI — accessibility and legibility** | 2 | 2 | 0 | R: decorative chapters are `aria-hidden`; reduced-motion CSS retained; no full screen-reader audit | Medium |
| **WOW — signature transformation** | 4 | 4 | 0 | T/S: protected 53-cue transformation remains exact | High |
| **WOW — environment composition** | 3 | 4 | +1 | B1/V: layered ridges, sea geology/foam, canopy depth, ceremonial dressing and celestial volume | Medium |
| **WOW — lighting and atmosphere** | 4 | 4 | 0 | T/V: physical presets plus per-world sky, horizon, haze, cloud and shadow/highlight grade | Medium |
| **WOW — scale and camera presentation** | 4 | 4 | 0 | T/S/V: scale, dolly and all shots retained; celestial arcs extend beyond the playing area | High |
| **WOW — animation and secondary motion** | 3 | 4 | +1 | T/S: cloak, banners, flames, foam, mist, vines, arcs and shards are driven by the existing clock | Medium |
| **Backend — Director/state integrity** | 4 | 4 | 0 | T: invalid actions remain non-corrupting; presentation never writes Director state | High |
| **Backend — recording/replay exactness** | 4 | 4 | 0 | T/S: complete state and machinery replay equality retained | High |
| **Backend — timeline/editing engine** | 4 | 4 | 0 | T/R: no timeline regression | High |
| **Backend — persistence and recovery** | 3 | 3 | 0 | T/R: validated sessions retained; no new browser/device recovery evidence | High |
| **Backend — adaptive performance** | 4 | 4 | 0 | T/A: high → medium → low still occurs under forced sustained load; all tiers now preserve the grade | High |
| **Assets — procedural geometry richness** | 4 | 4 | 0 | T/V: world mesh counts now mountains 300, palace 270, coast 70, forest 234, celestial 84 | High |
| **Assets — materials and textures** | 3 | 4 | +1 | V/C: world skies, split-tone, soft contact, wax, cloth, foam, mist, atmospheric shells and film grain | Medium |
| **Assets — mechanical/rigged assets** | 4 | 4 | 0 | T/R: lighthouse tower remains planted; red bands/watch windows now sit on the tapered wall | High |
| **Assets — soundscape** | 3 | 3 | 0 | T/R: event-driven sound retained; no human listening evaluation | Medium |
| **Assets — dependency/efficiency integrity** | 4 | 4 | 0 | C/T/A: no new runtime dependency; low tier drops HDR, multisampling, bloom and grain | High |
| **UX — onboarding and discoverability** | 4 | 4 | 0 | R: start paths and help retained | High |
| **UX — live-direction flow** | 4 | 4 | 0 | R/T: world changes reveal a brief chapter without blocking any control | High |
| **UX — error prevention and recovery** | 4 | 4 | 0 | T/R: direct GPU fallback, malformed state handling and context paths retained | High |
| **UX — help, settings and shortcuts** | 3 | 3 | 0 | R: existing settings retained; no new assistive-technology certification | Medium |
| **UX — continuity and device use** | 3 | 3 | 0 | R: phone chapter card fits; touch free-roam translation remains keyboard-led | Medium |
| **TOTAL (100)** | **91** | **94** | **+3** |  |  |

Category totals: **UI 18 → 18**, **WOW 18 → 20**, **Backend 19 → 19**, **Assets 18 → 19**, **UX 18 → 18**.

### Visual-pass opportunity map

| Rank | Opportunity | Decision and production path |
| ---: | --- | --- |
| 1 | Display-referred, world-specific photographic finishing | Implemented in `js/post.js` and `js/artdirection.js`: linear scene target, soft bright-pass, separable bloom, ACES composite, split-tone, vignette and static grain |
| 2 | Atmospheric separation and stronger depth | Implemented per-world sky/horizon/haze, distant ridges, high cloud banks, storm ceiling, forest mist and celestial outer arcs |
| 3 | Grounded performers and readable secondary motion | Implemented soft contact shadows and a two-sided half-cloak driven by the existing action state |
| 4 | Restrained environmental storytelling | Implemented palace banners/candles, lighthouse masonry/watch windows, coast strata/foam, forest vines/light wells, celestial fragments and brief world chapters |
| 5 | Consistent quality tiers and honest diagnostics | Performance keeps the same grade with LDR/no bloom; unsupported GPUs use the direct path; debug counts now come from the scene pass |
| 6 | Rebuild all worlds or add external art/post dependencies | Rejected: high regression and licensing/runtime cost; existing mechanical identity and vendored runtime remain preferable |

### Visual-pass adversarial rescore

| Category | First final | Adversarial | Reason for haircut |
| --- | ---: | ---: | --- |
| UI | 18 | 18 | No full screen-reader/contrast audit; accessibility remains 2 |
| WOW | 20 | 19 | Environment artistry remains 3 without independent human/native-GPU review |
| Backend | 19 | 19 | Persistence and recovery retain their existing device/browser limits |
| Assets | 19 | 18 | Material artistry and the procedural sound mix remain 3 without human review |
| UX | 18 | 18 | Help, touch continuity and assistive-technology coverage remain bounded |
| **TOTAL** | **94** | **92** | **Above 85; all five categories remain at least 18/20** |

The **92/100 adversarial result** is the current defensible planning score. The next increases should come from independent art direction, physical-device GPU/audio review, and broader accessibility testing—not more decorative effects.

## Systems uplift method and historical scorecard

The following records the first systems pass, which established the 91/100 baseline used above. It is historical evidence, not the current score.

Twenty-five dimensions are scored with integers from **0–4**:

| Score | Meaning |
| --- | --- |
| 0 | Absent or fundamentally broken |
| 1 | Present only in part, or a material failure blocks normal use |
| 2 | Functional but weak, incomplete, or visibly unpolished |
| 3 | Strong production behavior with bounded, named limitations |
| 4 | Excellent, integrated, and verified with no material known defect |

Evidence tags:

- **B0** — pre-uplift inspection and the original 12/12 headless and 21/21 live runs.
- **T** — automated tests at the systems-pass checkpoint (`npm test`, 21/21).
- **S** — live Chromium/WebGL `?selftest=1` run (21/21), recorded in `quality/selftest-report.json`.
- **R** — current runtime inspection in `quality/runtime-report.json` and failure-path checks in `quality/failure-report.json`.
- **A** — sustained-load adaptive-quality inspection in `quality/adaptive-report.json`.
- **C** — production-code and diff inspection.

Confidence is **high** when the behavior was directly exercised, **medium** when judgment also depends on software-rendered visual/audio inspection, and **low** when a claim is extrapolated. Positive deltas below cite the evidence that supports them. The baseline is a retrospective reconstruction from B0; it is deliberately marked where visual judgment was not re-run.

## Baseline and final scorecard

| Category / dimension | Baseline | Final | Δ | Evidence | Confidence |
| --- | ---: | ---: | ---: | --- | --- |
| **UI — hierarchy and layout** | 3 | 4 | +1 | R: no horizontal overflow at 390/820/1440; stable dock, topbar, dialog | High |
| **UI — visual cohesion** | 3 | 4 | +1 | C/R: shared tokens, panels, settings, banners, toasts and theatre presentation | Medium |
| **UI — responsive adaptation** | 2 | 4 | +2 | R: mobile rails, console visibility, 44px timeline target, touch exit | High |
| **UI — control feedback and state** | 3 | 4 | +1 | R: active cues, `aria-pressed`/`expanded`, undo toasts, record/replay state | High |
| **UI — accessibility and legibility** | 2 | 3 | +1 | R: 0 unnamed buttons/inputs, live region, dialog name, reduced motion, keyboard path | High |
| **WOW — signature transformation** | 4 | 4 | 0 | T/S: protected miniature-to-world sequence | High |
| **WOW — environment composition** | 3 | 3 | 0 | R/S: all five worlds rendered and non-blank; no unsupported art rebuild | Medium |
| **WOW — lighting and atmosphere** | 2 | 4 | +2 | T/R: all seven presets reach the physical key light within 0.0015 linear channel error | High |
| **WOW — scale and camera presentation** | 4 | 4 | 0 | T/S: nine shots, signature dolly, free traversal and reduced-motion preference | High |
| **WOW — animation and secondary motion** | 3 | 4 | +1 | T/R: planted lighthouse tower, rotating beacon, sea, clouds, fireflies and motes | Medium |
| **Backend — Director/state integrity** | 4 | 4 | 0 | T: invalid actions remain non-corrupting | High |
| **Backend — recording/replay exactness** | 4 | 4 | 0 | T/S: complete 53-cue performance and exact replay retained | High |
| **Backend — timeline/editing engine** | 2 | 4 | +2 | T/R: rehearsal seek, grouped markers, retime, delete/undo and clear/undo | High |
| **Backend — persistence and recovery** | 1 | 4 | +3 | T/R: validated versioned storage, resume, corrupt-data discard and context recovery | High |
| **Backend — adaptive performance** | 2 | 4 | +2 | T/R/A: renderer/particle budgets and real high → balanced → performance descent | High |
| **Assets — procedural geometry richness** | 4 | 4 | 0 | T/R: 38–298 meshes per world, all physically mounted | High |
| **Assets — materials and textures** | 3 | 3 | 0 | R/S: non-blank rendered worlds; existing procedural material set retained | Medium |
| **Assets — mechanical/rigged assets** | 3 | 4 | +1 | T/R: lighthouse rotor fixed independently of its tower; articulated rigs retained | High |
| **Assets — soundscape** | 0 | 4 | +4 | T/R: running AudioContext, advancing clock, three drones, weather gains and volume response | Medium |
| **Assets — dependency/efficiency integrity** | 4 | 4 | 0 | C/T: vendored Three.js, no external runtime assets, transient audio node cleanup | High |
| **UX — onboarding and discoverability** | 3 | 4 | +1 | R: demo, director mode, resume, contextual hints and discoverable help | High |
| **UX — live-direction flow** | 3 | 4 | +1 | R: direct controls remain live while timeline rehearsal and recording are available | High |
| **UX — error prevention and recovery** | 1 | 4 | +3 | T/R: malformed storage/actions handled; visible graphics and runtime recovery | High |
| **UX — help, settings and shortcuts** | 1 | 4 | +3 | R: sound, quality, motion, session, keyboard and theatre controls | High |
| **UX — continuity and device use** | 1 | 3 | +2 | R: resume works; touch layout/look/exit work; free-roam movement remains keyboard-led | Medium |
| **TOTAL (100)** | **65** | **96** | **+31** |  |  |

Category totals: **UI 13 → 19**, **WOW 16 → 19**, **Backend 13 → 20**, **Assets 14 → 19**, **UX 9 → 19**.

## Opportunity map

Interventions were selected by expected quality gain per unit of regression risk, not by feature count.

| Rank | Opportunity | Expected gain | Cost / risk | Decision and production path |
| ---: | --- | --- | --- | --- |
| 1 | Session continuity plus honest runtime failure recovery | Very high | Low | Implemented in `storage.js`, the app loop and context handlers |
| 2 | Direct, forgiving timeline manipulation | Very high | Medium | Implemented in `timeline.js`, grouped markers, cue list and undo |
| 3 | Diegetic procedural soundscape | High | Medium | Implemented in `audio.js`; Director events and weather drive the real graph |
| 4 | Help, settings and accessible keyboard operation | High | Low | Implemented in the help dialog, shortcuts, live region and reduced motion |
| 5 | Lighting-preset and lighthouse correctness | High | Low | Fixed the Director colour contract and the beacon-only rotor |
| 6 | Adaptive graphics budgets | High | Medium | Implemented in `quality.js`, `FrameMonitor` and `StageScene.setQuality` |
| 7 | Responsive, touch-exitable presentation | Medium | Low | Implemented mobile rails, cue targets, console visibility and theatre exit |
| 8 | Rebuild environments for “AAA” geometry | Uncertain | High | Rejected: existing art is strong; a rebuild would endanger identity and capabilities |
| 9 | External sample packs or heavy post-processing | Uncertain | High | Rejected: licensing/runtime cost and no evidence of a better result |
| 10 | Native/mobile-device delivery | Out of scope | High | Not introduced |

## Intervention ledger

| Intervention | Production files | Verification and outcome |
| --- | --- | --- |
| Versioned, validated local sessions and preferences | `js/storage.js`, `app.js` | T: malformed envelopes/versions/actions rejected; R: save → reload → resume restored world, score and playhead |
| Graphics-context and runtime fault recovery | `js/scene.js`, `app.js`, `index.html`, `styles.css` | R: context loss pauses picture/sound and shows a banner; restoration resumes; forced WebGL boot failure exposes a working reload path |
| Procedural theatrical soundscape | `js/audio.js`, `app.js` | T: fake AudioContext graph reacts to Director events; R: real context runs, advances and follows volume |
| Interactive score with rehearsal and undo | `js/timeline.js`, `app.js`, `styles.css` | T: seek/reconstruction does not contaminate recording; R: 53 cues shown as 36 grouped markers, delete/undo and clear/undo work |
| Adaptive renderer/particle quality | `js/quality.js`, `js/scene.js`, `app.js` | T: real draw ranges/shadow state; A: high → medium → low under sustained load |
| Physical preset-colour correction | `js/brain.js`, `js/scene.js` | T/R: preset changes key colour, explicit colour override remains authoritative |
| Beacon-only lighthouse animation | `js/scene.js` | T/R: tower Y rotation stays zero while rotor advances |
| Help, settings, reduced motion and sound controls | `index.html`, `styles.css`, `app.js` | R: dialog, sliders, mute, quality, motion preference, shortcuts and persistence |
| Theatre mode and touch presentation | `index.html`, `styles.css`, `app.js` | R: chrome hides, touch exit appears, Escape/F restores; 390px layout has no overflow |
| Touch free-look and focus-safe keyboard handling | `app.js` | R: pointer delta rotates the free camera; shortcuts keep native button activation |
| Deployment/validation integrity | `.github/workflows/pages.yml`, `.github/workflows/validate.yml`, `tests/test_template.py` | Repository tests confirm `js/` and `vendor/` are staged; system tests run in CI |

## Adversarial rescore

The first final score is intentionally re-scored with harsher assumptions: software rendering is not treated as proof of hardware visual quality, procedural audio is not treated as a human listening test, and a simulated lost context is not treated as a cross-browser recovery guarantee.

| Category | First final | Adversarial | Reason for haircut |
| --- | ---: | ---: | --- |
| UI | 19 | 18 | No full screen-reader or contrast audit; accessibility held at 2/4 |
| WOW | 19 | 18 | Environment artistry remains 3 and animation remains 3 without hardware/human visual review |
| Backend | 20 | 19 | Persistence held at 3 pending broader browser/quota/recovery testing |
| Assets | 19 | 18 | Procedural audio held at 3 without device/latency/listening evaluation |
| UX | 19 | 18 | Help and mobile continuity retain bounded keyboard/touch limitations |
| **TOTAL** | **96** | **91** | **Still above 85; every category remains above 15/20** |

The **91/100 adversarial result** was the baseline for the visual finishing pass recorded above.

## Protected-capability traceability

| Protected requirement | Evidence after uplift |
| --- | --- |
| Continuous live instrument; no conventional loading screens | S plus runtime world changes; no loader introduced |
| Five physically interconnected environments | T/S/R: one wagon, all five world graphs, visible rails and transitions |
| Visible theatrical transformations | T/S: traps, unfold, dissolve, revolve, curtains, lifts and scale retained |
| Choreographed demonstration and spontaneous director mode | T/S/R: both entry paths and the complete performance retained |
| Optional, non-mandatory choreography | C/T: no puzzle, required sequence, scoring or win/lose gate |
| Performer direction and traversable space | T/S/R: cast actions, marks, free camera and touch free-look |
| Lighting, weather, scale and cinematic cameras | T/S/R: all controls exercised |
| Recording, JSON save/load and exact playback | T/S: full performance state equality retained |
| Desktop/mobile playability and performance | R/A: responsive checks, touch controls and adaptive budgets |
| No unlicensed or network-dependent assets | C: procedural assets and vendored Three.js only |

## Systems-pass remaining limits

- Visual evidence is Chromium 158 with SwiftShader and pixel/state inspection, not a claim of native-GPU or human aesthetic certification.
- Audio is verified through a real running AudioContext and automated graph checks; device latency and subjective mix quality still need human listening.
- Simulated `webglcontextlost`/`restored` events and a forced WebGL boot failure verify the implemented paths, not every browser/driver recovery policy.
- Free-roam translation remains keyboard-led on desktop; touch drag-look and the rest of the director surface work at phone width.
- The pushed commit passed the GitHub validation workflow (`quality/ci-report.json`). The Pages workflow correctly skipped this non-default branch, so no live deployment is claimed.

Stopping here is defensible: the remaining opportunities are evidence-gathering on physical hardware or materially riskier art/rebuild work, while the requested production behaviors are integrated and protected capabilities remain green.
