// Layouts de tema. Cada tema monta a tela inicial e reage ao jogo em foco.
import { h, icon, glyph, fmtPlaytime, fmtDate, SOURCE_LABEL, groupAbbr, groupLabel, tr } from './ui.js';
import { locale } from './i18n.js';
import { state, TABS, allTabs, collectionById, statusById, mediaUrl, visibleGames, sources, groupOf } from './state.js';

/* ------------------------------ Peças comuns ------------------------------ */
function put(root, ...kids) { root.append(...kids.flat().filter(Boolean)); }
function fill(el, ...kids) { el.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false)); }
function hue(str) { let x = 0; for (const c of String(str)) x = (x * 31 + c.charCodeAt(0)) % 360; return x; }

export function art(g, kind = 'cover', cls = '') {
  const url = mediaUrl(g, kind) || (kind === 'wide' ? mediaUrl(g, 'hero') || mediaUrl(g, 'cover') : kind === 'square' ? mediaUrl(g, 'cover') : null);
  const k = hue(g.name);
  const box = h('div', { class: `art art-${kind} ${cls}`, style: { '--h': k } });
  if (url) {
    const img = h('img', { src: url, loading: 'lazy', decoding: 'async', draggable: 'false', 'data-kind': kind === 'square' ? 'cover' : kind, alt: '' });
    img.onerror = () => { img.remove(); box.classList.add('noart'); };
    box.append(img);
  } else box.classList.add('noart');
  box.append(h('span', { class: 'art-fallback' }, g.name));
  return box;
}

export function logo(g, cls = '') {
  const url = mediaUrl(g, 'logo');
  const wrap = h('div', { class: 'logo ' + cls });
  if (url) {
    const img = h('img', { src: url, 'data-kind': 'logo', alt: g.name, draggable: 'false' });
    img.onerror = () => { wrap.innerHTML = ''; wrap.append(h('h1', { class: 'logo-text' }, g.name)); };
    wrap.append(img);
  } else wrap.append(h('h1', { class: 'logo-text' }, g.name));
  return wrap;
}

function badges(g) {
  const out = [];
  if (!g.installed) out.push(h('span', { class: 'badge badge-dl' }, icon('download')));
  if (state.running.has(g.id)) out.push(h('span', { class: 'badge badge-run' }, icon('play')));
  if (g.favorite) out.push(h('span', { class: 'badge badge-fav' }, icon('starFill')));
  if (g.status === 'beaten' || g.status === 'completed') out.push(h('span', { class: 'badge badge-done' + (g.status === 'completed' ? ' full' : ''), title: g.status === 'completed' ? '100%' : 'Zerado' }, icon(g.status === 'completed' ? 'trophy' : 'check')));
  return out.length ? h('div', { class: 'badges' }, out) : null;
}

function card(g, ctx, kind = 'cover', extra = null) {
  const el = h('div', {
    class: `card card-${kind}` + (g.installed ? '' : ' uninstalled'), tabindex: '-1', 'data-id': g.id,
    onclick: () => ctx.open(g),
    onnavfocus: () => ctx.focusGame(g),
    oncontextmenu: (e) => { e.preventDefault(); ctx.options(g); }
  }, art(g, kind), badges(g), extra);
  el.classList.add('focusable');
  return el;
}

function clock() {
  const el = h('span', { class: 'clock' });
  const tick = () => {
    const d = new Date();
    el.textContent = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hour12: !(state.settings && state.settings.general.clock24) });
  };
  tick();
  const t = setInterval(() => { if (!el.isConnected) clearInterval(t); else tick(); }, 10000);
  return el;
}

function avatar() {
  const s = state.settings.general;
  return h('div', { class: 'avatar' }, s.avatar ? h('img', { src: 'media://file/' + encodeURIComponent(s.avatar), alt: '' }) : icon('user'));
}

function tabsBar(ctx, opts = {}) {
  const tabs = opts.tabs || allTabs();
  return h('nav', { class: 'tabs' },
    opts.glyphs !== false ? h('span', { class: 'tab-glyph' }, glyph('lb')) : null,
    tabs.map((t) => h('button', {
      class: 'tab' + (state.tab === t.id ? ' active' : ''), tabindex: '-1', 'data-tab': t.id,
      onclick: () => ctx.setTab(t.id)
    }, opts.short ? t.short : t.label)),
    opts.glyphs !== false ? h('span', { class: 'tab-glyph' }, glyph('rb')) : null);
}

function filterChip(ctx) {
  const f = state.filter;
  const parts = [];
  if (f.source) parts.push(groupLabel(f.source));
  if (f.platform) parts.push(f.platform);
  if (f.collection && collectionById(f.collection)) parts.push(collectionById(f.collection).name);
  if (f.status) parts.push(f.status === 'none' ? 'Sem status' : statusById(f.status).label);
  if (f.installedOnly) parts.push('Instalados');
  if (f.search) parts.push(`“${f.search}”`);
  if (!parts.length) return null;
  return h('button', { class: 'filter-chip', onclick: () => ctx.clearFilter() }, icon('filter'), parts.join(' · '), icon('x'));
}

