// app.js — THE STAGE HAS NO BACK
//
// Boots the instrument: Director brain, live 3D stage, demo choreography,
// recorder/playback, and the director's console. The animation loop is
// the performance — it never stops while the house is open.

import * as THREE from 'three';
import { Director, WORLD_LABELS, CAMERA_LABELS } from './js/brain.js';
import { StageScene } from './js/scene.js';
import { Timeline, Recorder, Playback } from './js/timeline.js';
import { DEMO, DEMO_TITLE } from './js/demo.js';
import { Soundscape } from './js/audio.js';
import { FrameMonitor, nextLowerQuality, resolveQuality } from './js/quality.js';
import { WORLD_CHAPTERS } from './js/artdirection.js';
import {
  clearSession,
  hasSession,
  loadPreferences,
  loadSession,
  savePreferences,
  saveSession,
  sessionStorageBytes,
} from './js/storage.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const director = new Director();
const container = $('#stage');
let stage;
try {
  stage = new StageScene(container, director);
} catch (error) {
  showSystemBanner('The stage cannot open', `WebGL could not be initialized in this browser: ${error.message}`);
  // The normal bindings below are not reached in this failure path, so wire
  // the one useful recovery action before stopping the module.
  $('#bannerReloadBtn')?.addEventListener('click', () => window.location.reload(), { once: true });
  $('#bannerDismissBtn')?.setAttribute('hidden', '');
  throw error;
}
const timeline = new Timeline(director, DEMO_TITLE);
timeline.load(DEMO);
const recorder = new Recorder(director);
const playback = new Playback(director);

const prefs = loadPreferences();
const sound = new Soundscape({ muted: prefs.muted, volume: prefs.volume });
const frameMonitor = new FrameMonitor();
let currentQuality = resolveQuality(prefs.quality, {
  hardwareConcurrency: navigator.hardwareConcurrency || 4,
  deviceMemory: navigator.deviceMemory || 4,
  devicePixelRatio: window.devicePixelRatio || 1,
  mobile: window.matchMedia('(max-width: 820px)').matches,
});

const app = {
  director,
  stage,
  timeline,
  recorder,
  playback,
  sound,
  playDemo,
  playTimeline,
  startDirectorMode,
  version: '1.0.0',
};
window.STAGE = app;

let toastTimer = 0;
let markerSignature = '';
let lastFrame = performance.now();
let uiTimer = 0;
let lastWorldForSlider = '';
let castUISignature = '';
let runtimeFault = false;
let theaterIdleTimer = 0;
let autoSaveEnabled = false;
let sessionDirty = false;
let sessionSavedAt = 0;
let sessionSaveWarned = false;
let sessionStarted = false;
let lastPresentedWorld = '';
let worldCardTimer = 0;
const keys = Object.create(null);

function toast(message, action = null) {
  const el = $('#toast');
  el.replaceChildren();
  const text = document.createElement('span');
  text.textContent = message;
  el.appendChild(text);
  if (action && typeof action.onClick === 'function') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'toast-action';
    button.textContent = action.label || 'Undo';
    button.addEventListener('click', () => {
      action.onClick();
      el.classList.remove('show');
    }, { once: true });
    el.appendChild(button);
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 6500 : 2800);
}

function announce(message) {
  const el = $('#liveAnnouncer');
  el.textContent = '';
  // Re-announce identical strings without waiting for a different message.
  requestAnimationFrame(() => { el.textContent = message; });
}

function showSystemBanner(title, message) {
  const banner = $('#systemBanner');
  if (!banner) return;
  banner.querySelector('strong').textContent = title;
  banner.querySelector('span').textContent = message;
  banner.hidden = false;
}

function hideSystemBanner() {
  const banner = $('#systemBanner');
  if (banner) banner.hidden = true;
}

function formatTime(seconds, tenths = false) {
  const s = Math.max(0, seconds || 0);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const base = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return tenths ? `${base}.${Math.floor((s % 1) * 10)}` : base;
}

function showWorldCard(world) {
  const chapter = WORLD_CHAPTERS[world];
  const card = $('#worldCard');
  if (!chapter || !card) return;
  $('#worldCardNumber').textContent = chapter.number;
  $('#worldCardTitle').textContent = chapter.title;
  $('#worldCardInscription').textContent = chapter.inscription;
  clearTimeout(worldCardTimer);
  card.classList.remove('visible');
  // Restart the restrained entrance when the wagon changes worlds.
  void card.offsetWidth;
  card.classList.add('visible');
  worldCardTimer = setTimeout(() => card.classList.remove('visible'), 4800);
}

function hideStart() {
  $('#startScreen').classList.add('hidden');
  setTimeout(() => {
    $('#startScreen').style.display = 'none';
    container.focus({ preventScroll: true });
  }, 860);
}

function startSession() {
  autoSaveEnabled = true;
  sessionDirty = true;
  sessionStarted = true;
  lastPresentedWorld = '';
  // Present the opening chapter even though the pre-start UI has already
  // synchronised the world badge to its default.
  lastWorldForSlider = '';
}

function ensureSound() {
  if (!prefs.muted) sound.start().then((ok) => {
    if (!ok && !sound.available()) {
      sound.muted = true;
      prefs.muted = true;
      savePreferences(prefs);
      updateSoundUI();
    }
  });
}

function playDemo() {
  startSession();
  ensureSound();
  hideStart();
  timeline.pause();
  playback.stop();
  director.reset();
  timeline.name = DEMO_TITLE;
  timeline.load(DEMO);
  timeline.playFrom(0);
  $('#timelineName').textContent = DEMO_TITLE;
  toast('The Unfolding begins — the tiny painting is waiting.');
  announce('The demonstration performance has started.');
}

