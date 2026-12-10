// js/storage.js — Safe local persistence for sessions and preferences.
//
// The instrument is local-first. A performance can survive a reload without
// any server: the current Director state, cue score, and recorded cue file
// are written to localStorage inside a versioned, validated envelope.
// Every access is guarded because storage may be unavailable (private
// browsing, quota, or an embedded preview).

import { DIRECTOR_ACTIONS } from './brain.js';

export const SESSION_KEY = 'the-stage-has-no-back:session:v1';
export const PREFS_KEY = 'the-stage-has-no-back:prefs:v1';

export const DEFAULT_PREFS = Object.freeze({
  muted: false,
  volume: 0.7,
  quality: 'auto',
  reducedMotion: null, // null = follow the operating system
});

function defaultStorage() {
  try {
    return typeof globalThis !== 'undefined' ? globalThis.localStorage : null;
  } catch (error) {
    return null;
  }
}

function readJSON(key, storage) {
  const store = storage || defaultStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function writeJSON(key, value, storage) {
  const store = storage || defaultStorage();
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    return false;
  }
}

function remove(key, storage) {
  const store = storage || defaultStorage();
  if (!store) return false;
  try {
    store.removeItem(key);
    return true;
  } catch (error) {
    return false;
  }
}

function isPlainObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function finite(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clamp01(value, fallback = 0) {
  return Math.min(1, Math.max(0, finite(value, fallback)));
}

const WORLD_NAMES = ['palace', 'mountains', 'coast', 'forest', 'celestial'];
const PRESET_NAMES = ['house', 'golden', 'dawn', 'storm', 'moonlight', 'forest', 'celestial'];
const SHOT_NAMES = ['audience', 'proscenium', 'stageLeft', 'stageRight', 'crane', 'close', 'dolly', 'orbit', 'free'];
const ACTION_NAMES = ['idle', 'walk', 'dance', 'bow', 'kneel', 'spin', 'gesture'];

export function normalizePreferences(raw) {
  const input = isPlainObject(raw) ? raw : {};
  return {
    muted: input.muted === true,
    volume: Math.min(1, Math.max(0, finite(input.volume, DEFAULT_PREFS.volume))),
    quality: ['auto', 'high', 'medium', 'low'].includes(input.quality) ? input.quality : 'auto',
    reducedMotion: typeof input.reducedMotion === 'boolean' ? input.reducedMotion : null,
  };
}

export function loadPreferences(storage) {
  return normalizePreferences(readJSON(PREFS_KEY, storage));
}

export function savePreferences(prefs, storage) {
  return writeJSON(PREFS_KEY, normalizePreferences(prefs), storage);
}

function normalizeCast(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p) => isPlainObject(p) && Number.isFinite(Number(p.id)) && typeof p.name === 'string')
    .slice(0, 24)
    .map((p) => ({
      id: Math.max(1, Math.floor(Number(p.id))),
      name: String(p.name).slice(0, 24),
      costume: typeof p.costume === 'string' ? p.costume : '#b03040',
      hat: ['crown', 'brim', 'cap', 'hood'].includes(p.hat) ? p.hat : 'cap',
      side: Number(p.side) < 0 ? -1 : 1,
      x: finite(p.x, 0),
      z: finite(p.z, -4),
      tx: finite(p.tx, 0),
      tz: finite(p.tz, -4),
      action: ACTION_NAMES.includes(p.action) ? p.action : 'idle',
      queuedAction: ACTION_NAMES.includes(p.queuedAction) ? p.queuedAction : null,
      moving: p.moving === true,
      exiting: p.exiting === true,
      speed: Math.min(8, Math.max(0.5, finite(p.speed, 3.4))),
    }));
}