function statusIcons(ctx) {
  return h('div', { class: 'status-icons' },
    h('button', { class: 'icon-btn', title: 'Buscar', onclick: () => ctx.openSearch() }, icon('search')),
    h('button', { class: 'icon-btn', title: 'Filtrar', onclick: () => ctx.openFilter() }, icon('filter')),
    h('button', { class: 'icon-btn', title: 'Loja de recomps', onclick: () => ctx.openRecomp() }, icon('sparkle')),
    h('button', { class: 'icon-btn notif', title: 'Sincronizar biblioteca', onclick: () => ctx.sync() }, icon('refresh')),
    h('button', { class: 'icon-btn', title: 'Configurações', onclick: () => ctx.openSettings() }, icon('settings')),
    h('span', { class: 'pad-indicator' }, icon('gamepad')),
    state.settings.appearance.showClock ? clock() : null);
}

function emptyState(ctx) {
  const anyGames = state.games.length > 0;
  return h('div', { class: 'empty' },
    icon('gamepad', 'big'),
    h('h2', null, anyGames ? 'Nada por aqui' : 'Sua biblioteca está vazia'),
    h('p', null, anyGames ? 'Nenhum jogo nesta aba ou filtro.' : 'Sincronize suas lojas ou adicione jogos e emuladores.'),
    h('div', { class: 'empty-actions' },
      anyGames ? h('button', { class: 'btn', onclick: () => ctx.setTab('all') }, 'Ver todos') : h('button', { class: 'btn primary', 'data-autofocus': true, onclick: () => ctx.sync() }, icon('refresh'), 'Sincronizar lojas'),
      h('button', { class: 'btn', onclick: () => ctx.addGame() }, icon('plus'), 'Adicionar jogo'),
      h('button', { class: 'btn', onclick: () => ctx.openRecomp() }, icon('sparkle'), 'Loja de recomps'),
      h('button', { class: 'btn', onclick: () => ctx.openSettings() }, icon('settings'), 'Configurações')));
}

function statsBlock(g, cls = '') {
  return h('div', { class: 'stats ' + cls },
    h('div', null, h('span', null, 'Tempo jogado'), h('b', null, fmtPlaytime(g.playtime))),
    h('div', null, h('span', null, 'Última vez'), h('b', null, fmtDate(g.lastPlayed))));
}

function playLabel(g) {
  if (state.running.has(g.id)) return 'Em execução';
  return g.installed ? 'Jogar' : 'Instalar';
}

/* =============================== SERIES =============================== */
// Inspirado no dashboard do Xbox Series: painel à esquerda, carrossel de capas altas à direita
const series = {
  id: 'series', name: 'Series', desc: 'Painel lateral e carrossel de capas altas (estilo Xbox Series).',
  render(root, ctx, list) {
    const info = h('div', { class: 's-info', 'data-zone': true, 'data-zone-entry': '.pill', 'data-zone-right': '.s-carousel', 'data-zone-left': '.rail', 'data-zone-up': '.topbar' });
    const row = h('div', { class: 's-carousel', 'data-zone': true, 'data-zone-up': '.topbar', 'data-zone-left': '.s-info', 'data-zone-down': 'none', 'data-nav-group': 'x', 'data-scroll': 'center-x', 'data-anchor': '0' },
      list.map((g) => card(g, ctx, 'cover')));
    put(root,
      h('header', { class: 'topbar', 'data-zone': true, 'data-zone-down': '.s-carousel' },
        h('div', { class: 'user' }, avatar(), h('span', null, state.settings.general.userName)),
        tabsBar(ctx), statusIcons(ctx)),
      h('aside', { class: 'rail', 'data-zone': true, 'data-nav-group': 'y', 'data-zone-right': '.s-info', 'data-zone-up': '.topbar' },
        h('button', { class: 'icon-btn', title: 'Menu', onclick: () => ctx.openMenu() }, icon('menu')),
        h('button', { class: 'icon-btn', title: 'Filtrar', onclick: () => ctx.openFilter() }, icon('filter')),
        h('button', { class: 'icon-btn', title: 'Buscar', onclick: () => ctx.openSearch() }, icon('search')),
        h('button', { class: 'icon-btn', title: 'Adicionar', onclick: () => ctx.addGame() }, icon('plus'))),
      info,
      list.length ? row : emptyState(ctx),
      filterChip(ctx));
    this._info = info;
  },
  update(g, ctx) {
    const info = this._info; if (!info) return;
    fill(info, 
      logo(g, 's-logo'),
      statsBlock(g, 's-stats'),
      h('div', { class: 's-actions', 'data-nav-group': 'y' },
        h('button', { class: 'pill', onclick: () => ctx.play(g) }, glyph('x'), playLabel(g)),
        h('button', { class: 'pill', onclick: () => ctx.open(g) }, glyph('a'), 'Detalhes'),
        h('button', { class: 'pill', onclick: () => ctx.options(g) }, glyph('y'), 'Opções do jogo')));
  }
};

