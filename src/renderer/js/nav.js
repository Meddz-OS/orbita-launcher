// Navegação espacial + entrada por teclado e controle (Gamepad API)
//
// Como o foco anda:
//  1. data-nav-<dir>="seletor" no elemento: vai direto para lá.
//  2. Dentro de um grupo linear (data-nav-group="x"|"y"): vai para o vizinho no DOM.
//  3. Procura geométrica, só dentro da zona atual (data-zone).
//  4. Saída de zona: data-zone-<dir>="seletor da outra zona" (volta ao último item focado nela).
//  5. Procura geométrica global (quando a zona não diz nada).
import { sounds } from './sounds.js';

const listeners = new Set();
export const input = { lastDevice: 'keyboard' };
const cfg = { swapAB: false, rumble: true, deadzone: 0.5 };
let defaultFocus = null;

export function configure(opts) { Object.assign(cfg, opts || {}); }
export function setDefaultFocus(fn) { defaultFocus = fn; }
export function onAction(fn) { listeners.add(fn); return () => listeners.delete(fn); }

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]):not([type=hidden]), textarea, [tabindex]:not([tabindex="-1"]), .focusable';

export function activeLayer() {
  const layers = document.querySelectorAll('#overlays > .layer:not(.closing)');
  return layers.length ? layers[layers.length - 1] : document.getElementById('main-layer');
}

function visible(el) {
  if (!el.isConnected) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  if (r.bottom < -2000 || r.top > innerHeight + 2000) return false;
  const st = getComputedStyle(el);
  return st.visibility !== 'hidden' && st.display !== 'none' && parseFloat(st.opacity) > 0.02 && !el.closest('[inert]');
}

export function focusables(root = activeLayer()) {
  return [...root.querySelectorAll(FOCUSABLE)].filter((el) => !el.closest('.no-nav') && visible(el));
}

export function current() {
  const a = document.activeElement;
  return a && a !== document.body && activeLayer().contains(a) ? a : null;
}

export function focus(el, opts = {}) {
  if (!el) return false;
  document.querySelectorAll('.focused').forEach((x) => x.classList.remove('focused'));
  el.classList.add('focused');
  el.focus({ preventScroll: true });
  if (!opts.noScroll) scrollIntoViewIfNeeded(el);
  el.dispatchEvent(new CustomEvent('navfocus', { bubbles: true }));
  return true;
}

function scrollIntoViewIfNeeded(el, pass = 0) {
  const sc = el.closest('[data-scroll]');
  // Cards que crescem/encolhem ao ganhar foco mudam de posição durante a animação:
  // corrige a rolagem de novo quando a animação termina, para o item não ficar cortado.
  if (sc && pass === 0) {
    clearTimeout(sc._fix); clearTimeout(sc._fix2);
    sc._fix = setTimeout(() => { if (document.activeElement === el) scrollIntoViewIfNeeded(el, 1); }, 320);
    // Última conferência quando tudo parou: sem animação, só se ainda estiver fora do lugar
    sc._fix2 = setTimeout(() => { if (document.activeElement === el) scrollIntoViewIfNeeded(el, 2); }, 750);
    if (!sc._te) {
      sc._te = true;
      sc.addEventListener('transitionend', (e) => {
        if (!/width|height|transform/.test(e.propertyName)) return;
        const a = document.activeElement;
        if (a && sc.contains(a) && a.classList.contains('focused')) { clearTimeout(sc._fix3); sc._fix3 = setTimeout(() => scrollIntoViewIfNeeded(a, 2), 30); }
      });
    }
  }
  if (sc && sc.dataset.scroll === 'center-x') {
    const r = el.getBoundingClientRect(); const pr = sc.getBoundingClientRect();
    const anchor = parseFloat(sc.dataset.anchor || '0');
    const pad = Math.max(parseFloat(getComputedStyle(sc).paddingLeft) || 0, 16);
    const left = anchor === 0.5
      ? sc.scrollLeft + (r.left - pr.left) - pr.width / 2 + r.width / 2
      : sc.scrollLeft + (r.left - pr.left) - pr.width * anchor - pad;
    const target = Math.max(0, Math.min(left, sc.scrollWidth - sc.clientWidth));
    if (pass === 2) { if (Math.abs(target - sc.scrollLeft) > 1) sc.scrollTo({ left: target, behavior: 'auto' }); }
    else sc.scrollTo({ left: target, behavior: document.body.classList.contains('no-anim') ? 'auto' : 'smooth' });
  }
  const vs = el.closest('[data-vscroll]');
  if (vs) {
    const row = el.closest('[data-vrow]') || el;
    const rr = row.getBoundingClientRect(); const vr = vs.getBoundingClientRect();
    const off = parseFloat(vs.dataset.vscroll) || 0;
    vs.scrollTo({ top: vs.scrollTop + (rr.top - vr.top) - off, behavior: 'smooth' });
    return;
  }
  if (!sc) el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
}

