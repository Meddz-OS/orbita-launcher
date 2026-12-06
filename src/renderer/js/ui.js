// Utilitários de interface: criação de elementos, ícones, modais, formulários, teclado virtual
import { focus, focusFirst, onAction, input, current, activeLayer } from './nav.js';
import { sounds } from './sounds.js';
import { tr, locale, getLang } from './i18n.js';
export { tr };

export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'title' || k === 'placeholder' || k === 'alt' || k === 'aria-label' || k === 'data-tip') el.setAttribute(k, tr(String(v)));
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  for (const c of kids.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(typeof c === 'string' ? tr(c) : String(c)));
  }
  return el;
}

const P = {
  play: '<path d="M7 4v16l13-8z" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  starFill: '<path fill="currentColor" d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  power: '<path d="M12 3v9"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/>',
  back: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4-2v-4z"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  apps: '<g fill="currentColor"><rect x="3" y="3" width="4" height="4"/><rect x="10" y="3" width="4" height="4"/><rect x="17" y="3" width="4" height="4"/><rect x="3" y="10" width="4" height="4"/><rect x="10" y="10" width="4" height="4"/><rect x="17" y="10" width="4" height="4"/><rect x="3" y="17" width="4" height="4"/><rect x="10" y="17" width="4" height="4"/><rect x="17" y="17" width="4" height="4"/></g>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  gamepad: '<path d="M6 8h12a4 4 0 0 1 4 4v2a3 3 0 0 1-5.4 1.8L15 14H9l-1.6 1.8A3 3 0 0 1 2 14v-2a4 4 0 0 1 4-4z"/><path d="M7 11v3M5.5 12.5h3"/><circle cx="16" cy="11.5" r=".6" fill="currentColor"/><circle cx="18" cy="13" r=".6" fill="currentColor"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  save: '<path d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  chevronLeft: '<path d="m15 6-6 6 6 6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cpu: '<rect x="6" y="6" width="12" height="12" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  store: '<path d="M4 9h16l-1-4H5z"/><path d="M5 9v11h14V9"/><path d="M10 20v-6h4v6"/>',
  fire: '<path d="M12 3s5 4.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 1.5-4S9 12 11 12c0-4 1-9 1-9z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H4a3 3 0 0 0 4 4M16 6h4a3 3 0 0 1-4 4M12 13v4M8 21h8M9 17h6v4H9z"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.5 0-1.5-1.5-1.5-1.5-3 0-1 .8-1.5 1.8-1.5H16a5 5 0 0 0 5-5c0-3.9-4-7-9-7z"/><circle cx="7.5" cy="11" r="1" fill="currentColor"/><circle cx="10" cy="7" r="1" fill="currentColor"/><circle cx="15" cy="7.5" r="1" fill="currentColor"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="1" fill="currentColor"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'
};

export function icon(name, cls = '') {
  const span = document.createElement('span');
  span.className = 'ico ' + cls;
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
  return span;
}