function startDirectorMode() {
  startSession();
  ensureSound();
  hideStart();
  timeline.pause();
  playback.stop();
  director.reset();
  director.do('curtains', { open: 1 });
  director.do('lightingPreset', { preset: 'golden' });
  director.do('houseLights', { level: 0.35 });
  director.do('cameraShot', { shot: 'audience' });
  toast('The stage is yours. Call a performer, unfold the backdrop, or make it rain.');
  announce('Director mode. The stage is open and awaiting your first cue.');
}

function resumeLastSession() {
  const session = loadSession();
  if (!session) {
    toast('No saved performance is available in this browser.');
    updateResumeUI();
    return;
  }
  startSession();
  ensureSound();
  hideStart();
  timeline.pause();
  playback.stop();
  director.restore({ state: session.state, cast: session.cast, clock: session.clock });
  timeline.name = session.timeline.name;
  timeline.load(session.timeline.cues);
  timeline.seek(session.timeline.time, { rehearse: false });
  $('#timelineName').textContent = timeline.name;
  if (session.recording.events.length) {
    recorder.initial = session.recording.initial;
    recorder.events = session.recording.events;
    playback.load(recorder.events, recorder.initial);
    $('#playbackBtn').disabled = false;
    $('#playbackStopBtn').disabled = false;
    $('#saveBtn').disabled = false;
  }
  markerSignature = '';
  toast(`Resumed “${timeline.name}” from ${formatTime(session.timeline.time, true)}.`);
  announce('The saved performance has been restored.');
}

function playTimeline() {
  if (timeline.playing) {
    timeline.pause();
    toast('Cue score paused.');
    return;
  }
  const resuming = timeline.time > 0 && timeline.time < timeline.duration;
  timeline.playFrom(resuming ? timeline.time : 0);
  toast(resuming ? `Cues resume at ${formatTime(timeline.time, true)}.` : `${timeline.name} — cues running.`);
}

// --- UI bindings -----------------------------------------------------------
$('#startDemoBtn').addEventListener('click', playDemo);
$('#startDirectorBtn').addEventListener('click', startDirectorMode);
$('#resumeBtn').addEventListener('click', resumeLastSession);
$('#demoBtn').addEventListener('click', playDemo);
$('#timelinePlayBtn').addEventListener('click', playTimeline);
$('#timelinePauseBtn').addEventListener('click', () => timeline.pause());
$('#timelineStopBtn').addEventListener('click', () => {
  timeline.stop();
  toast('Cue timeline stopped.');
});
for (const button of $$('#worldButtons button')) {
  button.addEventListener('click', () => {
    director.do('setWorld', { world: button.dataset.world });
    toast(`${WORLD_LABELS[button.dataset.world]} rolls onto the stage.`);
  });
}

function bindSlider(id, fn) {
  const input = $(id);
  input.addEventListener('input', () => fn(Number(input.value)));
}

bindSlider('#curtainsSlider', (v) => director.do('curtains', { open: v }));
bindSlider('#trapsSlider', (v) => director.do('traps', { up: v }));
bindSlider('#unfoldSlider', (v) => director.do('unfold', { amount: v }));
bindSlider('#wallsSlider', (v) => director.do('wallsFade', { amount: v }));
bindSlider('#platformSlider', (v) => director.do('platform', { height: v }));
bindSlider('#scaleSlider', (v) => director.do('worldScale', { scale: v }));
bindSlider('#turntableSlider', (v) => director.do('turntable', { angle: v }));
bindSlider('#lightIntensity', (v) => director.do('lightingIntensity', { intensity: v }));

$('#lightColor').addEventListener('input', (event) => {
  director.do('lightingColor', { color: event.target.value });
});

for (const button of $$('#presetButtons button')) {
  button.addEventListener('click', () => director.do('lightingPreset', { preset: button.dataset.preset }));
}
for (const box of $$('input[data-rig]')) {
  box.addEventListener('change', () => director.do('rigToggle', { rig: box.dataset.rig, on: box.checked }));
}
for (const slider of $$('input[data-weather]')) {
  slider.addEventListener('input', () => director.do('weather', { [slider.dataset.weather]: Number(slider.value) }));
}
for (const button of $$('#cameraButtons button')) {
  button.addEventListener('click', () => director.do('cameraShot', { shot: button.dataset.shot }));
}

function targetValue() {
  const value = $('#performerTarget').value;
  return value === 'all' ? 'all' : Number(value);
}

$('#spawnBtn').addEventListener('click', () => {
  const before = director.cast.list.length;
  director.do('performerSpawn', { name: $('#performerName').value });
  const p = director.cast.list[director.cast.list.length - 1];
  if (p) toast(`${p.name} enters from the ${p.side < 0 ? 'prompt side' : 'opposite prompt'}.`);
  if (director.cast.list.length === before) toast('The company is full.');
});

$('#exitBtn').addEventListener('click', () => {
  director.do('performerExit', { id: targetValue() });
  toast('Exit through the wings.');
});

for (const button of $$('#actionButtons button')) {
  button.addEventListener('click', () => director.do('performerAction', { id: targetValue(), action: button.dataset.action }));
}
for (const button of $$('#markButtons button')) {
  button.addEventListener('click', () => {
    director.do('performerMove', { id: targetValue(), x: Number(button.dataset.x), z: Number(button.dataset.z) });
  });
}

$('#performerTarget').addEventListener('change', (event) => {
  const id = event.target.value === 'all' ? null : Number(event.target.value);
  director.do('performerSelect', { id });
});

