// tests/test_systems.mjs — headless verification of the whole instrument.
//
// Run: npm test
// The real Director, timeline, demo, scene graph, stage machinery, world
// geometry, performer rigs and camera director all execute here. Only the
// GPU/canvas boundary is stubbed.

import test from 'node:test';
import assert from 'node:assert/strict';

import { Director, WORLD_LABELS, CAMERA_SHOTS } from '../js/brain.js';
import { Timeline, Recorder, Playback } from '../js/timeline.js';
import { DEMO, DEMO_TITLE, DEMO_DURATION } from '../js/demo.js';
import { StageScene } from '../js/scene.js';
import { WORLD_CHAPTERS, WORLD_LOOKS, postSettingsFor, copyLook, blendLook } from '../js/artdirection.js';

function makeContainer() {
  return {
    clientWidth: 1280,
    clientHeight: 720,
    appendChild(el) { el.parentNode = this; },
    removeChild(el) { if (el.parentNode === this) el.parentNode = null; },
  };
}

function makeInstrument() {
  const director = new Director();
  const stage = new StageScene(makeContainer(), director);
  const timeline = new Timeline(director, DEMO_TITLE);
  timeline.load(DEMO);
  const recorder = new Recorder(director);
  const playback = new Playback(director);
  return { director, stage, timeline, recorder, playback };
}

function step(instrument, dt) {
  const { director, stage, timeline, playback } = instrument;
  if (timeline.playing) timeline.tick(dt);
  if (playback.playing) playback.tick(dt);
  director.tick(dt);
  stage.update(dt);
}

function advance(instrument, target, dt = 0.2) {
  let guard = 0;
  while (instrument.director.clock < target - 1e-6 && guard++ < 20000) step(instrument, dt);
}

function signature(director) {
  return JSON.stringify({ state: director.state, cast: director.cast.list, clock: director.clock });
}

function sceneSignature(stage) {
  const round = (v) => Math.round(v * 1e6) / 1e6;
  return JSON.stringify({
    wagon: round(stage.currentSlotX),
    mountainY: round(stage.mountainRig.position.y),
    shellY: round(stage.shell.position.y),
    camera: stage.camera.position.toArray().map(round),
    target: stage.cameraDirector.target.toArray().map(round),
  });
}

// --- brain ------------------------------------------------------------------
test('Director exposes all five worlds and live mechanisms', () => {
  const director = new Director();
  assert.equal(director.state.world, 'mountains');
  assert.deepEqual(Object.keys(WORLD_LABELS).length, 5);
  assert.equal(director.do('setWorld', { world: 'palace' }).params.world, 'palace');
  assert.equal(director.state.world, 'palace');
  assert.equal(director.state.lighting.preset, 'golden'); // world default lighting
  director.do('curtains', { open: 1 });
  director.do('turntable', { angle: 90 });
  director.do('platform', { height: 0.75 });
  director.do('traps', { up: 1 });
  director.do('unfold', { amount: 1 });
  director.do('wallsFade', { amount: 0.5 });
  director.do('worldScale', { scale: 1.8 });
  director.do('weather', { rain: 0.6, fog: 0.4 });
  director.do('cameraShot', { shot: 'dolly' });
  assert.equal(director.state.curtains, 1);
  assert.equal(director.state.turntable, 90);
  assert.equal(director.state.platform, 0.75);
  assert.equal(director.state.traps, 1);
  assert.equal(director.state.unfold, 1);
  assert.equal(director.state.wallsFade, 0.5);
  assert.equal(director.state.worldScale, 1.8);
  assert.equal(director.state.weather.rain, 0.6);
  assert.equal(director.state.camera.shot, 'dolly');
  assert.ok(CAMERA_SHOTS.includes('orbit'));
});

test('Director rejects invalid actions without corrupting state', () => {
  const director = new Director();
  const before = JSON.stringify(director.state);
  assert.equal(director.do('notAnAction'), null);
  assert.equal(director.do('setWorld', { world: 'atlantis' }), null);
  assert.equal(director.do('lightingPreset', { preset: 'neon' }), null);
  assert.equal(director.do('lightingColor', { color: 'red' }), null);
  assert.equal(director.do('lightingIntensity', { intensity: 'bright' }), null);
  assert.equal(director.do('worldScale', { scale: 'monumental' }), null);
  director.do('rigToggle', { rig: 'toString', on: false });
  assert.equal(director.do('cameraShot', { shot: 'selfie' }), null);
  assert.deepEqual(Object.keys(director.state.lighting.rigs), ['key', 'back', 'foot', 'house']);
  assert.equal(JSON.stringify(director.state), before);
});