function remembered(container) {
  const last = container && container._lastFocus;
  return last && last.isConnected && container.contains(last) && visible(last) ? last : null;
}

export function focusFirst(root = activeLayer()) {
  if (root.id === 'main-layer' && defaultFocus) { const el = defaultFocus(); if (el && visible(el)) return focus(el); }
  const pref = root.querySelector('[data-autofocus]');
  const list = focusables(root);
  return focus(pref && visible(pref) ? pref : list[0]);
}

/** Pontuação geométrica: favorece quem está alinhado (sobreposição no eixo perpendicular). */
function best(cur, list, dir) {
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
  let winner = null; let bestScore = Infinity;
  for (const el of list) {
    if (el === cur || el.contains(cur) || cur.contains(el)) continue;
    const e = el.getBoundingClientRect();
    const ex = e.left + e.width / 2; const ey = e.top + e.height / 2;
    let gap; let overlap; let perp;
    if (dir === 'left' || dir === 'right') {
      gap = dir === 'right' ? e.left - r.right : r.left - e.right;
      const ctr = dir === 'right' ? ex - cx : cx - ex;
      if (ctr <= 4 || gap < -Math.min(r.width, e.width) * 0.6) continue;
      overlap = Math.min(r.bottom, e.bottom) - Math.max(r.top, e.top);
      perp = Math.abs(ey - cy);
    } else {
      gap = dir === 'down' ? e.top - r.bottom : r.top - e.bottom;
      const ctr = dir === 'down' ? ey - cy : cy - ey;
      if (ctr <= 4 || gap < -Math.min(r.height, e.height) * 0.6) continue;
      overlap = Math.min(r.right, e.right) - Math.max(r.left, e.left);
      perp = Math.abs(ex - cx);
    }
    gap = Math.max(0, gap);
    // alinhados ganham muito; desalinhados pagam caro pelo desvio lateral
    const score = overlap > 0 ? gap + perp * 0.15 : gap + perp * 2.5 + 400;
    if (score < bestScore) { bestScore = score; winner = el; }
  }
  return winner;
}

function enter(target, cur) {
  if (!target) return null;
  // entrar num grupo/zona: volta ao último item focado nela
  const g = target.closest('[data-nav-group]');
  if (g && g !== (cur && cur.closest('[data-nav-group]'))) { const m = remembered(g); if (m) return m; }
  const z = target.closest('[data-zone]');
  if (z && z !== (cur && cur.closest('[data-zone]'))) {
    if (z.dataset.zoneEntry) { const e = z.querySelector(z.dataset.zoneEntry); if (e && visible(e)) return e; }
    const m = remembered(z); if (m) return m;
  }
  return target;
}

