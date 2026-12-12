// 音は全部 Web Audio でその場で合成する（ファイルを持たない）
// 環境音（湯のぽこぽこ・湯口の水音・風）／BGM（都節音階の琴）／緊張（心音）／効果音
"use strict";

const SCALE = [0, 1, 5, 7, 8]; // 都節（ミヤコブシ）音階 D Eb G A Bb
const BASE = 146.83; // D3

export const Sound = {
  ctx: null, master: null, sfx: null, music: null, amb: null, tens: null,
  muted: false, unlocked: false, noise: null, started: false,
  _windGain: null, _seqTimer: 0, _nextNote: 0, _step: 0, _phrase: [], _beatTimer: 0, tension: 0,
  musicOn: false,

  init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || this.ctx) return;
    this.ctx = new AC();
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.9;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.music = c.createGain(); this.music.gain.value = 0.32; this.music.connect(this.master);
    this.amb = c.createGain(); this.amb.gain.value = 0.55; this.amb.connect(this.master);
    this.tens = c.createGain(); this.tens.gain.value = 0; this.tens.connect(this.master);
    // 白色雑音 2秒
    const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = b;
    // 琴っぽい残響（短いフィードバックディレイ）
    this.verb = c.createDelay(1); this.verb.delayTime.value = 0.23;
    const fb = c.createGain(); fb.gain.value = 0.32; const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2200;
    this.verb.connect(lp); lp.connect(fb); fb.connect(this.verb);
    const wet = c.createGain(); wet.gain.value = 0.5; lp.connect(wet); wet.connect(this.master);
    this.verbIn = c.createGain(); this.verbIn.gain.value = 0.6; this.verbIn.connect(this.verb);
  },

  // iPhone は最初のタッチの中で起こさないと鳴らない
  unlock() {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state !== "running") this.ctx.resume();
    if (!this.unlocked) {
      const s = this.ctx.createBufferSource(); s.buffer = this.ctx.createBuffer(1, 1, 22050); s.connect(this.ctx.destination); s.start(0);
      this.unlocked = true;
      this.startAmbient();
    }
  },
  setMuted(m) {
    this.muted = m; localStorage.setItem("mogura-muted", m ? "1" : "0"); // ほかのゲームと同じ設定を使う
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  },

  _src(loop = false) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = loop;
    if (!loop) s.loopStart = 0; return s;
  },
  _env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  },
  _out(vol = 1, pan = 0, bus) {
    const g = this.ctx.createGain(); g.gain.value = vol;
    if (pan && this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(bus || this.sfx); }
    else g.connect(bus || this.sfx);
    return g;
  },
  _noiseBurst(out, t, dur, type, freq, q, peak, a = 0.003) {
    const s = this._src(); const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); s.connect(f); f.connect(g); g.connect(out);
    this._env(g, t, a, peak, dur);
    s.start(t, Math.random() * 1.5, dur + a + 0.05);
    return f;
  },
  _tone(out, t, type, f0, f1, dur, peak, a = 0.005) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = this.ctx.createGain(); o.connect(g); g.connect(out); this._env(g, t, a, peak, dur);
    o.start(t); o.stop(t + a + dur + 0.05); return o;
  },

  // ---------- 環境音 ----------
  startAmbient() {
    if (this.started || !this.ctx) return; this.started = true;
    const c = this.ctx;
    // 湯のざわめき
    const s1 = this._src(true); const f1 = c.createBiquadFilter(); f1.type = "bandpass"; f1.frequency.value = 520; f1.Q.value = 0.7;
    const g1 = c.createGain(); g1.gain.value = 0.16; s1.connect(f1); f1.connect(g1); g1.connect(this.amb); s1.start();
    // 湯口のちょろちょろ
    const s2 = this._src(true); const f2 = c.createBiquadFilter(); f2.type = "highpass"; f2.frequency.value = 2400;
    const g2 = c.createGain(); g2.gain.value = 0.035; s2.connect(f2); f2.connect(g2); g2.connect(this.amb); s2.start(0, 0.7);
    const lfo = c.createOscillator(); lfo.frequency.value = 0.37; const lg = c.createGain(); lg.gain.value = 0.015; lfo.connect(lg); lg.connect(g2.gain); lfo.start();
    // 風
    const s3 = this._src(true); const f3 = c.createBiquadFilter(); f3.type = "lowpass"; f3.frequency.value = 380; f3.Q.value = 2;
    const g3 = c.createGain(); g3.gain.value = 0.12; s3.connect(f3); f3.connect(g3); g3.connect(this.amb); s3.start(0, 1.3);
    const lfo2 = c.createOscillator(); lfo2.frequency.value = 0.08; const lg2 = c.createGain(); lg2.gain.value = 160; lfo2.connect(lg2); lg2.connect(f3.frequency); lfo2.start();
    this._windGain = g3;
    // ぽこぽこ（泡）
    const bub = () => {
      if (!this.ctx) return;
      const t = c.currentTime + 0.02;
      const out = this._out(0.05 + Math.random() * 0.05, Math.random() * 1.4 - 0.7, this.amb);
      const f = 280 + Math.random() * 420; this._tone(out, t, "sine", f, f * 2.1, 0.07, 0.6, 0.004);
      setTimeout(bub, 120 + Math.random() * 650);
    };
    bub();
    // 鳥（ふくろう）をときどき
    const owl = () => {
      if (!this.ctx) return;
      if (this.musicOn) { const t = c.currentTime + 0.05, out = this._out(0.08, -0.6, this.amb); this._tone(out, t, "sine", 400, 360, 0.45, 0.5, 0.06); this._tone(out, t + 0.75, "sine", 410, 350, 0.7, 0.5, 0.06); }
      setTimeout(owl, 14000 + Math.random() * 16000);
    };
    setTimeout(owl, 9000);
    this._startSeq();
  },
  setWind(v) { if (this._windGain) this._windGain.gain.setTargetAtTime(v, this.ctx.currentTime, 1.5); },

  // ---------- BGM（琴） ----------
  _pluck(t, freq, vol = 0.25, dur = 1.6) {
    const c = this.ctx, out = c.createGain(); out.gain.value = vol; out.connect(this.music); out.connect(this.verbIn);
    [[1, "triangle", 0.8], [2, "sine", 0.35], [3, "sine", 0.18], [4.02, "sine", 0.06]].forEach(([m, type, a]) => {
      const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq * m * 1.012, t); o.frequency.exponentialRampToValueAtTime(freq * m, t + 0.06);
      const g = c.createGain(); o.connect(g); g.connect(out);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / m ** 0.5);
      o.start(t); o.stop(t + dur + 0.1);
    });
  },
  _note(deg, oct = 0) { const n = Math.floor(deg / 5), i = ((deg % 5) + 5) % 5; return BASE * 2 ** ((SCALE[i] + 12 * (n + oct)) / 12); },
  _newPhrase() {
    const p = []; let d = 5 + Math.floor(Math.random() * 4);
    for (let i = 0; i < 16; i++) {
      if (Math.random() < 0.42) { p.push(null); continue; }
      d += [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)]; d = Math.max(3, Math.min(12, d)); p.push(d);
    }
    p[15] = null; p[14] = Math.random() < 0.5 ? 5 : 7; return p;
  },
  _startSeq() {
    const c = this.ctx; this._nextNote = c.currentTime + 0.3; this._phrase = this._newPhrase();
    const tick = () => {
      if (!this.ctx) return;
      const bpmStep = 60 / 76 / 2;
      while (this._nextNote < c.currentTime + 0.15) {
        const t = this._nextNote, s = this._step % 16;
        if (this.musicOn) {
          if (s === 0 && this._step % 32 === 0) { this._pluck(t, BASE / 2, 0.22, 3.5); this._pluck(t, BASE * 0.75, 0.12, 3.5); }
          const d = this._phrase[s]; if (d != null) this._pluck(t, this._note(d), 0.16 + Math.random() * 0.06, 1.4);
          if (s === 8 && Math.random() < 0.5) this._pluck(t, this._note(2), 0.1, 2);
        }
        this._step++; if (this._step % 16 === 0) this._phrase = Math.random() < 0.65 ? this._newPhrase() : this._phrase;
        this._nextNote += bpmStep;
      }
      // 心音（緊張）
      if (this.tension > 0.05 && c.currentTime >= this._beatTimer) {
        const t = c.currentTime + 0.02, v = Math.min(1, this.tension), o = this._out(0.5 * v, 0, this.tens);
        this._tone(o, t, "sine", 70, 42, 0.16, 1, 0.006); this._tone(o, t + 0.2, "sine", 64, 40, 0.18, 0.75, 0.006);
        this._beatTimer = t + 1.25 - 0.7 * v;
      }
      this._seqTimer = setTimeout(tick, 40);
    };
    tick();
  },
  setMusic(on) { this.musicOn = on; },
  setTension(x) {
    this.tension = x;
    if (this.tens) this.tens.gain.setTargetAtTime(x > 0.05 ? 1 : 0, this.ctx.currentTime, 0.2);
    if (this.music) this.music.gain.setTargetAtTime(0.32 * (1 - 0.6 * x), this.ctx.currentTime, 0.3);
  },

  // ---------- 効果音 ----------
  // vol: 0..1（距離で減らした値） pan: -1..1
  step(surface, vol, pan = 0) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime + 0.005, out = this._out(Math.min(1.2, vol), pan);
    switch (surface) {
      case "snow":
        this._noiseBurst(out, t, 0.09, "lowpass", 1100, 0.8, 0.5, 0.01);
        this._noiseBurst(out, t + 0.04, 0.07, "bandpass", 2500, 1.2, 0.2, 0.008); break;
      case "gravel":
        for (let i = 0; i < 4; i++) this._noiseBurst(out, t + i * 0.018 + Math.random() * 0.01, 0.03, "bandpass", 2800 + Math.random() * 2500, 1.5, 0.55);
        this._noiseBurst(out, t, 0.12, "bandpass", 1500, 0.7, 0.25); break;
      case "stone":
        this._tone(out, t, "sine", 190, 120, 0.05, 0.25); this._noiseBurst(out, t, 0.025, "highpass", 2200, 0.7, 0.15); break;
      case "rock":
        this._tone(out, t, "sine", 160, 100, 0.06, 0.3); this._noiseBurst(out, t, 0.05, "bandpass", 1800, 1, 0.3); break;
      case "wood":
        this._tone(out, t, "sine", 140, 90, 0.09, 0.6); this._noiseBurst(out, t, 0.06, "bandpass", 700, 1.2, 0.35);
        if (Math.random() < 0.28) { const o = this._tone(out, t + 0.03, "sawtooth", 240, 170, 0.32, 0.07, 0.05); } break;
      case "water":
        { const f = this._noiseBurst(out, t, 0.28, "bandpass", 1600, 1.3, 0.6, 0.01); f.frequency.exponentialRampToValueAtTime(500, t + 0.25); }
        this._tone(out, t + 0.05, "sine", 300, 700, 0.08, 0.3); break;
    }
  },
  play(name, vol = 1, pan = 0) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, t = c.currentTime + 0.01, out = this._out(vol, pan);
    switch (name) {
      case "ui": this._tone(out, t, "triangle", 880, 990, 0.06, 0.25); break;
      case "q": this._tone(out, t, "sine", 620, 900, 0.14, 0.35); this._tone(out, t + 0.12, "sine", 900, 940, 0.12, 0.2); break;
      case "hmm": // ん？
        this._tone(out, t, "triangle", 300, 380, 0.22, 0.25, 0.03); break;
      case "alert": // ！ キキーッ
        this._tone(out, t, "square", 1320, 1320, 0.06, 0.18); this._tone(out, t + 0.08, "square", 1760, 1760, 0.08, 0.18);
        [0.12, 0.42].forEach((d, i) => {
          const o = c.createOscillator(); o.type = "sawtooth"; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2200; bp.Q.value = 2.5;
          const g = c.createGain(); o.connect(bp); bp.connect(g); g.connect(out);
          o.frequency.setValueAtTime(900, t + d); o.frequency.exponentialRampToValueAtTime(1900 - i * 300, t + d + 0.08); o.frequency.exponentialRampToValueAtTime(1100, t + d + 0.28);
          const vib = c.createOscillator(); vib.frequency.value = 32; const vg = c.createGain(); vg.gain.value = 90; vib.connect(vg); vg.connect(o.frequency); vib.start(t + d); vib.stop(t + d + 0.35);
          this._env(g, t + d, 0.02, 0.6, 0.28); o.start(t + d); o.stop(t + d + 0.35);
        }); break;
      case "kii": // 驚き キッ
        { const o = this._tone(out, t, "sawtooth", 1100, 1700, 0.13, 0.25, 0.01); } break;
      case "splash":
        { const f = this._noiseBurst(out, t, 0.8, "lowpass", 5000, 0.8, 0.7, 0.01); f.frequency.exponentialRampToValueAtTime(350, t + 0.75); }
        for (let i = 0; i < 5; i++) this._tone(out, t + 0.1 + i * 0.07 + Math.random() * 0.05, "sine", 300 + Math.random() * 500, 900, 0.06, 0.2);
        break;
      case "tonton":
        [0, 0.2].forEach((d) => { this._tone(out, t + d, "sine", 820, 640, 0.07, 0.6, 0.002); this._noiseBurst(out, t + d, 0.03, "bandpass", 1800, 1, 0.3, 0.002); }); break;
      case "clink": // 乾杯
        [0, 0.12].forEach((d) => { this._tone(out, t + d, "sine", 2630, 2630, 0.5, 0.25, 0.002); this._tone(out, t + d, "sine", 3950, 3950, 0.35, 0.12, 0.002); }); break;
      case "hic":
        this._tone(out, t, "sine", 380, 760, 0.07, 0.3, 0.005); this._noiseBurst(out, t, 0.05, "bandpass", 1500, 2, 0.15); break;
      case "puha": // ぷはー
        { const f = this._noiseBurst(out, t, 0.55, "bandpass", 1400, 3, 0.22, 0.03); f.frequency.exponentialRampToValueAtTime(700, t + 0.5); } break;
      case "fui": // ふぃ～（気持ちよさそう）
        { const o = c.createOscillator(); o.type = "triangle"; const g = c.createGain(); o.connect(g); g.connect(out);
          o.frequency.setValueAtTime(420, t); o.frequency.linearRampToValueAtTime(520, t + 0.25); o.frequency.linearRampToValueAtTime(380, t + 0.8);
          this._env(g, t, 0.08, 0.12, 0.75); o.start(t); o.stop(t + 1); } break;
      case "kon": // 鹿威し コーン
        this._tone(out, t, "sine", 560, 540, 0.9, 0.7, 0.002); this._tone(out, t, "sine", 1180, 1150, 0.5, 0.25, 0.002);
        this._noiseBurst(out, t, 0.06, "bandpass", 1200, 3, 0.4, 0.002);
        { const f = this._noiseBurst(out, t + 0.05, 0.5, "bandpass", 900, 1, 0.12, 0.05); } break;
      case "pour":
        this._noiseBurst(out, t, 0.6, "bandpass", 1300, 0.9, 0.12, 0.08); break;
      case "clear":
        [0, 2, 4, 7].forEach((d, i) => this._pluck(t + i * 0.09, this._note(d + 5), 0.3, 1.8)); break;
      case "win":
        [0, 2, 3, 5, 7, 10].forEach((d, i) => this._pluck(t + i * 0.16, this._note(d + 3), 0.32, 2.4));
        this._pluck(t + 1.1, this._note(5), 0.3, 3); this._pluck(t + 1.1, this._note(10), 0.3, 3); this._pluck(t + 1.1, this._note(12), 0.25, 3); break;
      case "lose":
        [9, 7, 5, 4, 0].forEach((d, i) => this._pluck(t + i * 0.22, this._note(d), 0.3, 2)); break;
      case "start":
        [5, 7, 10].forEach((d, i) => this._pluck(t + i * 0.12, this._note(d), 0.28, 1.6)); break;
      case "drum": // 太鼓 どん
        this._tone(out, t, "sine", 110, 55, 0.5, 0.9, 0.004); this._noiseBurst(out, t, 0.08, "lowpass", 400, 1, 0.4); break;
    }
  },
};
