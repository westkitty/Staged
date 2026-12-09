// js/selftest.js — Live verification in the real instrument.
//
// Open the page with ?selftest=1. The instrument runs the entire demo
// performance at accelerated speed against the live Three.js scene,
// records it, replays it, and compares the completed stage states.

import { Recorder } from './timeline.js';
import { DEMO, DEMO_TITLE } from './demo.js';

const results = [];

function check(name, condition, detail = '') {
  const pass = !!condition;
  results.push({ name, pass, detail });
  const item = document.createElement('li');
  item.className = pass ? 'pass' : 'fail';
  item.textContent = `${name}${detail ? ` — ${detail}` : ''}`;
  document.querySelector('#selfTestList').appendChild(item);
  return pass;
}

function close(a, b, epsilon = 0.02) {
  return Math.abs(a - b) <= epsilon;
}

function signatureOf(director) {
  return JSON.stringify({ state: director.state, cast: director.cast.list });
}

function advanceTo(app, target, dt = 0.2) {
  const { director, stage, timeline, playback } = app;
  let guard = 0;
  while (director.clock < target - 1e-6 && guard++ < 10000) {
    if (timeline.playing) timeline.tick(dt);
    if (playback.playing) playback.tick(dt);
    director.tick(dt);
    stage.update(dt);
  }
}