// --- recording and playback ------------------------------------------------
$('#recordBtn').addEventListener('click', () => {
  recorder.start();
  sessionDirty = true;
  $('#recordBtn').disabled = true;
  $('#stopRecordBtn').disabled = false;
  toast('Recording the live performance. Every cue is being captured.');
});
$('#stopRecordBtn').addEventListener('click', () => {
  const events = recorder.stop();
  sessionDirty = true;
  $('#recordBtn').disabled = false;
  $('#stopRecordBtn').disabled = true;
  if (events.length) {
    playback.load(events, recorder.initial);
    $('#playbackBtn').disabled = false;
    $('#playbackStopBtn').disabled = false;
    $('#saveBtn').disabled = false;
  }
  toast(`Recording complete — ${events.length} cues over ${formatTime(recorder.duration)}.`);
});
$('#playbackBtn').addEventListener('click', () => {
  if (!playback.events.length) return;
  timeline.pause();
  playback.speed = Number($('#playbackSpeed').value);
  playback.play();
  toast(`Replaying ${playback.events.length} recorded cues.`);
});
$('#playbackStopBtn').addEventListener('click', () => {
  playback.stop();
  toast('Replay stopped.');
});
$('#playbackSpeed').addEventListener('change', (event) => {
  playback.speed = Number(event.target.value);
});
$('#saveBtn').addEventListener('click', () => {
  const blob = new Blob([recorder.toJSON('The Stage Has No Back performance')], { type: 'application/json' });
  downloadBlob(blob, `stage-performance-${Date.now()}.json`);
  toast('Performance saved as a cue file.');
});
$('#loadInput').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const data = Recorder.fromJSON(await file.text());
    playback.load(data.events, data.initial);
    recorder.events = data.events;
    recorder.initial = data.initial;
    $('#playbackBtn').disabled = false;
    $('#playbackStopBtn').disabled = false;
    $('#saveBtn').disabled = false;
    toast(`Loaded “${data.name}” — ${data.events.length} cues.`);
  } catch (error) {
    toast(`Could not load performance: ${error.message}`);
  }
  event.target.value = '';
});

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// --- choreography editor ---------------------------------------------------
$('#cueForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const at = Number($('#cueAt').value);
  const action = $('#cueAction').value;
  const value = $('#cueValue').value.trim();
  const params = cueParams(action, value);
  if (!params) {
    toast('That cue value is not valid for this action.');
    return;
  }
  timeline.add(at, action, params);
  markerSignature = '';
  toast(`Cue added at ${formatTime(at, true)}.`);
  $('#cueValue').value = '';
});

function cueParams(action, value) {
  const number = Number(value);
  switch (action) {
    case 'setWorld':
      return ['palace', 'mountains', 'coast', 'forest', 'celestial'].includes(value) ? { world: value } : null;
    case 'curtains':
      return Number.isFinite(number) ? { open: number } : null;
    case 'unfold':
    case 'traps':
    case 'wallsFade':
      return Number.isFinite(number) ? { amount: number } : null;
    case 'platform':
      return Number.isFinite(number) ? { height: number } : null;
    case 'worldScale':
      return Number.isFinite(number) ? { scale: number } : null;
    case 'turntable':
      return Number.isFinite(number) ? { angle: number } : null;
    case 'houseLights':
      return Number.isFinite(number) ? { level: number } : null;
    case 'lightingPreset':
      return ['house', 'golden', 'dawn', 'storm', 'moonlight', 'forest', 'celestial'].includes(value) ? { preset: value } : null;
    case 'lightingColor':
      return /^#[0-9a-f]{6}$/i.test(value) ? { color: value } : null;
    case 'lightingIntensity':
      return Number.isFinite(number) ? { intensity: number } : null;
    case 'weather': {
      const [key, raw] = value.split(':');
      const amount = Number(raw);
      return ['rain', 'fog', 'clouds', 'lightning', 'fireflies', 'aurora', 'stars'].includes(key) && Number.isFinite(amount)
        ? { [key]: amount }
        : null;
    }
    case 'cameraShot':
      return ['audience', 'proscenium', 'stageLeft', 'stageRight', 'crane', 'close', 'dolly', 'orbit', 'free'].includes(value)
        ? { shot: value }
        : null;
    case 'performerSpawn':
      return { name: value };
    case 'performerAction': {
      const [first, second] = value.split(':');
      const actionName = second || first;
      if (!['idle', 'walk', 'dance', 'bow', 'kneel', 'spin', 'gesture'].includes(actionName)) return null;
      if (second) {
        const person = director.cast.list.find((p) => p.name.toLowerCase() === first.toLowerCase());
        return { id: person ? person.id : 'all', action: actionName };
      }
      return { id: 'all', action: actionName };
    }
    case 'performerExit': {
      if (!value || value === 'all') return { id: 'all' };
      const person = director.cast.list.find((p) => p.name.toLowerCase() === value.toLowerCase());
      return { id: person ? person.id : 'all' };
    }
    default:
      return null;
  }
}

// --- sound, help, and presentation modes ---------------------------------
function updateSoundUI() {
  const label = sound.muted ? 'Sound off' : 'Sound on';
  for (const button of [$('#soundBtn'), $('#helpSoundBtn')]) {
    button.textContent = label;
    button.setAttribute('aria-pressed', String(!sound.muted));
  }
  $('#volumeSlider').value = sound.volume;
  $('#volumeOut').textContent = `${Math.round(sound.volume * 100)}%`;
}

