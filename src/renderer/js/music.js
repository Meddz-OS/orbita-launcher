// Música de fundo: motor generativo (compõe ao vivo, sem arquivos) + suas músicas + música por jogo
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
const chance = (p) => Math.random() < p;

/* ============================ Estilos ============================ */
// Acordes: r = grau em semitons a partir da tônica, t = intervalos
const STYLES = {
  space: {
    name: 'Espaço profundo', bpm: 58, swing: 0, key: 57, barsPerChord: 2,
    prog: [{ r: 0, t: [0, 3, 7, 10, 14] }, { r: -4, t: [0, 4, 7, 11] }, { r: 3, t: [0, 4, 7, 14] }, { r: -2, t: [0, 4, 7, 9] }],
    scale: [0, 2, 3, 5, 7, 8, 10]
  },
  lofi: {
    name: 'Lo-fi chill', bpm: 76, swing: 0.22, key: 50, barsPerChord: 1,
    prog: [{ r: 2, t: [0, 3, 7, 10, 14] }, { r: 7, t: [0, 4, 7, 10, 13] }, { r: 0, t: [0, 4, 7, 11, 14] }, { r: 9, t: [0, 3, 7, 10] }],
    scale: [0, 2, 4, 7, 9]
  },
  synthwave: {
    name: 'Synthwave neon', bpm: 100, swing: 0, key: 52, barsPerChord: 2,
    prog: [{ r: 0, t: [0, 3, 7] }, { r: -4, t: [0, 4, 7] }, { r: 3, t: [0, 4, 7] }, { r: -2, t: [0, 4, 7] }],
    scale: [0, 2, 3, 5, 7, 8, 10]
  },
  chiptune: {
    name: 'Chiptune 8-bit', bpm: 138, swing: 0, key: 60, barsPerChord: 1,
    prog: [{ r: 0, t: [0, 4, 7] }, { r: 7, t: [0, 4, 7] }, { r: 9, t: [0, 3, 7] }, { r: 5, t: [0, 4, 7] }],
    scale: [0, 2, 4, 5, 7, 9, 11]
  },
  piano: {
    name: 'Piano calmo', bpm: 64, swing: 0.08, key: 53, barsPerChord: 2,
    prog: [{ r: 0, t: [0, 4, 7, 11] }, { r: 4, t: [0, 3, 7, 10] }, { r: 5, t: [0, 4, 7, 14] }, { r: 7, t: [0, 4, 7, 9] }],
    scale: [0, 2, 4, 5, 7, 9, 11]
  }
};
export const STYLE_LIST = Object.entries(STYLES).map(([id, s]) => ({ id, name: s.name }));

class Generative {
  constructor() { this.ac = null; this.playing = false; this.style = 'space'; }

  ensure() {
    if (this.ac) return;
    const ac = this.ac = new AudioContext();
    this.out = ac.createGain(); this.out.gain.value = 0;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    this.out.connect(comp).connect(ac.destination);
    this.dry = ac.createGain(); this.dry.connect(this.out);
    this.rev = ac.createConvolver(); this.rev.buffer = this.impulse(3.2, 2.5);
    this.revSend = ac.createGain(); this.revSend.gain.value = 0.45;
    this.revSend.connect(this.rev).connect(this.out);
    const n = ac.sampleRate * 2;
    this.noise = ac.createBuffer(1, n, ac.sampleRate);
    const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  }

  impulse(sec, decay) {
    const ac = this.ac; const len = ac.sampleRate * sec;
    const b = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }

