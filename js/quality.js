// js/quality.js — Sensible graphics quality and frame diagnostics.
//
// Quality selection is a pure function so it can be tested and explained.
// The renderer is still verified in a real browser; this module decides
// conservative initial budgets and adapts them when sustained frame times
// show that the audience's device is struggling.

export const QUALITY_PRESETS = {
  high: { pixelRatio: 2, shadows: true, particles: 1, label: 'High' },
  medium: { pixelRatio: 1.5, shadows: true, particles: 0.7, label: 'Balanced' },
  low: { pixelRatio: 1, shadows: false, particles: 0.4, label: 'Performance' },
};

export function detectQuality({ hardwareConcurrency = 4, deviceMemory = 4, devicePixelRatio = 1, mobile = false } = {}) {
  let tier = 'high';
  if (mobile || hardwareConcurrency <= 4 || deviceMemory <= 4) tier = 'medium';
  if (hardwareConcurrency <= 2 || deviceMemory <= 2 || (mobile && devicePixelRatio > 2.5)) tier = 'low';
  const preset = QUALITY_PRESETS[tier];
  return { tier, ...preset, pixelRatio: Math.min(devicePixelRatio || 1, preset.pixelRatio) };
}

export function resolveQuality(preference, environment) {
  if (preference && QUALITY_PRESETS[preference]) return { tier: preference, ...QUALITY_PRESETS[preference], pixelRatio: Math.min(environment.devicePixelRatio || 1, QUALITY_PRESETS[preference].pixelRatio) };
  return detectQuality(environment);
}

export class FrameMonitor {
  constructor({ windowMs = 2500, slowFrameMs = 1000 / 28 } = {}) {
    this.windowMs = windowMs;
    this.slowFrameMs = slowFrameMs;
    this.reset();
  }

  reset() {
    this.samples = [];
    this.totalMs = 0;
    this.slowFrames = 0;
    this.degradeSuggested = false;
  }

  sample(dtSeconds) {
    const ms = Math.max(0, dtSeconds * 1000);
    this.samples.push(ms);
    this.totalMs += ms;
    if (ms > this.slowFrameMs) this.slowFrames++;
    while (this.totalMs > this.windowMs && this.samples.length > 1) {
      const removed = this.samples.shift();
      this.totalMs -= removed;
      if (removed > this.slowFrameMs) this.slowFrames--;
    }
    // Degrade for either a sustained slow-frame pattern or a low mean rate.
    // The mean check matters on throttled/software renderers, where rAF
    // timestamps can alternate between short and very long intervals.
    if (this.totalMs >= this.windowMs * 0.75 && this.samples.length >= 8) {
      const slowRatio = this.slowFrames / this.samples.length;
      const averageMs = this.totalMs / this.samples.length;
      this.degradeSuggested = slowRatio > 0.35 || averageMs > this.slowFrameMs;
    }
    return this.degradeSuggested;
  }

  get fps() {
    if (!this.totalMs || !this.samples.length) return 0;
    return Math.round((this.samples.length * 1000) / this.totalMs);
  }

  get averageMs() {
    return this.samples.length ? this.totalMs / this.samples.length : 0;
  }
}

export function nextLowerQuality(tier) {
  if (tier === 'high') return 'medium';
  if (tier === 'medium') return 'low';
  return null;
}