/* =============================== AURORA =============================== */
// Inspirado no PS5: fileira de miniaturas no topo, arte de fundo grande, botão Jogar embaixo
const aurora = {
  id: 'aurora', name: 'Aurora', desc: 'Miniaturas no topo, arte em tela cheia e botão Jogar (estilo PS5).',
  render(root, ctx, list) {
    const bottom = h('div', { class: 'a-bottom', 'data-zone': true, 'data-zone-entry': '.a-play', 'data-zone-up': '.a-row', 'data-zone-down': 'none' });
    const stats = h('div', { class: 'a-stats' });
    const title = h('div', { class: 'a-title' });
    put(root,
      h('header', { class: 'a-top', 'data-zone': true, 'data-zone-down': '.a-row' },
        tabsBar(ctx, { short: true, glyphs: false }),
        statusIcons(ctx)),
      list.length ? h('div', { class: 'a-row', 'data-zone': true, 'data-zone-up': '.a-top', 'data-zone-down': '.a-bottom', 'data-nav-group': 'x', 'data-scroll': 'center-x', 'data-anchor': '0' },
        h('button', { class: 'card card-tile a-store focusable', tabindex: '-1', title: 'Adicionar jogo', onclick: () => ctx.addGame() }, icon('plus')),
        list.map((g) => card(g, ctx, 'cover')),
        h('button', { class: 'card card-tile a-all focusable', tabindex: '-1', title: 'Biblioteca', onclick: () => ctx.setTab('all') }, icon('apps'))) : emptyState(ctx),
      title, bottom, stats, filterChip(ctx));
    Object.assign(this, { _bottom: bottom, _stats: stats, _title: title });
  },
  update(g, ctx) {
    if (!this._bottom) return;
    fill(this._title, h('span', { class: 'a-name' }, g.name));
    fill(this._bottom, 
      logo(g, 'a-logo'),
      h('div', { class: 'a-buttons', 'data-nav-group': 'x' },
        h('button', { class: 'a-play', onclick: () => ctx.play(g) }, playLabel(g)),
        h('button', { class: 'a-more', onclick: () => ctx.options(g) }, '•••')));
    fill(this._stats, 
      h('div', { class: 'a-stat' }, h('span', null, 'Tempo jogado'), h('b', null, fmtPlaytime(g.playtime))),
      h('div', { class: 'a-stat' }, h('span', null, 'Última vez'), h('b', null, fmtDate(g.lastPlayed))),
      h('div', { class: 'a-stat-row' },
        h('span', null, icon('trophy'), ' ', String(g.playCount || 0), ' sessões'),
        h('span', null, icon(g.favorite ? 'starFill' : 'star'), g.favorite ? ' Favorito' : ''),
        h('span', { class: 'src' }, SOURCE_LABEL[g.source] || g.source)));
  }
};

/* ============================== SPOTLIGHT ============================== */
const spotlight = {
  id: 'spotlight', name: 'Spotlight', desc: 'Vitrine com logo, descrição, gêneros e fileira de banners.',
  render(root, ctx, list) {
    const srcs = sources();
    const sideBtn = (ic, label, onclick, active) => h('button', { class: 'side-btn' + (active ? ' active' : ''), title: label, onclick }, icon(ic), h('span', { class: 'side-label' }, label));
    const side = h('aside', { class: 'sp-side', 'data-zone': true, 'data-nav-group': 'y', 'data-zone-right': '.sp-row' },
      sideBtn('home', 'Início', () => { ctx.setFilter({ source: null }); ctx.setTab('recent'); }, !state.filter.source && state.tab === 'recent'),
      sideBtn('grid', 'Todos', () => { ctx.setFilter({ source: null }); ctx.setTab('all'); }, !state.filter.source && state.tab === 'all'),
      sideBtn('clock', 'Novos', () => ctx.setTab('new'), state.tab === 'new'),
      srcs.map((s) => h('button', { class: 'side-btn src-btn' + (s.startsWith('sys:') ? ' sys' : '') + (state.filter.source === s ? ' active' : ''), title: groupLabel(s), onclick: () => ctx.setFilter({ source: state.filter.source === s ? null : s }) },
        h('span', { class: 'src-abbr' }, abbr(s)), h('span', { class: 'side-label' }, groupLabel(s)))),
      sideBtn('fire', 'Mais jogados', () => ctx.setTab('most'), state.tab === 'most'),
      sideBtn('bookmark', 'Favoritos', () => ctx.setTab('favorites'), state.tab === 'favorites'),
      allTabs().filter((t) => t.collection).map((t) => sideBtn('list', t.label, () => ctx.setTab(t.id), state.tab === t.id)),
      sideBtn('apps', 'Coleções', () => ctx.openCollections()),
      sideBtn('plus', 'Adicionar', () => ctx.addGame()),
      h('div', { class: 'sp-side-spacer' }),
      sideBtn('settings', 'Configurações', () => ctx.openSettings()));
    const hero = h('div', { class: 'sp-hero', 'data-rscroll': true, 'data-zone': true, 'data-zone-entry': '.pill.primary', 'data-zone-down': '.sp-row', 'data-zone-left': '.sp-side', 'data-zone-up': '.sp-top' });
    const sec = allTabs().find((t) => t.id === state.tab);
    put(root,
      h('header', { class: 'sp-top', 'data-zone': true, 'data-zone-down': '.sp-hero' },
        h('button', { class: 'icon-btn', onclick: () => ctx.openMenu() }, icon('menu')),
        state.settings.appearance.showClock ? clock() : null,
        h('span', { class: 'battery' }),
        h('div', { class: 'sp-top-right' }, h('button', { class: 'icon-btn', onclick: () => ctx.openSearch() }, icon('search')), h('span', { class: 'sp-source' }))),
      side, hero,
      h('h2', { class: 'sp-section' }, (state.filter.source ? (groupLabel(state.filter.source) + ' · ') : '') + (sec ? sec.label : '')),
      list.length ? h('div', { class: 'sp-row', 'data-zone': true, 'data-zone-up': '.sp-hero', 'data-zone-left': '.sp-side', 'data-zone-down': 'none', 'data-nav-group': 'x', 'data-scroll': 'center-x', 'data-anchor': '0' },
        list.map((g) => card(g, ctx, 'wide', [h('div', { class: 'card-label' }, h('span', null, g.name), !g.installed ? icon('download') : null),
          isNew(g) ? h('span', { class: 'new-tag' }, 'Novo') : null]))) : emptyState(ctx),
      filterChip(ctx));
    this._hero = hero; this._src = root.querySelector('.sp-source');
    batteryInfo(root.querySelector('.battery'));
  },
  update(g, ctx) {
    if (!this._hero) return;
    const stars = g.meta.rating ? Math.round(g.meta.rating / 20 * 2) / 2 : 0;
    this._src.textContent = tr(SOURCE_LABEL[g.source] || g.source);
    fill(this._hero, 
      logo(g, 'sp-logo'),
      h('div', { class: 'sp-meta' },
        [g.meta.developer, g.meta.releaseYear, g.platform].filter(Boolean).join(' • '),
        stars ? h('span', { class: 'stars' }, '★'.repeat(Math.floor(stars)) + (stars % 1 ? '½' : '')) : null),
      (g.meta.genres || []).length ? h('div', { class: 'tags' }, g.meta.genres.slice(0, 5).map((t) => h('span', { class: 'tag' }, t))) : null,
      g.meta.description ? h('p', { class: 'sp-desc' }, g.meta.description) : null,
      h('div', { class: 'sp-actions', 'data-nav-group': 'x' },
        h('button', { class: 'pill primary', onclick: () => ctx.play(g) }, glyph('x'), playLabel(g)),
        h('button', { class: 'pill', onclick: () => ctx.open(g) }, glyph('a'), 'Detalhes'),
        h('span', { class: 'sp-play-stats' }, fmtPlaytime(g.playtime), ' · ', fmtDate(g.lastPlayed))));
  }
};

