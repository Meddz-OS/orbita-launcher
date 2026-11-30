// Menu dentro do jogo (janela transparente por cima do jogo)
import { h, icon, tr } from './ui.js';
import { setLanguage, resolveLang, locale } from './i18n.js';

const root = document.getElementById('ov');
let data = null;
let items = [];
let idx = 0;
let clockTimer = null;
let busy = false;

function fmtDuration(ms) {
  const m = Math.max(0, Math.floor(ms / 60000));
  const hh = Math.floor(m / 60);
  return hh ? `${hh} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
}

function batteryText(b) {
  if (!b) return null;
  if (b.wired) return tr('Controle com fio');
  return [tr('Bateria vazia'), tr('Bateria fraca'), tr('Bateria média'), tr('Bateria cheia')][b.level] || null;
}

function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = h('div', { class: 'toast' }); document.body.append(t); }
  t.textContent = tr(msg);
  t.classList.add('show');
  clearTimeout(t._t);
  t._t = setTimeout(() => t.classList.remove('show'), 1800);
}

async function run(name) {
  if (busy) return;
  busy = true;
  try {
    if (name === 'screenshot') {
      const r = await window.api.overlay.action('screenshot');
      toast(r.ok ? 'Captura salva na pasta “capturas” do Orbita' : 'Não foi possível capturar a tela');
      const it = items.find((x) => x.dataset.act === 'screenshot');
      if (it && r.ok) it.setAttribute('disabled', '');
      return;
    }
    root.classList.remove('show');
    await window.api.overlay.action(name);
  } finally { busy = false; }
}

function render() {
  const d = data;
  const started = d.sessionStart || Date.now();
  const clock = h('span', { class: 'clock' });
  const tick = () => { clock.textContent = new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hour12: !d.clock24 }); };
  tick();
  clearInterval(clockTimer);
  const session = h('b');
  const upd = () => { tick(); session.textContent = fmtDuration(Date.now() - started); };
  upd();
  clockTimer = setInterval(upd, 15000);
  const bat = batteryText(d.battery);
  const item = (act, ic, label, extra, cls = '') => h('button', { class: 'item ' + cls, 'data-act': act, onclick: () => run(act) }, icon(ic), label, extra ? h('small', null, extra) : null);
  const menu = h('div', { class: 'menu' },
    item('resume', 'play', 'Continuar jogando'),
    item('home', 'grid', 'Voltar ao Orbita', 'o jogo continua aberto'),
    d.canState ? item('save', 'download', 'Salvar estado', 'slot 1') : null,
    d.canState ? item('load', 'refresh', 'Carregar estado', 'slot 1') : null,
    d.hasShot ? item('screenshot', 'image', 'Capturar tela') : null,
    item('close', 'x', 'Fechar jogo', null, 'danger'));
  root.replaceChildren(h('div', { class: 'panel' },
    h('div', { class: 'brand' }, h('img', { src: 'img/orbita-mark.svg', alt: '' }), 'ORBITA', clock),
    h('div', { class: 'game' },
      d.logo ? h('img', { class: 'logo', src: d.logo, alt: d.name }) : h('h1', null, d.name),
      h('div', { class: 'meta' },
        h('span', null, tr('Sessão:') + ' ', session),
        d.platform && d.platform !== 'PC' ? h('span', null, d.platform) : null,
        bat ? h('span', null, bat) : null)),
    menu,
    h('div', { class: 'hints' },
      h('span', null, h('b', null, d.swapAB ? 'B' : 'A'), tr('Escolher')),
      h('span', null, h('b', null, d.swapAB ? 'A' : 'B'), tr('Voltar ao jogo')))));
  items = [...menu.querySelectorAll('.item')];
  idx = 0;
  focus(0);
  requestAnimationFrame(() => root.classList.add('show'));
}

function focus(i) {
  const list = items.filter((x) => !x.hasAttribute('disabled'));
  if (!list.length) return;
  idx = (i + list.length) % list.length;
  items.forEach((x) => x.classList.remove('focused'));
  list[idx].classList.add('focused');
  list[idx].focus({ preventScroll: true });
}
const current = () => items.filter((x) => !x.hasAttribute('disabled'))[idx];

window.addEventListener('keydown', (e) => {
  if (!data) return;
  if (e.key === 'ArrowDown' || e.key === 's') { focus(idx + 1); e.preventDefault(); }
  else if (e.key === 'ArrowUp' || e.key === 'w') { focus(idx - 1); e.preventDefault(); }
  else if (e.key === 'Enter' || e.key === ' ') { const c = current(); if (c) run(c.dataset.act); e.preventDefault(); }
  else if (e.key === 'Escape' || e.key === 'Backspace') { run('resume'); e.preventDefault(); }
});

// Controle (Gamepad API): direcional/analógico, A escolhe, B volta ao jogo
let prev = {};
let repeatAt = 0;
function poll() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  if (data && root.classList.contains('show')) {
    const now = performance.now();
    for (const p of pads) {
      const b = (n) => !!(p.buttons[n] && p.buttons[n].pressed);
      const ay = p.axes[1] || 0;
      const down = b(13) || ay > 0.6;
      const up = b(12) || ay < -0.6;
      const k = p.index;
      const was = prev[k] || {};
      const okBtn = data.swapAB ? b(1) : b(0);
      const backBtn = data.swapAB ? b(0) : b(1);
      if ((down && (!was.down || now > repeatAt)) || (up && (!was.up || now > repeatAt))) {
        focus(idx + (down ? 1 : -1));
        repeatAt = now + (was.down || was.up ? 140 : 380);
      }
      if (okBtn && !was.ok) { const c = current(); if (c) run(c.dataset.act); }
      if (backBtn && !was.back) run('resume');
      prev[k] = { down, up, ok: okBtn, back: backBtn };
    }
  }
  requestAnimationFrame(poll);
}
requestAnimationFrame(poll);

window.api.overlay.onOpen(async (info) => {
  if (!info) return;
  await setLanguage(resolveLang(info.language, info.locale));
  data = info;
  // Ignora o botão que ainda está apertado do atalho que abriu o menu
  prev = {};
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
  for (const p of pads) prev[p.index] = { ok: true, back: true, down: true, up: true };
  render();
});
