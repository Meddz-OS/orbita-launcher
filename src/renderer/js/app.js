// Controlador principal do launcher
import { h, toast, confirmDialog, topModal } from './ui.js';
import { focus, focusFirst, onAction, current, configure as configureNav, setDefaultFocus } from './nav.js';
import { music } from './music.js';
import { sounds } from './sounds.js';
import { state, TABS, allTabs, collectionById, narrowed, gamesForTab, gameById, upsertGame, mediaUrl } from './state.js';
import { themeById, bindThemeHelpers } from './themes.js';
import { openRecompStore, bindRecompApp } from './recomp.js';
import { bindApp, openDetails, gameOptions, openSearch, openFilter, openMainMenu, addGameMenu, hints } from './views.js';
import { bindSettingsApp, openSettings } from './settings.js';
import { bindSetupApp, openSetup } from './setup.js';
import { onUpdateStatus, retryUpdatePrompt } from './update.js';
import { bindCollectionsApp, openCollections } from './collections.js';
import { bindGalleryApp } from './gallery.js';
import { setLanguage, resolveLang, misses } from './i18n.js';
window.__i18nMisses = misses;

const main = document.getElementById('home');
const bgA = document.querySelector('.bg-img.a');
const bgB = document.querySelector('.bg-img.b');
let bgFront = bgA;
let bgUrl = null;
let theme = null;
let customStyle = null;

let filterPrevTab = null;