export async function runSelfTest(app) {
  const panel = document.querySelector('#selfTestPanel');
  panel.hidden = false;
  const { director, stage, timeline, recorder, playback } = app;
  app.testing = true;
  results.length = 0;
  document.querySelector('#selfTestList').innerHTML = '';
  document.querySelector('#selfTestSummary').textContent = 'Running the complete performance…';

  try {
    // --- direct performer controls ----------------------------------------
    director.reset();
    timeline.stop();
    playback.stop();
    director.do('performerSpawn', { name: 'Aurelia' });
    director.do('performerSpawn', { name: 'Bram' });
    stage.update(0.1);
    check('Performer entrance creates articulated rigs', stage.performerRigs.size === 2, `${stage.performerRigs.size} rigs`);
    const aurelia = director.cast.list[0];
    advanceTo(app, 4);
    director.do('performerSelect', { id: aurelia.id });
    director.do('performerAction', { id: aurelia.id, action: 'dance' });
    stage.update(0.1);
    check('Performer action control', director.cast.list[0].action === 'dance');
    director.do('performerMove', { id: aurelia.id, x: 4, z: -10 });
    advanceTo(app, 7);
    const rig = stage.performerRigs.get(aurelia.id);
    check(
      'Performer walks to a stage mark',
      rig && Math.abs(rig.group.position.x - 4) < 0.5 && Math.abs(rig.group.position.z + 10) < 0.5,
      rig ? `x=${rig.group.position.x.toFixed(1)} z=${rig.group.position.z.toFixed(1)}` : 'no rig',
    );
    director.do('performerAction', { id: 'all', action: 'bow' });
    check('Whole-company action', director.cast.list.every((p) => p.action === 'bow'));

    // --- five physical environments ---------------------------------------
    const worldMeshCounts = Object.fromEntries(
      Object.entries(stage.worldGroups).map(([name, group]) => {
        let meshes = 0;
        group.traverse((o) => { if (o.isMesh) meshes++; });
        return [name, meshes];
      }),
    );
    check(
      'All five environments are built and physically mounted',
      Object.values(worldMeshCounts).every((n) => n > 25),
      JSON.stringify(worldMeshCounts),
    );

    // --- the full recorded performance ------------------------------------
    director.reset();
    timeline.load(DEMO);
    timeline.play(0);
    recorder.start();

    advanceTo(app, 2);
    check('Curtains open on the tiny painting', director.state.curtains > 0.9 && director.state.unfold === 0);

    advanceTo(app, 10);
    check('Backdrop unfolds into dimensional layers', director.state.unfold > 0.9 && stage.paintLayers[0].mesh.scale.x > 2);

    advanceTo(app, 12);
    check('Mountains rise from beneath the stage', director.state.traps > 0.9 && stage.mountainRig.position.y > -1);

    advanceTo(app, 14);
    check('Auditorium dissolves into darkness', director.state.wallsFade > 0.9 && stage.shell.position.y > 30);

    advanceTo(app, 18);
    check(
      'Camera travels directly into the landscape',
      director.state.camera.shot === 'dolly' && stage.camera.position.z < 16,
      `camera z=${stage.camera.position.z.toFixed(1)}`,
    );

    advanceTo(app, 26);
    check(
      'Performers enter and dance in the new world',
      director.cast.list.length === 2 && director.cast.list.every((p) => p.action === 'dance' || p.queuedAction === 'dance'),
      `${director.cast.list.length} performers`,
    );

    advanceTo(app, 38);
    check(
      'Palace rolls in on the stage wagon',
      director.state.world === 'palace' && stage.currentSlotX > 60,
      `wagon x=${stage.currentSlotX.toFixed(1)}`,
    );

    advanceTo(app, 50);
    check(
      'Storm coastline brings rain and lightning',
      director.state.world === 'coast' && director.state.weather.rain > 0.9 && director.state.weather.lightning > 0.9,
    );

    advanceTo(app, 56);
    check(
      'Dream forest brings mist and fireflies',
      director.state.world === 'forest' && director.state.weather.fireflies > 0.9 && stage.fireflies.visible,
    );

    advanceTo(app, 64.5);
    check(
      'Celestial architecture rises on platforms',
      director.state.world === 'celestial' && director.state.platform > 0.9,
      `platform=${director.state.platform.toFixed(2)}`,
    );

    advanceTo(app, 70);
    check('The full company assembles', director.cast.list.length === 4, `${director.cast.list.length} performers`);

    advanceTo(app, 81);
    check('Curtain falls and house lights return', director.state.curtains < 0.1 && director.state.houseLights > 0.9);

    advanceTo(app, 92);
    check('Company exits through the wings', director.cast.list.length === 0);

    const recorded = recorder.stop();
    check('Recording captured the completed performance', recorded.length > 50, `${recorded.length} cues`);
    const recordedDuration = recorder.duration;
    const finalSignature = signatureOf(director);
    const round = (v) => Math.round(v * 1e6) / 1e6;
    const finalScene = JSON.stringify({
      wagon: round(stage.currentSlotX),
      mountainY: round(stage.mountainRig.position.y),
      shellY: round(stage.shell.position.y),
      camera: stage.camera.position.toArray().map(round),
    });

    // --- exact replay ------------------------------------------------------
    const data = Recorder.fromJSON(recorder.toJSON('Live verification performance'));
    playback.load(data.events);
    director.reset();
    timeline.stop();
    playback.play();
    advanceTo(app, 92);
    const replaySignature = signatureOf(director);
    check(
      'Playback reproduces the completed performance state',
      replaySignature === finalSignature,
      `${data.events.length} cues / ${recordedDuration.toFixed(1)}s`,
    );
    const replayScene = JSON.stringify({
      wagon: round(stage.currentSlotX),
      mountainY: round(stage.mountainRig.position.y),
      shellY: round(stage.shell.position.y),
      camera: stage.camera.position.toArray().map(round),
    });
    check('Playback reproduces machinery and camera state', replayScene === finalScene);

    stage.render();
    const passed = results.filter((r) => r.pass).length;
    const failed = results.length - passed;
    document.querySelector('#selfTestSummary').textContent =
      `${failed === 0 ? 'PASS' : 'FAIL'} — ${passed}/${results.length} checks · `
      + `${DEMO_TITLE} ${recordedDuration.toFixed(1)}s · ${data.events.length} recorded cues.`;
    app.selfTest = { passed, failed, total: results.length, results: [...results] };
  } catch (error) {
    check('Self-test runner', false, error.stack || error.message);
    document.querySelector('#selfTestSummary').textContent = `FAIL — ${error.stack || error}`;
    app.selfTest = { passed: 0, failed: 1, total: 1, error: String(error) };
  } finally {
    app.testing = false;
  }
}
