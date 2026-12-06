// Estado global do launcher
export const state = {
  info: null,
  settings: null,
  games: [],
  running: new Set(),
  tab: 'recent',
  filter: { source: null, platform: null, installedOnly: false, search: '', collection: null, status: null },
  focusedId: null,
  customThemes: []
};

export const TABS = [
  { id: 'recent', label: 'Jogados recentemente', short: 'Recentes' },
  { id: 'favorites', label: 'Favoritos', short: 'Favoritos' },
  { id: 'most', label: 'Mais jogados', short: 'Mais jogados' },
  { id: 'new', label: 'Adicionados recentemente', short: 'Novos' },
  { id: 'all', label: 'Todos', short: 'Todos' }
];

export function mediaUrl(g, kind) {
  if (!g || !g.media || !g.media[kind]) return null;
  return 'media://local/' + g.media[kind].split('/').map(encodeURIComponent).join('/') + '?v=' + (g.media[kind + 'V'] || 0);
}

export function visibleGames() {
  const list = filteredGames();
  return state.settings && state.settings.general.mergeDuplicates === false ? list.map((g) => { g._copies = null; return g; }) : mergeCopies(list);
}

/* ===================== MESMO JOGO EM LOJAS DIFERENTES ===================== */
/** Nome reduzido para comparar ("DOOM™ Eternal" = "Doom Eternal"). */
export function mergeKey(g) {
  return String(g.name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[™®©]/g, '').replace(/\b(the|a)\b/g, '').replace(/[^a-z0-9]/g, '');
}
const MERGE_ORDER = ['steam', 'gog', 'epic', 'xbox', 'ea', 'ubisoft', 'battlenet', 'amazon', 'itch', 'rockstar', 'hydra'];
const storeRank = (g) => { const i = MERGE_ORDER.indexOf(g.source); return i < 0 ? 50 : i; };
/** Qual cópia representa o jogo: a instalada, depois a mais jogada, depois a loja na ordem acima. */
function bestCopy(a, b) {
  if (!!a.installed !== !!b.installed) return a.installed ? a : b;
  if ((a.playtime || 0) !== (b.playtime || 0)) return (a.playtime || 0) > (b.playtime || 0) ? a : b;
  return storeRank(a) <= storeRank(b) ? a : b;
}
/** Junta cópias do mesmo jogo de lojas de PC diferentes num item só (as outras ficam em g._copies). */
function mergeCopies(list) {
  const groups = new Map();
  const out = [];
  for (const g of list) {
    g._copies = null;
    if (g.source === 'emulator' || g.noMerge || g.source === 'manual' && !g.installDir) { out.push(g); continue; }
    const k = mergeKey(g);
    if (k.length < 2) { out.push(g); continue; }
    const arr = groups.get(k);
    if (arr) arr.push(g); else { groups.set(k, [g]); out.push(k); }
  }
  return out.map((x) => {
    if (typeof x !== 'string') return x;
    const arr = groups.get(x);
    if (arr.length === 1) return arr[0];
    if (new Set(arr.map((g) => g.source)).size === 1) return arr; // mesma loja duas vezes: não junta
    const main = arr.reduce(bestCopy);
    main._copies = arr.filter((g) => g !== main);
    return main;
  }).flat();
}

/** Jogos que passam pelos filtros, sem juntar cópias. */
export function filteredGames() {
  const f = state.filter;
  const showHidden = state.settings && state.settings.general.showHidden;
  return state.games.filter((g) => {
    if (g.hidden && !showHidden) return false;
    if (f.source && groupOf(g) !== f.source && g.source !== f.source) return false;
    if (f.platform && g.platform !== f.platform) return false;
    if (f.installedOnly && !g.installed) return false;
    if (f.collection) { const c = collectionById(f.collection); if (c && !inCollection(g, c)) return false; }
    if (f.status && (f.status === 'none' ? !!g.status : g.status !== f.status)) return false;
    if (f.search) {
      const q = f.search.toLowerCase();
      if (!(`${g.name} ${(g.meta.genres || []).join(' ')} ${g.platform}`).toLowerCase().includes(q)) return false;
    }
    return true;
  });
}

const byName = (a, b) => (a.sortName || a.name).localeCompare(b.sortName || b.name, 'pt-BR');

export function gamesForTab(tab = state.tab) {
  const list = tabGames(tab);
  const sort = state.settings && state.settings.general.librarySort;
  return sort && sort !== 'default' ? sortGames(list, sort) : list;
}