test('Cast entrance, movement, actions, and exits', () => {
  const director = new Director();
  const a = director.cast.spawn('Aurelia');
  const b = director.cast.spawn('Bram');
  assert.equal(director.cast.list.length, 2);
  assert.notEqual(a.x, 0);
  director.cast.setAction('all', 'dance');
  assert.ok(director.cast.list.every((p) => p.queuedAction === 'dance'));
  director.cast.moveTo('all', 0, -8);
  for (let i = 0; i < 400; i++) director.tick(1 / 30);
  assert.ok(director.cast.list.every((p) => !p.moving));
  director.cast.setAction('all', 'dance');
  assert.ok(director.cast.list.every((p) => p.action === 'dance'));
  director.cast.exit('all');
  for (let i = 0; i < 500; i++) director.tick(1 / 30);
  assert.equal(director.cast.list.length, 0);
  assert.ok(b.id > a.id);
});

// --- scene ------------------------------------------------------------------
test('All five worlds are substantial physical scene graphs on the wagon', () => {
  const { stage } = makeInstrument();
  const counts = {};
  for (const [name, group] of Object.entries(stage.worldGroups)) {
    let meshes = 0;
    group.traverse((o) => { if (o.isMesh) meshes++; });
    counts[name] = meshes;
    assert.ok(meshes > 25, `${name} has only ${meshes} meshes`);
  }
  assert.equal(stage.worldWagon.children.length >= 5, true);
  assert.ok(stage.curtains.length === 2);
  assert.ok(stage.paintLayers.length === 3);
  assert.ok(counts.palace > 50);
  assert.ok(counts.mountains > 50);
  assert.ok(counts.celestial > 30);
});

test('Signature transformation is mechanical, not a loading screen', () => {
  const instrument = makeInstrument();
  const { director, stage } = instrument;
  director.reset();
  step(instrument, 0.2);
  assert.equal(stage.mountainRig.position.y < -50, true);
  assert.equal(stage.shell.position.y, 0);

  director.do('unfold', { amount: 1 });
  director.do('traps', { up: 1 });
  director.do('wallsFade', { amount: 1 });
  for (let i = 0; i < 30; i++) step(instrument, 1 / 30);
  assert.equal(stage.mountainRig.position.y, 0);
  assert.ok(stage.paintLayers[0].mesh.scale.x > 2.5);
  assert.ok(stage.paintLayers[0].mesh.scale.x < stage.paintLayers[2].mesh.scale.x);
  assert.ok(stage.shell.position.y > 33);
  assert.ok(stage.chandelier.position.y > 40);
});

test('World wagon, turntable, curtains and architectural lifts move', () => {
  const instrument = makeInstrument();
  const { director, stage } = instrument;
  director.do('setWorld', { world: 'celestial' });
  director.do('turntable', { angle: 120 });
  director.do('platform', { height: 1 });
  director.do('curtains', { open: 1 });
  for (let i = 0; i < 240; i++) step(instrument, 1 / 30);
  assert.ok(stage.currentSlotX > 280, `wagon at ${stage.currentSlotX}`);
  assert.ok(Math.abs(stage.revolve.rotation.y - (120 * Math.PI) / 180) < 0.02);
  assert.ok(stage.curtains[0].mesh.position.x < -14);
  const platformY = stage.celestialPlatforms[1].position.y;
  assert.ok(platformY > stage.celestialPlatforms[1].userData.baseY);
  director.do('platform', { height: 0 });
  for (let i = 0; i < 240; i++) step(instrument, 1 / 30);
  assert.ok(stage.celestialPlatforms[1].position.y < platformY);
});

test('Weather, lighting and camera are all programmable', () => {
  const instrument = makeInstrument();
  const { director, stage } = instrument;
  director.do('weather', { rain: 1, lightning: 1, fireflies: 1, clouds: 0.8, fog: 0.5, stars: 1, aurora: 1 });
  director.do('lightingPreset', { preset: 'storm' });
  director.do('lightingColor', { color: '#88aaff' });
  director.do('lightingIntensity', { intensity: 1.4 });
  director.do('rigToggle', { rig: 'foot', on: false });
  director.do('cameraShot', { shot: 'crane' });
  for (let i = 0; i < 150; i++) step(instrument, 1 / 30);
  assert.ok(stage.rain.visible);
  assert.ok(stage.fireflies.visible);
  assert.ok(stage.clouds.some((c) => c.visible));
  assert.ok(stage.scene.fog.density > 0.01);
  assert.equal(stage.footlights[0].intensity < 1, true);
  assert.ok(stage.camera.position.y > 10);
  director.do('cameraShot', { shot: 'free' });
  stage.cameraDirector.freeMove(1, 0, 0, 1);
  step(instrument, 1 / 30);
  assert.ok(Number.isFinite(stage.camera.position.x));
});