/** Glyph de botão (A, B, X, Y, LB, RB, ≡, ⧉) que muda conforme o dispositivo */
const KEYS = { a: 'Enter', b: 'Esc', x: 'Espaço', y: 'Y', lb: 'Q', rb: 'E', start: 'M', select: '/' };
export function glyph(btn) {
  return h('span', { class: `glyph glyph-${btn}` },
    h('span', { class: 'g-pad' }, { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', start: '≡', select: '⧉' }[btn] || btn),
    h('span', { class: 'g-key' }, KEYS[btn] || btn));
}

/* ------------------------------- Modais ------------------------------- */
const stack = [];
export function modal({ cls = '', onClose, closeOnBack = true, onBack = null } = {}) {
  const prevFocus = current();
  const layer = h('div', { class: 'layer ' + cls });
  document.dispatchEvent(new CustomEvent('modal-open'));
  document.getElementById('overlays').append(layer);
  document.getElementById('main-layer').setAttribute('inert', '');
  const m = {
    el: layer,
    closed: false,
    closeOnBack,
    onBack,
    close() {
      if (m.closed) return;
      m.closed = true;
      stack.splice(stack.indexOf(m), 1);
      layer.classList.add('closing');
      setTimeout(() => layer.remove(), 160);
      layer.setAttribute('inert', '');
      if (!stack.length) document.getElementById('main-layer').removeAttribute('inert');
      if (onClose) onClose();
      requestAnimationFrame(() => {
        if (prevFocus && prevFocus.isConnected && activeLayer().contains(prevFocus)) focus(prevFocus, { noScroll: true });
        else if (!current()) focusFirst();
      });
    }
  };
  stack.push(m);
  layer.addEventListener('mousedown', (e) => { if (e.target === layer && closeOnBack) { sounds.back(); m.close(); } });
  return m;
}
export function topModal() { return stack[stack.length - 1] || null; }

onAction((a) => {
  if (a === 'back') {
    const m = topModal();
    if (m && m.onBack) { sounds.back(); m.onBack(); return true; }
    if (m && m.closeOnBack) { sounds.back(); m.close(); return true; }
  }
  if (a === 'accept' && input.lastDevice === 'gamepad') {
    const c = current();
    if (c && ((c.tagName === 'INPUT' && ['text', 'search', 'password', 'url', 'number', ''].includes(c.type)) || c.tagName === 'TEXTAREA')) {
      osk(c);
      return true;
    }
  }
  return false;
});

export function toast(msg, type = 'info', ms = 3500) {
  const t = h('div', { class: `toast toast-${type}` }, icon(type === 'error' ? 'x' : type === 'ok' ? 'check' : 'bell'), h('span', null, msg));
  document.getElementById('toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, ms);
}

export function confirmDialog(title, text, buttons = [{ label: 'OK', value: true, primary: true }, { label: 'Cancelar', value: false }]) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({ cls: 'dialog-layer', onClose: () => { if (!done) resolve(null); } });
    const box = h('div', { class: 'dialog' },
      h('h2', null, title), text ? h('p', null, text) : null,
      h('div', { class: 'dialog-buttons' }, buttons.map((b, i) => h('button', {
        class: 'btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : ''), 'data-autofocus': i === 0 ? true : null,
        onclick: () => { done = true; resolve(b.value); m.close(); }
      }, b.icon ? icon(b.icon) : null, b.label))));
    m.el.append(box);
    requestAnimationFrame(() => focusFirst(m.el));
  });
}

/** Menu de ações (lista vertical) */
export function actionMenu(title, items, opts = {}) {
  const m = modal({ cls: 'dialog-layer' });
  const box = h('div', { class: 'dialog menu-dialog' + (opts.cls ? ' ' + opts.cls : '') },
    opts.brand ? h('img', { class: 'menu-brand', src: 'img/orbita-logo-on-dark.svg', alt: 'Orbita' }) : title ? h('h2', null, title) : null,
    h('div', { class: 'menu-list', 'data-nav-group': 'y' }, items.filter(Boolean).map((it) => h('button', {
      class: 'menu-item' + (it.danger ? ' danger' : ''),
      onclick: async () => { m.close(); await it.action(); }
    }, it.icon ? icon(it.icon) : null, h('span', null, it.label), it.hint ? h('small', null, it.hint) : null))));
  m.el.append(box);
  requestAnimationFrame(() => focusFirst(m.el));
  return m;
}

/* --------------------------- Campos de formulário --------------------------- */
export function field(label, control, help) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, help ? h('small', { class: 'field-help' }, help) : null);
}

export function textField(label, value, onChange, opts = {}) {
  const inp = h(opts.multiline ? 'textarea' : 'input', {
    type: opts.password ? 'password' : 'text', value: opts.multiline ? null : (value ?? ''), placeholder: opts.placeholder || '',
    spellcheck: 'false', rows: opts.rows || null
  });
  if (opts.multiline) inp.value = value ?? '';
  inp.addEventListener('change', () => onChange(inp.value));
  const row = h('div', { class: 'input-row' }, inp);
  if (opts.browse) {
    row.append(h('button', {
      class: 'btn small', type: 'button', onclick: async (e) => {
        e.preventDefault();
        const p = opts.browse === 'folder'
          ? await window.api.dialog.openFolder({ defaultPath: inp.value || undefined })
          : await window.api.dialog.openFile({ filters: opts.filters, defaultPath: inp.value || undefined });
        if (p) { inp.value = p; onChange(p); }
      }
    }, icon('folder'), 'Procurar'));
  }
  if (opts.link) row.append(h('button', { class: 'btn small', type: 'button', onclick: (e) => { e.preventDefault(); window.api.app.openExternal(opts.link.url); } }, icon('link'), opts.link.label));
  const f = field(label, row, opts.help);
  f.input = inp;
  return f;
}