  voice(t, { freq, type = 'sine', dur = 0.5, vol = 0.1, attack = 0.01, release = 0.3, cutoff = 0, detune = 0, rev = 0.3, slide = 0 }) {
    const ac = this.ac;
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.setValueAtTime(vol, t + Math.max(attack, dur - release));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
    let node = o;
    if (cutoff) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 0.7; o.connect(f); node = f; }
    node.connect(g); g.connect(this.dry);
    if (rev) { const s = ac.createGain(); s.gain.value = rev; g.connect(s).connect(this.revSend); }
    o.start(t); o.stop(t + dur + release + 0.05);
  }

  noiseHit(t, { dur = 0.05, vol = 0.1, type = 'highpass', freq = 7000, q = 0.8, rev = 0 }) {
    const ac = this.ac;
    const s = ac.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.dry);
    if (rev) { const r = ac.createGain(); r.gain.value = rev; g.connect(r).connect(this.revSend); }
    s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  kick(t, vol = 0.5) { this.voice(t, { freq: 140, slide: 0.3, dur: 0.22, vol, release: 0.12, rev: 0 }); }
  snare(t, vol = 0.18, rev = 0.25) { this.noiseHit(t, { dur: 0.18, vol, type: 'bandpass', freq: 1900, q: 0.6, rev }); this.voice(t, { freq: 190, dur: 0.06, vol: vol * 0.6, release: 0.06, rev: 0 }); }
  hat(t, vol = 0.05) { this.noiseHit(t, { dur: 0.045, vol }); }

  start(styleId) {
    this.ensure();
    if (this.ac.state === 'suspended') this.ac.resume();
    if (styleId === 'random') styleId = rnd(Object.keys(STYLES));
    this.style = STYLES[styleId] ? styleId : 'space';
    this.s = STYLES[this.style];
    this.step = 0; this.chordIdx = 0; this.motif = null;
    this.next = this.ac.currentTime + 0.1;
    this.playing = true;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.schedule(), 30);
    this.fade(1, 2.5);
    return this.s.name;
  }

  fade(to, sec) {
    if (!this.ac) return;
    const g = this.out.gain; const t = this.ac.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to * (this.vol ?? 0.35), t + sec);
  }
  setVolume(v) { this.vol = v; if (this.playing && this.ac) this.fade(1, 0.2); }

  stop(sec = 1.2) {
    if (!this.ac || !this.playing) return;
    this.playing = false;
    this.fade(0, sec);
    clearInterval(this.timer);
    setTimeout(() => { if (!this.playing && this.ac) this.ac.suspend(); }, sec * 1000 + 300);
  }

  resume() {
    if (!this.ac) return;
    this.ac.resume();
    this.next = this.ac.currentTime + 0.1;
    this.playing = true;
    clearInterval(this.timer); this.timer = setInterval(() => this.schedule(), 30);
    this.fade(1, 1.5);
  }

  schedule() {
    const ac = this.ac; const s = this.s;
    const sixteenth = 60 / s.bpm / 4;
    while (this.next < ac.currentTime + 0.18) {
      const swing = (this.step % 2 === 1) ? s.swing * sixteenth : 0;
      this.play(this.step, this.next + swing, sixteenth);
      this.next += sixteenth;
      this.step++;
    }
  }

  chord() {
    const s = this.s; const c = s.prog[this.chordIdx % s.prog.length];
    return { root: s.key + c.r, notes: c.t.map((i) => s.key + c.r + i) };
  }

  makeMotif(len = 16) {
    const s = this.s; const m = []; let deg = Math.floor(Math.random() * s.scale.length);
    for (let i = 0; i < len; i++) {
      if (chance(i % 4 === 0 ? 0.75 : 0.35)) { deg = Math.max(0, Math.min(s.scale.length * 2 - 1, deg + rnd([-2, -1, -1, 1, 1, 2, 0, 3]))); m.push(deg); } else m.push(null);
    }
    return m;
  }
  scaleNote(deg, base) { const s = this.s; const oct = Math.floor(deg / s.scale.length); return base + s.scale[((deg % s.scale.length) + s.scale.length) % s.scale.length] + oct * 12; }

  play(step, t, six) {
    const s = this.s; const id = this.style;
    const stepsPerChord = 16 * s.barsPerChord;
    const inChord = step % stepsPerChord;
    if (step > 0 && inChord === 0) this.chordIdx++;
    if (step % (stepsPerChord * s.prog.length * 2) === 0 || !this.motif) this.motif = this.makeMotif(32);
    const { root, notes } = this.chord();
    const beat = step % 16;
    const mot = this.motif[step % 32];

    if (id === 'space') {
      if (inChord === 0) notes.forEach((n, i) => this.voice(t, { freq: mtof(n), type: i % 2 ? 'triangle' : 'sawtooth', dur: six * stepsPerChord, vol: 0.03, attack: 2.2, release: 2.5, cutoff: 900, detune: i * 4 - 6, rev: 0.7 }));
      if (inChord === 0) this.voice(t, { freq: mtof(root - 24), dur: six * stepsPerChord, vol: 0.09, attack: 1, release: 1.5, rev: 0.2 });
      if (beat % 2 === 0 && chance(0.22)) this.voice(t, { freq: mtof(rnd(notes) + 24), type: 'sine', dur: 0.05, vol: 0.045, attack: 0.005, release: 2.5, rev: 0.8 });
    } else if (id === 'lofi') {
      if (inChord === 0 || inChord === 6) notes.forEach((n, i) => this.voice(t + i * 0.012, { freq: mtof(n), type: i ? 'triangle' : 'sine', dur: six * (inChord === 0 ? 5 : 8), vol: 0.035, attack: 0.02, release: 0.6, cutoff: 1800, rev: 0.25 }));
      if (beat === 0 || beat === 10) this.voice(t, { freq: mtof(root - 12), dur: six * 3, vol: 0.13, release: 0.2, cutoff: 500, rev: 0 });
      if (beat === 0 || beat === 7 || beat === 10) this.kick(t, 0.32);
      if (beat === 4 || beat === 12) this.snare(t, 0.09, 0.15);
      if (beat % 2 === 0) this.hat(t, 0.022 + (beat % 4 === 2 ? 0.01 : 0));
      if (mot !== null && beat % 2 === 0 && chance(0.6)) this.voice(t, { freq: mtof(this.scaleNote(mot, s.key + 12)), type: 'sine', dur: six * 2, vol: 0.04, release: 0.5, rev: 0.4 });
      if (chance(0.08)) this.noiseHit(t, { dur: 0.01, vol: 0.02, freq: 3000 });
    } else if (id === 'synthwave') {
      if (inChord === 0) notes.forEach((n, i) => this.voice(t, { freq: mtof(n), type: 'sawtooth', dur: six * stepsPerChord, vol: 0.022, attack: 0.6, release: 1, cutoff: 1400, detune: (i - 1) * 9, rev: 0.5 }));
      if (step % 2 === 0) this.voice(t, { freq: mtof(root - 12 + (beat % 4 === 2 ? 12 : 0)), type: 'sawtooth', dur: six * 1.6, vol: 0.06, release: 0.05, cutoff: 700, rev: 0 });
      this.voice(t, { freq: mtof(notes[step % notes.length] + 12 + (Math.floor(step / 4) % 2) * 12), type: 'square', dur: six * 0.7, vol: 0.016, release: 0.05, cutoff: 2600, rev: 0.35 });
      if (beat === 0 || beat === 8) this.kick(t, 0.45);
      if (beat === 4 || beat === 12) this.snare(t, 0.17, 0.6);
      if (beat % 2 === 0) this.hat(t, 0.025);
    } else if (id === 'chiptune') {
      if (step % 2 === 0) this.voice(t, { freq: mtof(root - 12 + (beat % 4 === 2 ? 7 : 0)), type: 'triangle', dur: six * 1.8, vol: 0.12, release: 0.02, rev: 0 });
      if (mot !== null && step % 2 === 0) this.voice(t, { freq: mtof(this.scaleNote(mot, s.key)), type: 'square', dur: six * 1.7, vol: 0.035, release: 0.03, cutoff: 5000, rev: 0.1 });
      if (beat % 4 === 2) this.voice(t, { freq: mtof(notes[(beat / 2) % notes.length] + 12), type: 'square', dur: six * 0.5, vol: 0.018, release: 0.02, rev: 0 });
      if (beat === 0 || beat === 8 || beat === 10) this.noiseHit(t, { dur: 0.08, vol: 0.12, type: 'lowpass', freq: 400 });
      if (beat === 4 || beat === 12) this.noiseHit(t, { dur: 0.1, vol: 0.09, type: 'bandpass', freq: 2500 });
      if (beat % 2 === 1) this.noiseHit(t, { dur: 0.025, vol: 0.03 });
    } else if (id === 'piano') {
      const arp = [0, 2, 1, 3, 2, 1, 3, 2];
      if (step % 2 === 0) {
        const n = notes[arp[(step / 2) % arp.length] % notes.length];
        this.voice(t, { freq: mtof(n), type: 'triangle', dur: six * 2, vol: 0.055, attack: 0.005, release: 1.6, cutoff: 2200, rev: 0.45 });
        this.voice(t, { freq: mtof(n + 12), type: 'sine', dur: six, vol: 0.012, attack: 0.005, release: 1, rev: 0.4 });
      }
      if (inChord === 0) this.voice(t, { freq: mtof(root - 12), type: 'sine', dur: six * 8, vol: 0.08, attack: 0.01, release: 2.5, rev: 0.35 });
      if (mot !== null && beat % 4 === 0 && chance(0.5)) this.voice(t, { freq: mtof(this.scaleNote(mot, s.key + 12)), type: 'sine', dur: six * 3, vol: 0.05, attack: 0.005, release: 2, rev: 0.55 });
    }
  }
}

