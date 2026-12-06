// Coleções próprias: manuais (você escolhe os jogos) e automáticas (por regras)
import { h, icon, modal, toast, confirmDialog, actionMenu, textField, choice, toggle, field, groupLabel, groupAbbr, osk } from './ui.js';
import { focus, focusFirst, input } from './nav.js';
import { state, collections, collectionById, inCollection, matchRules, sources, gameById, STATUSES } from './state.js';
import { art } from './themes.js';

let app = null;
export function bindCollectionsApp(a) { app = a; }

const newId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const visible = () => state.games.filter((g) => !g.hidden || state.settings.general.showHidden);
export const countIn = (c) => visible().filter((g) => inCollection(g, c)).length;

async function saveAll(list) {
  state.settings = await window.api.settings.set({ collections: list });
  // Aba ou filtro de uma coleção que não existe mais (ou saiu das abas) volta para o início
  if (state.tab.startsWith('col:')) { const c = collectionById(state.tab.slice(4)); if (!c || !c.tab) state.tab = 'recent'; }
  if (state.filter.collection && !collectionById(state.filter.collection)) state.filter.collection = null;
  app.render();
}
async function saveOne(c) {
  const list = collections().slice();
  const i = list.findIndex((x) => x.id === c.id);
  if (i >= 0) list[i] = c; else list.push(c);
  await saveAll(list);
}

const SORTS = [
  { value: 'name', label: 'Nome' }, { value: 'recent', label: 'Jogado por último' }, { value: 'playtime', label: 'Tempo jogado' },
  { value: 'added', label: 'Adicionado por último' }, { value: 'year', label: 'Ano de lançamento' }, { value: 'rating', label: 'Nota' },
  { value: 'myrating', label: 'Sua nota' }, { value: 'status', label: 'Status' }, { value: 'hltb', label: 'Tempo para zerar' }
];

const TEMPLATES = [
  { name: 'Nunca jogados', icon: 'sparkle', rules: { played: 'never' } },
  { name: 'Instalados e nunca jogados', icon: 'download', rules: { installed: 'yes', played: 'never' } },
  { name: 'Jogados no último mês', icon: 'clock', rules: { playedWithin: 30 }, sort: 'recent' },
  { name: 'Esquecidos', hint: 'Sem jogar há 6 meses', icon: 'moon', rules: { notPlayedFor: 180 }, sort: 'recent' },
  { name: 'Mais de 20 horas', icon: 'fire', rules: { minHours: 20 }, sort: 'playtime' },
  { name: 'Bem avaliados', hint: 'Nota 80 ou mais', icon: 'trophy', rules: { minRating: 80 }, sort: 'rating' },
  { name: 'Retrô', hint: 'Lançados antes de 2000', icon: 'gamepad', rules: { yearTo: 1999 }, sort: 'year' },
  { name: 'Na fila', hint: 'Status: na fila', icon: 'clock', rules: { status: 'queue' }, sort: 'hltb' },
  { name: 'Zerados', hint: 'Status: zerado', icon: 'check', rules: { status: 'beaten' }, sort: 'recent' }
];