const app = {
  async init() {
    state.info = await window.api.app.info();
    state.settings = await window.api.settings.get();
    state.games = await window.api.library.list();
    state.running = new Set(await window.api.game.running());
    state.tab = state.settings.appearance.homeTab || 'recent';
    if (!allTabs().some((t) => t.id === state.tab)) state.tab = 'recent';
    state.customThemes = await window.api.themes.custom();
    await setLanguage(resolveLang(state.settings.general.language, state.info.locale));
    app.applyAppearance();
    app.render();
    bindEvents();
    app.applyMusic();
    document.body.classList.add('ready');
    const boot = document.getElementById('boot');
    if (boot) setTimeout(() => { boot.classList.add('out'); setTimeout(() => boot.remove(), 700); }, 900);
    // Primeira abertura: configuração rápida. Quem já tem biblioteca (atualizou de outra versão) não é incomodado.
    if (!state.settings.general.setupDone && !state.info.demo) {
      if (state.games.length) window.api.settings.set({ general: { setupDone: true } }).then((s) => { state.settings = s; });
      else setTimeout(() => openSetup({ firstRun: true }), 1300);
    }
  },

  applyAppearance() {
    const a = state.settings.appearance;
    const root = document.documentElement;
    let themeId = a.theme;
    let css = '';
    if (themeId.startsWith('custom:')) {
      const c = state.customThemes.find((t) => t.id === themeId);
      css = c ? c.css : '';
      themeId = c ? c.base : 'series';
    }
    theme = themeById(themeId);
    document.body.dataset.theme = theme.id;
    root.style.setProperty('--accent', a.accent);
    root.style.setProperty('--bg-dim', a.bgDim);
    root.style.setProperty('--bg-blur', a.bgBlur + 'px');
    root.style.setProperty('--card-scale', a.cardScale || 1);
    document.body.classList.toggle('no-anim', !a.animations);
    if (!customStyle) { customStyle = document.createElement('style'); customStyle.id = 'custom-theme'; document.head.append(customStyle); }
    customStyle.textContent = css + '\n' + (a.customCss || '');
    sounds.setEnabled(state.settings.general.uiSounds);
    const gs = state.settings.general;
    configureNav({ swapAB: !!gs.swapAB, rumble: gs.rumble !== false, deadzone: gs.deadzone || 0.5 });
  },

  applyMusic() { music.configure(state.settings.music); },

  render() {
    const list = gamesForTab();
    const prevId = state.focusedId;
    const hadFocusInMain = !topModal();
    main.replaceChildren();
    main.className = 'home lay-' + theme.id;
    theme.render(main, ctx, list);
    let g = (prevId && list.find((x) => x.id === prevId)) || list[0];
    if (g) {
      ctx.focusGame(g);
      if (hadFocusInMain) {
        const el = main.querySelector(`[data-id="${CSS.escape(g.id)}"]`);
        requestAnimationFrame(() => (el ? focus(el) : focusFirst()));
      }
    } else {
      setBackground(null);
      if (hadFocusInMain) requestAnimationFrame(() => focusFirst());
    }
  },

  async reload() {
    state.games = await window.api.library.list();
    app.render();
  },

  replaceGame(g) {
    if (!g) return;
    upsertGame(g);
    refreshGame(g);
  },

  async update(id, patch) {
    const g = await window.api.library.update(id, patch);
    app.replaceGame(g);
    if ('favorite' in patch || 'hidden' in patch || 'status' in patch || 'userRating' in patch) app.render();
    return g;
  },

  async play(g) {
    g = gameById(g.id) || g;
    if (state.running.has(g.id)) { toast(`${g.name} já está em execução`); return; }
    sounds.launch();
    stopVideo();
    showLaunchSplash(g);
    const r = await window.api.game.launch(g.id);
    if (!r.ok) { hideLaunchSplash(); toast(r.error || 'Falha ao abrir o jogo', 'error', 6000); return; }
    if (r.installing) { hideLaunchSplash(); toast(`Abrindo a loja para instalar ${g.name}`); return; }
    setTimeout(hideLaunchSplash, 3500);
  },

  async stop(g) {
    if (await confirmDialog(`Fechar ${g.name}?`, 'O processo do jogo será encerrado. Progresso não salvo pode ser perdido.', [{ label: 'Fechar jogo', value: true, danger: true }, { label: 'Cancelar', value: false }])) {
      await window.api.game.stop(g.id);
    }
  },

  setTab(id) {
    if (state.tab === id) return;
    state.tab = id;
    sounds.tab();
    app.render();
  },
  /**
   * Ao escolher uma loja, sistema ou coleção, mostra todos os jogos dela (aba "Todos"),
   * e não só os recentes ou mais jogados. Ao tirar o filtro, volta para a aba de antes.
   */
  setFilter(patch) {
    const before = narrowed();
    Object.assign(state.filter, patch);
    const now = narrowed();
    if (now && !before && state.tab !== 'all' && !state.tab.startsWith('col:')) { filterPrevTab = state.tab; state.tab = 'all'; }
    else if (!now && before && filterPrevTab && state.tab === 'all') { state.tab = filterPrevTab; filterPrevTab = null; }
    if (!now) filterPrevTab = filterPrevTab && state.tab === 'all' ? filterPrevTab : null;
    app.render();
  },
  clearFilter() { app.setFilter({ source: null, platform: null, installedOnly: false, search: '', collection: null, status: null }); },

  async sync() {
    toast('Sincronizando bibliotecas…');
    try { await window.api.library.sync(); } catch (e) { toast('Erro ao sincronizar: ' + e.message, 'error'); }
  },

  openSettings(section) { return openSettings(section); },
  openSetup(opts) { return openSetup(opts); },
  /** Troca o idioma na hora e redesenha a tela. */
  async setLanguage(id) {
    state.settings = await window.api.settings.set({ general: { language: id } });
    await setLanguage(resolveLang(id, state.info.locale));
    app.render();
  },
  openRecomp: (id) => openRecompStore(id),
  music,
  openDetails, openSearch, openFilter, openMenu: openMainMenu, addGame: addGameMenu
};

const ctx = {
  open: (g) => openDetails(g),
  play: (g) => app.play(g),
  options: (g) => gameOptions(g),
  focusGame(g) {
    state.focusedId = g.id;
    music.focusGame(g);
    setBackground(g);
    if (theme.update) theme.update(g, ctx);
  },
  setTab: (id) => app.setTab(id),
  setFilter: (p) => app.setFilter(p),
  clearFilter: () => app.clearFilter(),
  openSearch: () => openSearch(),
  openFilter: () => openFilter(),
  openSettings: () => openSettings(),
  openMenu: () => openMainMenu(),
  addGame: () => addGameMenu(),
  sync: () => app.sync(),
  openRecomp: () => openRecompStore(),
  openCollections: () => openCollections()
};

bindApp(app);
bindSettingsApp(app);
bindSetupApp(app);
bindThemeHelpers(focus, sounds);
bindRecompApp(app);
bindCollectionsApp(app);
bindGalleryApp(app);
setDefaultFocus(() => (state.focusedId && main.querySelector(`[data-id="${CSS.escape(state.focusedId)}"]`)) || main.querySelector('.card, .c-item, .w-item'));