function toggleSound() {
  sound.setMuted(!sound.muted);
  prefs.muted = sound.muted;
  savePreferences(prefs);
  updateSoundUI();
  toast(sound.muted ? 'The house is quiet.' : 'The house is alive with sound.');
}

function openHelp() {
  const dialog = $('#helpDialog');
  updateSessionStatus();
  if (!dialog.open) dialog.showModal();
}

function closeHelp() {
  const dialog = $('#helpDialog');
  if (dialog.open) dialog.close();
}

function armTheaterExit() {
  clearTimeout(theaterIdleTimer);
  document.body.classList.remove('theater-idle');
  if (!document.body.classList.contains('theater-mode')) return;
  theaterIdleTimer = setTimeout(() => {
    document.body.classList.add('theater-idle');
  }, 2600);
}

function setTheaterMode(on) {
  document.body.classList.toggle('theater-mode', on);
  $('#theaterBtn').setAttribute('aria-pressed', String(on));
  clearTimeout(theaterIdleTimer);
  document.body.classList.remove('theater-idle');
  if (on) {
    armTheaterExit();
    toast('Theatre mode — press F or Escape to bring the house back.');
    container.focus({ preventScroll: true });
  } else {
    $('#theaterBtn').focus({ preventScroll: true });
  }
  announce(on ? 'Theatre mode. Interface hidden.' : 'Interface restored.');
}

window.addEventListener('pointermove', () => {
  if (document.body.classList.contains('theater-mode')) armTheaterExit();
}, { passive: true });
window.addEventListener('pointerdown', () => {
  if (document.body.classList.contains('theater-mode')) armTheaterExit();
}, { passive: true });

function updateSessionStatus() {
  const has = hasSession();
  const bytes = sessionStorageBytes();
  $('#sessionStatus').textContent = has
    ? `A performance is saved in this browser (${Math.max(1, Math.round(bytes / 1024))} KB).`
    : 'No performance is currently saved in this browser.';
  $('#forgetSessionBtn').disabled = !has;
}

function updateResumeUI() {
  const session = loadSession();
  const button = $('#resumeBtn');
  button.hidden = !session;
  $('#resumeNote').hidden = !session;
  if (session) {
    $('#resumeNote').textContent = `Saved ${new Date(session.savedAt || Date.now()).toLocaleString()} · ${session.timeline.name}`;
  }
}

$('#soundBtn').addEventListener('click', toggleSound);
$('#helpSoundBtn').addEventListener('click', toggleSound);
$('#helpBtn').addEventListener('click', openHelp);
$('#closeHelpBtn').addEventListener('click', closeHelp);
$('#theaterBtn').addEventListener('click', () => setTheaterMode(!document.body.classList.contains('theater-mode')));
$('#theaterExitBtn').addEventListener('click', () => setTheaterMode(false));
$('#helpTheaterBtn').addEventListener('click', () => {
  closeHelp();
  setTheaterMode(true);
});
$('#helpDialog').addEventListener('click', (event) => {
  if (event.target === $('#helpDialog')) closeHelp();
});

$('#volumeSlider').addEventListener('input', (event) => {
  sound.setVolume(Number(event.target.value));
  prefs.volume = sound.volume;
  savePreferences(prefs);
  $('#volumeOut').textContent = `${Math.round(sound.volume * 100)}%`;
});

$('#qualitySelect').addEventListener('change', (event) => {
  prefs.quality = event.target.value;
  savePreferences(prefs);
  currentQuality = resolveQuality(prefs.quality, {
    hardwareConcurrency: navigator.hardwareConcurrency || 4,
    deviceMemory: navigator.deviceMemory || 4,
    devicePixelRatio: window.devicePixelRatio || 1,
    mobile: window.matchMedia('(max-width: 820px)').matches,
  });
  stage.setQuality(currentQuality);
  toast(`Graphics: ${currentQuality.label}.`);
});

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = typeof prefs.reducedMotion === 'boolean' ? prefs.reducedMotion : motionQuery.matches;
function applyMotionPreference() {
  stage.cameraDirector.setReducedMotion(reducedMotion);
  stage.setReducedMotion(reducedMotion);
  $('#motionToggle').checked = reducedMotion;
}
$('#motionToggle').addEventListener('change', (event) => {
  reducedMotion = event.target.checked;
  prefs.reducedMotion = reducedMotion;
  savePreferences(prefs);
  applyMotionPreference();
  toast(reducedMotion ? 'Camera motion reduced.' : 'Full cinematic camera motion restored.');
});
motionQuery.addEventListener?.('change', (event) => {
  if (typeof prefs.reducedMotion === 'boolean') return;
  reducedMotion = event.matches;
  applyMotionPreference();
});

$('#forgetSessionBtn').addEventListener('click', () => {
  clearSession();
  autoSaveEnabled = false;
  updateSessionStatus();
  updateResumeUI();
  toast('Saved performance forgotten. New work will save again on the next start.');
});

// The soundscape and scene reset together; all other cues remain audible.
director.on((event) => {
  sound.handle(event);
  if (event.action === 'reset') {
    sound.lastCurtains = null;
    sound.world = null;
  }
});

// --- interactive cue score -------------------------------------------------
function seekTimeline(time) {
  const target = timeline.seek(time, { rehearse: true });
  markerSignature = '';
  $('#playhead').style.left = `${Math.min(100, (target / Math.max(1, timeline.duration)) * 100)}%`;
  syncUI();
  announce(`Playhead at ${formatTime(target, true)} seconds.`);
}