test('Performer rigs articulate and follow cast state', () => {
  const instrument = makeInstrument();
  const { director, stage } = instrument;
  director.do('performerSpawn', { name: 'Aurelia' });
  director.do('performerSpawn', { name: 'Elowen' });
  stage.update(0.1);
  assert.equal(stage.performerRigs.size, 2);
  const [first, second] = [...stage.performerRigs.values()];
  assert.ok(first.hips.children.length > 3);
  for (let i = 0; i < 150; i++) step(instrument, 1 / 30);
  director.do('performerAction', { id: director.cast.list[0].id, action: 'dance' });
  director.do('performerSelect', { id: director.cast.list[0].id });
  stage.update(0.1);
  assert.equal(first.ring.visible, true);
  assert.notEqual(first.armL.rotation.z, 0);
  director.do('performerMove', { id: 'all', x: 0, z: -12 });
  for (let i = 0; i < 300; i++) step(instrument, 1 / 30);
  assert.ok(Math.abs(first.group.position.z + 16) < 1);
  director.do('performerExit', { id: 'all' });
  for (let i = 0; i < 500; i++) step(instrument, 1 / 30);
  assert.equal(stage.performerRigs.size, 0);
  assert.ok(second.id !== first.id);
});

// --- complete recorded performance -----------------------------------------
test('Complete demo performance records and replays exactly', () => {
  const instrument = makeInstrument();
  const { director, stage, timeline, recorder, playback } = instrument;
  director.reset();
  timeline.load(DEMO);
  timeline.play(0);
  recorder.start();

  const checkpoints = [];
  const capture = (label) => checkpoints.push({
    label,
    world: director.state.world,
    cast: director.cast.list.length,
    camera: stage.camera.position.toArray().map((v) => Math.round(v * 10) / 10),
  });

  advance(instrument, 2);
  assert.ok(director.state.curtains > 0.9);
  capture('curtains');
  advance(instrument, 10);
  assert.ok(director.state.unfold > 0.9);
  assert.ok(stage.paintLayers[0].mesh.scale.x > 2);
  capture('unfold');
  advance(instrument, 14);
  assert.ok(director.state.traps > 0.9);
  assert.ok(director.state.wallsFade > 0.9);
  capture('living-world');
  advance(instrument, 26);
  assert.equal(director.cast.list.length, 2);
  assert.ok(director.cast.list.every((p) => p.action === 'dance' || p.queuedAction === 'dance'));
  capture('first-company');
  advance(instrument, 38);
  assert.equal(director.state.world, 'palace');
  assert.ok(stage.currentSlotX > 60);
  capture('palace');
  advance(instrument, 50);
  assert.equal(director.state.world, 'coast');
  assert.ok(stage.rain.visible);
  capture('coast');
  advance(instrument, 56);
  assert.equal(director.state.world, 'forest');
  assert.ok(stage.fireflies.visible);
  capture('forest');
  advance(instrument, 70);
  assert.equal(director.state.world, 'celestial');
  assert.equal(director.cast.list.length, 4);
  assert.ok(director.state.platform > 0.9);
  capture('celestial');
  advance(instrument, 81);
  assert.ok(director.state.curtains < 0.1);
  capture('curtain-call');
  advance(instrument, 92);
  assert.equal(director.cast.list.length, 0);
  capture('exeunt');

  const recorded = recorder.stop();
  assert.ok(recorded.length > 50, `recorded ${recorded.length} cues`);
  assert.ok(recorder.duration > 80);
  assert.ok(DEMO_DURATION > 80);
  assert.deepEqual(checkpoints.map((c) => c.world), [
    'mountains', 'mountains', 'mountains', 'mountains', 'palace', 'coast', 'forest', 'celestial', 'celestial', 'celestial',
  ]);
  const finalSignature = signature(director);
  const finalSceneSignature = sceneSignature(stage);

  // Round-trip the performance through the save-file format.
  const json = recorder.toJSON('Headless completed performance');
  const loaded = Recorder.fromJSON(json);
  assert.equal(loaded.events.length, recorded.length);
  playback.load(loaded.events);
  director.reset();
  timeline.stop();
  playback.play();
  advance(instrument, 92);

  assert.equal(signature(director), finalSignature, 'replay must reproduce final stage state');
  assert.equal(sceneSignature(stage), finalSceneSignature, 'replay must reproduce machinery and camera state');
});

