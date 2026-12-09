# Verification Evidence

**Date:** 2026-12-09
**Branch:** `arena/db0add8b-staged`
**Product:** THE STAGE HAS NO BACK

## 1. Headless full-performance verification

Command:

```sh
npm test
```

Result at the systems-pass checkpoint: **21 tests passed, 0 failed** (Node 22, built-in `node:test`). The current visual-pass suite has **26 tests**; see section 10.

Coverage includes Director validation, cast entrances/exits, all five physical world graphs, mechanical signature transformation, revolve, wagon, curtains, rising platforms, weather, lighting rigs, physical preset colour, planted lighthouse tower and rotating beacon, camera movement, performer articulation, custom timelines, rehearsal isolation, cue editing, mid-show recording, exact replay, validated session persistence, adaptive renderer budgets, frame monitoring, and procedural audio reactivity.

The `Complete demo performance records and replays exactly` test:

1. Resets the stage and starts the 53-cue *The Unfolding* timeline.
2. Advances the real performance loop through 92 seconds at a fixed step.
3. Captures checkpoint states for curtains, unfold, traps, house dissolve, performers, palace wagon transition, storm coast, dream forest, celestial platforms, curtain call, and exits.
4. Records the complete performance (83.8 seconds of cues).
5. Serializes it through the JSON save format and reloads it.
6. Replays it from a reset and compares the complete final Director state and cast state.

Result: exact equality.

## 2. Live browser verification

Environment: Chromium 158.0.8127.0, 1440×900, real WebGL2 via SwiftShader, served with `python3 -m http.server`.

URL:

```
http://127.0.0.1:8000/index.html?selftest=1
```

Result: **21/21 checks passed**, recorded in `quality/selftest-report.json`:

- 2 articulated performer rigs; direct action and stage-mark movement verified.
- Five physical environments: mountains 298 meshes, palace 206, coast 38, forest 207, celestial 38.
- Curtains opened on the tiny painting.
- Backdrop unfolded into dimensional layers.
- Mountains rose to `y=0` on traps.
- Auditorium shell flew to `y=34` and dissolved.
- Dolly camera travelled to `z=13.9` at the checkpoint and continued into the landscape.
- Palace rolled in on the wagon (`x=70.9` at the checkpoint).
- Storm coast, rain, lightning, forest fireflies, and celestial platform lift verified.
- Four-performer company assembled, curtain fell, house lights returned, company exited.
- 53 cues recorded over 83.8 seconds.
- Replay reproduced the completed performance state exactly, plus the final wagon, mountain, house, and camera positions (compared to 1e-6).

No page errors were reported during the live verification run.

## 3. Runtime quality inspection

Machine-readable results: `quality/runtime-report.json`.

The same Chromium/WebGL session exercised the actual UI and renderer:

- WebGL2 canvas initialized and rendered.
- Real AudioContext reached `running`, its clock advanced, and master gain followed a volume change to 0.35 (measured 0.349999994).
- Every world rendered non-blank frames. Mesh counts were palace 206, mountains 298, coast 38, forest 207, celestial 38; screenshot non-blank ratios were 0.862–0.914.
- All seven lighting presets reached the physical key light. Compared in Three.js linear working space, the largest channel error was 0.00150.
- The lighthouse tower stayed at Y rotation zero while the beacon rotor reached 9.228 radians and the beam remained visible.
- Performance budgets changed real renderer/draw state: shadows off/on, rain 720/1800, fireflies 72/180, stars 440/1100.
- 53 timeline cues were presented as 36 grouped markers; rehearsal, keyboard stepping, delete/undo, and clear/undo all worked.
- Simulated WebGL context loss paused rendering and sound and showed **Graphics interrupted**; restoration resumed sound, cleared the banner, and returned the view.
- A separate boot test forced WebGL context creation to fail. The shell showed **The stage cannot open**, hid the dead dismiss action, and its wired Reload button successfully navigated (`quality/failure-report.json`).
- Sound, reduced motion, theatre mode, touch-visible exit, and Escape restoration worked.
- A local session survived reload and resumed its world, 53-cue score, and playhead.
- DOM inspection found 100 buttons and no unnamed buttons or inputs. The help dialog and live region were labelled.
- At 390px and 820px there was no horizontal document overflow; the console opened correctly and the topbar stayed inside the viewport.

The run reported **no page errors**.

## 4. Adaptive-quality inspection

Machine-readable results: `quality/adaptive-report.json`.

A sustained 50 ms render workload was applied in Chromium with desktop hardware hints. The production `FrameMonitor` and quality loop stepped:

```text
high → medium → low
```

The result records the transition states and final low-tier renderer. Unit tests independently verify shadow flags and particle draw ranges. The monitor now considers both slow-frame ratio and mean frame time so throttled/software renderers cannot hide sustained low frame rates behind a bimodal timestamp pattern.

## 5. Repository validation

Command:

```sh
python3 -m unittest discover -s tests -v
```

Result: **9 tests passed, 1 optional YAML-parser check skipped** (Ruby/Psych unavailable). Required files, theatrical modules, HTML landmarks, local assets, Pages staging of `js/` and `vendor/`, Pages permissions, and the default-branch gate are valid.

## 6. Static deployment-artifact smoke test

The Pages staging commands were reproduced into ignored `dist-pages/` and served on port 8001. Result, recorded in `quality/deployment-report.json`:

- Page title and WebGL canvas loaded.
- Director mode entered and the coast world rendered.
- AudioContext ran.
- No page errors.
- No HTTP response was 400 or greater.

This verifies the local staged artifact, not a live GitHub Pages deployment.

## 7. GitHub Actions status

Commit `71fb2bc9d316ce01f3f77544d5b8aad341031352` was pushed to `arena/db0add8b-staged`. Machine-readable run metadata is in `quality/ci-report.json`.

- **Validate template:** [run 48425880800](https://github.com/westkitty/Staged/actions/runs/48425880800) completed with `success`; both repository validation and all 26 system tests succeeded.
- **Deploy GitHub Pages:** [run 48425880788](https://github.com/westkitty/Staged/actions/runs/48425880788) completed as `skipped`. This is expected on a non-default branch because the workflow's default-branch gate prevents publishing feature branches. The locally rebuilt and served Pages artifact passed independently; no live deployment is claimed.

## 8. Additional interaction smoke tests

Real pointer/keyboard smoke tests exercised:

- Start-screen actions and director mode.
- World selection, performer entrance/actions/movement, camera switching, weather and machinery sliders.
- Recording, playback, cue editing, cue-list delete/undo, and console toggling.
- Help/settings, volume, graphics quality, reduced motion, theatre mode, sound mute, and session resume.
- Touch drag-to-look for the free camera and touch exit from theatre mode.

No unresolved page errors remained.

## 9. Honest limits

- Visual evidence is Chromium/SwiftShader state and pixel inspection, not a native-GPU or human aesthetic certification.
- The audio graph and context are real; subjective mix quality and device latency were not human-evaluated.
- WebGL recovery is verified with the browser's context-loss/restoration events, not every physical driver failure.
- Free-roam translation remains keyboard-led; touch look works, and the rest of the director surface remains touch-operable.
- See [QUALITY_UPLIFT.md](QUALITY_UPLIFT.md) for scorecards, adversarial haircuts, and the stop rationale.

## 10. Visual finishing validation

The second evidence pass isolates presentation from the protected machinery. Commit `3fb7484` is served independently as the baseline. In both baseline and current builds, each world is settled with 240 fixed 1/30-second updates at 1280×720 and captured with the high budget. `quality/visual-report.json` records the resulting states and numerical image measurements.

### Settled world comparison

| World | Baseline meshes | Current meshes | Baseline contrast | Current contrast | Baseline saturation | Current saturation |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mountains | 298 | 300 | 0.2933 | 0.3248 | 0.1590 | 0.0826 |
| Palace | 206 | 270 | 0.2520 | 0.2434 | 0.1478 | 0.1746 |
| Coast | 38 | 70 | 0.1088 | 0.1288 | 0.0824 | 0.0746 |
| Forest | 207 | 234 | 0.0975 | 0.1124 | 0.0810 | 0.0953 |
| Celestial | 38 | 84 | 0.1630 | 0.1591 | 0.1019 | 0.1176 |

All five current captures are non-blank, reach their exact wagon slots, and report the cinematic composite. The mountain treatment is intentionally brighter and lower-chroma; palace, forest, and celestial gain chroma, while the coast remains restrained. These are measurements of the rendered result, not an aesthetic certification.

### Tier parity and cost

At the same settled celestial state:

- Performance: LDR, no multisampling, no bloom, no grain, `graded-performance-composite`.
- Balanced: HDR, no multisampling, bloom 0.296, static grain 0.0035, `cinematic-composite`.
- High: HDR, 4× multisampling, bloom 0.38, static grain 0.006, `cinematic-composite`.
- Mean luma is 0.1559 / 0.1600 / 0.1605 and saturation is 0.1118 / 0.1169 / 0.1176. The small residual differences come from particle budgets, multisampling, and bloom—not a different world grade.
- Scene diagnostics remain attached to the scene pass: 279 calls and 44,622 triangles in all three tiers. The debug badge no longer reports only the final two-triangle composite.

`quality/render-cost.json` records alternating 31-render software passes at 640×360. Median-of-medians is 3.3 ms for performance, 5.8 ms for balanced, and 5.8 ms for high; high-tier tail latency is substantially worse under SwiftShader. These are relative software-render measurements, not a hardware FPS claim. `quality/adaptive-report.json` confirms the production monitor still steps high → medium → low under a forced sustained 50 ms workload.

### Interaction and accessibility checks

- The initial chapter appears after starting director mode, and a subsequent world change updates its Roman numeral, title, body accent, and inscription.
- At 390×844 with touch emulation, the chapter card is 362×97 px at x=14; document scroll width remains exactly 390 px and the topbar stays inside the viewport.
- Reduced motion removes chapter transitions and grain and scales visual lightning to 22% without changing Director weather state.
- The lighthouse red bands and watch windows now sit on the tapered tower surface; the tower itself remains planted while only the beacon rotor turns.
- Browser runs report no page errors in the visual, tier, card, self-test, or adaptive passes.

## 11. Current verification commands

```sh
npm test
# 26/26 system tests

python3 -m unittest discover -s tests -v
# 9 tests, 1 optional YAML-parser skip
```

The live self-test remains **21/21**. The production Pages artifact is rebuilt from `index.html`, `styles.css`, `app.js`, `.nojekyll`, `js/`, and `vendor/`, then served independently for a smoke test.