function isNew(g) {
  // "Novo" só para o que chegou depois da primeira sincronização (senão tudo fica marcado)
  const first = Math.min(...state.games.map((x) => x.added || Date.now()));
  return Date.now() - g.added < 7 * 86400000 && g.added - first > 86400000;
}

const abbr = groupAbbr;

async function batteryInfo(el) {
  if (!el) return;
  try {
    const b = await navigator.getBattery();
    const upd = () => { el.textContent = b.level < 1 || !b.charging ? `🔋 ${Math.round(b.level * 100)}%` : ''; };
    upd(); b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd);
  } catch (_) { /* desktop sem bateria */ }
}

/* ================================ GRADE ================================ */
const grid = {
  id: 'grid', name: 'Grade', desc: 'Biblioteca completa em grade de capas (estilo Playnite).',
  render(root, ctx, list) {
    const info = h('div', { class: 'g-info' });
    put(root,
      h('header', { class: 'topbar', 'data-zone': true, 'data-zone-down': '.g-grid' },
        h('div', { class: 'user' }, avatar(), h('span', null, state.settings.general.userName)),
        tabsBar(ctx, { short: true }), statusIcons(ctx)),
      list.length ? h('div', { class: 'g-grid', 'data-rscroll': true, 'data-zone': true, 'data-zone-up': '.topbar' }, list.map((g) => card(g, ctx, 'cover', h('div', { class: 'card-name' }, g.name)))) : emptyState(ctx),
      info, filterChip(ctx));
    this._info = info;
  },
  update(g) {
    if (!this._info) return;
    fill(this._info, 
      h('div', { class: 'g-name' }, g.name),
      h('div', { class: 'g-sub' }, [tr(SOURCE_LABEL[g.source] || ''), g.platform !== 'PC' ? g.platform : null, fmtPlaytime(g.playtime), tr('Última vez:') + ' ' + fmtDate(g.lastPlayed)].filter(Boolean).join('  •  ')));
  }
};

/* ================================ CINEMA ================================ */
const cinema = {
  id: 'cinema', name: 'Cinema', desc: 'Lista vertical à esquerda e palco com arte, logo e descrição.',
  render(root, ctx, list) {
    const stage = h('div', { class: 'c-stage', 'data-zone': true, 'data-zone-entry': '.pill.primary', 'data-zone-left': '.c-list', 'data-zone-up': '.c-top' });
    put(root,
      h('header', { class: 'c-top', 'data-zone': true, 'data-zone-down': '.c-list' }, tabsBar(ctx, { short: true }), statusIcons(ctx)),
      list.length ? h('div', { class: 'c-list', 'data-zone': true, 'data-zone-right': '.c-stage', 'data-zone-up': '.c-top', 'data-nav-group': 'y' }, list.map((g) =>
        h('div', { class: 'c-item focusable', tabindex: '-1', 'data-id': g.id, onclick: () => ctx.open(g), onnavfocus: () => ctx.focusGame(g), oncontextmenu: (e) => { e.preventDefault(); ctx.options(g); } },
          art(g, 'icon', 'c-ico'), h('div', { class: 'c-txt' }, h('b', null, g.name), h('small', null, [tr(SOURCE_LABEL[g.source] || ''), g.platform !== 'PC' ? g.platform : null, g.playtime ? fmtPlaytime(g.playtime) : null].filter(Boolean).join(' · '))),
          g.favorite ? icon('starFill', 'c-fav') : null, !g.installed ? icon('download', 'c-dl') : null))) : emptyState(ctx),
      stage, filterChip(ctx));
    this._stage = stage;
  },
  update(g, ctx) {
    if (!this._stage) return;
    fill(this._stage, 
      logo(g, 'c-logo'),
      h('div', { class: 'c-meta' }, [g.meta.developer, g.meta.releaseYear, (g.meta.genres || []).slice(0, 3).join(', ')].filter(Boolean).join('  •  ')),
      g.meta.description ? h('p', { class: 'c-desc' }, g.meta.description) : null,
      h('div', { class: 'c-actions', 'data-nav-group': 'x' },
        h('button', { class: 'pill primary', onclick: () => ctx.play(g) }, glyph('x'), playLabel(g)),
        h('button', { class: 'pill', onclick: () => ctx.open(g) }, glyph('a'), 'Detalhes'),
        h('button', { class: 'pill', onclick: () => ctx.options(g) }, glyph('y'), 'Opções')),
      statsBlock(g, 'c-stats'));
  }
};