function summarizeCue(cue) {
  const params = cue.params || {};
  const value = params.world
    ?? params.preset
    ?? params.shot
    ?? params.name
    ?? params.action
    ?? params.color
    ?? params.open
    ?? params.amount
    ?? params.height
    ?? params.up
    ?? params.scale
    ?? params.level
    ?? params.intensity
    ?? params.angle
    ?? params.id
    ?? '';
  const weatherKey = ['rain', 'fog', 'clouds', 'lightning', 'fireflies', 'aurora', 'stars'].find((key) => params[key] !== undefined);
  return weatherKey ? `${weatherKey} ${params[weatherKey]}` : String(value);
}

function renderCueList() {
  const list = $('#cueList');
  list.replaceChildren();
  if (!timeline.cues.length) {
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = 'The score is empty. Use “Capture state” to write the current stage picture, or add a cue above.';
    list.appendChild(empty);
    return;
  }
  timeline.cues.forEach((cue, index) => {
    const item = document.createElement('li');
    if (Math.abs(cue.at - timeline.time) < 0.05) item.classList.add('active');

    const time = document.createElement('span');
    time.className = 'cue-time';
    time.textContent = formatTime(cue.at, true);
    const action = document.createElement('span');
    action.className = 'cue-action';
    action.textContent = cue.action;
    const params = document.createElement('span');
    params.className = 'cue-params';
    params.textContent = summarizeCue(cue);

    const rehearse = document.createElement('button');
    rehearse.type = 'button';
    rehearse.textContent = 'Rehearse';
    rehearse.addEventListener('click', () => {
      timeline.pause();
      seekTimeline(cue.at);
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Delete';
    remove.addEventListener('click', () => {
      const removed = timeline.removeCue(index);
      if (!removed) return;
      markerSignature = '';
      renderCueList();
      toast(`Cue removed at ${formatTime(removed.at, true)}.`, {
        label: 'Undo',
        onClick: () => {
          timeline.cues.push(removed);
          timeline.cues.sort((a, b) => a.at - b.at);
          markerSignature = '';
          renderCueList();
        },
      });
    });

    item.append(time, action, params, rehearse, remove);
    list.appendChild(item);
  });
}

function toggleCueList(force = null) {
  const panel = $('#cueListPanel');
  const open = force === null ? panel.hidden : force;
  panel.hidden = !open;
  $('#cueListBtn').setAttribute('aria-expanded', String(open));
  if (open) renderCueList();
}

$('#cueListBtn').addEventListener('click', () => toggleCueList());

$('#timelineTrack').addEventListener('click', (event) => {
  if (event.target.classList.contains('cue-marker')) return;
  const rect = $('#timelineTrack').getBoundingClientRect();
  const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
  timeline.pause();
  seekTimeline(ratio * Math.max(1, timeline.duration));
});
$('#timelineTrack').addEventListener('keydown', (event) => {
  const step = event.shiftKey ? 5 : 1;
  if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
    event.preventDefault();
    seekTimeline(Math.min(timeline.duration, timeline.time + step));
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
    event.preventDefault();
    seekTimeline(Math.max(0, timeline.time - step));
  } else if (event.key === 'Home') {
    event.preventDefault();
    seekTimeline(0);
  } else if (event.key === 'End') {
    event.preventDefault();
    seekTimeline(timeline.duration);
  }
});

$('#captureCueBtn').addEventListener('click', () => {
  const at = Math.max(0, timeline.time);
  const s = director.state;
  const cues = [
    ['setWorld', { world: s.world }],
    ['curtains', { open: s.curtains }],
    ['traps', { up: s.traps }],
    ['unfold', { amount: s.unfold }],
    ['wallsFade', { amount: s.wallsFade }],
    ['platform', { height: s.platform }],
    ['worldScale', { scale: s.worldScale }],
    ['turntable', { angle: s.turntable }],
    ['lightingPreset', { preset: s.lighting.preset }],
    ['lightingColor', { color: s.lighting.color }],
    ['lightingIntensity', { intensity: s.lighting.intensity }],
    ['weather', { ...s.weather }],
    ['cameraShot', { shot: s.camera.shot }],
  ];
  cues.forEach(([action, params], index) => timeline.add(at + index * 0.001, action, params));
  markerSignature = '';
  if (!$('#cueListPanel').hidden) renderCueList();
  toast(`Captured the stage picture as ${cues.length} cues at ${formatTime(at, true)}.`);
});

$('#clearCuesBtn').addEventListener('click', () => {
  if (!timeline.cues.length) {
    toast('The cue score is already empty.');
    return;
  }
  const previous = timeline.cues.map((cue) => ({ ...cue, params: { ...cue.params } }));
  const name = timeline.name;
  timeline.clear();
  timeline.name = 'Custom choreography';
  $('#timelineName').textContent = timeline.name;
  sessionDirty = true;
  markerSignature = '';
  renderCueList();
  toast('Cue score cleared. The stage is a blank page.', {
    label: 'Undo',
    onClick: () => {
      timeline.name = name;
      timeline.load(previous);
      $('#timelineName').textContent = name;
      markerSignature = '';
      renderCueList();
    },
  });
});

// --- free camera, stage marks, capture ------------------------------------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let pointerStart = null;
let pointerLast = null;

container.addEventListener('pointerdown', (event) => {
  pointerStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
  pointerLast = { x: event.clientX, y: event.clientY };
  container.setPointerCapture?.(event.pointerId);
});
container.addEventListener('pointermove', (event) => {
  if (!pointerStart || !pointerLast || director.state.camera.shot !== 'free') return;
  const fallbackX = event.clientX - pointerLast.x;
  const fallbackY = event.clientY - pointerLast.y;
  pointerLast = { x: event.clientX, y: event.clientY };
  stage.cameraDirector.freeLook(event.movementX || fallbackX, event.movementY || fallbackY);
});
container.addEventListener('pointerup', (event) => {
  if (!pointerStart) return;
  const distance = Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y);
  pointerStart = null;
  pointerLast = null;
  if (distance > 6 || event.button !== 0) return;
  if (director.state.camera.shot === 'free' && event.shiftKey) return;
  const rect = container.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, stage.camera);
  const hit = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(floorPlane, hit)) return;
  if (Math.abs(hit.x) > 90 || hit.z > 16 || hit.z < -160) return;
  if (!director.cast.list.length) {
    toast('Call a performer to the stage first.');
    return;
  }
  director.do('performerMove', {
    id: targetValue(),
    x: Math.round(hit.x * 10) / 10,
    z: Math.round(Math.max(-80, Math.min(4, hit.z)) * 10) / 10,
  });
});

