// js/demo.js — "The Unfolding": the built-in demonstration performance.
//
// A complete choreography of cues for the Timeline. It opens on a tiny
// painted landscape, unfolds it into a living mountain world, flies the
// camera inside, then tours all five worlds on the stage machine before
// the curtain falls. The director may watch it, or interrupt it at any
// moment — it is a starting point, not a puzzle.

export const DEMO_TITLE = 'The Unfolding';

export const DEMO = [
  // --- The house settles; the painting waits behind the curtain. ---
  { at: 0.5, action: 'setWorld', params: { world: 'mountains' } },
  { at: 0.5, action: 'unfold', params: { amount: 0 } },
  { at: 0.5, action: 'traps', params: { up: 0 } },
  { at: 0.5, action: 'wallsFade', params: { amount: 0 } },
  { at: 0.5, action: 'houseLights', params: { level: 1 } },
  { at: 0.5, action: 'lightingPreset', params: { preset: 'house' } },
  { at: 0.5, action: 'cameraShot', params: { shot: 'audience' } },
  { at: 1.0, action: 'curtains', params: { open: 1 } },
  { at: 3.0, action: 'cameraShot', params: { shot: 'proscenium' } },
  { at: 4.0, action: 'lightingPreset', params: { preset: 'golden' } },
  { at: 4.0, action: 'lightingIntensity', params: { intensity: 0.8 } },
  { at: 6.0, action: 'cameraShot', params: { shot: 'close' } },

  // --- SIGNATURE MOMENT: the painting unfolds into a world. ---
  { at: 9.0, action: 'unfold', params: { amount: 1 } },
  { at: 11.0, action: 'traps', params: { up: 1 } },
  { at: 13.0, action: 'wallsFade', params: { amount: 1 } },
  { at: 13.0, action: 'houseLights', params: { level: 0 } },
  { at: 13.0, action: 'lightingIntensity', params: { intensity: 1.2 } },
  { at: 15.0, action: 'cameraShot', params: { shot: 'dolly' } },
  { at: 21.0, action: 'weather', params: { clouds: 0.7 } },

  // --- First performers enter the living landscape. ---
  { at: 22.0, action: 'performerSpawn', params: { name: 'Aurelia' } },
  { at: 23.0, action: 'performerSpawn', params: { name: 'Celeste' } },
  { at: 25.0, action: 'performerAction', params: { id: 'all', action: 'dance' } },
  { at: 29.0, action: 'cameraShot', params: { shot: 'orbit' } },
  { at: 33.0, action: 'performerAction', params: { id: 'all', action: 'bow' } },

  // --- The palace rolls in on its wagon. ---
  { at: 35.0, action: 'setWorld', params: { world: 'palace' } },
  { at: 35.0, action: 'turntable', params: { angle: 90 } },
  { at: 41.0, action: 'cameraShot', params: { shot: 'proscenium' } },
  { at: 42.0, action: 'performerMove', params: { id: 'all', x: 0, z: -5 } },
  { at: 43.0, action: 'performerAction', params: { id: 'all', action: 'dance' } },

  // --- The storm coastline, rain and lightning. ---
  { at: 47.0, action: 'setWorld', params: { world: 'coast' } },
  { at: 47.0, action: 'turntable', params: { angle: 180 } },
  { at: 48.0, action: 'cameraShot', params: { shot: 'crane' } },
  { at: 50.0, action: 'performerAction', params: { id: 'all', action: 'gesture' } },

  // --- The dream forest, fireflies and mist. ---
  { at: 54.0, action: 'setWorld', params: { world: 'forest' } },
  { at: 54.0, action: 'turntable', params: { angle: 270 } },
  { at: 55.0, action: 'cameraShot', params: { shot: 'orbit' } },
  { at: 57.0, action: 'performerAction', params: { id: 'all', action: 'dance' } },

  // --- The celestial stage: platforms rise, the cast assembles. ---
  { at: 61.0, action: 'setWorld', params: { world: 'celestial' } },
  { at: 61.0, action: 'turntable', params: { angle: 360 } },
  { at: 62.0, action: 'cameraShot', params: { shot: 'crane' } },
  { at: 63.0, action: 'platform', params: { height: 1 } },
  { at: 64.0, action: 'performerSpawn', params: { name: 'Bram' } },
  { at: 65.0, action: 'performerSpawn', params: { name: 'Elowen' } },
  { at: 66.0, action: 'performerAction', params: { id: 'all', action: 'dance' } },
  { at: 72.0, action: 'cameraShot', params: { shot: 'orbit' } },
  { at: 76.0, action: 'performerAction', params: { id: 'all', action: 'bow' } },
  { at: 78.0, action: 'cameraShot', params: { shot: 'proscenium' } },
  { at: 78.0, action: 'platform', params: { height: 0 } },

  // --- Curtain, house lights, exits. ---
  { at: 80.0, action: 'curtains', params: { open: 0 } },
  { at: 80.0, action: 'houseLights', params: { level: 1 } },
  { at: 80.0, action: 'lightingPreset', params: { preset: 'house' } },
  { at: 80.0, action: 'cameraShot', params: { shot: 'audience' } },
  { at: 84.0, action: 'performerExit', params: { id: 'all' } },
];

export const DEMO_DURATION = DEMO[DEMO.length - 1].at + 2;
