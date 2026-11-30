// Janela que pergunta se o usuário quer atualizar o Orbita
import { h, icon, modal, toast, topModal } from './ui.js';
import { focus } from './nav.js';
import { state } from './state.js';

const shown = new Set();
let open = null;
let waiting = null;

/** Compara versões "1.7.0" (devolve > 0 se a for mais nova). */
function newer(a, b) {
  const pa = String(a || '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d > 0; }
  return false;
}

/** Só pergunta quando há mesmo uma versão mais nova, não pulada, com o modo de atualização ligado. */
function shouldAsk(st) {
  return !!st && !st.skipped && st.mode !== 'off' && ['available', 'ready'].includes(st.status) && newer(st.latest, st.current) && !shown.has(st.latest);
}

/** Chamado a cada mudança de status da atualização. Mostra a pergunta quando faz sentido. */
export function onUpdateStatus(st) {
  state.update = st;
  if (open) { open.update(st); return; }
  if (shouldAsk(st)) tryShow();
}

/** Não interrompe: espera não ter jogo aberto, nem outra janela por cima, e o Orbita estar visível. */
function tryShow() {
  clearTimeout(waiting);
  const st = state.update;
  if (!shouldAsk(st)) return;
  if (state.running.size || topModal() || document.hidden || document.getElementById('boot')) { waiting = setTimeout(tryShow, 5000); return; }
  shown.add(st.latest);
  openUpdateDialog(st);
}

export function openUpdateDialog(st) {
  const m = modal({ cls: 'dialog-layer', onClose: () => { open = null; } });
  const notes = (st.notes || '').replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).filter((l, i, a) => l || (a[i - 1] || '').trim()).slice(0, 40).join('\n').trim();
  const body = h('div', { class: 'up-body' });
  const btns = h('div', { class: 'dialog-buttons', 'data-nav-group': 'x' });
  let working = false;

  const update = (s) => {
    st = Object.assign({}, st, s);
    if (!working) return;
    const pct = Math.round((st.progress || 0) * 100);
    const txt = { checking: 'Procurando a versão…', downloading: `Baixando… ${pct}%`, extracting: 'Conferindo e preparando os arquivos…', ready: 'Pronto! O Orbita vai fechar e abrir de novo já atualizado.', error: '✕ ' + (st.error || 'Algo deu errado.') }[st.status] || 'Preparando…';
    body.replaceChildren(...[
      h('p', { class: st.status === 'error' ? 'rc-warn' : '' }, txt),
      ['downloading', 'extracting', 'ready'].includes(st.status) ? h('div', { class: 'hk-bar' }, h('i', { style: { width: (st.status === 'downloading' ? pct : 100) + '%' } })) : null].filter(Boolean));
    if (st.status === 'error') {
      working = false;
      btns.replaceChildren(
        h('button', { class: 'btn primary', onclick: () => doUpdate() }, icon('refresh'), 'Tentar de novo'),
        h('button', { class: 'btn', onclick: () => m.close() }, 'Fechar'));
      requestAnimationFrame(() => focus(btns.querySelector('button')));
    }
  };
  open = { update };

  const doUpdate = async () => {
    working = true;
    m.closeOnBack = false;
    btns.replaceChildren();
    update({ status: st.status === 'ready' ? 'ready' : 'checking' });
    const ok = await window.api.update.install();
    if (!ok && working) update({ status: 'error', error: state.update && state.update.error ? state.update.error : 'Não foi possível instalar agora. Tente de novo ou baixe pelo GitHub.' });
  };

  const can = st.canSelfUpdate !== false;
  body.append(...[
    h('p', { class: 'up-lead' }, `A versão ${st.latest} está disponível. Você está usando a ${st.current}.`),
    notes ? renderNotes(notes) : null,
    h('p', { class: 'muted' }, can
      ? (st.status === 'ready' ? 'Ela já foi baixada. Ao atualizar, o Orbita fecha por alguns segundos e abre de novo.' : 'Ao atualizar, o Orbita baixa a versão nova, confere o arquivo e reinicia. Seus jogos e configurações são mantidos.')
      : `Esta cópia não consegue se atualizar sozinha (${st.reason || 'pasta sem permissão de gravação'}). Baixe a versão nova pelo GitHub.`)].filter(Boolean));
  btns.append(
    can
      ? h('button', { class: 'btn primary', 'data-autofocus': true, onclick: doUpdate }, icon('download'), 'Atualizar agora')
      : h('button', { class: 'btn primary', 'data-autofocus': true, onclick: () => { window.api.app.openExternal(st.url); m.close(); } }, icon('link'), 'Abrir no GitHub'),
    h('button', { class: 'btn', onclick: () => { m.close(); toast('Tudo bem! Pergunto de novo na próxima vez que você abrir o Orbita.', 'info', 4000); } }, 'Depois'),
    h('button', { class: 'btn ghost', onclick: async () => { await window.api.update.skip(st.latest); m.close(); toast(`A versão ${st.latest} foi pulada. Aviso quando sair a próxima.`, 'info', 4000); } }, 'Pular esta versão'));

  m.el.append(h('div', { class: 'dialog update-dialog' },
    h('div', { class: 'up-head' }, h('img', { src: 'img/orbita-mark.svg', alt: '' }), h('div', null, h('h2', null, 'Nova versão do Orbita'), h('small', null, `${st.current}  →  ${st.latest}`))),
    body, btns));
  requestAnimationFrame(() => focus(btns.querySelector('[data-autofocus]') || btns.querySelector('button')));
}

/** Markdown simples das notas da Release: títulos, listas, negrito e código. */
function renderNotes(md) {
  const inline = (t) => {
    const out = [];
    t.split(/(\*\*[^*]+\*\*|`[^`]+`)/).forEach((part) => {
      if (/^\*\*.+\*\*$/.test(part)) out.push(h('b', null, part.slice(2, -2)));
      else if (/^`.+`$/.test(part)) out.push(h('code', null, part.slice(1, -1)));
      else if (part) out.push(part.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'));
    });
    return out;
  };
  const box = h('div', { class: 'up-notes' });
  let list = null;
  for (const raw of md.split('\n')) {
    const l = raw.trim();
    if (!l || /^(-{3,}|\*{3,})$/.test(l)) { list = null; continue; }
    const head = l.match(/^(#{1,6})\s+(.*)$/);
    if (head) { list = null; box.append(h(head[1].length <= 2 ? 'h4' : 'h5', null, ...inline(head[2]))); continue; }
    const item = l.match(/^[-*+]\s+(.*)$/) || l.match(/^\d+\.\s+(.*)$/);
    if (item) {
      if (!list || raw.match(/^\s+/)) { if (!list) { list = h('ul'); box.append(list); } }
      list.append(h('li', { class: /^\s{2,}/.test(raw) ? 'sub' : '' }, ...inline(item[1])));
      continue;
    }
    list = null;
    box.append(h('p', null, ...inline(l)));
  }
  return box;
}

/** Depois de um jogo fechar, tenta mostrar a pergunta que ficou esperando. */
export function retryUpdatePrompt() { if (shouldAsk(state.update)) setTimeout(tryShow, 3000); }
