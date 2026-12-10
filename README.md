# THE STAGE HAS NO BACK

**An interactive 3D theatrical creation instrument.**

A tiny painted landscape hangs behind the curtain of a historical theater. When the performance begins, the backdrop unfolds into dimensional layers, mountains rise through the stage on traps, the auditorium walls fly into darkness, clouds travel through the revealed valley, and the camera walks straight into a world that was apparently painted a moment before.

There are no puzzles, no loading screens, and no correct sequence. There is a company, a stage machine, five interconnected environments, and a director's desk. The same performance can be choreographed in advance or played live as an instrument.

## Open the theater

Serve the repository root with any static server (for example, Python 3):

```sh
python3 -m http.server --bind 0.0.0.0 8000
```

Open <http://127.0.0.1:8000/> and choose:

- **Begin the performance** — *The Unfolding*, the built-in 84-second demonstration.
- **Enter as director** — an open stage, a live company, and every control available.
- **Resume last performance** — appears when this browser holds a validated autosave.

Three.js is vendored in `vendor/three.module.js`; there is no build step and no runtime network dependency.

## The five environments

All five worlds are physical scenery on one long rolling stage wagon behind the proscenium. Calling a world rolls it into the playing position while the previous world remains visible on the same machine.

| World | Theatrical machinery and atmosphere |
| --- | --- |
| **The Opulent Palace** | Coffered hall, gilded columns, chandeliers, carpet, windows, processional banners, candle stands, and two architectural towers that rise on stage lifts |
| **The Mountain Landscape** | Procedural alpine valley, hero peaks, atmospheric ridgelines, snow caps, pines, a lake, high cloud banks, and the unfolding painted backdrop |
| **The Storm Coastline** | Animated sea, stratified cliff island, sea stacks with foam, stone arches, a banded lighthouse with watch windows, rain, fog, and lightning |
| **The Dream Forest** | Giant trees, hanging vines, standing stones, breathing mushrooms, low mist, light wells, fireflies, and a moonlit clearing |
| **The Celestial Stage** | An enormous abstract void with concentric rings, broken outer arcs, drifting fragments, rising platforms, obelisks, orbiting moons, an atmospheric ringed planet, aurora, and stars |

The revolve, curtain travelers, traps, rising platforms, and world-scale control are independent. Any world can be combined with any lighting state, weather, company, camera move, or scale.

## Playing the instrument

The right-hand **prompt desk** is always live:

- **Worlds** — call any environment onto the wagon.
- **Stage machinery** — curtains, mountain traps, the three-layer unfolding backdrop, dissolving auditorium, rising architecture, world scale, and the revolve.
- **Programmable light** — seven presets, a colour picker, intensity, and four independent lighting rigs (key, back, foot, house).
- **Company** — call six named performers, direct one or all, give seven actions, send them to stage marks, or click any point on the stage to walk there.
- **Atmosphere** — rain, fog, clouds, lightning, fireflies, aurora, and stars.
- **Camera direction** — audience, proscenium, stage left/right, crane, close-up, the signature dolly into the landscape, orbit, and free roam.

In **free roam**, drag to look, use **W A S D** to move, **Q / E** to descend/ascend, and hold **Shift** to move faster. Click the stage to send the selected artist (or the whole company) to that mark.

Keyboard shortcuts: **1–5** call worlds, **Space** starts/pauses the cue timeline, **H** hides the console, **F** enters theatre mode, **M** toggles sound, and **?** opens help and settings. The help dialog also controls volume, graphics quality, reduced camera motion, and the saved session.

### A living soundscape and adaptive stage

Sound is synthesized in the browser after the first interaction: wind, rain, a world-specific drone, curtain movement, entrance chimes, world gongs, and thunder. It uses no downloaded samples and follows the same Director actions as the scenery, so live and recorded performances remain audible. Mute is always one key away.

All five worlds share one restrained photographic treatment: a linear HDR scene target, soft bloom, filmic tone mapping, per-world exposure and split-tone, vignette, and static grain. Performance keeps the same colour grade while dropping HDR, multisampling, bloom, and grain; unsupported GPUs fall back to the direct renderer. Graphics quality can be **Auto**, High, Balanced, or Performance. Auto starts conservatively from device hints and steps down when sustained frame pacing is poor. Every tier lowers real renderer costs: pixel density, shadows, and rain/star/firefly draw ranges. Theatre mode hides the instrument chrome; press **F** or **Escape**, or use the touch-visible exit button, to return.