/* ============================ Player ============================ */
class Player {
  constructor() {
    this.gen = new Generative();
    this.a = new Audio(); this.b = new Audio();
    [this.a, this.b].forEach((el) => { el.preload = 'auto'; el.addEventListener('ended', () => { if (el === this.cur && !this.gameTrack) this.next(); }); el.addEventListener('error', () => { if (el === this.cur && this.mode === 'file') setTimeout(() => this.next(), 500); }); });
    this.cur = this.a;
    this.cfg = null; this.files = []; this.queue = []; this.mode = null; this.paused = false; this.hold = new Set();
    this.listeners = new Set();
  }
  onTrack(fn) { this.listeners.add(fn); }
  announce(title) { this.title = title; this.listeners.forEach((f) => f(title)); }

  async configure(cfg) {
    this.cfg = cfg;
    this.gen.setVolume(cfg.volume);
    [this.a, this.b].forEach((el) => { if (!el.paused) el.volume = Math.min(1, cfg.volume); });
    this.files = (cfg.folders.length || cfg.files.length) ? await window.api.music.scan(cfg.folders, cfg.files) : [];
    this.queue = [];
    if (!cfg.enabled) { this.stopAll(); return; }
    if (!this.paused && !this.hold.size) this.next(true);
  }

  pool() {
    const c = this.cfg; const useFiles = c.source !== 'generative' && this.files.length;
    const useGen = c.source === 'generative' || c.source === 'both' || !this.files.length;
    return { useFiles, useGen };
  }