test('Playback resets the stage before replaying a shorter performance', () => {
  const instrument = makeInstrument();
  const { director, playback } = instrument;
  director.do('performerSpawn', { name: 'Dorian' });
  director.do('setWorld', { world: 'coast' });
  playback.load([
    { t: 0, action: 'setWorld', params: { world: 'palace' } },
    { t: 0.5, action: 'performerSpawn', params: { name: 'Aurelia' } },
    { t: 1, action: 'curtains', params: { open: 1 } },
  ]);
  playback.play();
  for (let i = 0; i < 40; i++) step(instrument, 0.1);
  assert.equal(director.state.world, 'palace');
  assert.equal(director.state.curtains, 1);
  assert.equal(director.cast.list.length, 1);
  assert.equal(director.cast.list[0].name, 'Aurelia');
});

test('Timeline supports custom choreography and seeking-free playback', () => {
  const instrument = makeInstrument();
  const { director, timeline } = instrument;
  timeline.clear();
  timeline.add(0.2, 'setWorld', { world: 'forest' });
  timeline.add(0.4, 'performerSpawn', { name: 'Felix' });
  timeline.add(0.6, 'performerAction', { id: 'all', action: 'spin' });
  timeline.add(0.8, 'cameraShot', { shot: 'orbit' });
  assert.equal(timeline.duration, 0.8);
  timeline.play();
  for (let i = 0; i < 50; i++) step(instrument, 0.1);
  assert.equal(director.state.world, 'forest');
  assert.equal(director.cast.list.length, 1);
  assert.equal(director.cast.list[0].action, 'spin');
  assert.equal(director.state.camera.shot, 'orbit');
  assert.equal(timeline.playing, false);
});

test('Recording can start mid-show and replay the exact opening picture', () => {
  const instrument = makeInstrument();
  const { director, stage, timeline, recorder, playback } = instrument;
  director.reset();
  director.do('setWorld', { world: 'forest' });
  director.do('curtains', { open: 1 });
  director.do('performerSpawn', { name: 'Dorian' });
  for (let i = 0; i < 120; i++) step(instrument, 1 / 30);
  const opening = {
    world: director.state.world,
    curtains: director.state.curtains,
    names: director.cast.list.map((p) => p.name),
  };
  recorder.start();
  director.do('lightingPreset', { preset: 'moonlight' });
  director.do('performerAction', { id: 'all', action: 'bow' });
  for (let i = 0; i < 30; i++) step(instrument, 1 / 30);
  recorder.stop();

  director.reset();
  playback.load(recorder.events, recorder.initial);
  playback.play();
  assert.equal(director.state.world, opening.world);
  assert.equal(director.state.curtains, opening.curtains);
  assert.deepEqual(director.cast.list.map((p) => p.name), opening.names);
  for (let i = 0; i < 40; i++) step(instrument, 1 / 30);
  assert.equal(director.state.lighting.preset, 'moonlight');
  assert.ok(director.cast.list.every((p) => p.action === 'bow'));
});

// --- quality uplift systems ------------------------------------------------
import {
  clearSession,
  loadPreferences,
  loadSession,
  normalizeSession,
  normalizeState,
  savePreferences,
  saveSession,
} from '../js/storage.js';
import { detectQuality, FrameMonitor, nextLowerQuality, resolveQuality } from '../js/quality.js';
import { Soundscape } from '../js/audio.js';

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
  };
}

test('Lighting presets drive their physical key colour until explicitly overridden', () => {
  const instrument = makeInstrument();
  const { director, stage } = instrument;
  const closeToColor = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    const expected = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
    const actual = [stage.key.color.r, stage.key.color.g, stage.key.color.b];
    actual.forEach((channel, i) => assert.ok(Math.abs(channel - expected[i]) < 0.01, `${hex} channel ${i}`));
  };
  director.do('lightingPreset', { preset: 'storm' });
  stage.update(2);
  assert.equal(director.state.lighting.color, '#a9c2e8');
  closeToColor('#a9c2e8');
  director.do('lightingColor', { color: '#123456' });
  stage.update(2);
  assert.equal(director.state.lighting.color, '#123456');
  closeToColor('#123456');
  director.do('lightingPreset', { preset: 'celestial' });
  stage.update(2);
  assert.equal(director.state.lighting.color, '#cfd8ff');
  closeToColor('#cfd8ff');
  director.do('setWorld', { world: 'forest' });
  stage.update(2);
  assert.equal(director.state.lighting.preset, 'forest');
  assert.equal(director.state.lighting.color, '#b6ffc9');
  closeToColor('#b6ffc9');
});

