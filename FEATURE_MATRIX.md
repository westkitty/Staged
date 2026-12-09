# Feature Matrix

**Product:** THE STAGE HAS NO BACK
**Status:** Working theatrical creation instrument
**Verification:** `npm test` (26 system tests), `?selftest=1` live browser verification (21 checks), and the runtime/visual evidence in `quality/`.

| Requirement | Implementation | Verification |
| --- | --- | --- |
| Historical theater viewed from the audience | Procedural auditorium, raked seating, gilded boxes, chandelier, proscenium arch, velvet curtains, wooden stage | Scene graph test; live browser checks |
| Five physically interconnected environments | Palace, mountains, coastline, forest, and celestial world mounted on one rolling stage wagon with visible rails, sleepers, and wheels | Scene graph test asserts >25 meshes per world; current settled counts 270/300/70/234/84; wagon motion test |
| Rotating stage assemblies | Motor-damped revolve with rim, wedges, and visible rotating deck | Turntable angle test |
| Physically moving scenery | Long stage wagon, rolling worlds, opening curtain travelers, rotating lighthouse, animated sea | Wagon/curtain tests; live palace transition check |
| Rising architectural platforms | Palace towers and nine celestial platforms driven by one platform control; stage trap piston | Platform lift test; live celestial check |
| Opening curtains and mechanical backdrops | Two gathered velvet curtains with tie-backs and a three-layer hinged painting that unfolds into depth | Signature transformation test; live unfold check |
| Animated performers | Six articulated rigs with walking legs, swinging arms, dance, bow, kneel, spin, gesture, idle breathing, hats, costumes, name labels, contact shadows, and secondary cloak motion | Rig/action/movement/exit tests; live company checks |
| Programmable lighting | Key, back, footlight, and house rigs; seven presets with distinct physical key colours; colour and intensity; world defaults | Lighting rig test plus live linear-space colour comparison |
| Weather and atmosphere | Rain, exponential fog, travelling clouds, lightning, fireflies, aurora, stars, and per-world sky/horizon/haze with cloud banks and mist | Weather visibility and fog test; live coast/forest checks; visual report |
| Scale transformations | World-scale control from miniature to monumental; tiny painting becomes a world in the signature sequence | Scale and unfold tests |
| Live cinematic camera direction | Eight directed shots with eased transitions plus free-roam traversal; signature dolly through the proscenium into the landscape | Camera movement test; live dolly check |
| Recording and playback | Deterministic action recorder, opening-picture snapshots, JSON save/load, variable-speed exact replay | Full 92-second performance record/replay state comparison |
| Optional choreography | Interactive rehearsal timeline, grouped markers, cue list, retiming, delete/undo, clear/undo, capture-state and cue form | Custom timeline, rehearsal-isolation, edit and browser interaction tests |
| Live spontaneous operation | Every control is available at all times; timelines are optional and can be interrupted | UI bindings exercise Director directly; no gating logic |
| One choreographed demonstration | *The Unfolding*: 84 seconds, 53 cues, all five worlds, signature transformation, company, curtain call | Full performance test and live self-test |
| No mandatory solutions | No puzzle state, scoring, required sequence, or win/lose branch exists | Architecture review |
| Procedural soundscape | Wind, rain, world drones, curtain whooshes, chimes, gongs and thunder synthesized after user interaction; no samples | Audio graph test and real AudioContext runtime check |
| Session continuity | Versioned, validated local session/preferences, autosave, explicit resume and corrupt-data discard | Persistence tests and save → reload → resume browser check |
| Runtime/graphics recovery | Runtime fault banner, reload/dismiss actions, WebGL context-loss pause and restoration | Browser context-loss/restoration check |
| Adaptive graphics | Conservative automatic quality, manual budgets, pixel ratio, shadows, particles, HDR/multisample/bloom/grain tiers, and direct unsupported-GPU fallback | Budget tests, tier-parity captures, and forced-load high → balanced → performance run |
| Help, settings and accessibility | Dialog, sound/quality/motion controls, live announcements, focus styles, keyboard shortcuts and reduced motion | DOM/name/keyboard checks at desktop and phone widths |
| Theatre presentation | Chrome-free performance view with keyboard and touch exit, cinematic vignette and responsive rails | Browser theatre and responsive checks |
| Filmic world finishing | Linear scene target, soft bloom, ACES composite, per-world exposure/split-tone/saturation/contrast/vignette and static grain | Art-direction tests and settled baseline/current captures in `quality/visual-report.json` |
| Environmental chapters | Brief responsive world cards, world-specific accents, and restrained scenery stories: banners, candles, lighthouse masonry, foam, vines, light wells, arcs, and fragments | World chapter/DOM/mobile checks; visual report |

## Verification commands

```sh
npm test
python3 -m unittest discover -s tests -v
```

Live: `index.html?selftest=1`.

Quality evidence: [QUALITY_UPLIFT.md](QUALITY_UPLIFT.md), [runtime report](quality/runtime-report.json), [visual report](quality/visual-report.json), and [adaptive report](quality/adaptive-report.json).