function zoneTarget(cur, dir) {
  const zone = cur.closest('[data-zone]');
  if (!zone) return null;
  const sel = zone.dataset['zone' + dir[0].toUpperCase() + dir.slice(1)];
  if (!sel) return null;
  if (sel === 'none') return 'none';
  const tz = activeLayer().querySelector(sel);
  if (!tz) return null;
  if (tz.dataset.zoneEntry) { const e = tz.querySelector(tz.dataset.zoneEntry); if (e && visible(e)) return e; }
  const mem = remembered(tz);
  if (mem) return mem;
  const items = focusables(tz);
  if (!items.length) return null;
  // o mais próximo no eixo perpendicular
  const r = cur.getBoundingClientRect();
  const c = (dir === 'up' || dir === 'down') ? r.left + r.width / 2 : r.top + r.height / 2;
  return items.reduce((a, b) => {
    const ra = a.getBoundingClientRect(); const rb = b.getBoundingClientRect();
    const da = Math.abs(((dir === 'up' || dir === 'down') ? ra.left + ra.width / 2 : ra.top + ra.height / 2) - c);
    const db = Math.abs(((dir === 'up' || dir === 'down') ? rb.left + rb.width / 2 : rb.top + rb.height / 2) - c);
    return db < da ? b : a;
  });
}

/** Move o foco na direção dada. */
export function move(dir) {
  let cur = current();
  if (!cur) { focusFirst(); return true; }
  const layer = activeLayer();

  const ov = cur.dataset['nav' + dir[0].toUpperCase() + dir.slice(1)];
  if (ov) {
    if (ov === 'none') return false;
    const t = layer.querySelector(ov);
    if (t && visible(t)) return focus(enter(t, cur));
  }

  const group = cur.closest('[data-nav-group]');
  if (group && layer.contains(group)) {
    const axis = group.dataset.navGroup;
    const along = (axis === 'x' && (dir === 'left' || dir === 'right')) || (axis === 'y' && (dir === 'up' || dir === 'down'));
    if (along) {
      const items = focusables(group).filter((e) => e.closest('[data-nav-group]') === group);
      const i = items.indexOf(cur);
      const step = (dir === 'left' || dir === 'up') ? -1 : 1;
      let next = items[i + step];
      if (!next && group.dataset.navWrap === 'true') next = items[step > 0 ? 0 : items.length - 1];
      if (next) return focus(next);
      const zt = zoneTarget(cur, dir);
      if (zt && zt !== 'none') return focus(zt);
      if (group.dataset.navEscape !== 'true') return false;
    }
  }

  const zone = cur.closest('[data-zone]');
  if (zone) {
    const inZone = best(cur, focusables(zone), dir);
    if (inZone) return focus(enter(inZone, cur));
    const zt = zoneTarget(cur, dir);
    if (zt === 'none') return false;
    if (zt) return focus(zt);
  }

  const any = best(cur, focusables(layer), dir);
  if (any) return focus(enter(any, cur));
  return false;
}

document.addEventListener('navfocus', (e) => {
  const g = e.target.closest('[data-nav-group]');
  if (g) g._lastFocus = e.target;
  const z = e.target.closest('[data-zone]');
  if (z) z._lastFocus = e.target;
});

function emit(action, src) {
  for (const fn of [...listeners].reverse()) {
    if (fn(action, src) === true) return true;
  }
  return false;
}

function rumble(ms = 18, strong = 0.15, weak = 0.35) {
  if (!cfg.rumble || input.lastDevice !== 'gamepad') return;
  for (const p of navigator.getGamepads ? navigator.getGamepads() : []) {
    if (p && p.vibrationActuator && p.vibrationActuator.playEffect) {
      p.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
    }
  }
}

/** Ação padrão para cada botão */
function handle(action, src) {
  if (emit(action, src)) return;
  const cur = current();
  switch (action) {
    case 'up': case 'down': case 'left': case 'right': {
      if (cur && cur.classList.contains('choice') && (action === 'left' || action === 'right')) {
        cur.dispatchEvent(new CustomEvent('choice', { detail: action === 'left' ? -1 : 1 }));
        sounds.move();
        return;
      }
      if (move(action)) { sounds.move(); rumble(); } else { sounds.bump(); rumble(40, 0.35, 0.1); }
      break;
    }
    case 'accept':
      if (cur) { sounds.select(); rumble(30, 0.2, 0.5); cur.click(); } else focusFirst();
      break;
    default: break;
  }
}

