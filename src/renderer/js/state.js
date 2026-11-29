// Estado global do launcher
export const state = {
  info: null,
  settings: null,
  games: [],
  running: new Set(),
  tab: 'recent',
  filter: { source: null, platform: null, installedOnly: false, search: '' },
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
  const f = state.filter;
  const showHidden = state.settings && state.settings.general.showHidden;
  return state.games.filter((g) => {
    if (g.hidden && !showHidden) return false;
    if (f.source && groupOf(g) !== f.source && g.source !== f.source) return false;
    if (f.platform && g.platform !== f.platform) return false;
    if (f.installedOnly && !g.installed) return false;
    if (f.search) {
      const q = f.search.toLowerCase();
      if (!(`${g.name} ${(g.meta.genres || []).join(' ')} ${g.platform}`).toLowerCase().includes(q)) return false;
    }
    return true;
  });
}

const byName = (a, b) => (a.sortName || a.name).localeCompare(b.sortName || b.name, 'pt-BR');

export function gamesForTab(tab = state.tab) {
  const list = visibleGames();
  switch (tab) {
    case 'recent': {
      const played = list.filter((g) => g.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed);
      const rest = list.filter((g) => !g.lastPlayed && g.installed).sort((a, b) => b.added - a.added);
      return [...played, ...rest];
    }
    case 'favorites': return list.filter((g) => g.favorite).sort(byName);
    case 'most': return list.filter((g) => g.playtime > 0).sort((a, b) => b.playtime - a.playtime);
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
const STORE_ORDER = ['steam', 'epic', 'gog', 'xbox', 'ubisoft', 'ea', 'battlenet', 'hydra', 'recomps', 'recomplauncher', 'recomp', 'folder', 'manual'];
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
