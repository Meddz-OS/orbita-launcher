// Sons de interface sintetizados (sem arquivos de áudio)
let ctx = null;
let enabled = true;

function tone(freq, dur = 0.05, type = 'sine', vol = 0.05, slide = 0) {
  if (!enabled) return;
  try {
    ctx = ctx || new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  } catch (_) { /* sem áudio */ }
}

let lastMove = 0;
export const sounds = {
  setEnabled(v) { enabled = !!v; },
  move() { const t = performance.now(); if (t - lastMove < 45) return; lastMove = t; tone(880, 0.035, 'sine', 0.025); },
  select() { tone(660, 0.07, 'triangle', 0.05, 1.5); },
  back() { tone(520, 0.07, 'triangle', 0.04, 0.6); },
  bump() { tone(180, 0.05, 'sine', 0.03); },
  launch() { tone(440, 0.12, 'triangle', 0.05, 2); setTimeout(() => tone(880, 0.18, 'sine', 0.04, 1.5), 90); },
  tab() { tone(990, 0.04, 'square', 0.015); }
};