/** Algum filtro que recorta a biblioteca (loja, sistema, coleção ou status) está ligado? */
export function narrowed() { const f = state.filter; return !!(f.source || f.platform || f.collection || f.status); }

function tabGames(tab) {
  const list = visibleGames();
  if (tab.startsWith('col:')) {
    const c = collectionById(tab.slice(4));
    return c ? sortGames(list.filter((g) => inCollection(g, c)), c.sort || (c.kind === 'manual' ? 'manual' : 'name'), c) : [];
  }
  switch (tab) {
    case 'recent': {
      const played = list.filter((g) => g.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed);
      // Com loja, sistema ou coleção escolhidos, mostra também os que nunca foram jogados
      const all = narrowed();
      const rest = list.filter((g) => !g.lastPlayed && (all || g.installed)).sort((a, b) => b.added - a.added);
      return [...played, ...rest];
    }
    case 'favorites': return list.filter((g) => g.favorite).sort(byName);
    case 'most': {
      const all = narrowed();
      return list.filter((g) => all || g.playtime > 0).sort((a, b) => (b.playtime || 0) - (a.playtime || 0) || byName(a, b));
    }
    case 'new': return [...list].sort((a, b) => b.added - a.added);
    case 'installed': return list.filter((g) => g.installed).sort(byName);
    default: return [...list].sort(byName);
  }
}

export function gameById(id) { return state.games.find((g) => g.id === id) || null; }

export function upsertGame(g) {
  const i = state.games.findIndex((x) => x.id === g.id);
  if (i >= 0) state.games[i] = g; else state.games.push(g);
}

/** Grupo de um jogo para filtros: a loja/origem, ou o sistema quando é jogo de emulador. */
export function groupOf(g) {
  return g.source === 'emulator' ? 'sys:' + (g.platform || 'Outro') : g.source;
}
const STORE_ORDER = ['steam', 'epic', 'gog', 'xbox', 'ubisoft', 'ea', 'battlenet', 'amazon', 'itch', 'rockstar', 'hydra', 'recomps', 'recomplauncher', 'recomp', 'folder', 'manual'];
/** Lojas primeiro (na ordem acima), depois cada sistema de emulador em ordem alfabética. */
export function sources() {
  const all = [...new Set(state.games.filter((g) => !g.hidden || (state.settings && state.settings.general.showHidden)).map(groupOf))];
  const stores = all.filter((k) => !k.startsWith('sys:')).sort((a, b) => (STORE_ORDER.indexOf(a) + 1 || 99) - (STORE_ORDER.indexOf(b) + 1 || 99));
  const systems = all.filter((k) => k.startsWith('sys:')).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return [...stores, ...systems];
}
export function platforms() {
  return [...new Set(state.games.map((g) => g.platform).filter(Boolean))].sort();
}

/* ================================ COLEÇÕES ================================ */
export function collections() { return (state.settings && state.settings.collections) || []; }
export function collectionById(id) { return collections().find((c) => c.id === id) || null; }

/** Abas da tela inicial: as fixas e depois as coleções marcadas para aparecer como aba. */
export function allTabs() {
  return [...TABS, ...collections().filter((c) => c.tab).map((c) => ({ id: 'col:' + c.id, label: c.name, short: c.name, collection: true }))];
}

export function inCollection(g, c) {
  if (!c) return false;
  if (c.kind === 'manual') return (c.games || []).includes(g.id);
  return matchRules(g, c.rules || {});
}