test('Timeline rehearsal reconstructs a cue point and never contaminates recording', () => {
  const instrument = makeInstrument();
  const { director, timeline, recorder } = instrument;
  timeline.clear();
  timeline.add(0.2, 'setWorld', { world: 'forest' });
  timeline.add(0.4, 'performerSpawn', { name: 'Felix' });
  timeline.add(0.6, 'cameraShot', { shot: 'orbit' });
  timeline.add(0.8, 'weather', { rain: 0.7 });
  recorder.start();
  timeline.seek(0.7);
  assert.equal(director.state.world, 'forest');
  assert.equal(director.cast.list.length, 1);
  assert.equal(director.cast.list[0].name, 'Felix');
  assert.equal(director.state.camera.shot, 'orbit');
  assert.equal(director.state.weather.rain, 0);
  assert.equal(director.clock, 0.7);
  assert.equal(recorder.events.length, 0, 'scrubbing must be invisible to the recorder');
  recorder.stop();

  timeline.playFrom(0.7);
  for (let i = 0; i < 10; i++) step(instrument, 0.05);
  assert.equal(director.state.weather.rain, 0.7);
  assert.equal(director.cast.list.length, 1, 'the cue at the start point must not duplicate');
});

test('Cue score supports removal, retiming, and sorted rehearsal', () => {
  const instrument = makeInstrument();
  const { timeline } = instrument;
  timeline.clear();
  timeline.add(1, 'setWorld', { world: 'coast' });
  timeline.add(3, 'cameraShot', { shot: 'crane' });
  timeline.add(2, 'weather', { rain: 1 });
  const moved = timeline.moveCue(1, 4);
  assert.equal(moved.at, 4);
  assert.deepEqual(timeline.cues.map((c) => c.at), [1, 3, 4]);
  const removed = timeline.removeCue(1);
  assert.equal(removed.action, 'cameraShot');
  assert.deepEqual(timeline.cues.map((c) => c.at), [1, 4]);
  assert.equal(timeline.removeCue(99), null);
});

test('Session persistence is validated, versioned, and survives malformed storage', () => {
  const storage = fakeStorage();
  assert.equal(loadSession(storage), null);
  assert.equal(savePreferences({ muted: true, volume: 0.4, quality: 'low', reducedMotion: true }, storage), true);
  assert.deepEqual(loadPreferences(storage), {
    muted: true, volume: 0.4, quality: 'low', reducedMotion: true,
  });
  assert.equal(savePreferences({ volume: 99, quality: 'ultra' }, storage), true);
  const normalizedPrefs = loadPreferences(storage);
  assert.equal(normalizedPrefs.volume, 1);
  assert.equal(normalizedPrefs.quality, 'auto');
  assert.equal(normalizedPrefs.reducedMotion, null);

  const session = {
    version: 1,
    state: { world: 'forest', curtains: 2, worldScale: 99, lighting: { preset: 'nope' }, weather: { rain: -3, fog: 0.5 } },
    cast: [{ id: 2, name: 'Aurelia', action: 'nonsense', x: 3, z: -4 }],
    clock: 12,
    timeline: {
      name: 'Test score',
      time: 4,
      cues: [
        { at: 1, action: 'setWorld', params: { world: 'forest' } },
        { at: 2, action: 'unknownAction', params: {} },
        { at: 'bad', action: 'weather', params: { rain: 1 } },
      ],
    },
    recording: {
      events: [
        { t: 0.5, action: 'performerSpawn', params: { name: 'Bram' } },
        { t: 1, action: 'fake', params: {} },
      ],
      initial: { state: { world: 'coast' }, cast: [{ id: 1, name: 'Bram' }], clock: 0 },
    },
  };
  assert.equal(saveSession(session, storage), true);
  const loaded = loadSession(storage);
  assert.equal(loaded.state.world, 'forest');
  assert.equal(loaded.state.curtains, 1);
  assert.equal(loaded.state.worldScale, 2);
  assert.equal(loaded.state.lighting.preset, 'house');
  assert.equal(loaded.state.weather.rain, 0);
  assert.equal(loaded.state.weather.fog, 0.5);
  assert.equal(loaded.cast[0].action, 'idle');
  assert.deepEqual(loaded.timeline.cues.map((c) => c.action), ['setWorld']);
  assert.deepEqual(loaded.recording.events.map((e) => e.action), ['performerSpawn']);
  assert.equal(loaded.recording.initial.state.world, 'coast');

  storage.setItem('the-stage-has-no-back:session:v1', '{broken json');
  assert.equal(loadSession(storage), null);
  assert.equal(storage.getItem('the-stage-has-no-back:session:v1'), null, 'corrupt session is discarded');

  assert.equal(clearSession(storage), true);
  assert.equal(loadSession(storage), null);
});