/* ============================== PRATELEIRAS ============================== */
// Várias fileiras (estilo streaming): continue jogando, favoritos, por loja, por plataforma…
function shelvesData() {
  const all = visibleGames();
  const byName = (a, b) => (a.sortName || a.name).localeCompare(b.sortName || b.name, 'pt-BR');
  const rows = [];
  const recent = all.filter((g) => g.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 20);
  if (recent.length) rows.push({ id: 'recent', title: 'Continue jogando', kind: 'wide', games: recent });
  const fav = all.filter((g) => g.favorite).sort(byName);
  if (fav.length) rows.push({ id: 'fav', title: 'Favoritos', games: fav });
  const most = all.filter((g) => g.playtime > 0).sort((a, b) => b.playtime - a.playtime).slice(0, 20);
  if (most.length > 2) rows.push({ id: 'most', title: 'Mais jogados', games: most });
  rows.push({ id: 'new', title: 'Adicionados recentemente', games: [...all].sort((a, b) => b.added - a.added).slice(0, 20) });
  // Uma fileira por loja e uma por sistema de emulador (não mistura todos os emuladores)
  const bySrc = {};
  all.forEach((g) => { const k = groupOf(g); (bySrc[k] = bySrc[k] || []).push(g); });
  sources().filter((k) => bySrc[k] && bySrc[k].length >= (k.startsWith('sys:') ? 1 : 3)).forEach((k) => rows.push({ id: 'src-' + k, title: groupLabel(k), games: bySrc[k].sort(byName) }));
  const byPlat = {};
  all.filter((g) => g.source !== 'emulator' && g.platform && g.platform !== 'PC').forEach((g) => { (byPlat[g.platform] = byPlat[g.platform] || []).push(g); });
  Object.entries(byPlat).filter(([, l]) => l.length >= 2).forEach(([p, l]) => rows.push({ id: 'plat-' + p, title: p, games: l.sort(byName) }));
  rows.push({ id: 'all', title: 'Todos de A a Z', games: [...all].sort(byName) });
  return rows.filter((r) => r.games.length);
}

const shelves = {
  id: 'shelves', name: 'Prateleiras', desc: 'Várias fileiras: continue jogando, favoritos, por loja e por console.',
  render(root, ctx) {
    const rows = shelvesData();
    const hero = h('div', { class: 'sh-hero' });
    const strips = h('div', { class: 'sh-rows', 'data-vscroll': '0', 'data-zone': true, 'data-zone-up': '.sh-top' },
      rows.map((r) => h('section', { class: 'sh-row', 'data-vrow': true },
        h('h3', null, r.title, h('small', null, String(r.games.length))),
        h('div', { class: 'sh-strip', 'data-nav-group': 'x', 'data-scroll': 'center-x', 'data-anchor': '0' },
          r.games.map((g) => card(g, ctx, r.kind || 'cover', r.kind === 'wide' ? h('div', { class: 'card-name' }, g.name) : null))))));
    put(root,
      h('header', { class: 'sh-top', 'data-zone': true, 'data-zone-down': '.sh-rows' },
        h('div', { class: 'user' }, avatar(), h('span', null, state.settings.general.userName)),
        statusIcons(ctx)),
      hero,
      rows.length && state.games.length ? strips : emptyState(ctx),
      filterChip(ctx));
    this._hero = hero; this._rows = strips;
  },
  update(g) {
    if (!this._hero) return;
    fill(this._hero, 
      logo(g, 'sh-logo'),
      h('div', { class: 'sh-meta' }, [tr(SOURCE_LABEL[g.source] || ''), g.platform !== 'PC' ? g.platform : null, g.meta.releaseYear, fmtPlaytime(g.playtime)].filter(Boolean).join('  •  ')),
      g.meta.description ? h('p', { class: 'sh-desc' }, g.meta.description) : null,
      h('div', { class: 'sh-hints' }, glyph('x'), ' ', playLabel(g), '   ', glyph('a'), ' Detalhes   ', glyph('y'), ' Opções   ', glyph('lb'), glyph('rb'), ' Fileiras'));
  },
  handleAction(a) {
    if (a !== 'lb' && a !== 'rb') return false;
    const strips = [...this._rows.querySelectorAll('.sh-strip')];
    const cur = document.activeElement && document.activeElement.closest('.sh-strip');
    const i = strips.indexOf(cur);
    const next = strips[Math.max(0, Math.min(strips.length - 1, i + (a === 'lb' ? -1 : 1)))];
    if (next) { const t = (next._lastFocus && next._lastFocus.isConnected) ? next._lastFocus : next.querySelector('.card'); if (t) navFocus(t); }
    return true;
  }
};