export function toggle(label, value, onChange, help) {
  let v = !!value;
  const btn = h('button', { class: 'toggle' + (v ? ' on' : ''), type: 'button', role: 'switch' }, h('span', { class: 'knob' }));
  btn.addEventListener('click', (e) => { e.preventDefault(); v = !v; btn.classList.toggle('on', v); onChange(v); });
  return h('div', { class: 'field field-inline' }, h('div', null, h('span', { class: 'field-label' }, label), help ? h('small', { class: 'field-help' }, help) : null), btn);
}

/** Seletor que troca com ←/→ (compatível com controle) e abre lista com clique */
export function choice(label, options, value, onChange, help) {
  let idx = Math.max(0, options.findIndex((o) => o.value === value));
  const txt = h('span', { class: 'choice-value' });
  const el = h('button', { class: 'choice', type: 'button' }, icon('chevronLeft', 'ch-l'), txt, icon('chevronRight', 'ch-r'));
  const render = () => { txt.textContent = options[idx] ? tr(String(options[idx].label)) : '—'; };
  const set = (i) => { idx = (i + options.length) % options.length; render(); onChange(options[idx].value); };
  el.addEventListener('choice', (e) => set(idx + e.detail));
  el.addEventListener('click', (e) => {
    e.preventDefault();
    const r = e.target.closest('.ch-l') ? -1 : e.target.closest('.ch-r') ? 1 : 0;
    if (r) return set(idx + r);
    actionMenu(label, options.map((o, i) => ({ label: o.label, icon: i === idx ? 'check' : null, action: () => set(i) })), { cls: 'choice-menu' });
  });
  render();
  const f = field(label, el, help);
  f.choiceEl = el;
  f.setOptions = (opts, val) => { options = opts; idx = Math.max(0, opts.findIndex((o) => o.value === val)); render(); };
  return f;
}

export function slider(label, min, max, step, value, onChange, fmt = (v) => v) {
  let v = value;
  const out = h('span', { class: 'slider-val' }, fmt(v));
  const bar = h('span', { class: 'slider-fill' });
  const el = h('button', { class: 'choice slider', type: 'button' }, h('span', { class: 'slider-track' }, bar), out);
  const render = () => { bar.style.width = ((v - min) / (max - min) * 100) + '%'; out.textContent = fmt(v); };
  el.addEventListener('choice', (e) => { v = Math.min(max, Math.max(min, +(v + e.detail * step).toFixed(3))); render(); onChange(v); });
  el.addEventListener('click', (e) => {
    const r = el.querySelector('.slider-track').getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right) { v = Math.round((min + (e.clientX - r.left) / r.width * (max - min)) / step) * step; v = +v.toFixed(3); render(); onChange(v); }
  });
  render();
  return field(label, el);
}

export function section(title, ...kids) {
  return h('section', { class: 'form-section' }, title ? h('h3', null, title) : null, ...kids);
}

/* --------------------------- Teclado virtual --------------------------- */
const ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '/'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ':', '\\'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', '.', ',', '_', "'"]
];
export function osk(target, { live } = {}) {
  let shift = false;
  const m = modal({ cls: 'osk-layer' });
  const disp = h('input', { class: 'osk-display', value: target.value, tabindex: '-1' });
  const commit = () => { target.value = disp.value; target.dispatchEvent(new Event('input', { bubbles: true })); target.dispatchEvent(new Event('change', { bubbles: true })); };
  const type = (s) => { disp.value += shift ? s.toUpperCase() : s; if (live) commit(); };
  const keys = h('div', { class: 'osk-keys' }, ROWS.map((r) => h('div', { class: 'osk-row' }, r.map((k) => h('button', { class: 'osk-key', onclick: () => type(k) }, k)))),
    h('div', { class: 'osk-row' },
      h('button', { class: 'osk-key wide', onclick: () => { shift = !shift; keys.classList.toggle('shift', shift); } }, '⇧ Maiúsc.'),
      h('button', { class: 'osk-key xwide', onclick: () => type(' ') }, 'Espaço'),
      h('button', { class: 'osk-key wide', onclick: () => { disp.value = disp.value.slice(0, -1); if (live) commit(); } }, '⌫ Apagar'),
      h('button', { class: 'osk-key wide primary', 'data-ok': true, onclick: () => { commit(); m.close(); } }, '✓ OK')));
  const unsub = onAction((a) => {
    if (m.closed) { unsub(); return false; }
    if (topModal() !== m) return false;
    if (a === 'x') { disp.value = disp.value.slice(0, -1); if (live) commit(); return true; }
    if (a === 'y') { type(' '); return true; }
    if (a === 'start') { commit(); m.close(); return true; }
    if (a === 'lb' || a === 'rb') { shift = !shift; keys.classList.toggle('shift', shift); return true; }
    return false;
  });
  m.el.append(h('div', { class: 'osk' }, disp, keys,
    h('div', { class: 'osk-hints' }, glyph('x'), ' apagar  ', glyph('y'), ' espaço  ', glyph('lb'), ' maiúsc.  ', glyph('start'), ' confirmar  ', glyph('b'), ' cancelar')));
  requestAnimationFrame(() => focus(keys.querySelector('.osk-key')));
  return m;
}