/* ------------------------------- Fundo ------------------------------- */
const bgVideo = document.querySelector('.bg-video');
let videoTimer = null; let videoFor = null;
function stopVideo() {
  clearTimeout(videoTimer);
  if (videoFor) { bgVideo.classList.remove('show'); const v = bgVideo; setTimeout(() => { if (!v.classList.contains('show')) { v.pause(); v.removeAttribute('src'); v.load(); } }, 600); music.resume('video'); }
  videoFor = null;
}
function scheduleVideo(g) {
  const a = state.settings.appearance;
  const url = g && mediaUrl(g, 'video');
  if (videoFor === (g && g.id) && url) return;
  stopVideo();
  if (!url || !a.videoBackgrounds || topModal()) return;
  videoTimer = setTimeout(() => {
    videoFor = g.id;
    bgVideo.muted = !a.videoSound;
    bgVideo.volume = 0.6;
    bgVideo.src = url;
    bgVideo.play().then(() => { if (videoFor === g.id) { bgVideo.classList.add('show'); if (a.videoSound) music.pause('video'); } }).catch(() => {});
  }, (a.videoDelay ?? 1.5) * 1000);
}
app.stopVideo = stopVideo;

function setBackground(g) {
  scheduleVideo(g);
  const url = g ? (mediaUrl(g, 'hero') || mediaUrl(g, 'cover')) : null;
  if (url === bgUrl) return;
  bgUrl = url;
  const back = bgFront === bgA ? bgB : bgA;
  if (!url) { bgA.classList.remove('show'); bgB.classList.remove('show'); return; }
  const img = new Image();
  img.onload = () => {
    if (bgUrl !== url) return;
    back.style.backgroundImage = `url("${url}")`;
    back.classList.toggle('from-cover', !mediaUrl(g, 'hero'));
    back.classList.add('show');
    bgFront.classList.remove('show');
    bgFront = back;
  };
  img.src = url;
}

/** Atualiza imagens/textos de um jogo sem redesenhar a tela toda */
function refreshGame(g) {
  document.querySelectorAll(`[data-id="${CSS.escape(g.id)}"]`).forEach((el) => {
    el.querySelectorAll('.art').forEach((box) => {
      const kind = [...box.classList].find((c) => c.startsWith('art-') && c !== 'art-fallback')?.slice(4);
      const k = kind === 'square' ? 'cover' : kind;
      const url = mediaUrl(g, k) || (k === 'wide' ? mediaUrl(g, 'hero') || mediaUrl(g, 'cover') : null);
      if (!url) return;
      let img = box.querySelector('img');
      if (!img) { img = document.createElement('img'); img.decoding = 'async'; img.draggable = false; box.prepend(img); }
      if (img.getAttribute('src') !== url) { img.src = url; box.classList.remove('noart'); }
    });
  });
  if (state.focusedId === g.id && !topModal()) ctx.focusGame(g);
  else if (state.focusedId === g.id) { setBackground(g); if (theme.update) theme.update(g, ctx); }
  const det = openDetails.current;
  if (det && !det.closed && det._gameId === g.id && det.el === document.querySelector('#overlays > .layer:last-child')) det._render();
}

/* ------------------------------ Splash ------------------------------ */
function showLaunchSplash(g) {
  hideLaunchSplash();
  const url = mediaUrl(g, 'hero') || mediaUrl(g, 'cover');
  const logoUrl = mediaUrl(g, 'logo');
  const el = h('div', { id: 'launch-splash' },
    h('div', { class: 'ls-bg', style: url ? { backgroundImage: `url("${url}")` } : {} }),
    logoUrl ? h('img', { class: 'ls-logo', src: logoUrl }) : h('h1', { class: 'ls-name' }, g.name),
    h('div', { class: 'ls-bar' }, h('i')),
    h('p', null, g.installed ? 'Iniciando…' : 'Abrindo a loja…'));
  document.body.append(el);
}
function hideLaunchSplash() { const el = document.getElementById('launch-splash'); if (el) { el.classList.add('out'); setTimeout(() => el.remove(), 400); } }