test('Session envelope rejects wrong versions and invalid snapshots', () => {
  assert.equal(normalizeSession(null), null);
  assert.equal(normalizeSession({ version: 2, state: {} }), null);
  assert.equal(normalizeSession({ version: 1, state: {} }).state.world, 'mountains');
  assert.equal(normalizeState(null), null);
});

test('Quality selection is conservative and adaptive frame monitoring is real', () => {
  const desktop = detectQuality({ hardwareConcurrency: 12, deviceMemory: 16, devicePixelRatio: 2, mobile: false });
  assert.equal(desktop.tier, 'high');
  assert.equal(desktop.pixelRatio, 2);
  const laptop = detectQuality({ hardwareConcurrency: 4, deviceMemory: 4, devicePixelRatio: 2, mobile: false });
  assert.equal(laptop.tier, 'medium');
  const phone = detectQuality({ hardwareConcurrency: 8, deviceMemory: 8, devicePixelRatio: 3, mobile: true });
  assert.equal(phone.tier, 'low');
  assert.equal(resolveQuality('high', { devicePixelRatio: 3 }).pixelRatio, 2);
  assert.equal(nextLowerQuality('high'), 'medium');
  assert.equal(nextLowerQuality('medium'), 'low');
  assert.equal(nextLowerQuality('low'), null);

  const monitor = new FrameMonitor({ windowMs: 500, slowFrameMs: 25 });
  for (let i = 0; i < 40; i++) monitor.sample(1 / 60);
  assert.equal(monitor.degradeSuggested, false);
  for (let i = 0; i < 40; i++) monitor.sample(1 / 18);
  assert.equal(monitor.degradeSuggested, true);
  assert.ok(monitor.fps > 0 && monitor.averageMs > 0);
  monitor.reset();
  assert.equal(monitor.degradeSuggested, false);
});

test('The lighthouse beam rotates while the tower stays physically planted', () => {
  const instrument = makeInstrument();
  const { director, stage } = instrument;
  director.do('setWorld', { world: 'coast' });
  for (let i = 0; i < 90; i++) step(instrument, 1 / 30);
  assert.equal(stage.lighthouse.rotation.y, 0);
  assert.ok(stage.lighthouseRotor.rotation.y > 0.5);
  assert.ok(stage.lightShaft.material.opacity > 0);
});

test('Quality budgets alter real renderer and particle state', () => {
  const instrument = makeInstrument();
  const { stage } = instrument;
  stage.setQuality({ tier: 'low', pixelRatio: 1, shadows: false, particles: 0.4 });
  assert.equal(stage.renderer.shadowMap.enabled, false);
  assert.equal(stage.rain.geometry.drawRange.count, 720);
  assert.equal(stage.fireflies.geometry.drawRange.count, 72);
  stage.setQuality({ tier: 'high', pixelRatio: 2, shadows: true, particles: 1 });
  assert.equal(stage.renderer.shadowMap.enabled, true);
  assert.equal(stage.rain.geometry.drawRange.count, 1800);
});