const DAY = 86400000;
/** Confere se um jogo atende às regras de uma coleção automática (todas precisam bater). */
export function matchRules(g, r) {
  const m = g.meta || {};
  if (r.sources && r.sources.length && !r.sources.some((k) => k === groupOf(g) || k === g.source)) return false;
  if (r.genre) {
    const want = r.genre.toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
    const have = (m.genres || []).map((x) => x.toLowerCase());
    if (want.length && !want.some((w) => have.some((x) => x.includes(w)))) return false;
  }
  if (r.name && !(g.name || '').toLowerCase().includes(r.name.toLowerCase())) return false;
  if (r.installed === 'yes' && !g.installed) return false;
  if (r.installed === 'no' && g.installed) return false;
  if (r.favorite === 'yes' && !g.favorite) return false;
  if (r.favorite === 'no' && g.favorite) return false;
  const played = (g.playtime || 0) > 0 || !!g.lastPlayed;
  if (r.status && (r.status === 'none' ? !!g.status : g.status !== r.status)) return false;
  if (r.played === 'never' && played) return false;
  if (r.played === 'played' && !played) return false;
  const hrs = (g.playtime || 0) / 3600;
  if (+r.minHours > 0 && hrs < +r.minHours) return false;
  if (+r.maxHours > 0 && hrs > +r.maxHours) return false;
  const now = Date.now();
  if (+r.playedWithin > 0 && !(g.lastPlayed && g.lastPlayed >= now - r.playedWithin * DAY)) return false;
  if (+r.notPlayedFor > 0 && !(g.lastPlayed && g.lastPlayed < now - r.notPlayedFor * DAY)) return false;
  if (+r.addedWithin > 0 && !(g.added && g.added >= now - r.addedWithin * DAY)) return false;
  const year = parseInt(m.releaseYear, 10);
  if (+r.yearFrom && !(year >= +r.yearFrom)) return false;
  if (+r.yearTo && !(year <= +r.yearTo)) return false;
  if (+r.minRating && !((+m.rating || 0) >= +r.minRating)) return false;
  return true;
}

export function sortGames(list, sort, c) {
  const a = [...list];
  switch (sort) {
    case 'manual': { const order = (c && c.games) || []; return a.sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id)); }
    case 'recent': return a.sort((x, y) => (y.lastPlayed || 0) - (x.lastPlayed || 0) || byName(x, y));
    case 'playtime': return a.sort((x, y) => (y.playtime || 0) - (x.playtime || 0) || byName(x, y));
    case 'added': return a.sort((x, y) => (y.added || 0) - (x.added || 0));
    case 'year': return a.sort((x, y) => (parseInt(y.meta.releaseYear, 10) || 0) - (parseInt(x.meta.releaseYear, 10) || 0) || byName(x, y));
    case 'rating': return a.sort((x, y) => (+y.meta.rating || 0) - (+x.meta.rating || 0) || byName(x, y));
    case 'myrating': return a.sort((x, y) => (y.userRating || 0) - (x.userRating || 0) || (+y.meta.rating || 0) - (+x.meta.rating || 0) || byName(x, y));
    case 'status': return a.sort((x, y) => statusOrder(x) - statusOrder(y) || byName(x, y));
    case 'hltb': return a.sort((x, y) => hltbMain(x) - hltbMain(y) || byName(x, y));
    default: return a.sort(byName);
  }
}

/* ============================= STATUS DO JOGO ============================= */
export const STATUSES = [
  { id: 'playing', label: 'Jogando', icon: 'gamepad' },
  { id: 'queue', label: 'Na fila', icon: 'clock' },
  { id: 'beaten', label: 'Zerado', icon: 'check' },
  { id: 'completed', label: '100%', icon: 'trophy' },
  { id: 'abandoned', label: 'Abandonado', icon: 'x' }
];
export const statusById = (id) => STATUSES.find((s) => s.id === id) || null;
const statusOrder = (g) => { const i = STATUSES.findIndex((s) => s.id === g.status); return i < 0 ? 99 : i; };
/** Tempo para zerar (HowLongToBeat), em horas; sem dado vai para o fim. */
export const hltbMain = (g) => { const x = g.hltb || {}; return x.main || x.mainExtra || x.complete || 1e9; };

export const SORTS = [
  { value: 'default', label: 'Padrão da aba' },
  { value: 'name', label: 'Nome' },
  { value: 'recent', label: 'Jogado por último' },
  { value: 'playtime', label: 'Tempo jogado' },
  { value: 'added', label: 'Adicionado por último' },
  { value: 'year', label: 'Ano de lançamento' },
  { value: 'rating', label: 'Nota da crítica' },
  { value: 'myrating', label: 'Sua nota' },
  { value: 'status', label: 'Status' },
  { value: 'hltb', label: 'Tempo para zerar' }
];

/** Outras cópias do mesmo jogo em outras lojas (vazio se juntar estiver desligado). */
export function copiesOf(g) {
  if (!g || g.noMerge || g.source === 'emulator' || (state.settings && state.settings.general.mergeDuplicates === false)) return [];
  const k = mergeKey(g);
  if (k.length < 2) return [];
  return state.games.filter((x) => x.id !== g.id && x.source !== g.source && x.source !== 'emulator' && !x.noMerge && (!x.hidden || state.settings.general.showHidden) && mergeKey(x) === k);
}