/* ------------------------------ Formatação ------------------------------ */
export function fmtPlaytime(sec) {
  const en = getLang() === 'en';
  if (!sec) return en ? 'Never played' : 'Nunca jogado';
  const hrs = sec / 3600;
  if (hrs < 1) { const m = Math.max(1, Math.round(sec / 60)); return en ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : `${m} ${m === 1 ? 'minuto' : 'minutos'}`; }
  if (hrs < 10) { const v = hrs.toFixed(1); return en ? `${v} hours` : `${v.replace('.', ',')} horas`; }
  return en ? `${Math.round(hrs)} hours` : `${Math.round(hrs)} horas`;
}
export function fmtDate(ts) {
  const en = getLang() === 'en';
  if (!ts) return '—';
  const d = new Date(ts); const now = new Date();
  const days = Math.floor((now - d) / 86400000);
  if (days === 0 && d.getDate() === now.getDate()) return en ? 'Today' : 'Hoje';
  if (days <= 1) return en ? 'Yesterday' : 'Ontem';
  if (days < 7) return en ? `${days} days ago` : `Há ${days} dias`;
  return d.toLocaleDateString(locale());
}

/** Siglas curtas dos sistemas, para botões e chips. */
export const SYSTEM_ABBR = {
  'NES': 'NES', 'SNES': 'SNES', 'Nintendo 64': 'N64', 'GameCube': 'GC', 'Wii': 'WII', 'Wii U': 'WIIU', 'Nintendo Switch': 'NSW',
  'Game Boy': 'GB', 'Game Boy Color': 'GBC', 'Game Boy Advance': 'GBA', 'Nintendo DS': 'NDS', 'Nintendo 3DS': '3DS',
  'PlayStation': 'PS1', 'PlayStation 2': 'PS2', 'PlayStation 3': 'PS3', 'PlayStation 4': 'PS4', 'PSP': 'PSP', 'PS Vita': 'VITA',
  'Mega Drive / Genesis': 'MD', 'Master System': 'SMS', 'Game Gear': 'GG', 'Sega CD': 'SCD', 'Sega 32X': '32X', 'Sega Saturn': 'SAT',
  'Dreamcast': 'DC', 'Xbox': 'XBOX', 'Xbox 360': '360', 'Arcade': 'ARC', 'Neo Geo': 'NEO', 'PC Engine / TurboGrafx-16': 'PCE',
  'Atari 2600': '2600', 'MS-DOS': 'DOS', 'Outro': 'EMU'
};
/** Sigla de um grupo de filtro (loja ou sistema). */
export function groupAbbr(k) {
  if (k.startsWith('sys:')) { const n = k.slice(4); return SYSTEM_ABBR[n] || n.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase(); }
  return ({ steam: 'ST', epic: 'EG', gog: 'GOG', xbox: 'XB', ubisoft: 'UB', ea: 'EA', battlenet: 'BN', amazon: 'AM', itch: 'IT', rockstar: 'R*', recomp: 'RC', recomps: 'RC', recomplauncher: 'RL', hydra: 'HY', emulator: 'EMU', folder: 'PC', manual: 'PC' })[k] || k.slice(0, 2).toUpperCase();
}
/** Nome de um grupo de filtro (loja ou "sys:<sistema>"). */
export function groupLabel(k) {
  if (!k) return '';
  return k.startsWith('sys:') ? k.slice(4) : (SOURCE_LABEL[k] || k);
}
export const SOURCE_LABEL = {
  steam: 'Steam', epic: 'Epic Games', gog: 'GOG', xbox: 'Xbox', ubisoft: 'Ubisoft Connect', ea: 'EA app',
  battlenet: 'Battle.net', amazon: 'Amazon Games', itch: 'itch.io', rockstar: 'Rockstar', recomp: 'N64Recomp Launcher', recomplauncher: 'RecompLauncher', recomps: 'Recomps', hydra: 'Hydra', emulator: 'Emulador', folder: 'Pasta', manual: 'Personalizado'
};