// Validate and sanitize a restored Director state without trusting it.
export function normalizeState(raw) {
  if (!isPlainObject(raw)) return null;
  const lighting = isPlainObject(raw.lighting) ? raw.lighting : {};
  const weather = isPlainObject(raw.weather) ? raw.weather : {};
  const rigs = isPlainObject(lighting.rigs) ? lighting.rigs : {};
  const camera = isPlainObject(raw.camera) ? raw.camera : {};
  return {
    world: WORLD_NAMES.includes(raw.world) ? raw.world : 'mountains',
    curtains: clamp01(raw.curtains),
    turntable: finite(raw.turntable, 0),
    platform: clamp01(raw.platform),
    traps: clamp01(raw.traps),
    unfold: clamp01(raw.unfold),
    wallsFade: clamp01(raw.wallsFade),
    worldScale: Math.min(2, Math.max(0.5, finite(raw.worldScale, 1))),
    houseLights: clamp01(raw.houseLights, 1),
    lighting: {
      preset: PRESET_NAMES.includes(lighting.preset) ? lighting.preset : 'house',
      color: typeof lighting.color === 'string' && /^#[0-9a-f]{6}$/i.test(lighting.color) ? lighting.color : '#ffd9a0',
      intensity: Math.min(2, Math.max(0, finite(lighting.intensity, 1))),
      rigs: {
        key: rigs.key !== false,
        back: rigs.back !== false,
        foot: rigs.foot !== false,
        house: rigs.house !== false,
      },
    },
    weather: {
      rain: clamp01(weather.rain),
      fog: clamp01(weather.fog),
      clouds: clamp01(weather.clouds),
      lightning: clamp01(weather.lightning),
      fireflies: clamp01(weather.fireflies),
      aurora: clamp01(weather.aurora),
      stars: clamp01(weather.stars),
    },
    camera: { shot: SHOT_NAMES.includes(camera.shot) ? camera.shot : 'audience' },
    selectedPerformer: Number.isFinite(Number(raw.selectedPerformer)) ? Number(raw.selectedPerformer) : null,
  };
}

export function normalizeCues(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((cue) => isPlainObject(cue) && DIRECTOR_ACTIONS.includes(cue.action) && Number.isFinite(Number(cue.at)))
    .map((cue) => ({ at: Math.max(0, Number(cue.at)), action: cue.action, params: isPlainObject(cue.params) ? cue.params : {} }))
    .sort((a, b) => a.at - b.at)
    .slice(0, 2000);
}

export function normalizeSession(raw) {
  if (!isPlainObject(raw) || raw.version !== 1) return null;
  const state = normalizeState(raw.state);
  if (!state) return null;
  const timeline = isPlainObject(raw.timeline) ? raw.timeline : {};
  const recording = isPlainObject(raw.recording) ? raw.recording : {};
  return {
    version: 1,
    savedAt: finite(raw.savedAt, 0),
    state,
    cast: normalizeCast(raw.cast),
    clock: Math.max(0, finite(raw.clock, 0)),
    timeline: {
      name: typeof timeline.name === 'string' ? timeline.name.slice(0, 80) : 'Restored performance',
      cues: normalizeCues(timeline.cues),
      time: Math.max(0, finite(timeline.time, 0)),
    },
    recording: {
      name: typeof recording.name === 'string' ? recording.name.slice(0, 80) : 'Restored recording',
      initial: (() => {
        if (!isPlainObject(recording.initial)) return null;
        const state = normalizeState(recording.initial.state);
        if (!state) return null;
        return {
          state,
          cast: normalizeCast(recording.initial.cast),
          clock: Math.max(0, finite(recording.initial.clock, 0)),
        };
      })(),
      events: normalizeCues(
        (Array.isArray(recording.events) ? recording.events : []).map((event) => ({
          at: isPlainObject(event) ? event.t : 0,
          action: isPlainObject(event) ? event.action : '',
          params: isPlainObject(event) ? event.params : {},
        })),
      ).map((event) => ({ t: event.at, action: event.action, params: event.params })),
    },
  };
}

export function loadSession(storage) {
  const store = storage || defaultStorage();
  if (!store) return null;
  let text;
  try {
    text = store.getItem(SESSION_KEY);
  } catch (error) {
    return null;
  }
  if (text === null || text === undefined) return null;
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    remove(SESSION_KEY, store);
    return null;
  }
  const session = normalizeSession(raw);
  if (!session) remove(SESSION_KEY, store);
  return session;
}

export function saveSession(session, storage) {
  const normalized = normalizeSession({ ...session, version: 1, savedAt: Date.now() });
  if (!normalized) return false;
  return writeJSON(SESSION_KEY, normalized, storage);
}

export function clearSession(storage) {
  return remove(SESSION_KEY, storage);
}

export function hasSession(storage) {
  return !!loadSession(storage);
}

// Human-readable byte count used by the save/restore UI.
export function sessionStorageBytes(storage) {
  const store = storage || defaultStorage();
  if (!store) return 0;
  try {
    return (store.getItem(SESSION_KEY) || '').length;
  } catch (error) {
    return 0;
  }
}
