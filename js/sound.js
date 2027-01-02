// Ses dosyası yok: bütün sesler Web Audio ile anlık üretilir.
'use strict';

class Sound {
  constructor() { this.on = true; this.ctx = null; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C();
    this.out = c.createGain(); this.comp = c.createDynamicsCompressor(); this.out.connect(this.comp); this.comp.connect(c.destination);
    this.rec = c.createMediaStreamDestination(); this.comp.connect(this.rec); // video kaydına giden kopya
    this.out.gain.value = this.on ? .8 : 0;
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Büyü elde dururken çıkan uğultu
    this.hg = c.createGain(); this.hg.gain.value = 0; this.hf = c.createBiquadFilter(); this.hf.type = 'lowpass'; this.hf.frequency.value = 500; this.hf.connect(this.hg); this.hg.connect(this.out);
    this.o1 = c.createOscillator(); this.o2 = c.createOscillator(); this.o1.type = 'sawtooth'; this.o2.type = 'sine';
    this.o1.connect(this.hf); this.o2.connect(this.hf); this.o1.start(); this.o2.start();
    this.ng = c.createGain(); this.ng.gain.value = 0; const ns = c.createBufferSource(); ns.buffer = n; ns.loop = true; ns.connect(this.ng); this.ng.connect(this.hf); ns.start();
  }
  toggle() { this.on = !this.on; if (this.ctx) this.out.gain.setTargetAtTime(this.on ? .8 : 0, this.ctx.currentTime, .03); return this.on; }
  hum(h) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.hg.gain.setTargetAtTime(h ? .11 * h.v : 0, t, .08); if (!h) return;
    this.o1.frequency.setTargetAtTime(h.f, t, .06); this.o2.frequency.setTargetAtTime(h.f * 1.51, t, .06);
    this.hf.frequency.setTargetAtTime(h.buzz ? 2600 : 300 + h.f * 2, t, .08); this.ng.gain.setTargetAtTime(h.noise ? 1.6 : h.buzz ? .5 : .12, t, .08);
  }
  tone(type, f0, f1, dur, vol, at = 0) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + .05);
  }
  hiss(type, f0, f1, dur, vol, at = 0) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = type === 'bandpass' ? 1.4 : .5;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, rnd(1)); s.stop(t + dur + .05);
  }
  play(name, v = 1) {
    if (!this.ctx || !this.on) return; v = clamp(v, .3, 1.3);
    if (name === 'boom') { this.tone('sine', 150, 28, .9, .9 * v); this.hiss('lowpass', 3200, 90, 1, .8 * v); this.hiss('highpass', 2500, 5000, .12, .3 * v); }
    else if (name === 'whoosh') this.hiss('bandpass', 400, 2600, .32, .7 * v);
    else if (name === 'fuse') { this.tone('sawtooth', 90, 620, .4, .22); this.tone('sine', 300, 60, .7, .6, .1); this.hiss('bandpass', 700, 3500, .4, .4); }
    else if (name === 'thunder') { this.hiss('highpass', 5000, 900, .22, .7 * v); this.hiss('lowpass', 1400, 50, 1.5, 1 * v, .03); this.tone('square', 90, 30, .5, .25 * v); }
    else if (name === 'beam') { this.tone('sawtooth', 240, 55, 1.1, .3 * v); this.hiss('bandpass', 2200, 500, 1.2, .6 * v); this.tone('sine', 110, 40, .8, .7 * v); }
    else if (name === 'ice') { [2100, 2900, 3700, 4600].forEach((f, i) => this.tone('sine', f, f * .96, .35, .1, i * .035)); this.hiss('highpass', 4200, 7800, .4, .35); }
    else if (name === 'chime') [523, 784, 1047].forEach((f, i) => this.tone('sine', f, f, .5, .12, i * .06));
  }
}
