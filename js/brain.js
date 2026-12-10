// js/brain.js — The Director.
//
// A pure-JS state machine with no Three.js and no DOM dependency. Every
// control in the console, every cue in the demo choreography, and every
// recorded performance speaks this one language of actions. The 3D layer
// is a pure function of this state, which is what makes recording and
// playback exact: replay the actions and the stage replays the show.

export const WORLDS = ['palace', 'mountains', 'coast', 'forest', 'celestial'];

export const WORLD_LABELS = {
  palace: 'The Opulent Palace',
  mountains: 'The Mountain Landscape',
  coast: 'The Storm Coastline',
  forest: 'The Dream Forest',
  celestial: 'The Celestial Stage',
};

export const LIGHTING_PRESETS = [
  'house', 'golden', 'dawn', 'storm', 'moonlight', 'forest', 'celestial',
];

// The key-light colour that belongs to each lighting state. Choosing a
// preset also chooses its colour; the colour picker is an explicit override.
export const LIGHTING_PRESET_COLORS = {
  house: '#ffd9a0',
  golden: '#ffc06a',
  dawn: '#ffd2a1',
  storm: '#a9c2e8',
  moonlight: '#9fc0ff',
  forest: '#b6ffc9',
  celestial: '#cfd8ff',
};

export const DIRECTOR_ACTIONS = [
  'reset', 'setWorld', 'curtains', 'turntable', 'platform', 'traps',
  'unfold', 'wallsFade', 'worldScale', 'houseLights', 'lightingPreset',
  'lightingColor', 'lightingIntensity', 'rigToggle', 'weather',
  'cameraShot', 'performerSpawn', 'performerAction', 'performerMove',
  'performerExit', 'performerSelect',
];

export const CAMERA_SHOTS = [
  'audience', 'proscenium', 'stageLeft', 'stageRight',
  'crane', 'close', 'dolly', 'orbit', 'free',
];

export const CAMERA_LABELS = {
  audience: 'Audience',
  proscenium: 'Proscenium',
  stageLeft: 'Stage Left',
  stageRight: 'Stage Right',
  crane: 'Crane',
  close: 'Close on Performer',
  dolly: 'Dolly Into the World',
  orbit: 'Slow Orbit',
  free: 'Free Look',
};

export const PERFORMER_ACTIONS = [
  'idle', 'walk', 'dance', 'bow', 'kneel', 'spin', 'gesture',
];

export const WEATHER_KEYS = [
  'rain', 'fog', 'clouds', 'lightning', 'fireflies', 'aurora', 'stars',
];

export const ROSTER = [
  { name: 'Aurelia', costume: '#b03040', hat: 'crown' },
  { name: 'Celeste', costume: '#2a5fa8', hat: 'brim' },
  { name: 'Bram', costume: '#3a7a3a', hat: 'cap' },
  { name: 'Elowen', costume: '#7a4aa8', hat: 'hood' },
  { name: 'Dorian', costume: '#c8862a', hat: 'brim' },
  { name: 'Felix', costume: '#2a9a9a', hat: 'cap' },
];

// Formation slots used when an action targets the whole cast ("all").
export const FORMATION = [
  [0, -4], [-3.5, -2], [3.5, -2], [-6, -6], [6, -6], [0, -8],
];

// Each world carries its own default lighting and weather, applied when
// the world is called to the stage. The director may override afterwards.
export const WORLD_DEFAULTS = {
  palace: {
    preset: 'golden',
    weather: { rain: 0, fog: 0.04, clouds: 0.10, lightning: 0, fireflies: 0, aurora: 0, stars: 0.1 },
  },
  mountains: {
    preset: 'dawn',
    weather: { rain: 0, fog: 0.08, clouds: 0.50, lightning: 0, fireflies: 0, aurora: 0, stars: 0.2 },
  },
  coast: {
    preset: 'storm',
    weather: { rain: 1, fog: 0.22, clouds: 0.90, lightning: 1, fireflies: 0, aurora: 0, stars: 0 },
  },
  forest: {
    preset: 'forest',
    weather: { rain: 0, fog: 0.32, clouds: 0.20, lightning: 0, fireflies: 1, aurora: 0, stars: 0.4 },
  },
  celestial: {
    preset: 'celestial',
    weather: { rain: 0, fog: 0.02, clouds: 0.30, lightning: 0, fireflies: 0, aurora: 1, stars: 1 },
  },
};

function clamp01(v) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}

function deepCopy(value) {
  return JSON.parse(JSON.stringify(value));
}