/* ------------------------------ Teclado ------------------------------- */
const KEYMAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  Enter: 'accept', Escape: 'back', Backspace: 'back', q: 'lb', e: 'rb', Q: 'lb', E: 'rb', PageUp: 'lb', PageDown: 'rb',
  ' ': 'x', p: 'x', P: 'x', y: 'y', Y: 'y', Tab: null, F1: 'start', m: 'start', M: 'start', '/': 'select', F3: 'select', F11: 'fullscreen',
  n: 'rt', N: 'rt', k: 'lt', K: 'lt'
};

window.addEventListener('keydown', (ev) => {
  setDevice('keyboard');
  const t = ev.target;
  const typing = t && (t.tagName === 'INPUT' && !['checkbox', 'range', 'button'].includes(t.type) || t.tagName === 'TEXTAREA');
  if (typing) {
    if (ev.key === 'Escape') { t.blur(); focus(t); ev.preventDefault(); return; }
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { if (t.tagName === 'TEXTAREA') return; }
    else if (ev.key === 'Enter' && t.tagName !== 'TEXTAREA') { t.dispatchEvent(new Event('change', { bubbles: true })); handle('down'); ev.preventDefault(); return; }
    else return;
  }
  const action = KEYMAP[ev.key];
  if (action === undefined) return;
  ev.preventDefault();
  if (action === null) { handle(ev.shiftKey ? 'up' : 'down', 'keyboard'); return; }
  if (action === 'fullscreen') { window.api.app.toggleFullscreen(); return; }
  handle(action, 'keyboard');
});

function setDevice(d) {
  if (input.lastDevice !== d) { input.lastDevice = d; document.body.dataset.input = d; }
}

// O Chromium dispara mousemove "sintético" quando a tela rola por baixo de um cursor parado.
// Só conta como mouse de verdade se o ponteiro realmente se moveu.
let mx = -1; let my = -1;
window.addEventListener('mousemove', (e) => {
  const moved = Math.abs(e.screenX - mx) + Math.abs(e.screenY - my) > 3;
  mx = e.screenX; my = e.screenY;
  if (moved && (e.movementX || e.movementY)) setDevice('mouse');
}, { passive: true });
window.addEventListener('mousedown', () => setDevice('mouse'), { passive: true });
window.addEventListener('wheel', () => setDevice('mouse'), { passive: true });

document.addEventListener('mouseover', (ev) => {
  if (input.lastDevice !== 'mouse') return;
  const el = ev.target.closest(FOCUSABLE);
  if (el && activeLayer().contains(el) && el !== document.activeElement && !el.matches('input,textarea')) focus(el, { noScroll: true });
});

/* ------------------------------ Controle ------------------------------ */
// Mapeamento "standard" (XInput, DualShock/DualSense no Chromium, etc.)
const STD = { 0: 'accept', 1: 'back', 2: 'x', 3: 'y', 4: 'lb', 5: 'rb', 6: 'lt', 7: 'rt', 8: 'select', 9: 'start', 12: 'up', 13: 'down', 14: 'left', 15: 'right', 16: 'guide' };
// Controles genéricos DirectInput (mapping vazio): botões 0-3 variam; o D-pad vem como "hat" num eixo
const GENERIC = { 0: 'x', 1: 'accept', 2: 'back', 3: 'y', 4: 'lb', 5: 'rb', 6: 'lt', 7: 'rt', 8: 'select', 9: 'start', 12: 'guide' };
const HAT = [[-1, 'up'], [-0.714, 'up right'], [-0.428, 'right'], [-0.143, 'down right'], [0.143, 'down'], [0.428, 'down left'], [0.714, 'left'], [1, 'up left']];

const held = {};
const nextRepeat = {};
const stick = { x: 0, y: 0, dir: null };
const REPEATABLE = new Set(['up', 'down', 'left', 'right', 'lb', 'rb']);
export const padState = { pads: [], pressed: new Set() };

function hatDirs(v) {
  if (v === undefined || v === null || Math.abs(v) > 1.05) return [];
  for (const [val, dirs] of HAT) if (Math.abs(v - val) < 0.1) return dirs.split(' ');
  return [];
}