/* ================================= RODA ================================= */
// Roda de logos estilo fliperama/HyperSpin à direita, capa e informações à esquerda
const wheel = {
  id: 'wheel', name: 'Roda', desc: 'Roda vertical de logos estilo fliperama, com capa e ficha do jogo.',
  render(root, ctx, list) {
    const items = list.map((g) => h('div', {
      class: 'w-item focusable', tabindex: '-1', 'data-id': g.id,
      onclick: () => ctx.open(g), onnavfocus: () => { ctx.focusGame(g); this.layout(); },
      oncontextmenu: (e) => { e.preventDefault(); ctx.options(g); }
    }, logo(g, 'w-logo')));
    const wheelEl = h('div', { class: 'w-wheel', 'data-zone': true, 'data-zone-up': 'none', 'data-zone-left': '.w-side' }, items);
    const side = h('div', { class: 'w-side', 'data-zone': true, 'data-zone-entry': '.pill.primary', 'data-zone-right': '.w-wheel' });
    const sec = allTabs().find((t) => t.id === state.tab);
    put(root,
      h('header', { class: 'w-top' }, h('div', { class: 'w-tab' }, glyph('lb'), h('span', null, sec ? sec.label : ''), glyph('rb')), statusIcons(ctx)),
      list.length ? wheelEl : emptyState(ctx), side, filterChip(ctx));
    Object.assign(this, { _items: items, _side: side, _list: list });
  },
  layout() {
    const items = this._items || [];
    const idx = items.findIndex((x) => x.dataset.id === state.focusedId);
    items.forEach((el, i) => {
      let k = i - idx;
      const n = items.length;
      if (n > 12) { if (k > n / 2) k -= n; if (k < -n / 2) k += n; }
      const a = Math.abs(k);
      const far = a > 6;
      el.style.transform = `translate(${(a * a * 0.55).toFixed(2)}rem, calc(-50% + ${k * 8.2}rem)) scale(${Math.max(0.45, 1 - a * 0.11)})`;
      el.style.opacity = far ? '0' : String(Math.max(0.18, 1 - a * 0.16));
      el.classList.toggle('w-far', far);
      el.classList.toggle('w-center', k === 0);
    });
  },
  update(g, ctx) {
    if (!this._side) return;
    this.layout();
    fill(this._side, 
      art(g, 'cover', 'w-cover'),
      h('div', { class: 'w-info' },
        h('h2', null, g.name),
        h('div', { class: 'w-meta' }, [g.platform, g.meta.releaseYear, (g.meta.genres || []).slice(0, 2).join(', ')].filter(Boolean).join('  •  ')),
        h('div', { class: 'w-stats' }, h('span', null, fmtPlaytime(g.playtime)), h('span', null, tr('Última vez:') + ' ' + fmtDate(g.lastPlayed))),
        h('div', { class: 'w-actions', 'data-nav-group': 'x' },
          h('button', { class: 'pill primary', onclick: () => ctx.play(g) }, glyph('x'), playLabel(g)),
          h('button', { class: 'pill', onclick: () => ctx.open(g) }, glyph('a'), 'Detalhes'))));
  },
  handleAction(a) {
    const cur = document.activeElement;
    if (!cur || !cur.classList.contains('w-item') || (a !== 'up' && a !== 'down')) return false;
    const items = this._items;
    const i = items.indexOf(cur);
    const next = items[(i + (a === 'up' ? -1 : 1) + items.length) % items.length];
    navFocus(next);
    sounds.move();
    return true;
  }
};

/* =============================== COVERFLOW =============================== */
const coverflow = {
  id: 'coverflow', name: 'Coverflow', desc: 'Capas em 3D com reflexo, girando ao redor da escolhida.',
  render(root, ctx, list) {
    const items = list.map((g) => card(g, ctx, 'cover'));
    items.forEach((el) => el.addEventListener('navfocus', () => this.layout()));
    const stage = h('div', { class: 'cf-stage', 'data-zone': true, 'data-zone-up': '.cf-top', 'data-zone-down': '.cf-bottom' }, items);
    const bottom = h('div', { class: 'cf-bottom', 'data-zone': true, 'data-zone-entry': '.pill.primary', 'data-zone-up': '.cf-stage' });
    put(root,
      h('header', { class: 'topbar cf-top', 'data-zone': true, 'data-zone-down': '.cf-stage' },
        h('div', { class: 'user' }, avatar(), h('span', null, state.settings.general.userName)),
        tabsBar(ctx, { short: true }), statusIcons(ctx)),
      list.length ? stage : emptyState(ctx), bottom, filterChip(ctx));
    Object.assign(this, { _items: items, _bottom: bottom });
  },
  layout() {
    const items = this._items || [];
    const idx = items.findIndex((x) => x.dataset.id === state.focusedId);
    items.forEach((el, i) => {
      const k = i - idx; const a = Math.abs(k); const sgn = Math.sign(k);
      const far = a > 7;
      const x = k === 0 ? 0 : sgn * (12 + (a - 1) * 6.2);
      el.style.transform = `translate(-50%, -50%) translateX(${x}rem) translateZ(${k === 0 ? 4 : -6 - a}rem) rotateY(${k === 0 ? 0 : -sgn * 58}deg)`;
      el.style.zIndex = String(100 - a);
      el.style.opacity = far ? '0' : '1';
      el.classList.toggle('cf-far', far);
    });
  },
  update(g, ctx) {
    if (!this._bottom) return;
    this.layout();
    fill(this._bottom, 
      h('h2', { class: 'cf-name' }, g.name),
      h('div', { class: 'cf-meta' }, [tr(SOURCE_LABEL[g.source] || ''), g.platform !== 'PC' ? g.platform : null, fmtPlaytime(g.playtime), fmtDate(g.lastPlayed)].filter(Boolean).join('  •  ')),
      h('div', { class: 'cf-actions', 'data-nav-group': 'x' },
        h('button', { class: 'pill primary', onclick: () => ctx.play(g) }, glyph('x'), playLabel(g)),
        h('button', { class: 'pill', onclick: () => ctx.open(g) }, glyph('a'), 'Detalhes'),
        h('button', { class: 'pill', onclick: () => ctx.options(g) }, glyph('y'), 'Opções')));
  },
  handleAction(a) {
    const cur = document.activeElement;
    if (!cur || !cur.closest('.cf-stage') || (a !== 'left' && a !== 'right')) return false;
    const items = this._items;
    const i = items.indexOf(cur);
    const next = items[i + (a === 'left' ? -1 : 1)];
    if (next) { navFocus(next); sounds.move(); } else sounds.bump();
    return true;
  }
};