window.addEventListener('keydown', (event) => {
  const tag = event.target?.tagName;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || event.target?.isContentEditable) return;
  // Keep native keyboard activation for buttons, but let theatrical
  // shortcuts work after a control has been clicked.
  if (tag === 'BUTTON' && (event.code === 'Space' || event.code === 'Enter')) return;
  keys[event.code] = true;
  window.__stageShift = event.shiftKey;
  if ($('#helpDialog').open) return;
  if (event.key === '?' || (event.code === 'Slash' && event.shiftKey)) {
    event.preventDefault();
    openHelp();
    return;
  }
  if (event.code === 'Escape') {
    if (document.body.classList.contains('theater-mode')) setTheaterMode(false);
    else if (!$('#cueListPanel').hidden) toggleCueList(false);
    return;
  }
  if (event.code === 'KeyH') toggleConsole();
  if (event.code === 'KeyF') setTheaterMode(!document.body.classList.contains('theater-mode'));
  if (event.code === 'KeyM') toggleSound();
  if (event.code === 'Space') {
    event.preventDefault();
    if (timeline.playing) timeline.pause();
    else playTimeline();
  }
  if (event.code === 'Digit1') director.do('setWorld', { world: 'mountains' });
  if (event.code === 'Digit2') director.do('setWorld', { world: 'palace' });
  if (event.code === 'Digit3') director.do('setWorld', { world: 'coast' });
  if (event.code === 'Digit4') director.do('setWorld', { world: 'forest' });
  if (event.code === 'Digit5') director.do('setWorld', { world: 'celestial' });
});
window.addEventListener('keyup', (event) => {
  keys[event.code] = false;
  window.__stageShift = event.shiftKey;
});
window.addEventListener('blur', () => {
  for (const code of Object.keys(keys)) keys[code] = false;
});

function toggleConsole() {
  const mobile = window.matchMedia('(max-width: 820px)').matches;
  if (mobile) document.body.classList.toggle('console-open');
  else document.body.classList.toggle('console-hidden');
  $('#toggleConsoleBtn').setAttribute(
    'aria-expanded',
    String(mobile ? document.body.classList.contains('console-open') : !document.body.classList.contains('console-hidden')),
  );
}
$('#toggleConsoleBtn').addEventListener('click', toggleConsole);

$('#captureBtn').addEventListener('click', () => {
  stage.render();
  const link = document.createElement('a');
  link.href = stage.renderer.domElement.toDataURL('image/png');
  link.download = `stage-${Date.now()}.png`;
  link.click();
  toast('Frame captured.');
});

window.addEventListener('resize', () => stage.onResize());