// --- procedural soundscape test double -------------------------------------
class AudioParamFake {
  constructor(value = 0) { this.value = value; this.automation = []; }
  setTargetAtTime(value, time, constant) { this.value = value; this.automation.push(['target', value, time, constant]); return this; }
  setValueAtTime(value, time) { this.value = value; this.automation.push(['set', value, time]); return this; }
  exponentialRampToValueAtTime(value, time) { this.value = value; this.automation.push(['ramp', value, time]); return this; }
}
class AudioNodeFake {
  constructor() { this.connections = []; this.started = false; this.stopped = false; }
  connect(node) { this.connections.push(node); return node; }
  start(...args) { this.started = true; this.startArgs = args; }
  stop(...args) { this.stopped = true; this.stopArgs = args; }
}
class GainFake extends AudioNodeFake { constructor() { super(); this.gain = new AudioParamFake(1); } }
class FilterFake extends AudioNodeFake {
  constructor() { super(); this.type = 'lowpass'; this.frequency = new AudioParamFake(350); this.Q = new AudioParamFake(1); }
}
class OscFake extends AudioNodeFake {
  constructor() { super(); this.type = 'sine'; this.frequency = new AudioParamFake(440); }
}
class BufferSourceFake extends AudioNodeFake {
  constructor() { super(); this.playbackRate = new AudioParamFake(1); this.loop = false; this.buffer = null; }
}
class AudioContextFake {
  constructor() {
    this.currentTime = 0;
    this.sampleRate = 44100;
    this.destination = new AudioNodeFake();
    this.state = 'running';
    this.nodes = [];
  }
  createGain() { const node = new GainFake(); this.nodes.push(node); return node; }
  createBiquadFilter() { const node = new FilterFake(); this.nodes.push(node); return node; }
  createOscillator() { const node = new OscFake(); this.nodes.push(node); return node; }
  createBufferSource() { const node = new BufferSourceFake(); this.nodes.push(node); return node; }
  createBuffer(channels, length, sampleRate) {
    return { length, sampleRate, data: new Float32Array(length), getChannelData() { return this.data; } };
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
}

test('Soundscape is driven by real Director events and weather state', async () => {
  const sound = new Soundscape({ muted: false, volume: 0.8, AudioContextImpl: AudioContextFake });
  assert.equal(await sound.start(), true);
  assert.ok(sound.nodes.drone.length === 3);
  const director = new Director();
  director.on((event) => sound.handle(event));

  director.do('performerSpawn', { name: 'Aurelia' });
  const chimeNodes = sound.ctx.nodes.filter((n) => n instanceof OscFake);
  assert.ok(chimeNodes.length >= 5, 'spawn creates an audible entrance chime');

  director.do('curtains', { open: 1 });
  sound.handle({ action: 'curtains', params: { open: 0.2 } });
  assert.ok(sound.ctx.nodes.some((n) => n instanceof BufferSourceFake && n.startArgs?.length === 3), 'curtain movement creates a whoosh');

  director.do('setWorld', { world: 'celestial' });
  sound.update(director.state, { lightning: 0.9 });
  assert.equal(sound.world, 'celestial');
  assert.ok(sound.nodes.drone[0].frequency.value > 60 && sound.nodes.drone[0].frequency.value < 70);
  assert.ok(sound.nodes.windGain.gain.value > 0);
  assert.ok(sound.nodes.rainGain.gain.value >= 0);
  assert.ok(sound.lastLightning === 0.9);

  sound.setMuted(true);
  assert.equal(sound.muted, true);
  sound.setVolume(2);
  assert.equal(sound.volume, 1);
  assert.equal(sound.nodes.master.gain.value, 0);
  sound.dispose();
  assert.equal(sound.ctx, null);
});


// --- visual uplift ----------------------------------------------------------
test('Art direction is complete, bounded, and eased between worlds', () => {
  for (const world of Object.keys(WORLD_CHAPTERS)) {
    const chapter = WORLD_CHAPTERS[world];
    const look = WORLD_LOOKS[world];
    assert.ok(chapter.number && chapter.title && chapter.inscription.length > 20);
    assert.ok(look.exposure >= 0.9 && look.exposure <= 1.1);
    assert.ok(look.saturation >= 0.85 && look.saturation <= 1.2);
    assert.ok(look.contrast >= 1 && look.contrast <= 1.1);
    assert.ok(look.bloom >= 0 && look.bloom <= 0.5);
    assert.ok(look.vignette >= 0 && look.vignette <= 0.4);
    for (const key of ['shadowTint', 'highlightTint']) {
      assert.equal(look[key].length, 3);
      for (const channel of look[key]) assert.ok(channel > 0.8 && channel < 1.2);
    }
  }
  const current = copyLook('mountains');
  const target = copyLook('celestial');
  blendLook(current, target, 0.5);
  assert.ok(Math.abs(current.exposure - (WORLD_LOOKS.mountains.exposure + WORLD_LOOKS.celestial.exposure) / 2) < 1e-9);
  assert.ok(current.bloom > WORLD_LOOKS.mountains.bloom);
  assert.ok(current.bloom < WORLD_LOOKS.celestial.bloom);
  assert.notEqual(current.shadowTint[2], WORLD_LOOKS.mountains.shadowTint[2]);

  assert.equal(postSettingsFor('high').enabled, true);
  assert.equal(postSettingsFor('high').samples, 4);
  assert.equal(postSettingsFor('medium').enabled, true);
  assert.equal(postSettingsFor('low').enabled, true);
  assert.equal(postSettingsFor('low').hdr, false);
  assert.equal(postSettingsFor('low').bloomScaleFactor, 0);
  assert.equal(postSettingsFor('low').reason, 'graded-performance-composite');
  assert.equal(postSettingsFor('high', { supported: false }).reason, 'webgl2-float-unavailable');
  assert.equal(postSettingsFor('high', { reducedMotion: true }).grain, 0);
});

test('The cinematic renderer has a deliberate direct-performance fallback', () => {
  const { stage } = makeInstrument();
  const description = stage.post.describe();
  assert.equal(description.supported, false);
  assert.equal(description.enabled, false);
  assert.equal(description.reason, 'webgl2-float-unavailable');
  stage.setQuality({ tier: 'high', pixelRatio: 2, shadows: true, particles: 1 });
  assert.equal(stage.post.enabled, false, 'unsupported GPU keeps the direct path');
  assert.doesNotThrow(() => stage.render());
});

test('Sky, atmospheric grade, and world chapters follow the living world', () => {
  const instrument = makeInstrument();
  const { director, stage } = instrument;
  director.do('setWorld', { world: 'coast' });
  for (let i = 0; i < 150; i++) step(instrument, 1 / 30);
  assert.ok(Math.abs(stage.skyUniforms.uHaze.value - WORLD_LOOKS.coast.haze) < 0.01);
  assert.equal(stage.skyUniforms.uOpacity.value, 1);
  assert.ok(Math.abs(stage.look.exposure - WORLD_LOOKS.coast.exposure) < 0.01);
  assert.ok(stage.scene.fog.density > 0.001);
  for (const world of ['mountains', 'palace', 'forest', 'celestial']) {
    director.do('setWorld', { world });
    for (let i = 0; i < 150; i++) step(instrument, 1 / 30);
    assert.ok(Math.abs(stage.look.exposure - WORLD_LOOKS[world].exposure) < 0.01, world);
    assert.ok(Math.abs(stage.look.bloom - WORLD_LOOKS[world].bloom) < 0.01, world);
  }
});

test('World detail, contact shadows, and secondary motion are integrated', () => {
  const { director, stage } = makeInstrument();
  assert.ok(stage.coastFoam.length >= 10, 'foam rings meet the sea stacks');
  assert.ok(stage.forestVines.length >= 20, 'hanging vines layer the canopy');
  assert.ok(stage.forestLightWells.length >= 3, 'restrained light wells reach the floor');
  assert.ok(stage.celestialShards.children.length >= 30, 'the celestial volume has depth');
  assert.ok(stage.palaceBanners.length >= 8 && stage.palaceFlames.length >= 12, 'the hall is ceremonially dressed');
  const ridgeNames = [];
  stage.mountainRig.traverse((o) => { if (o.name) ridgeNames.push(o.name); });
  assert.ok(ridgeNames.includes('Far atmospheric ridge'));
  assert.ok(ridgeNames.includes('Near atmospheric ridge'));

  director.do('performerSpawn', { name: 'Aurelia' });
  director.do('performerAction', { id: director.cast.list[0].id, action: 'dance' });
  stage.update(0.1);
  const rig = [...stage.performerRigs.values()][0];
  assert.ok(rig.contactShadow && rig.cloak, 'performer has contact and silhouette layers');
  assert.ok(rig.contactShadow.material.transparent);
  assert.ok(rig.cloak.material.side === 2, 'cloak is visibly two-sided');
  const cloakBefore = rig.cloak.rotation.x;
  for (let i = 0; i < 30; i++) { director.tick(1 / 30); stage.update(1 / 30); }
  assert.notEqual(rig.cloak.rotation.x, cloakBefore, 'dance drives secondary cloth motion');
  assert.ok(rig.contactShadow.material.opacity > 0);
});

test('Reduced motion also softens visual lightning without changing weather state', () => {
  const { director, stage } = makeInstrument();
  director.do('weather', { lightning: 1 });
  stage.lightningFlash = 1;
  stage.setReducedMotion(false);
  stage.update(0);
  assert.ok(Math.abs(stage.lightningOutput - 1) < 0.001);
  stage.setReducedMotion(true);
  stage.update(0);
  assert.ok(stage.lightningOutput <= 0.221);
  assert.equal(director.state.weather.lightning, 1, 'accessibility does not rewrite the performance');
  assert.equal(stage.post.describe().grain, 0);
});
