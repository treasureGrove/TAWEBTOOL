// Procedural survival-horror ambience, generated entirely with the Web Audio API.
export class HorrorAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.ready = false;
    this.master = null;
    this.humGain = null;
    this.humBase = 0.022;
    this.nextDrip = 0;
    this.nextCreak = 0;
    this.nextKnock = 0;
    this.nextBeep = 0;
    this.t = 0;
    this.heart = 0;
    this.heartPhase = 0;
    this.panSeed = 1;
    this.started = false;
  }

  init() {
    if (this.ready) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      const ctx = new AC();
      this.ctx = ctx;
      const master = ctx.createGain();
      master.gain.value = 0.0001;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 14;
      comp.ratio.value = 4;
      comp.attack.value = 0.01;
      comp.release.value = 0.3;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.master = master;

      // ---- low ominous drone (tritone) ----
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.55;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 130;
      lp.Q.value = 0.8;
      droneGain.connect(lp);
      lp.connect(master);

      const mkOsc = (type, freq, gain, detune = 0) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        o.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = gain;
        o.connect(g); g.connect(droneGain);
        o.start();
        return o;
      };
      mkOsc('sawtooth', 41.2, 0.22, -6);
      mkOsc('sine', 61.74, 0.2, 4);     // tritone above
      mkOsc('sine', 82.41, 0.12, 0);
      const sub = ctx.createOscillator();
      sub.type = 'sine'; sub.frequency.value = 27.5;
      const subG = ctx.createGain(); subG.gain.value = 0.28;
      sub.connect(subG); subG.connect(droneGain); sub.start();
      // slow filter breathing
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.065;
      const lfoG = ctx.createGain(); lfoG.gain.value = 38;
      lfo.connect(lfoG); lfoG.connect(lp.frequency); lfo.start();

      // ---- room air noise ----
      const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      this.noiseBuf = buf;
      const air = ctx.createBufferSource();
      air.buffer = buf; air.loop = true;
      const airF = ctx.createBiquadFilter(); airF.type = 'bandpass'; airF.frequency.value = 310; airF.Q.value = 0.45;
      const airG = ctx.createGain(); airG.gain.value = 0.085;
      air.connect(airF); airF.connect(airG); airG.connect(master);
      air.start();
      // high airy hiss
      const hiss = ctx.createBufferSource(); hiss.buffer = buf; hiss.loop = true;
      const hissF = ctx.createBiquadFilter(); hissF.type = 'highpass'; hissF.frequency.value = 3600;
      const hissG = ctx.createGain(); hissG.gain.value = 0.012;
      hiss.connect(hissF); hissF.connect(hissG); hissG.connect(master);
      hiss.start();

      // ---- electrical hum (tracks flickering lamp) ----
      const humOsc = ctx.createOscillator(); humOsc.type = 'sawtooth'; humOsc.frequency.value = 50;
      const humOsc2 = ctx.createOscillator(); humOsc2.type = 'sine'; humOsc2.frequency.value = 100;
      const humF = ctx.createBiquadFilter(); humF.type = 'bandpass'; humF.frequency.value = 230; humF.Q.value = 0.8;
      const humG = ctx.createGain(); humG.gain.value = this.humBase;
      humOsc.connect(humF); humOsc2.connect(humF); humF.connect(humG); humG.connect(master);
      humOsc.start(); humOsc2.start();
      this.humGain = humG;

      this.ready = true;
      this.t = 0;
      this.nextDrip = ctx.currentTime + 1.5;
      this.nextCreak = ctx.currentTime + 6.0;
      this.nextKnock = ctx.currentTime + 14.0;
      this.nextBeep = ctx.currentTime + 9.0;
      return true;
    } catch (e) {
      console.warn('Audio init failed', e);
      return false;
    }
  }

  async start() {
    if (!this.ready && !this.init()) return false;
    try {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
    } catch (e) { /* ignore */ }
    this.enabled = true;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.5, now, 0.35);
    if (!this.started) {
      this.started = true;
      this.playTypewriter(1.2, 4);
    }
    return true;
  }

  stop() {
    this.enabled = false;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.0001, now, 0.08);
  }

  toggle() {
    if (this.enabled) { this.stop(); return false; }
    this.start();
    return true;
  }

  updateHum(factor) {
    if (!this.ready) return;
    const f = Math.max(0, Math.min(1.2, factor));
    const now = this.ctx.currentTime;
    // flicker makes the ballast buzz louder
    const target = this.humBase * (0.8 + (1.0 - f) * 2.6);
    this.humGain.gain.setTargetAtTime(target, now, 0.035);
  }

  tone({ type = 'sine', f0, f1 = f0, dur = 0.3, gain = 0.05, pan = 0, delay = 0, filter = null, attack = 0.008 }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let node = o;
    if (filter) {
      const fl = ctx.createBiquadFilter();
      fl.type = filter.type || 'lowpass';
      fl.frequency.value = filter.freq || 500;
      fl.Q.value = filter.q || 0.7;
      node.connect(fl); node = fl;
    }
    node.connect(g);
    let out = g;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p); out = p;
    }
    out.connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  noiseBurst({ dur = 0.08, gain = 0.08, freq = 1400, q = 1.2, type = 'bandpass', pan = 0, delay = 0 }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g);
    let out = g;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    out.connect(this.master);
    src.start(t0, Math.random() * 3, dur + 0.1);
  }

  playDrip(pan = 0) {
    if (!this.ready) return;
    this.tone({ type: 'sine', f0: 1150 + Math.random() * 500, f1: 560 + Math.random() * 180, dur: 0.2, gain: 0.055, pan, filter: { type: 'bandpass', freq: 1400, q: 2 } });
    this.tone({ type: 'sine', f0: 2600, f1: 1900, dur: 0.06, gain: 0.018, pan, delay: 0.005 });
  }

  playCreak(pan = 0) {
    if (!this.ready) return;
    const base = 74 + Math.random() * 44;
    this.tone({ type: 'sawtooth', f0: base * 1.25, f1: base * 0.72, dur: 1.5, gain: 0.032, pan, filter: { type: 'lowpass', freq: 360, q: 3.5 }, attack: 0.25 });
    this.tone({ type: 'sine', f0: base * 1.6, f1: base, dur: 1.2, gain: 0.02, pan, delay: 0.15, filter: { type: 'lowpass', freq: 240, q: 1 } });
  }

  playKnock(count = 2, pan = 0.25) {
    if (!this.ready) return;
    for (let i = 0; i < count; i++) {
      const d = i * (0.34 + Math.random() * 0.07);
      this.tone({ type: 'sine', f0: 86, f1: 44, dur: 0.24, gain: 0.16, pan, delay: d, filter: { type: 'lowpass', freq: 180, q: 1 } });
      this.noiseBurst({ dur: 0.07, gain: 0.08, freq: 210, q: 0.8, type: 'lowpass', pan, delay: d });
    }
  }

  playBeep(pan = -0.1) {
    if (!this.ready) return;
    for (let i = 0; i < 3; i++) {
      this.tone({ type: 'square', f0: i % 2 ? 466 : 622, f1: i % 2 ? 466 : 622, dur: 0.22, gain: 0.012, pan, delay: i * 0.34, filter: { type: 'lowpass', freq: 1000, q: 0.7 }, attack: 0.02 });
      this.tone({ type: 'square', f0: i % 2 ? 466 : 622, dur: 0.22, gain: 0.006, pan: pan * -1.6, delay: 0.26 + i * 0.34, filter: { type: 'lowpass', freq: 760, q: 0.7 }, attack: 0.02 });
    }
  }

  playTypewriter(delay = 0, count = 5) {
    if (!this.ready) return;
    for (let i = 0; i < count; i++) {
      const d = delay + i * (0.085 + Math.random() * 0.05);
      this.noiseBurst({ dur: 0.035, gain: 0.11, freq: 1900 + Math.random() * 900, q: 1.5, pan: 0.15, delay: d });
      this.tone({ type: 'triangle', f0: 420 + Math.random() * 220, f1: 190, dur: 0.045, gain: 0.05, pan: 0.15, delay: d });
    }
    this.tone({ type: 'sine', f0: 1760, f1: 1480, dur: 0.35, gain: 0.035, pan: 0.25, delay: delay + count * 0.1 + 0.1 });
  }

  playSwing() {
    if (!this.ready) return;
    this.noiseBurst({ dur: 0.9, gain: 0.035, freq: 380, q: 0.6, type: 'bandpass', pan: -0.3, delay: 0 });
    this.noiseBurst({ dur: 0.9, gain: 0.03, freq: 520, q: 0.6, type: 'bandpass', pan: 0.2, delay: 0.3 });
  }

  onViewChange(id) {
    if (!this.enabled || !this.ready) return;
    if (id === 'save') this.playTypewriter(0.7, 5);
    else if (id === 'quarantine') { this.playKnock(3, 0.05); this.playBeep(0.0); }
    else if (id === 'morgue') { this.playKnock(2, 0.35); this.playCreak(0.4); }
    else if (id === 'corridor') this.playSwing();
  }

  update(dt) {
    if (!this.ready || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (now >= this.nextDrip) {
      this.playDrip((Math.random() - 0.5) * 1.5);
      this.nextDrip = now + 2.2 + Math.random() * 5.2;
    }
    if (now >= this.nextCreak) {
      this.playCreak((Math.random() - 0.5) * 1.4);
      this.nextCreak = now + 11 + Math.random() * 16;
    }
    if (now >= this.nextKnock) {
      this.playKnock(2 + (Math.random() > 0.5 ? 1 : 0), (Math.random() - 0.5) * 1.2);
      this.nextKnock = now + 17 + Math.random() * 20;
    }
    if (now >= this.nextBeep) {
      this.playBeep((Math.random() - 0.5) * 0.4);
      this.nextBeep = now + 15 + Math.random() * 18;
    }
    // slow, quiet heartbeat
    this.heart += dt;
    if (this.heart > 1.25) {
      this.heart = 0;
      this.tone({ type: 'sine', f0: 58, f1: 36, dur: 0.17, gain: 0.085, filter: { type: 'lowpass', freq: 120, q: 0.8 }, attack: 0.02 });
      this.tone({ type: 'sine', f0: 50, f1: 32, dur: 0.14, gain: 0.055, filter: { type: 'lowpass', freq: 110, q: 0.8 }, delay: 0.23, attack: 0.02 });
    }
  }
}