Each world also carries a brief chapter card and small pieces of environmental storytelling—processional banners, a working lighthouse gallery, sea foam, canopy vines, and celestial fragments. Performer contact shadows and secondary cloak motion keep the company grounded as the machinery moves.

The instrument autosaves a validated local session after a performance starts. Reloading offers **Resume last performance**. Corrupt or incompatible saves are discarded without blocking the stage. A lost WebGL context pauses the picture and sound and presents a recovery banner instead of leaving a dead canvas; the performance clock continues and the view returns if the context is restored.

## Choreography and recording

The bottom dock holds a cue timeline:

- **The Unfolding** plays the complete demonstration.
- Click the timeline to rehearse any point, click a grouped marker to inspect that beat, or use the arrow keys, **Home**, and **End** on the timeline slider.
- **Capture state** writes the current stage picture into the score. The cue list can rehearse or delete individual cues, and destructive edits offer **Undo**.
- **Clear cues** starts a blank score (also undoable).
- Use the cue form to place worlds, machinery moves, lighting, weather, cameras, entrances, actions, and exits at exact times.
- **Record** captures every live action, including actions taken while a timeline is playing. **Stop rec** prepares an exact replay.
- **Save** downloads the performance as JSON; **Load** restores one. Replay supports ½×, 1×, 2×, and 4× speed.

Recording captures the opening picture as well as the cues, so a recording may begin in the middle of a show. Replay resets to that opening picture and re-issues the same action stream. The Director is a deterministic state machine; the 3D scene is a function of that state. That is why playback reproduces the performance rather than a video approximation of it.

## Verification

The instrument has two verification routes.

### Headless system suite

```sh
npm test
```

This runs the real Director, timeline, recording, playback, full scene graph, mechanical transitions, performer rigs, weather, lighting, camera, persistence, quality, and procedural audio code under Node with a GPU/canvas stub. It executes the **entire 92-second demonstration**, records all 53 cues, serializes and reloads the performance, replays it, and compares the complete final Director and cast state. The suite currently has **26 tests**, including regression coverage for lighting colour, beacon mechanics, session validation, interactive rehearsal, adaptive budgets, audio reactivity, world-specific art direction, cinematic fallback, atmospheric detail, contact/secondary motion, and reduced-motion lightning.

### Live in-browser verification

Open:

```
http://127.0.0.1:8000/index.html?selftest=1
```

The live verification panel runs the complete performance against the real WebGL scene at accelerated speed. It checks performer controls, all five environments, the unfolding backdrop, rising mountains, dissolving auditorium, the dolly into the landscape, the wagon transition to the palace, rain and lightning, fireflies, celestial platforms, the full company, curtain call, exits, and exact recorded-state replay. A successful run ends with `PASS — 21/21 checks`.

## Architecture

- `js/brain.js` — pure deterministic Director state machine and articulated cast logic.
- `js/timeline.js` — cue timeline, recorder, save format, and replay engine.
- `js/demo.js` — *The Unfolding* choreography.
- `js/scene.js` — procedural theater, stage machinery, five worlds, weather, and programmable lighting.
- `js/artdirection.js` — per-world photographic treatments and chapter text.
- `js/post.js` — linear HDR/LDR targets, soft bloom, filmic composite, and tier-aware fallbacks.
- `js/camera.js` — cinematic shot direction and free-roam traversal.
- `js/performers.js` — articulated performer rigs and action animation.
- `js/textures.js` — hand-painted procedural canvas textures (wood, velvet, palace, skies, and the three-layer landscape painting).
- `app.js` — console, timeline editor, recording controls, stage-mark picking, and the eternal performance loop.
- `js/selftest.js` — live browser verification.
- `tests/test_systems.mjs` — headless system suite.
- `tests/stub/` — minimal Three.js-compatible headless boundary.

See [FEATURE_MATRIX.md](FEATURE_MATRIX.md) for capability-by-capability verification status and [EVIDENCE.md](EVIDENCE.md) for recorded validation runs.