// --- HUD sync --------------------------------------------------------------
function syncUI() {
  const s = director.state;
  $('#worldBadge').textContent = WORLD_LABELS[s.world];
  $('#cameraBadge').textContent = `CAM · ${(CAMERA_LABELS[s.camera.shot] || s.camera.shot).toUpperCase()}`;
  $('#clockBadge').textContent = formatTime(director.clock);
  $('#recordBadge').hidden = !recorder.recording;
  $('#recordBadge').innerHTML = `<span class="dot" aria-hidden="true"></span>REC ${formatTime(recorder.events.length ? recorder.events[recorder.events.length - 1].t : 0)}`;
  $('#liveBadge').classList.toggle('live', !recorder.recording);
  $('#liveBadge').innerHTML = playback.playing
    ? '<span class="dot" aria-hidden="true"></span>REPLAY'
    : '<span class="dot" aria-hidden="true"></span>LIVE';
  $('#companyCount').textContent = director.cast.list.length
    ? `${director.cast.list.length} on stage: ${director.cast.list.map((p) => `${p.name} (${p.action})`).join(', ')}.`
    : 'No performers on stage.';

  for (const button of $$('#worldButtons button')) button.classList.toggle('active', button.dataset.world === s.world);
  for (const button of $$('#presetButtons button')) button.classList.toggle('active', button.dataset.preset === s.lighting.preset);
  for (const button of $$('#cameraButtons button')) {
    const active = button.dataset.shot === s.camera.shot;
    button.classList.toggle('active', active);
    if (active && CAMERA_LABELS[button.dataset.shot]) button.title = CAMERA_LABELS[button.dataset.shot];
  }

  const sliderMap = {
    '#curtainsSlider': [s.curtains, (v) => v.toFixed(2)],
    '#trapsSlider': [s.traps, (v) => v.toFixed(2)],
    '#unfoldSlider': [s.unfold, (v) => v.toFixed(2)],
    '#wallsSlider': [s.wallsFade, (v) => v.toFixed(2)],
    '#platformSlider': [s.platform, (v) => v.toFixed(2)],
    '#scaleSlider': [s.worldScale, (v) => v.toFixed(2)],
    '#turntableSlider': [s.turntable, (v) => `${Math.round(v)}°`],
    '#lightIntensity': [s.lighting.intensity, (v) => v.toFixed(2)],
  };
  for (const [selector, [value, format]] of Object.entries(sliderMap)) {
    const input = $(selector);
    if (document.activeElement !== input) input.value = value;
    const out = input.parentElement.querySelector('output');
    if (out) out.textContent = format(value);
  }
  $('#lightColor').value = s.lighting.color;

  for (const slider of $$('input[data-weather]')) {
    const value = s.weather[slider.dataset.weather];
    if (document.activeElement !== slider) slider.value = value;
    const out = slider.parentElement.querySelector('output');
    if (out) out.textContent = value.toFixed(2);
  }

  const target = $('#performerTarget');
  const selected = target.value;
  const nextCastSignature = director.cast.list.map((p) => `${p.id}:${p.name}:${p.action}`).join('|');
  if (nextCastSignature !== castUISignature) {
    castUISignature = nextCastSignature;
    target.innerHTML = '<option value="all">Whole company</option>';
    for (const p of director.cast.list) {
      const option = document.createElement('option');
      option.value = String(p.id);
      option.textContent = `${p.name} · ${p.action}`;
      target.appendChild(option);
    }
  }
  if (selected !== 'all' && director.cast.list.some((p) => String(p.id) === selected)) target.value = selected;
  else if (s.selectedPerformer && director.cast.list.some((p) => p.id === s.selectedPerformer)) target.value = String(s.selectedPerformer);
  else target.value = 'all';

  if (s.world !== lastWorldForSlider) {
    lastWorldForSlider = s.world;
    document.body.dataset.world = s.world;
    if (sessionStarted && lastPresentedWorld !== s.world) {
      lastPresentedWorld = s.world;
      showWorldCard(s.world);
    }
  }

  const signature = `${timeline.cues.length}:${timeline.duration}:${timeline.cues.map((c) => c.at + c.action + JSON.stringify(c.params)).join('|')}`;
  if (signature !== markerSignature) {
    markerSignature = signature;
    if (autoSaveEnabled) sessionDirty = true;
    renderMarkers();
    if (!$('#cueListPanel').hidden) renderCueList();
  }
  const duration = Math.max(1, timeline.duration);
  $('#playhead').style.left = `${Math.min(100, (timeline.time / duration) * 100)}%`;
  $('#timelineTime').textContent = `${formatTime(timeline.time, true)} / ${formatTime(duration, true)}`;
  const track = $('#timelineTrack');
  track.setAttribute('aria-valuemax', String(Math.max(1, Math.round(timeline.duration))));
  track.setAttribute('aria-valuenow', String(Math.round(timeline.time)));
  track.setAttribute('aria-valuetext', `${formatTime(timeline.time, true)} of ${formatTime(timeline.duration, true)}`);
  if ($('#helpDialog').open) updateSessionStatus();
  $('#timelinePlayBtn').textContent = timeline.playing ? 'Pause cues' : 'Play cues';
  $('#recordStatus').textContent = recorder.recording
    ? `Recording — ${recorder.events.length} cues captured.`
    : playback.playing
      ? `Replaying — ${playback.index} / ${playback.events.length} cues.`
      : playback.events.length
        ? `Ready: ${playback.events.length} recorded cues, ${formatTime(playback.duration)}.`
        : 'Recorder idle. The whole show is an instrument — play it live or choreograph it.';
}

function renderMarkers() {
  const host = $('#timelineMarkers');
  host.innerHTML = '';
  const duration = Math.max(1, timeline.duration);
  // Group cues that share a beat so a captured stage picture becomes one
  // readable marker rather than a stack of unclickable slivers.
  const groups = new Map();
  for (const [index, cue] of timeline.cues.entries()) {
    const key = Math.round(cue.at * 100) / 100;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ cue, index });
  }
  for (const [at, group] of groups) {
    const cue = group[0].cue;
    const marker = document.createElement('button');
    marker.type = 'button';
    const kind = cue.action.startsWith('performer') ? 'performer' : cue.action.startsWith('lighting') ? 'light' : cue.action === 'cameraShot' ? 'camera' : cue.action === 'setWorld' ? 'world' : '';
    marker.className = `cue-marker ${kind}`;
    marker.style.left = `${Math.min(100, (at / duration) * 100)}%`;
    if (group.length > 1) marker.dataset.count = String(group.length);
    marker.title = group.length > 1
      ? `${formatTime(at, true)} · ${group.length} cues\n${group.map(({ cue: c }) => `${c.action} ${summarizeCue(c)}`).join('\n')}`
      : `${formatTime(at, true)} · ${cue.action} ${JSON.stringify(cue.params)}`;
    marker.setAttribute('aria-label', group.length > 1
      ? `${formatTime(at, true)}, ${group.length} cues`
      : `Cue ${group[0].index + 1}: ${formatTime(at, true)}, ${cue.action} ${summarizeCue(cue)}`);
    marker.addEventListener('click', (event) => {
      event.stopPropagation();
      timeline.pause();
      seekTimeline(at);
      if (!$('#cueListPanel').hidden) renderCueList();
    });
    host.appendChild(marker);
  }
}

function updateFreeCamera(dt) {
  if (director.state.camera.shot !== 'free') return;
  const forward = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  const right = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  const up = (keys.KeyE ? 1 : 0) - (keys.KeyQ ? 1 : 0);
  stage.cameraDirector.freeMove(forward, right, up, dt);
}