/* ================================= LUMEN ================================= */
// Tema claro, inspirado no menu de consoles híbridos: blocos quadrados e atalhos redondos
const lumen = {
  id: 'lumen', name: 'Lumen (claro)', desc: 'Tema claro com capas horizontais da Steam e atalhos redondos.',
  render(root, ctx, list) {
    const title = h('div', { class: 'l-title' });
    const round = (ic, label, fn, cls = '') => h('button', { class: 'l-round ' + cls, onclick: fn }, h('span', { class: 'l-circle' }, icon(ic)), h('span', { class: 'l-label' }, label));
    put(root,
      h('header', { class: 'l-top', 'data-zone': true, 'data-zone-down': '.l-row' },
        h('div', { class: 'l-users' }, avatar(), h('span', null, state.settings.general.userName)),
        tabsBar(ctx, { short: true, glyphs: false }),
        h('div', { class: 'l-status' }, state.settings.appearance.showClock ? clock() : null, h('span', { class: 'battery' }))),
      title,
      list.length ? h('div', { class: 'l-row', 'data-zone': true, 'data-zone-up': '.l-top', 'data-zone-down': '.l-dock', 'data-nav-group': 'x', 'data-scroll': 'center-x', 'data-anchor': '0' },
        list.map((g) => card(g, ctx, 'wide'))) : emptyState(ctx),
      h('nav', { class: 'l-dock', 'data-zone': true, 'data-zone-up': '.l-row', 'data-nav-group': 'x' },
        round('search', 'Buscar', () => ctx.openSearch()),
        round('starFill', 'Favoritos', () => ctx.setTab('favorites'), 'c-red'),
        round('apps', 'Biblioteca', () => ctx.setTab('all'), 'c-blue'),
        round('plus', 'Adicionar', () => ctx.addGame(), 'c-green'),
        round('sparkle', 'Recomps', () => ctx.openRecomp(), 'c-purple'),
        round('settings', 'Configurações', () => ctx.openSettings()),
        round('power', 'Menu', () => ctx.openMenu())),
      filterChip(ctx));
    this._title = title;
    batteryInfo(root.querySelector('.battery'));
  },
  update(g) {
    if (!this._title) return;
    this._title.textContent = g.name;
  }
};

/* =============================== ARCADE CRT =============================== */
const crt = {
  id: 'crt', name: 'Arcade CRT', desc: 'Fliperama neon com linhas de TV de tubo e letreiro iluminado.',
  render(root, ctx, list) {
    const marquee = h('div', { class: 'crt-marquee' });
    const panel = h('div', { class: 'crt-panel' });
    const sec = allTabs().find((t) => t.id === state.tab);
    put(root,
      h('div', { class: 'crt-fx' }),
      h('header', { class: 'crt-top' },
        h('span', { class: 'crt-tab' }, glyph('lb'), ' ◄ ', tr(sec ? sec.short : '').toUpperCase(), ' ► ', glyph('rb')),
        h('span', { class: 'crt-credits' }, `JOGOS ${String(list.length).padStart(3, '0')}`),
        state.settings.appearance.showClock ? clock() : null),
      marquee,
      list.length ? h('div', { class: 'crt-row', 'data-zone': true, 'data-zone-down': 'none', 'data-nav-group': 'x', 'data-scroll': 'center-x', 'data-anchor': '0.5' },
        list.map((g) => card(g, ctx, 'cover'))) : emptyState(ctx),
      panel, filterChip(ctx));
    Object.assign(this, { _m: marquee, _p: panel });
  },
  update(g) {
    if (!this._m) return;
    fill(this._m, logo(g, 'crt-logo'));
    const mins = Math.round((g.playtime || 0) / 60);
    fill(this._p, 
      h('div', { class: 'crt-name' }, g.name.toUpperCase()),
      h('div', { class: 'crt-stats' },
        h('span', null, 'TEMPO ', h('b', null, `${String(Math.floor(mins / 60)).padStart(3, '0')}:${String(mins % 60).padStart(2, '0')}`)),
        h('span', null, 'CRÉDITOS ', h('b', null, String(g.playCount || 0).padStart(2, '0'))),
        h('span', null, (g.platform || 'PC').toUpperCase())),
      h('div', { class: 'crt-press' }, 'APERTE ', glyph('x'), ' PARA JOGAR  ·  ', glyph('a'), ' FICHA'));
  }
};