/* ------------------------------ Eventos ------------------------------ */
function bindEvents() {
  onAction((a) => {
    if (a === 'rt') { music.hold.delete('user'); music.next(); return true; }
    if (a === 'lt') { const on = music.toggleUser(); toast(on ? 'Música retomada' : 'Música pausada', 'info', 1500); return true; }
    if (topModal()) {
      if (a === 'start') { openMainMenu(); return true; }
      return false;
    }
    if (theme.handleAction && theme.handleAction(a)) return true;
    const g = gameById(state.focusedId);
    const cur = current();
    const onCard = cur && cur.closest('[data-id]');
    switch (a) {
      case 'lb': case 'rb': {
        const tabs = allTabs();
        const i = tabs.findIndex((t) => t.id === state.tab);
        app.setTab(tabs[(i + (a === 'lb' ? -1 : 1) + tabs.length) % tabs.length].id);
        return true;
      }
      case 'x': if (g) app.play(g); return true;
      case 'y': if (g) gameOptions(g); return true;
      case 'start': openMainMenu(); return true;
      case 'select': openSearch(); return true;
      case 'back':
        if (!onCard && g) { const el = main.querySelector(`[data-id="${CSS.escape(g.id)}"]`); if (el) { focus(el); sounds.back(); return true; } }
        if (state.filter.source || state.filter.platform || state.filter.search || state.filter.installedOnly) { app.clearFilter(); return true; }
        openMainMenu();
        return true;
      default: return false;
    }
  });

  document.addEventListener('modal-open', () => stopVideo());
  window.api.on.notice((msg) => toast(msg, 'info', 9000));
  window.api.on.updateStatus((st) => onUpdateStatus(st));
  window.api.on.savesDone((r) => {
    const sb = state.settings.saveBackup || {};
    if (sb.notify !== false) toast(`Saves de ${r.name} guardados`, 'ok', 2500);
  });
  window.api.on.updateDone((d) => toast(d.from === '?' ? `Orbita atualizado para a versão ${d.to}!` : `Orbita atualizado para a versão ${d.to}! (antes: ${d.from})`, 'info', 9000));
  window.api.update.status().then((st) => onUpdateStatus(st)).catch(() => {});
  window.api.on.libraryChanged(() => app.reload());
  window.api.on.gameUpdated((g) => { if (g) app.replaceGame(g); });
  window.api.on.gameStarted(({ id }) => { state.running.add(id); music.pause('game'); const g = gameById(id); if (g) refreshGame(g); });
  window.api.on.gameStopped(async ({ id, seconds }) => {
    state.running.delete(id);
    if (!state.running.size) { music.resume('game'); retryUpdatePrompt(); }
    hideLaunchSplash();
    const g = await window.api.library.get(id);
    if (g) { app.replaceGame(g); if (seconds > 60) toast(`Sessão de ${g.name}: ${Math.round(seconds / 60)} min`, 'ok'); }
    if (!topModal()) app.render();
  });

  document.addEventListener('visibilitychange', () => {
    if (!state.settings.music.pauseWhenHidden) return;
    if (document.hidden) music.pause('hidden'); else music.resume('hidden');
  });
  const np = h('div', { id: 'now-playing' });
  document.body.append(np);
  let npTimer = null;
  music.onTrack((title) => {
    if (!state.settings.music.showNowPlaying) return;
    np.replaceChildren(h('span', { class: 'np-note' }, '♪'), h('span', null, title));
    np.classList.add('show'); clearTimeout(npTimer);
    npTimer = setTimeout(() => np.classList.remove('show'), 4500);
  });
  const bar = document.getElementById('statusbar');
  let syncMsg = ''; let metaMsg = '';
  const paint = () => {
    bar.replaceChildren(...[syncMsg, metaMsg].filter(Boolean).map((m) => h('div', { class: 'status-pill' }, h('span', { class: 'spinner mini' }), m)));
    bar.classList.toggle('show', !!(syncMsg || metaMsg));
  };
  window.api.on.syncProgress((p) => {
    if (p.stage === 'done') { syncMsg = ''; toast(p.message, 'ok'); }
    else syncMsg = p.message;
    paint();
  });
  window.api.on.metadataProgress((p) => {
    metaMsg = p.active ? `Baixando artes ${p.done}/${p.total}${p.current ? ' — ' + p.current : ''}` : '';
    paint();
  });

  document.getElementById('hints').replaceChildren(hints([['a', 'Detalhes'], ['x', 'Jogar'], ['y', 'Opções'], ['lb', ''], ['rb', 'Abas'], ['start', 'Menu'], ['select', 'Buscar']]));
}

app.init().catch((e) => { console.error(e); document.body.append(h('pre', { class: 'fatal' }, String(e.stack || e))); });
window.__app = app;