// --- runtime resilience and session continuity ----------------------------
stage.onContextLost = () => {
  sound.suspend();
  showSystemBanner('Graphics interrupted', 'The browser lost the graphics context. The picture and sound are paused; the performance clock continues and the view returns if the context is restored.');
  announce('Graphics interrupted. The stage picture and sound are paused.');
};
stage.onContextRestored = () => {
  if (!sound.muted) sound.resume();
  hideSystemBanner();
  toast('Graphics restored. The performance continues.');
  announce('Graphics restored.');
};
$('#bannerReloadBtn').addEventListener('click', () => window.location.reload());
$('#bannerDismissBtn').addEventListener('click', () => {
  hideSystemBanner();
  if (runtimeFault) runtimeFault = false;
});

function buildSession() {
  return {
    version: 1,
    state: director.state,
    cast: director.cast.list,
    clock: director.clock,
    timeline: {
      name: timeline.name,
      cues: timeline.cues,
      time: timeline.time,
    },
    recording: {
      name: 'Autosaved performance',
      initial: recorder.initial,
      events: recorder.events,
    },
  };
}

function saveCurrentSession({ force = false } = {}) {
  if (!autoSaveEnabled) return false;
  if (!force && !sessionDirty) return false;
  const ok = saveSession(buildSession());
  if (ok) {
    sessionDirty = false;
    sessionSavedAt = Date.now();
    sessionSaveWarned = false;
    if ($('#helpDialog').open) updateSessionStatus();
    updateResumeUI();
  } else if (!sessionSaveWarned) {
    sessionSaveWarned = true;
    toast('Browser storage is unavailable or full. Download a performance file to keep this show.');
  }
  return ok;
}

director.on(() => { sessionDirty = true; });

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    sound.suspend();
    saveCurrentSession({ force: true });
  } else {
    sound.resume();
    lastFrame = performance.now();
    frameMonitor.reset();
  }
});
window.addEventListener('beforeunload', () => saveCurrentSession({ force: true }));
window.addEventListener('pagehide', () => saveCurrentSession({ force: true }));

const debugEnabled = new URLSearchParams(window.location.search).has('debug');
$('#debugBadge').hidden = !debugEnabled;
if (debugEnabled) {
  window.STAGE_DEBUG = {
    get quality() { return currentQuality; },
    get frameMonitor() { return frameMonitor; },
  };
}
let debugTimer = 0;

// --- the eternal performance loop -----------------------------------------
function frame(now) {
  if (runtimeFault) {
    requestAnimationFrame(frame);
    return;
  }
  const rawDt = Math.max(0, (now - lastFrame) / 1000);
  const dt = Math.min(0.05, rawDt);
  lastFrame = now;

  try {
    if (app.testing) {
      requestAnimationFrame(frame);
      return;
    }

    if (timeline.playing) timeline.tick(dt);
    if (playback.playing) playback.tick(dt);
    updateFreeCamera(dt);
    director.tick(dt);
    stage.update(dt);
    stage.render();
    sound.update(director.state, { lightning: stage.lightningFlash });

    if (frameMonitor.sample(Math.min(rawDt, 0.25)) && prefs.quality === 'auto') {
      const lower = nextLowerQuality(currentQuality.tier);
      if (lower) {
        currentQuality = resolveQuality(lower, {
          hardwareConcurrency: navigator.hardwareConcurrency || 4,
          deviceMemory: navigator.deviceMemory || 4,
          devicePixelRatio: window.devicePixelRatio || 1,
          mobile: window.matchMedia('(max-width: 820px)').matches,
        });
        stage.setQuality(currentQuality);
        // Start a fresh observation window so one sustained slow period can
        // step high → balanced → performance without a second toast storm.
        frameMonitor.reset();
        toast(`Frame pacing is tight — graphics eased to ${currentQuality.label}.`);
        announce(`Graphics quality adjusted to ${currentQuality.label} for smoother playback.`);
      }
    }

    uiTimer += dt;
    if (uiTimer > 0.1) {
      uiTimer = 0;
      syncUI();
    }
    debugTimer += rawDt;
    if (debugTimer > 0.5) {
      debugTimer = 0;
      if (debugEnabled) {
        const info = stage.renderInfo || stage.renderer.info.render;
        $('#debugBadge').textContent = `${frameMonitor.fps} FPS · ${info?.calls || 0} calls · ${Math.round((info?.triangles || 0) / 1000)}k tris`;
      }
      if (sessionDirty && performance.now() - sessionSavedAt > 1500) saveCurrentSession();
    }
  } catch (error) {
    runtimeFault = true;
    console.error(error);
    showSystemBanner('The performance hit a fault', `${error.message}. You can reload the stage or dismiss this message to retry the current frame.`);
    announce('The performance hit a fault. A recovery message is available.');
  }
  requestAnimationFrame(frame);
}

stage.setQuality(currentQuality);
$('#qualitySelect').value = prefs.quality;
applyMotionPreference();
updateSoundUI();
updateResumeUI();
updateSessionStatus();
syncUI();
requestAnimationFrame(frame);

// Optional live verification: open the instrument with ?selftest=1
if (new URLSearchParams(window.location.search).has('selftest')) {
  import('./js/selftest.js')
    .then(({ runSelfTest }) => runSelfTest(app))
    .catch((error) => {
      const panel = $('#selfTestPanel');
      panel.hidden = false;
      $('#selfTestSummary').textContent = `Self-test failed to start: ${error.stack || error}`;
    });
}