// ---------------------------------------------------------------------------
// Cast — the performers, as pure data. The 3D layer renders them.
// ---------------------------------------------------------------------------
export class Cast {
  constructor() {
    this.list = [];
    this.nextId = 1;
  }

  spawn(name) {
    const def =
      ROSTER.find((r) => r.name === name) ||
      ROSTER[(this.nextId - 1) % ROSTER.length];
    const side = this.list.length % 2 === 0 ? -1 : 1;
    const slot = FORMATION[this.list.length % FORMATION.length];
    const slotX = slot[0] === 0 ? side * 2 : Math.abs(slot[0]) * side + side * 2;
    const performer = {
      id: this.nextId++,
      name: def.name,
      costume: def.costume,
      hat: def.hat,
      side,
      x: side * 13, // enter from the wings
      z: -2,
      tx: slotX,
      tz: slot[1],
      action: 'walk',
      queuedAction: null,
      moving: true,
      exiting: false,
      speed: 3.4,
    };
    this.list.push(performer);
    return performer;
  }

  get(id) {
    return this.list.find((p) => p.id === id) || null;
  }

  targets(idOrAll) {
    if (idOrAll === 'all') return this.list;
    const one = this.get(idOrAll);
    return one ? [one] : [];
  }

  setAction(idOrAll, action) {
    if (!PERFORMER_ACTIONS.includes(action)) return;
    for (const p of this.targets(idOrAll)) {
      // If they are still entering, queue the direction so it lands on
      // the mark. Otherwise the action takes effect immediately.
      if (p.action === 'walk' && p.moving && action !== 'walk') {
        p.queuedAction = action;
        continue;
      }
      p.action = action;
      p.queuedAction = null;
      p.moving = false;
    }
  }

  moveTo(idOrAll, x, z) {
    const list = this.targets(idOrAll);
    list.forEach((p, i) => {
      const slot = idOrAll === 'all' ? FORMATION[i % FORMATION.length] : [0, 0];
      p.tx = (Number.isFinite(Number(x)) ? Number(x) : 0) + slot[0];
      p.tz = (Number.isFinite(Number(z)) ? Number(z) : -4) + slot[1];
      p.exiting = false;
      p.action = 'walk';
      p.queuedAction = null;
      p.moving = true;
    });
  }

  exit(idOrAll) {
    for (const p of this.targets(idOrAll)) {
      p.tx = p.side * 20; // back out through the wing they entered by
      p.tz = -2;
      p.exiting = true;
      p.action = 'walk';
      p.queuedAction = null;
      p.moving = true;
    }
  }

  tick(dt) {
    for (const p of this.list) {
      if (p.action !== 'walk') {
        p.moving = false;
        continue;
      }
      const dx = p.tx - p.x;
      const dz = p.tz - p.z;
      const dist = Math.hypot(dx, dz);
      const step = p.speed * dt;
      if (dist <= step) {
        p.x = p.tx;
        p.z = p.tz;
        p.moving = false;
        if (p.exiting) p._remove = true;
        else if (p.queuedAction) {
          p.action = p.queuedAction;
          p.queuedAction = null;
        } else {
          p.action = 'idle';
        }
      } else {
        p.x += (dx / dist) * step;
        p.z += (dz / dist) * step;
        p.moving = true;
      }
    }
    this.list = this.list.filter((p) => !p._remove);
  }

  clear() {
    this.list = [];
  }
}

// ---------------------------------------------------------------------------
// Director — the single source of truth for the whole instrument.
// ---------------------------------------------------------------------------
export class Director {
  constructor() {
    this.clock = 0;
    this.cast = new Cast();
    this.listeners = new Set();
    this.state = Director.initialState();
  }

  static isKnownAction(action) {
    return DIRECTOR_ACTIONS.includes(action);
  }

  static initialState() {
    return {
      world: 'mountains',
      curtains: 0, // 0 closed, 1 open
      turntable: 0, // degrees
      platform: 0, // 0 lowered, 1 raised
      traps: 0, // 0 sunk, 1 risen
      unfold: 0, // 0 tiny painting, 1 living world
      wallsFade: 0, // 0 auditorium solid, 1 dissolved
      worldScale: 1, // 0.5 miniature ... 2 monumental
      houseLights: 1,
      lighting: {
        preset: 'house',
        color: '#ffd9a0',
        intensity: 1,
        rigs: { key: true, back: true, foot: true, house: true },
      },
      weather: { rain: 0, fog: 0.06, clouds: 0.2, lightning: 0, fireflies: 0, aurora: 0, stars: 0.3 },
      camera: { shot: 'audience' },
      selectedPerformer: null,
    };
  }

  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(event) {
    for (const fn of this.listeners) fn(event);
  }

