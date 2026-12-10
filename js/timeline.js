// js/timeline.js — Choreography timelines and the performance recorder.
//
// A Timeline is a list of cues {at, action, params} fired against the
// Director as its clock advances. The built-in demo is one timeline; the
// director's own cue list is another. The Recorder captures every action
// the Director performs (relative timestamps), and Playback re-issues
// them against a fresh reset — so a recorded show replays exactly.

export class Timeline {
  constructor(director, name = 'timeline') {
    this.director = director;
    this.name = name;
    this.cues = [];
    this.time = 0;
    this.playing = false;
    this.fired = 0;
  }

  add(at, action, params = {}) {
    this.cues.push({ at: Number(at) || 0, action, params: { ...params } });
    this.cues.sort((a, b) => a.at - b.at);
    return this;
  }

  load(cues) {
    this.cues = (cues || [])
      .map((c) => ({ at: Number(c.at) || 0, action: c.action, params: { ...(c.params || {}) } }))
      .sort((a, b) => a.at - b.at);
    this.time = 0;
    this.fired = 0;
    return this;
  }

  get duration() {
    return this.cues.length ? this.cues[this.cues.length - 1].at : 0;
  }

  play(from = 0) {
    this.time = from;
    this.fired = 0;
    // Skip cues scheduled before the start point.
    while (this.fired < this.cues.length && this.cues[this.fired].at < from) this.fired++;
    this.playing = true;
  }

  // Reconstruct the stage at an arbitrary point in the score without
  // contaminating a recording. Cues are re-applied quietly while the
  // Director's own clock advances, so the company is where the cue
  // positions say it should be. The visible scene then settles into place.
  seek(time, { rehearse = true } = {}) {
    const target = Math.max(0, Math.min(Number(time) || 0, this.duration));
    this.playing = false;
    this.time = target;
    this.fired = 0;
    while (this.fired < this.cues.length && this.cues[this.fired].at < target) this.fired++;
    if (!rehearse) return target;

    this.director.reset();
    let cursor = 0;
    const advance = (seconds) => {
      let remaining = Math.max(0, seconds);
      while (remaining > 1e-6) {
        const step = Math.min(1 / 30, remaining);
        this.director.tick(step);
        remaining -= step;
      }
    };
    for (const cue of this.cues) {
      if (cue.at > target) break;
      advance(cue.at - cursor);
      this.director.do(cue.action, cue.params, { fromPlayback: true });
      cursor = cue.at;
    }
    advance(target - cursor);
    this.time = target;
    this.fired = 0;
    while (this.fired < this.cues.length && this.cues[this.fired].at < target) this.fired++;
    return target;
  }

  playFrom(time = this.time) {
    this.seek(time, { rehearse: true });
    this.fired = 0;
    while (this.fired < this.cues.length && this.cues[this.fired].at <= time) this.fired++;
    this.playing = true;
  }

  removeCue(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.cues.length) return null;
    const [removed] = this.cues.splice(index, 1);
    this.fired = 0;
    while (this.fired < this.cues.length && this.cues[this.fired].at < this.time) this.fired++;
    return removed;
  }

  moveCue(index, at) {
    if (!Number.isInteger(index) || index < 0 || index >= this.cues.length) return null;
    const cue = this.cues[index];
    cue.at = Math.max(0, Number(at) || 0);
    this.cues.sort((a, b) => a.at - b.at);
    this.fired = 0;
    while (this.fired < this.cues.length && this.cues[this.fired].at < this.time) this.fired++;
    return cue;
  }

  pause() {
    this.playing = false;
  }

  stop() {
    this.playing = false;
    this.time = 0;
    this.fired = 0;
  }

  clear() {
    this.cues = [];
    this.stop();
  }

  tick(dt) {
    if (!this.playing) return;
    this.time += dt;
    while (this.fired < this.cues.length && this.cues[this.fired].at <= this.time) {
      const cue = this.cues[this.fired++];
      this.director.do(cue.action, cue.params);
    }
    if (this.cues.length && this.fired >= this.cues.length) this.playing = false;
  }
}

export class Recorder {
  constructor(director) {
    this.director = director;
    this.recording = false;
    this.events = [];
    this.startClock = 0;
    this.initial = null;
    this._unsub = null;
  }

  start() {
    this.stop();
    this.events = [];
    // Capture the stage as it stands so a recording can begin mid-show
    // and still replay from the correct opening picture.
    this.initial = this.director.snapshot();
    this.startClock = this.director.clock;
    this.recording = true;
    this._unsub = this.director.on((event) => {
      if (event.action === 'reset' || event.fromPlayback) return;
      this.events.push({
        t: Math.max(0, event.t - this.startClock),
        action: event.action,
        params: { ...event.params },
      });
    });
  }

  stop() {
    this.recording = false;
    if (this._unsub) this._unsub();
    this._unsub = null;
    return this.events;
  }

  get duration() {
    return this.events.length ? this.events[this.events.length - 1].t : 0;
  }

  toJSON(name = 'performance') {
    return JSON.stringify(
      {
        app: 'the-stage-has-no-back',
        version: 1,
        name,
        duration: this.duration,
        initial: this.initial,
        events: this.events,
      },
      null,
      2,
    );
  }

  static fromJSON(text) {
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.events)) {
      throw new Error('Not a THE STAGE HAS NO BACK performance file.');
    }
    const events = data.events
      .filter((e) => e && typeof e.action === 'string' && Number.isFinite(Number(e.t)))
      .map((e) => ({ t: Number(e.t), action: e.action, params: e.params || {} }))
      .sort((a, b) => a.t - b.t);
    return { name: data.name || 'performance', initial: data.initial || null, events };
  }
}

export class Playback {
  constructor(director) {
    this.director = director;
    this.events = [];
    this.time = 0;
    this.index = 0;
    this.playing = false;
    this.speed = 1;
    this.initial = null;
  }

  load(events, initial = null) {
    this.events = [...(events || [])].sort((a, b) => a.t - b.t);
    this.initial = initial;
    this.stop();
    return this.events.length;
  }

  get duration() {
    return this.events.length ? this.events[this.events.length - 1].t : 0;
  }

  play() {
    if (this.initial) {
      this.director.restore(this.initial);
      this.director.clock = 0;
    } else {
      this.director.reset();
    }
    this.time = 0;
    this.index = 0;
    this.playing = true;
  }

  stop() {
    this.playing = false;
  }

  tick(dt) {
    if (!this.playing) return;
    this.time += dt * this.speed;
    while (this.index < this.events.length && this.events[this.index].t <= this.time) {
      const event = this.events[this.index++];
      this.director.do(event.action, event.params, { fromPlayback: true });
    }
    if (this.index >= this.events.length) this.playing = false;
  }
}