  next(first = false) {
    if (!this.cfg || !this.cfg.enabled || this.hold.size) return;
    this.gameTrack = null;
    const { useFiles, useGen } = this.pool();
    const pickGen = useGen && (!useFiles || (this.cfg.source === 'both' && Math.random() < 0.35));
    if (pickGen) {
      this.fadeEl(this.cur, 0, 1200);
      const style = this.cfg.style === 'random' || !first ? (this.cfg.style === 'random' ? 'random' : this.cfg.style) : this.cfg.style;
      const name = this.gen.start(style);
      this.mode = 'gen';
      this.announce(`${name} · trilha generativa`);
      if (this.cfg.source === 'both' && useFiles) { clearTimeout(this.genTimer); this.genTimer = setTimeout(() => { if (this.mode === 'gen' && !this.paused) this.next(); }, 4 * 60000); }
      return;
    }
    if (!this.queue.length) this.queue = this.cfg.shuffle ? [...this.files].sort(() => Math.random() - 0.5) : [...this.files];
    const file = this.queue.shift();
    if (file) this.playFile(file, false);
  }

  playFile(file, loop) {
    this.gen.stop(1.2);
    const old = this.cur; const nu = old === this.a ? this.b : this.a;
    nu.src = 'media://file/' + encodeURIComponent(file);
    nu.loop = !!loop; nu.volume = 0; nu.currentTime = 0;
    nu.play().then(() => this.fadeEl(nu, Math.min(1, this.cfg.volume), 1500)).catch(() => {});
    this.fadeEl(old, 0, 1500, true);
    this.cur = nu; this.mode = 'file';
    this.announce(file.split(/[\\/]/).pop().replace(/\.[^.]+$/, '').replace(/[_]+/g, ' '));
  }

  fadeEl(el, to, ms, pauseAfter) {
    clearInterval(el._fade);
    const from = el.volume; const t0 = performance.now();
    el._fade = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      el.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k >= 1) { clearInterval(el._fade); if (pauseAfter && to === 0) el.pause(); }
    }, 40);
  }

  stopAll() { this.gen.stop(0.8); this.fadeEl(this.a, 0, 800, true); this.fadeEl(this.b, 0, 800, true); this.mode = null; }

  /** Motivos para silenciar: 'game', 'hidden', 'user' */
  pause(reason) {
    this.hold.add(reason);
    if (this.mode === 'gen') this.gen.stop(1); else this.fadeEl(this.cur, 0, 900, true);
  }
  resume(reason) {
    this.hold.delete(reason);
    if (this.hold.size || !this.cfg || !this.cfg.enabled) return;
    if (this.mode === 'gen') this.gen.resume();
    else if (this.mode === 'file' && this.cur.src) { this.cur.play().catch(() => {}); this.fadeEl(this.cur, Math.min(1, this.cfg.volume), 1200); }
    else this.next(true);
  }
  toggleUser() {
    if (this.hold.has('user')) { this.resume('user'); return true; }
    this.pause('user'); return false;
  }

  /** Música própria do jogo em foco (com atraso para não trocar a cada passo) */
  focusGame(g) {
    clearTimeout(this.gameTimer);
    if (!this.cfg || !this.cfg.enabled || !this.cfg.gameMusic || this.hold.size) return;
    const file = g && g.music;
    if (!file && this.gameTrack) { this.gameTimer = setTimeout(() => { this.gameTrack = null; this.next(); }, 900); return; }
    if (!file || file === this.gameTrack) return;
    this.gameTimer = setTimeout(() => { this.gameTrack = file; this.playFile(file, true); this.announce(`${g.name} · tema do jogo`); }, 1200);
  }
}

export const music = new Player();
