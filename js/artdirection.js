// js/artdirection.js — The visual law of the five impossible worlds.
//
// The theatre stays one coherent object while each world receives its own
// restrained photographic treatment: exposure, colour separation, bloom,
// atmospheric horizon and a short environmental inscription. These are
// presentation values only. Director state remains the source of truth.

export const WORLD_CHAPTERS = {
  mountains: {
    number: 'I',
    title: 'The Living Landscape',
    inscription: 'The horizon was painted first. Someone forgot to stop.',
  },
  palace: {
    number: 'II',
    title: 'The Gilded Hall',
    inscription: 'Every door is painted shut. Every window opens onto morning.',
  },
  coast: {
    number: 'III',
    title: 'The Storm Coast',
    inscription: 'The light turns. The sea does not answer.',
  },
  forest: {
    number: 'IV',
    title: 'The Dreaming Forest',
    inscription: 'The oldest trees lean closer when you speak.',
  },
  celestial: {
    number: 'V',
    title: 'The Celestial Engine',
    inscription: 'Above the stage, something is still counting.',
  },
};

// Tint values are multipliers around neutral. They intentionally stay close
// to 1: the worlds should feel photographed by one instrument, not filtered
// into unrelated games.
export const WORLD_LOOKS = {
  mountains: {
    exposure: 1.04,
    saturation: 1.045,
    contrast: 1.035,
    bloom: 0.2,
    vignette: 0.23,
    shadowTint: [0.94, 0.985, 1.055],
    highlightTint: [1.055, 1.018, 0.94],
    horizon: '#f2d6ae',
    cloud: '#f4f1e8',
    sun: '#fff0cf',
    sunDirection: [-0.38, 0.52, -0.76],
    haze: 0.18,
  },
  palace: {
    exposure: 1.01,
    saturation: 1.07,
    contrast: 1.04,
    bloom: 0.25,
    vignette: 0.29,
    shadowTint: [0.96, 0.92, 1.025],
    highlightTint: [1.075, 1.005, 0.885],
    horizon: '#d49a58',
    cloud: '#e8cda6',
    sun: '#ffe0a3',
    sunDirection: [0.24, 0.34, -0.91],
    haze: 0.12,
  },
  coast: {
    exposure: 0.99,
    saturation: 0.94,
    contrast: 1.06,
    bloom: 0.15,
    vignette: 0.27,
    shadowTint: [0.885, 0.975, 1.075],
    highlightTint: [0.97, 1.005, 1.035],
    horizon: '#a8bdc9',
    cloud: '#65727e',
    sun: '#dcecff',
    sunDirection: [-0.58, 0.24, -0.78],
    haze: 0.3,
  },
  forest: {
    exposure: 0.96,
    saturation: 1.055,
    contrast: 1.05,
    bloom: 0.3,
    vignette: 0.31,
    shadowTint: [0.87, 1.015, 0.94],
    highlightTint: [0.96, 1.055, 0.965],
    horizon: '#86b79a',
    cloud: '#87a796',
    sun: '#d5ffd8',
    sunDirection: [0.42, 0.62, -0.66],
    haze: 0.24,
  },
  celestial: {
    exposure: 1.0,
    saturation: 1.1,
    contrast: 1.05,
    bloom: 0.38,
    vignette: 0.33,
    shadowTint: [0.885, 0.865, 1.1],
    highlightTint: [1.035, 0.965, 1.11],
    horizon: '#6c55a8',
    cloud: '#8b79b8',
    sun: '#e4dcff',
    sunDirection: [0.18, 0.72, -0.67],
    haze: 0.2,
  },
};

export const POST_PRESETS = {
  high: {
    enabled: true,
    hdr: true,
    samples: 4,
    bloomScale: 0.5,
    bloomScaleFactor: 1,
    grain: 0.006,
  },
  medium: {
    enabled: true,
    hdr: true,
    samples: 0,
    bloomScale: 0.4,
    bloomScaleFactor: 0.78,
    grain: 0.0035,
  },
  low: {
    enabled: true,
    hdr: false,
    samples: 0,
    bloomScale: 0.25,
    bloomScaleFactor: 0,
    grain: 0,
  },
};

export function postSettingsFor(tier, { supported = true, reducedMotion = false } = {}) {
  const preset = POST_PRESETS[tier] || POST_PRESETS.high;
  if (!supported) {
    return { ...POST_PRESETS.low, enabled: false, reason: 'webgl2-float-unavailable' };
  }
  return {
    ...preset,
    // Grain is spatial rather than temporal; reduced motion only removes the
    // last trace of texture movement and keeps the photographic grade.
    grain: reducedMotion ? 0 : preset.grain,
    reason: preset.bloomScaleFactor === 0 ? 'graded-performance-composite' : 'cinematic-composite',
  };
}

export function lookFor(world) {
  return WORLD_LOOKS[world] || WORLD_LOOKS.mountains;
}

export function copyLook(world) {
  const source = lookFor(world);
  return {
    ...source,
    shadowTint: [...source.shadowTint],
    highlightTint: [...source.highlightTint],
    sunDirection: [...source.sunDirection],
  };
}

export function blendLook(current, target, amount) {
  const t = Math.min(1, Math.max(0, amount));
  const mix = (a, b) => a + (b - a) * t;
  current.exposure = mix(current.exposure, target.exposure);
  current.saturation = mix(current.saturation, target.saturation);
  current.contrast = mix(current.contrast, target.contrast);
  current.bloom = mix(current.bloom, target.bloom);
  current.vignette = mix(current.vignette, target.vignette);
  current.haze = mix(current.haze, target.haze);
  for (const key of ['shadowTint', 'highlightTint', 'sunDirection']) {
    for (let i = 0; i < 3; i++) current[key][i] = mix(current[key][i], target[key][i]);
  }
  return current;
}