/* ============================== LISTA DE COLEÇÕES ============================== */
export function openCollections() {
  const m = modal({ cls: 'dialog-layer' });
  const build = (focusId) => {
    const list = collections();
    const items = list.map((c) => {
      const n = countIn(c);
      return h('button', { class: 'menu-item', 'data-cid': c.id, onclick: () => collectionActions(c, () => build(c.id), m) },
        icon(c.kind === 'manual' ? 'bookmark' : 'sparkle'),
        h('span', null, c.name),
        h('small', null, [c.kind === 'manual' ? 'Manual' : 'Automática', n === 1 ? '1 jogo' : `${n} jogos`, c.tab ? 'Aba' : null].filter(Boolean).join(' · ')));
    });
    m.el.replaceChildren(h('div', { class: 'dialog wide collections-dialog' },
      h('h2', null, 'Coleções'),
      list.length ? null : h('p', null, 'Junte seus jogos do jeito que quiser. Uma coleção manual guarda os jogos que você escolher. Uma automática se monta sozinha por regras, como “nunca jogados” ou “mais de 20 horas”.'),
      h('div', { class: 'menu-list', 'data-nav-group': 'y', 'data-rscroll': true },
        h('button', { class: 'menu-item', 'data-autofocus': true, onclick: () => newCollection({ onDone: () => build() }) }, icon('plus'), h('span', null, 'Nova coleção')),
        items),
      h('div', { class: 'dialog-buttons' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Fechar'))));
    requestAnimationFrame(() => { const t = focusId && m.el.querySelector(`[data-cid="${CSS.escape(focusId)}"]`); t ? focus(t) : focusFirst(m.el); });
  };
  build();
}

function collectionActions(c, refresh, parent) {
  actionMenu(c.name, [
    { icon: 'grid', label: 'Ver os jogos', action: () => { parent.close(); showCollection(c); } },
    { icon: 'edit', label: 'Editar', action: () => openCollectionEditor(c, { onDone: refresh }) },
    c.kind === 'manual' ? { icon: 'check', label: 'Escolher jogos', action: () => pickGames(c, async (ids) => { await saveOne(Object.assign({}, c, { games: ids })); refresh(); }) } : null,
    { icon: 'list', label: c.tab ? 'Tirar das abas da tela inicial' : 'Mostrar como aba na tela inicial', action: async () => { await saveOne(Object.assign({}, c, { tab: !c.tab })); refresh(); } },
    { icon: 'trash', label: 'Excluir coleção', danger: true, action: async () => {
      const ok = await confirmDialog('Excluir coleção?', `A coleção “${c.name}” será apagada. Os jogos continuam na biblioteca.`, [{ label: 'Excluir', value: true, danger: true }, { label: 'Cancelar', value: false }]);
      if (ok) { await saveAll(collections().filter((x) => x.id !== c.id)); refresh(); }
    } }
  ]);
}

/** Mostra a coleção na tela inicial: pela aba dela, ou como filtro na aba "Todos". */
export function showCollection(c) {
  if (c.tab) { app.setFilter({ collection: null }); app.setTab('col:' + c.id); return; }
  app.setFilter({ collection: c.id, source: null, platform: null });
}

/* ============================== NOVA COLEÇÃO ============================== */
export function newCollection({ withGame, onDone } = {}) {
  const start = (c) => openCollectionEditor(c, { isNew: true, onDone });
  if (withGame) { start({ id: newId(), name: '', kind: 'manual', games: [withGame.id], sort: 'manual', tab: false }); return; }
  actionMenu('Nova coleção', [
    { icon: 'bookmark', label: 'Coleção manual', hint: 'Você escolhe os jogos', action: () => start({ id: newId(), name: '', kind: 'manual', games: [], sort: 'manual', tab: false }) },
    { icon: 'filter', label: 'Coleção automática', hint: 'Montada por regras que você define', action: () => start({ id: newId(), name: '', kind: 'auto', rules: {}, sort: 'name', tab: false }) },
    ...TEMPLATES.map((t) => ({ icon: t.icon, label: t.name, hint: t.hint || 'Automática', action: () => start({ id: newId(), name: t.name, kind: 'auto', rules: Object.assign({}, t.rules), sort: t.sort || 'name', tab: false }) }))
  ]);
}

/* ================================ EDITOR ================================ */
export function openCollectionEditor(orig, { isNew, onDone } = {}) {
  const c = JSON.parse(JSON.stringify(orig));
  c.rules = c.rules || {};
  c.games = c.games || [];
  const r = c.rules;
  const m = modal({ cls: 'editor-layer' });
  const preview = h('div', { class: 'col-preview' });
  const gamesBtnLabel = h('span');

  const refreshPreview = () => {
    const list = state.games.filter((g) => (!g.hidden || state.settings.general.showHidden) && inCollection(g, c));
    preview.replaceChildren(
      h('div', { class: 'col-preview-count' }, list.length === 1 ? '1 jogo nesta coleção' : `${list.length} jogos nesta coleção`),
      h('div', { class: 'col-preview-strip' }, list.slice(0, 14).map((g) => h('div', { class: 'col-mini', title: g.name }, art(g, 'cover')))));
    gamesBtnLabel.textContent = '';
    gamesBtnLabel.append(h('span', null, c.games.length === 1 ? 'Escolher jogos (1)' : `Escolher jogos (${c.games.length})`));
  };
  const set = (k, v) => { r[k] = v; refreshPreview(); };

  const opts = (list, unit) => list.map((v) => ({ value: v, label: v ? unit(v) : 'Tanto faz' }));
  const srcLabel = () => (r.sources && r.sources.length ? r.sources.map(groupLabel).join(', ') : 'Todas');
  const srcBtn = h('button', { class: 'choice', type: 'button', onclick: (e) => { e.preventDefault(); pickSources(r.sources || [], (v) => { r.sources = v; srcTxt.textContent = srcLabel(); refreshPreview(); }); } });
  const srcTxt = h('span', { class: 'choice-value' }, srcLabel());
  srcBtn.append(srcTxt);

  const rulesBox = c.kind === 'auto' ? h('section', { class: 'form-section' },
    h('h3', null, 'Regras'),
    h('p', { class: 'muted' }, 'Entram na coleção os jogos que atendem a todas as regras. Ela se atualiza sozinha.'),
    field('Lojas e sistemas', srcBtn),
    h('div', { class: 'form-cols' },
      textField('Nome contém', r.name || '', (v) => set('name', v.trim())),
      textField('Gênero contém', r.genre || '', (v) => set('genre', v.trim()), { help: 'Vários separados por vírgula: vale qualquer um.' })),
    h('div', { class: 'form-cols' },
      choice('Já jogado', [{ value: '', label: 'Tanto faz' }, { value: 'played', label: 'Sim' }, { value: 'never', label: 'Nunca jogado' }], r.played || '', (v) => set('played', v)),
      choice('Instalado', [{ value: '', label: 'Tanto faz' }, { value: 'yes', label: 'Sim' }, { value: 'no', label: 'Não' }], r.installed || '', (v) => set('installed', v)),
      choice('Favorito', [{ value: '', label: 'Tanto faz' }, { value: 'yes', label: 'Sim' }, { value: 'no', label: 'Não' }], r.favorite || '', (v) => set('favorite', v))),
    choice('Status', [{ value: '', label: 'Tanto faz' }, ...STATUSES.map((s) => ({ value: s.id, label: s.label })), { value: 'none', label: 'Sem status' }], r.status || '', (v) => set('status', v)),
    h('div', { class: 'form-cols' },
      choice('Tempo jogado: pelo menos', opts([0, 1, 2, 5, 10, 20, 50, 100], (v) => (v === 1 ? '1 hora' : `${v} horas`)), +r.minHours || 0, (v) => set('minHours', v)),
      choice('Tempo jogado: no máximo', opts([0, 1, 2, 5, 10, 20, 50, 100], (v) => (v === 1 ? '1 hora' : `${v} horas`)), +r.maxHours || 0, (v) => set('maxHours', v))),
    h('div', { class: 'form-cols' },
      choice('Jogado nos últimos', opts([0, 7, 14, 30, 90, 180, 365], (v) => `${v} dias`), +r.playedWithin || 0, (v) => set('playedWithin', v)),
      choice('Sem jogar há mais de', opts([0, 30, 90, 180, 365, 730], (v) => `${v} dias`), +r.notPlayedFor || 0, (v) => set('notPlayedFor', v)),
      choice('Adicionado nos últimos', opts([0, 7, 30, 90, 365], (v) => `${v} dias`), +r.addedWithin || 0, (v) => set('addedWithin', v))),
    h('div', { class: 'form-cols' },
      textField('Lançado a partir de (ano)', r.yearFrom || '', (v) => set('yearFrom', v.replace(/\D/g, '').slice(0, 4))),
      textField('Lançado até (ano)', r.yearTo || '', (v) => set('yearTo', v.replace(/\D/g, '').slice(0, 4))),
      choice('Nota mínima', opts([0, 50, 60, 70, 80, 90], (v) => `${v}/100`), +r.minRating || 0, (v) => set('minRating', v)))) : null;

  const nameField = textField('Nome da coleção', c.name, (v) => { c.name = v.trim(); });
  const sorts = c.kind === 'manual' ? [{ value: 'manual', label: 'Ordem em que foram adicionados' }, ...SORTS] : SORTS;

  const form = h('div', { class: 'form', 'data-rscroll': true },
    h('h2', null, isNew ? (c.kind === 'manual' ? 'Nova coleção manual' : 'Nova coleção automática') : 'Editar coleção'),
    nameField,
    c.kind === 'manual' ? h('div', { class: 'field' },
      h('button', { class: 'btn', type: 'button', onclick: () => pickGames(c, (ids) => { c.games = ids; refreshPreview(); }) }, icon('check'), gamesBtnLabel),
      h('small', { class: 'field-help' }, 'Você também pode pôr um jogo na coleção pelo menu dele (botão Y › Coleções).')) : null,
    rulesBox,
    choice('Ordenar por', sorts, c.sort || sorts[0].value, (v) => { c.sort = v; }),
    toggle('Mostrar como aba na tela inicial', !!c.tab, (v) => { c.tab = v; }, 'Aparece junto de Recentes, Favoritos… e dá para trocar com LB/RB.'),
    preview,
    h('div', { class: 'dialog-buttons sticky' },
      h('button', { class: 'btn primary', onclick: async () => {
        c.name = (nameField.input.value || '').trim();
        if (!c.name) { toast('Dê um nome para a coleção', 'error'); focus(nameField.input); return; }
        await saveOne(c);
        m.close();
        toast(isNew ? 'Coleção criada' : 'Coleção salva', 'ok');
        if (onDone) onDone(c);
      } }, icon('check'), 'Salvar'),
      h('button', { class: 'btn', onclick: () => m.close() }, 'Cancelar')));
  m.el.append(h('div', { class: 'editor' }, form));
  refreshPreview();
  requestAnimationFrame(() => {
    if (isNew && !c.name) { focus(nameField.input); if (input.lastDevice === 'gamepad') osk(nameField.input); } else focusFirst(m.el);
  });
}

/* ============================ ESCOLHER LOJAS ============================ */
function pickSources(current, done) {
  const sel = new Set(current);
  const m = modal({ cls: 'dialog-layer' });
  const keys = sources();
  const emus = keys.some((k) => k.startsWith('sys:')) ? ['emulator'] : [];
  const item = (k, label) => {
    const b = h('button', { class: 'check-item' + (sel.has(k) ? ' on' : ''), onclick: () => { sel.has(k) ? sel.delete(k) : sel.add(k); b.classList.toggle('on'); } },
      h('span', { class: 'box' }, icon('check')), h('div', null, h('b', null, label), h('small', null, k === 'emulator' ? 'Todos os sistemas' : groupAbbr(k))));
    return b;
  };
  m.el.append(h('div', { class: 'dialog wide' },
    h('h2', null, 'Lojas e sistemas'),
    h('p', null, 'Marque de onde vêm os jogos da coleção. Sem nada marcado, vale qualquer origem.'),
    h('div', { class: 'check-list', 'data-nav-group': 'y', 'data-rscroll': true },
      [...keys.filter((k) => !k.startsWith('sys:')), ...emus, ...keys.filter((k) => k.startsWith('sys:'))].map((k) => item(k, k === 'emulator' ? 'Emuladores' : groupLabel(k)))),
    h('div', { class: 'dialog-buttons' },
      h('button', { class: 'btn primary', onclick: () => { m.close(); done([...sel]); } }, icon('check'), 'Pronto'),
      h('button', { class: 'btn', onclick: () => m.close() }, 'Cancelar'))));
  requestAnimationFrame(() => focusFirst(m.el));
}

/* ============================ ESCOLHER JOGOS ============================ */
export function pickGames(c, done) {
  const sel = new Set(c.games || []);
  const m = modal({ cls: 'dialog-layer' });
  const all = visible().sort((a, b) => (a.sortName || a.name).localeCompare(b.sortName || b.name, 'pt-BR'));
  const list = h('div', { class: 'check-list pick-games', 'data-nav-group': 'y', 'data-rscroll': true });
  const count = h('span', { class: 'muted' });
  const updCount = () => { count.textContent = ''; count.append(h('span', null, sel.size === 1 ? '1 escolhido' : `${sel.size} escolhidos`)); };
  const inp = h('input', { class: 'search-input', placeholder: 'Buscar jogos, gêneros, plataformas…' });
  const run = () => {
    const q = inp.value.trim().toLowerCase();
    const shown = all.filter((g) => !q || `${g.name} ${g.platform} ${groupLabel(g.source === 'emulator' ? 'sys:' + g.platform : g.source)}`.toLowerCase().includes(q)).slice(0, 400);
    list.replaceChildren(...shown.map((g) => {
      const b = h('button', { class: 'check-item' + (sel.has(g.id) ? ' on' : ''), onclick: () => {
        if (sel.has(g.id)) sel.delete(g.id); else sel.add(g.id);
        b.classList.toggle('on'); updCount();
      } }, h('span', { class: 'box' }, icon('check')), h('div', null, h('b', null, g.name), h('small', null, [groupLabel(g.source === 'emulator' ? 'sys:' + g.platform : g.source), g.installed ? null : 'Não instalado'].filter(Boolean).join(' · '))));
      return b;
    }));
  };
  inp.addEventListener('input', run);
  m.el.append(h('div', { class: 'dialog wide' },
    h('h2', null, 'Escolher jogos', c.name ? ` — ${c.name}` : ''),
    h('div', { class: 'search-bar' }, icon('search'), inp), count, list,
    h('div', { class: 'dialog-buttons' },
      h('button', { class: 'btn primary', onclick: () => {
        // Mantém a ordem em que os jogos já estavam e põe os novos no fim
        const ids = [...(c.games || []).filter((id) => sel.has(id)), ...[...sel].filter((id) => !(c.games || []).includes(id))];
        m.close(); done(ids);
      } }, icon('check'), 'Pronto'),
      h('button', { class: 'btn', onclick: () => m.close() }, 'Cancelar'))));
  run(); updCount();
  requestAnimationFrame(() => focusFirst(m.el));
}

/* ======================= COLEÇÕES DE UM JOGO (menu Y) ======================= */
export function gameCollections(g) {
  g = gameById(g.id) || g;
  const manual = collections().filter((c) => c.kind === 'manual');
  const auto = collections().filter((c) => c.kind !== 'manual' && matchRules(g, c.rules || {}));
  actionMenu('Coleções — ' + g.name, [
    ...manual.map((c) => {
      const has = (c.games || []).includes(g.id);
      return { icon: has ? 'check' : 'bookmark', label: c.name, hint: has ? 'Está nesta coleção' : 'Adicionar', action: async () => {
        const games = has ? c.games.filter((id) => id !== g.id) : [...(c.games || []), g.id];
        await saveOne(Object.assign({}, c, { games }));
        toast(has ? `Removido de “${c.name}”` : `Adicionado a “${c.name}”`, 'ok', 2000);
      } };
    }),
    { icon: 'plus', label: 'Nova coleção com este jogo', action: () => newCollection({ withGame: g }) },
    ...auto.map((c) => ({ icon: 'sparkle', label: c.name, hint: 'Automática: entrou pelas regras', action: () => showCollection(c) })),
    { icon: 'apps', label: 'Gerenciar coleções', action: () => openCollections() }
  ]);
}