function readPads() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter((p) => p && p.connected) : [];
  const pressed = new Set();
  let lx = 0; let ly = 0; let ry = 0;
  for (const p of pads) {
    const map = p.mapping === 'standard' ? STD : GENERIC;
    p.buttons.forEach((b, i) => { if ((b.pressed || b.value > 0.6) && map[i]) pressed.add(map[i]); });
    if (p.mapping !== 'standard') {
      for (const ax of [9, 6, 7]) hatDirs(p.axes[ax]).forEach((d) => pressed.add(d));
    }
    const ax0 = p.axes[0] || 0; const ax1 = p.axes[1] || 0;
    if (Math.hypot(ax0, ax1) > Math.hypot(lx, ly)) { lx = ax0; ly = ax1; }
    const r = p.mapping === 'standard' ? (p.axes[3] || 0) : (p.axes[5] ?? p.axes[3] ?? 0);
    if (Math.abs(r) > Math.abs(ry)) ry = r;
  }
  if (cfg.swapAB) {
    const a = pressed.has('accept'); const b = pressed.has('back');
    pressed.delete('accept'); pressed.delete('back');
    if (a) pressed.add('back'); if (b) pressed.add('accept');
  }
  // Analógico: só o eixo dominante, com histerese (entra em 0.5, sai em 0.3)
  const mag = Math.hypot(lx, ly);
  if (stick.dir) {
    const still = (stick.dir === 'left' && lx < -0.3) || (stick.dir === 'right' && lx > 0.3) || (stick.dir === 'up' && ly < -0.3) || (stick.dir === 'down' && ly > 0.3);
    if (!still) stick.dir = null;
  }
  if (!stick.dir && mag > cfg.deadzone) {
    stick.dir = Math.abs(lx) > Math.abs(ly) ? (lx < 0 ? 'left' : 'right') : (ly < 0 ? 'up' : 'down');
  }
  if (stick.dir) pressed.add(stick.dir);
  // Diagonal no D-pad: mantém a direção mais recente para evitar "pulos" duplos
  const dirs = ['up', 'down', 'left', 'right'].filter((d) => pressed.has(d));
  if (dirs.length > 1) {
    const keep = dirs.find((d) => !held[d]) || dirs.find((d) => held[d]) ;
    dirs.forEach((d) => { if (d !== keep) pressed.delete(d); });
  }
  padState.pads = pads; padState.pressed = pressed;
  return { pressed, ry, any: pads.length > 0 };
}

function pollPads() {
  const now = performance.now();
  const { pressed, ry } = readPads();
  for (const a of pressed) {
    if (!held[a]) {
      held[a] = true; nextRepeat[a] = now + 360;
      setDevice('gamepad'); handle(a, 'gamepad');
    } else if (REPEATABLE.has(a) && now >= nextRepeat[a]) {
      // acelera quando segurado por muito tempo
      const holdTime = now - (nextRepeat[a + '_start'] || now);
      nextRepeat[a] = now + (holdTime > 1500 ? 45 : 90);
      handle(a, 'gamepad');
    }
    if (!nextRepeat[a + '_start']) nextRepeat[a + '_start'] = now;
  }
  for (const a of Object.keys(held)) if (!pressed.has(a)) { delete held[a]; delete nextRepeat[a + '_start']; }
  if (Math.abs(ry) > 0.25) {
    setDevice('gamepad');
    const sc = activeLayer().querySelector('[data-rscroll]');
    if (sc) sc.scrollTop += ry * 24;
  }
  requestAnimationFrame(pollPads);
}
requestAnimationFrame(pollPads);
window.addEventListener('gamepadconnected', (e) => { document.body.classList.add('has-pad'); window.dispatchEvent(new CustomEvent('pad-change', { detail: e.gamepad })); });
window.addEventListener('gamepaddisconnected', () => {
  if (![...navigator.getGamepads()].some(Boolean)) document.body.classList.remove('has-pad');
  window.dispatchEvent(new CustomEvent('pad-change'));
});

export function trigger(action) { handle(action, 'virtual'); }
