// js/audio.js — A procedural theatrical soundscape.
//
// No samples, no downloads. Wind and rain come from filtered noise, the
// worlds share a slowly breathing drone, curtains move with a cloth-like
// whoosh, and lightning arrives as a low synthesized roll. The soundscape
// listens to the same Director actions as the stage, so a recorded
// performance is also an audible performance.

const WORLD_DRONES = {
  mountains: [98, 147, 196],
  palace: [110, 165, 220],
  coast: [73.4, 110, 146.8],
  forest: [146.8, 220, 293.7],
  celestial: [65.4, 98, 196],
};

const CHIME_SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];

function releaseOnEnd(source, ...nodes) {
  source.onended = () => {
    for (const node of [source, ...nodes]) {
      try { node.disconnect?.(); } catch (error) { /* already disconnected */ }
    }
  };
}

export class Soundscape {
  constructor({ muted = false, volume = 0.7, AudioContextImpl = null } = {}) {
    this.muted = !!muted;
    this.volume = Math.min(1, Math.max(0, volume));
    this.AudioContextImpl = AudioContextImpl;
    this.ctx = null;
    this.started = false;
    this.nodes = null;
    this.world = null;
    this.lastLightning = 0;
    this.lastCurtains = null;
  }

  available() {
    if (this.AudioContextImpl) return true;
    return typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
  }

  async start() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !this.muted) {
        try { await this.ctx.resume(); } catch (error) { /* gesture may be required */ }
      }
      return this.ctx.state !== 'closed';
    }
    const Impl = this.AudioContextImpl || (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext));
    if (!Impl) return false;
    try {
      const ctx = new Impl();
      this.ctx = ctx;
      this.buildGraph(ctx);
      this.started = true;
      this.applyMaster(0.4);
      if (ctx.state === 'suspended') {
        try { await ctx.resume(); } catch (error) { /* wait for gesture */ }
      }
      return true;
    } catch (error) {
      this.ctx = null;
      this.started = false;
      return false;
    }
  }

  buildGraph(ctx) {
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    const ambience = ctx.createGain();
    ambience.gain.value = 0.85;
    ambience.connect(master);

    const noiseBuffer = this.makeNoise(ctx, 3);

    const wind = ctx.createBufferSource();
    wind.buffer = noiseBuffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 0.4;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    wind.connect(windFilter).connect(windGain).connect(ambience);
    wind.start();

    const rain = ctx.createBufferSource();
    rain.buffer = noiseBuffer;
    rain.loop = true;
    rain.playbackRate.value = 1.37;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1300;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    rain.connect(rainFilter).connect(rainGain).connect(ambience);
    rain.start();

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;
    droneGain.connect(ambience);
    const drone = (WORLD_DRONES.mountains || [98, 147, 196]).map((frequency, index) => {
      const osc = ctx.createOscillator();
      osc.type = index === 0 ? 'sine' : 'triangle';
      osc.frequency.value = frequency;
      const gain = ctx.createGain();
      gain.gain.value = index === 0 ? 0.5 : 0.15;
      osc.connect(gain).connect(droneGain);
      osc.start();
      return osc;
    });

    const effects = ctx.createGain();
    effects.gain.value = 0.9;
    effects.connect(master);

    this.nodes = { master, ambience, windGain, rainGain, droneGain, drone, effects, noiseBuffer };
  }

  makeNoise(ctx, seconds) {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // A soft brown-noise bias keeps wind and thunder from sounding harsh.
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  applyMaster(seconds = 0.15) {
    if (!this.ctx || !this.nodes) return;
    const target = this.muted ? 0 : this.volume;
    this.nodes.master.gain.setTargetAtTime(target, this.ctx.currentTime, seconds / 3);
  }

  setMuted(muted) {
    this.muted = !!muted;
    this.applyMaster(0.12);
    if (!this.muted) this.start();
  }

  setVolume(volume) {
    this.volume = Math.min(1, Math.max(0, volume));
    this.applyMaster(0.1);
  }

  setTarget(param, value, seconds = 0.4) {
    if (!this.ctx || !param) return;
    param.setTargetAtTime(Math.max(0, value), this.ctx.currentTime, seconds);
  }

  update(state, { lightning = 0 } = {}) {
    if (!this.ctx || !this.nodes) return;
    const weather = state.weather;
    this.setTarget(this.nodes.windGain.gain, 0.055 + weather.clouds * 0.08 + (state.world === 'coast' ? 0.05 : 0), 0.6);
    this.setTarget(this.nodes.rainGain.gain, weather.rain * 0.22, 0.25);
    this.setTarget(this.nodes.droneGain.gain, state.houseLights > 0.5 && state.world === 'palace' ? 0.02 : 0.034, 1.2);

    if (state.world !== this.world) {
      this.world = state.world;
      const frequencies = WORLD_DRONES[this.world] || WORLD_DRONES.mountains;
      this.nodes.drone.forEach((osc, i) => {
        osc.frequency.setTargetAtTime(frequencies[i] || frequencies[0], this.ctx.currentTime, 0.8);
      });
    }

    if (lightning > 0.65 && this.lastLightning <= 0.65) this.thunder(lightning);
    this.lastLightning = lightning;
  }

  handle(event) {
    if (!this.ctx || !this.nodes || this.muted) return;
    switch (event.action) {
      case 'curtains': {
        const amount = Number(event.params.open ?? event.params.amount ?? 0);
        if (this.lastCurtains !== null && Math.abs(amount - this.lastCurtains) > 0.2) this.whoosh(amount > this.lastCurtains ? 1 : 0.7);
        this.lastCurtains = amount;
        break;
      }
      case 'setWorld':
        this.gong(event.params.world);
        break;
      case 'performerSpawn':
        this.chime();
        break;
      case 'performerAction':
        if (event.params.action === 'bow') this.chime(0.45);
        break;
      default:
        break;
    }
  }

  whoosh(brightness = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = this.nodes.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.8;
    const now = ctx.currentTime;
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(1800 * brightness, now + 0.65);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
    source.connect(filter).connect(gain).connect(this.nodes.effects);
    source.start(now, Math.random() * 1.5, 0.9);
    source.stop(now + 0.9);
    releaseOnEnd(source, filter, gain);
  }

  chime(strength = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const frequency = CHIME_SCALE[Math.floor(Math.random() * CHIME_SCALE.length)];
    for (const [ratio, level] of [[1, 0.055], [2.01, 0.018]]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = frequency * ratio;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(level * strength, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.8);
      osc.connect(gain).connect(this.nodes.effects);
      osc.start(now);
      osc.stop(now + 1.9);
      releaseOnEnd(osc, gain);
    }
  }

  gong(world) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const base = (WORLD_DRONES[world] || WORLD_DRONES.mountains)[0];
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base * 2, now);
    osc.frequency.exponentialRampToValueAtTime(base, now + 2.2);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.09, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
    osc.connect(gain).connect(this.nodes.effects);
    osc.start(now);
    osc.stop(now + 3.3);
    releaseOnEnd(osc, gain);
  }

  thunder(strength = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = this.nodes.noiseBuffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(70, now + 2.8);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.5 * strength, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
    source.connect(filter).connect(gain).connect(this.nodes.effects);
    source.start(now, Math.random());
    source.stop(now + 3.5);
    releaseOnEnd(source, filter, gain);
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended' && !this.muted) this.ctx.resume().catch(() => {});
  }

  dispose() {
    if (this.ctx) {
      try { this.ctx.close(); } catch (error) { /* already closed */ }
    }
    this.ctx = null;
    this.nodes = null;
    this.started = false;
  }
}