/* ============================== COSTA NEON ============================== */
// Inspirado na estética de pôr do sol e neon de Vice/Miami (estilo GTA VI): céu rosa e laranja,
// palmeiras, polaroides e barras de cinema. Só a atmosfera: nenhum logo ou personagem da Rockstar.
const PALM = (flip) => `<svg viewBox="0 0 300 600" preserveAspectRatio="xMidYMax meet" class="${flip ? 'flip' : ''}"><g fill="currentColor">
<path d="M150 600 C142 470 136 360 150 250 C153 230 158 220 162 214 L170 216 C162 260 158 360 166 600 Z"/>
<path d="M164 214 C120 170 60 160 6 190 C64 170 116 184 160 222 Z"/>
<path d="M164 214 C138 150 90 110 30 104 C92 124 132 168 158 220 Z"/>
<path d="M164 214 C176 150 210 104 268 90 C222 120 192 160 170 220 Z"/>
<path d="M166 214 C214 182 264 186 300 214 C258 198 214 204 172 226 Z"/>
<path d="M164 216 C150 250 120 290 74 318 C112 280 138 252 156 214 Z"/>
<path d="M166 216 C196 244 216 286 220 334 C206 290 188 258 160 226 Z"/>
<path d="M162 212 C164 170 176 130 204 100 C184 140 174 176 170 218 Z"/></g></svg>`;

const coast = {
  id: 'coast', name: 'Costa Neon', desc: 'Pôr do sol rosa e laranja, palmeiras, polaroides e barras de cinema (inspirado em GTA VI).',
  render(root, ctx, list) {
    const card0 = (g, i) => {
      const el = card(g, ctx, 'cover', h('div', { class: 'pol-label' }, g.name));
      el.style.setProperty('--tilt', `${[-3.5, 2.5, -1.5, 3, -2.5, 1.5][i % 6]}deg`);
      return el;
    };
    const info = h('div', { class: 'cn-info', 'data-zone': true, 'data-zone-entry': '.cn-play', 'data-zone-down': '.cn-row', 'data-zone-up': '.cn-top' });
    const sec = allTabs().find((t) => t.id === state.tab);
    put(root,
      h('div', { class: 'cn-sky' }),
      h('div', { class: 'cn-sun' }),
      h('div', { class: 'cn-palm left', html: PALM(false) }),
      h('div', { class: 'cn-palm right', html: PALM(true) }),
      h('div', { class: 'cn-bar top' }), h('div', { class: 'cn-bar bottom' }),
      h('header', { class: 'cn-top', 'data-zone': true, 'data-zone-down': '.cn-info' },
        tabsBar(ctx, { short: true }), statusIcons(ctx)),
      info,
      list.length ? h('div', { class: 'cn-row', 'data-zone': true, 'data-zone-up': '.cn-info', 'data-zone-down': 'none', 'data-nav-group': 'x', 'data-scroll': 'center-x', 'data-anchor': '0' },
        list.map(card0)) : emptyState(ctx),
      h('div', { class: 'cn-section' }, tr(sec ? sec.label : '').toUpperCase()),
      filterChip(ctx));
    this._info = info;
  },
  update(g, ctx) {
    if (!this._info) return;
    const words = String(g.name).split(/\s+/);
    const mid = Math.ceil(words.length / 2);
    const line1 = words.length > 2 ? words.slice(0, mid).join(' ') : g.name;
    const line2 = words.length > 2 ? words.slice(mid).join(' ') : '';
    fill(this._info,
      h('div', { class: 'cn-kicker' }, [tr(SOURCE_LABEL[g.source] || ''), g.platform !== 'PC' ? g.platform : null, g.meta.releaseYear].filter(Boolean).join('  ·  ').toUpperCase()),
      mediaUrl(g, 'logo') ? logo(g, 'cn-logo') : h('h1', { class: 'cn-title' }, h('span', null, line1), line2 ? h('span', null, line2) : null),
      h('div', { class: 'cn-meta' }, fmtPlaytime(g.playtime), '  ·  ', 'Última vez: ', fmtDate(g.lastPlayed)),
      h('div', { class: 'cn-actions', 'data-nav-group': 'x' },
        h('button', { class: 'cn-play', onclick: () => ctx.play(g) }, icon('play'), playLabel(g)),
        h('button', { class: 'cn-btn', onclick: () => ctx.open(g) }, 'Detalhes'),
        h('button', { class: 'cn-btn', onclick: () => ctx.options(g) }, '•••')));
  }
};

let navFocus = () => {};
let sounds = { move() {} };
export function bindThemeHelpers(f, s) { navFocus = f; sounds = s; }

export const THEMES = [series, aurora, spotlight, coast, shelves, wheel, coverflow, lumen, crt, grid, cinema];
export function themeById(id) { return THEMES.find((t) => t.id === id) || series; }

export const ACCENTS = [
  { value: '#8b5cf6', label: 'Violeta Orbita' }, { value: '#ec4899', label: 'Rosa Nebulosa' }, { value: '#22d3ee', label: 'Ciano Sinal' }, { value: '#3b82f6', label: 'Azul' }, { value: '#107c10', label: 'Verde Xbox' }, { value: '#22c55e', label: 'Verde' },
  { value: '#e11d48', label: 'Vermelho' }, { value: '#f97316', label: 'Laranja' }, { value: '#eab308', label: 'Amarelo' },
  { value: '#a855f7', label: 'Roxo' }, { value: '#ec4899', label: 'Rosa' }, { value: '#14b8a6', label: 'Turquesa' },
  { value: '#e5e7eb', label: 'Branco' }
];