  tick(dt) {
    this.clock += dt;
    this.cast.tick(dt);
  }

  reset() {
    this.clock = 0;
    this.state = Director.initialState();
    this.cast.clear();
    const event = { t: this.clock, action: 'reset', params: {} };
    this.emit(event);
    return event;
  }

  snapshot() {
    return deepCopy({ state: this.state, cast: this.list ? this.list : this.cast.list, clock: this.clock });
  }

  restore(snap) {
    if (!snap || !snap.state) return;
    this.state = deepCopy(snap.state);
    this.cast.list = deepCopy(snap.cast || []);
    this.cast.nextId = this.cast.list.reduce((m, p) => Math.max(m, p.id + 1), 1);
    if (Number.isFinite(snap.clock)) this.clock = snap.clock;
    this.emit({ t: this.clock, action: 'reset', params: {} });
  }

  // Apply one action. Returns the emitted event, or null for unknown actions.
  do(action, params = {}, opts = {}) {
    const s = this.state;
    switch (action) {
      case 'reset':
        return this.reset();

      case 'setWorld': {
        if (!WORLDS.includes(params.world)) return null;
        s.world = params.world;
        const defaults = WORLD_DEFAULTS[params.world];
        s.lighting.preset = defaults.preset;
        s.lighting.color = LIGHTING_PRESET_COLORS[defaults.preset];
        Object.assign(s.weather, defaults.weather);
        break;
      }

      case 'curtains':
        s.curtains = clamp01(params.open ?? params.amount ?? 0);
        break;

      case 'turntable':
        if (Number.isFinite(Number(params.angle))) s.turntable = Number(params.angle);
        else if (Number.isFinite(Number(params.delta))) s.turntable += Number(params.delta);
        else return null;
        break;

      case 'platform':
        s.platform = clamp01(params.height ?? 0);
        break;

      case 'traps':
        s.traps = clamp01(params.up ?? 0);
        break;

      case 'unfold':
        s.unfold = clamp01(params.amount ?? 0);
        break;

      case 'wallsFade':
        s.wallsFade = clamp01(params.amount ?? 0);
        break;

      case 'worldScale': {
        const scale = params.scale === undefined ? 1 : Number(params.scale);
        if (!Number.isFinite(scale)) return null;
        s.worldScale = Math.min(2, Math.max(0.5, scale));
        break;
      }

      case 'houseLights':
        s.houseLights = clamp01(params.level ?? 0);
        break;

      case 'lightingPreset':
        if (!LIGHTING_PRESETS.includes(params.preset)) return null;
        s.lighting.preset = params.preset;
        s.lighting.color = LIGHTING_PRESET_COLORS[params.preset];
        break;

      case 'lightingColor':
        if (typeof params.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(params.color)) return null;
        s.lighting.color = params.color;
        break;

      case 'lightingIntensity': {
        const intensity = params.intensity === undefined ? 1 : Number(params.intensity);
        if (!Number.isFinite(intensity)) return null;
        s.lighting.intensity = Math.min(2, Math.max(0, intensity));
        break;
      }

      case 'rigToggle':
        if (typeof params.rig === 'string' && Object.hasOwn(s.lighting.rigs, params.rig)) s.lighting.rigs[params.rig] = !!params.on;
        break;

      case 'weather':
        for (const key of WEATHER_KEYS) {
          if (params[key] !== undefined) s.weather[key] = clamp01(params[key]);
        }
        break;

      case 'cameraShot':
        if (!CAMERA_SHOTS.includes(params.shot)) return null;
        s.camera.shot = params.shot;
        break;

      case 'performerSpawn':
        this.cast.spawn(params.name);
        break;

      case 'performerAction':
        this.cast.setAction(params.id ?? 'all', params.action);
        break;

      case 'performerMove':
        this.cast.moveTo(params.id ?? 'all', params.x ?? 0, params.z ?? -4);
        break;

      case 'performerExit':
        this.cast.exit(params.id ?? 'all');
        break;

      case 'performerSelect':
        s.selectedPerformer = params.id ?? null;
        break;

      default:
        return null;
    }

    const event = { t: this.clock, action, params: deepCopy(params), fromPlayback: !!opts.fromPlayback };
    this.emit(event);
    return event;
  }
}

