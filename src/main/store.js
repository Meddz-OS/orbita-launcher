'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const portable = require('./portable');

const DEFAULT_SETTINGS = {
  general: {
    startFullscreen: true,
    syncOnStartup: true,
    minimizeOnLaunch: true,
    restoreOnExit: true,
    startWithWindows: false,
    uiSounds: true,
    clock24: true,
    showHidden: false,
    userName: 'Jogador',
    avatar: '',
    swapAB: false,
    rumble: true,
    deadzone: 0.5,
    primaryMonitor: true, // abre jogos e emuladores no monitor principal
    language: 'auto', // auto = idioma do Windows · pt-BR · en
    setupDone: false,
    // ask = pergunta antes de atualizar · auto = baixa e instala sozinho · off = não procura
    updates: { mode: 'ask', skip: '' },
    // Atalho do controle para fechar o jogo (funciona com o jogo em primeiro plano)
    closeHotkey: { enabled: true, combo: 'select+start', hold: 1, scope: 'emu', noConfirm: true, menu: true }
  },
  music: {
    enabled: true,
    volume: 0.35,
    source: 'generative', // generative | files | both
    style: 'space',
    folders: [],
    files: [],
    shuffle: true,
    gameMusic: true,
    pauseWhenHidden: true,
    showNowPlaying: true
  },
  appearance: {
    theme: 'series',
    accent: '#8b5cf6',
    customCss: '',
    bgDim: 0.55,
    bgBlur: 0,
    animations: true,
    showClock: true,
    homeTab: 'recent',
    cardScale: 1,
    videoBackgrounds: true,
    videoSound: false,
    videoDelay: 1.5
  },
  integrations: {
    steam: { enabled: true, path: '', apiKey: '', steamId: '', importUninstalled: false },
    epic: { enabled: true, importUninstalled: false },
    gog: { enabled: true, launchViaGalaxy: false },
    xbox: { enabled: true },
    ubisoft: { enabled: true },
    ea: { enabled: true },
    battlenet: { enabled: true },
    amazon: { enabled: true },
    itch: { enabled: true, dirs: [] },
    rockstar: { enabled: true },
    recomp: { enabled: true, launcherDir: '', launchMode: 'direct' },
    recompLauncher: { enabled: true, launchMode: 'launcher', exePath: '', dataDir: '' },
    hydra: { enabled: true, launchMode: 'hydra', importUninstalled: false, dataDir: '' },
    folders: [] // [{ path, depth }]
  },
  recompStore: { installDir: '', githubToken: '', autoUpdateCheck: true },
  achievements: { enabled: true, ra: { user: '', apiKey: '', hardcore: false } },
  saveBackup: { enabled: true, keep: 10, dir: '', maxMB: 1024, notify: true },
  collections: [], // [{ id, name, kind: 'manual'|'auto', games: [], rules: {}, sort, tab }]
  emulators: [],   // [{ id, name, exe, args, presetId, platforms: [] }]
  romFolders: [],  // [{ id, path, emulatorId, platform, extensions, recursive }]
  // Jogos de vários discos: lista .m3u criada pelo Orbita (na pasta dele ou ao lado dos discos)
  multiDisc: { beside: false },
  metadata: {
    autoDownload: true,
    hltb: true,
    sgdbKey: '',
    igdbClientId: '',
    igdbSecret: '',
    allowAnimated: false,
    nsfw: false,
    humor: false,
    gridStyle: 'any',
    language: 'brazilian',
    downloadDescriptions: true,
    downloadVideos: false,
    videoQuality: '480',
    sources: { sgdb: true, steam: true, epic: true, igdb: true, libretro: true, wikipedia: true }
  }
};

let baseDir = null;
let libFile = null;
let setFile = null;
let library = { version: 1, games: {} };
let settings = null;
let saveTimer = null;

function deepMerge(target, src) {
  if (!src || typeof src !== 'object') return target;
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) {
      deepMerge(target[k], v);
    } else {
      target[k] = v;
    }
  }
  return target;
}

function clone(o) { return JSON.parse(JSON.stringify(o)); }

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return fallback; }
}

function writeJsonAtomic(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function init(userData, opts = {}) {
  baseDir = opts.demo ? path.join(userData, 'demo-profile') : userData;
  fs.mkdirSync(baseDir, { recursive: true });
  fs.mkdirSync(mediaDir(), { recursive: true });
  fs.mkdirSync(themesDir(), { recursive: true });
  libFile = path.join(baseDir, 'library.json');
  setFile = path.join(baseDir, 'settings.json');
  library = readJson(libFile, { version: 1, games: {} });
  if (!library.games) library.games = {};
  settings = portable.compact(deepMerge(clone(DEFAULT_SETTINGS), readJson(setFile, {})));
  library.games = portable.compact(library.games);
  writeExampleTheme();
}

function mediaDir() { return path.join(baseDir, 'media'); }
function themesDir() { return baseDir && baseDir.endsWith('demo-profile') ? path.join(baseDir, 'themes') : portable.dir('Temas'); }

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 400);
}
function flush() {
  try { writeJsonAtomic(libFile, library); } catch (e) { console.error('save library', e); }
}
process.on('exit', () => { try { flush(); } catch (_) { /* noop */ } });

function getSettings() { return portable.expand(clone(settings)); }
function setSettings(patch) {
  // arrays (emulators, romFolders, folders) are replaced wholesale
  settings = deepMerge(settings, portable.compact(clone(patch)));
  writeJsonAtomic(setFile, settings);
  return getSettings();
}

function safeId(id) {
  return String(id).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 80) + '_' + crypto.createHash('md5').update(String(id)).digest('hex').slice(0, 6);
}

function newGame(base) {
  const now = Date.now();
  return deepMerge({
    id: '',
    name: '',
    sortName: '',
    source: 'manual',
    sourceId: '',
    platform: 'PC',
    installed: true,
    installDir: '',
    launch: { type: 'exe', target: '', args: '', workingDir: '', emulatorId: '', romPath: '', url: '' },
    media: {},
    meta: { description: '', genres: [], developer: '', publisher: '', releaseYear: '', sgdbId: null, steamAppId: null, rating: null, tags: [] },
    music: '',
    playtime: 0,
    lastPlayed: 0,
    playCount: 0,
    favorite: false,
    hidden: false,
    added: now,
    userEdited: {}, // fields locked by the user: { name: true, description: true }
    metaFetched: 0,
    extra: {}
  }, base);
}

function listGames() { return portable.expand(Object.values(library.games)); }
function getGame(id) { return library.games[id] ? portable.expand(clone(library.games[id])) : null; }

function updateGame(id, patch) {
  const g = library.games[id];
  if (!g) return null;
  deepMerge(g, portable.compact(clone(patch)));
  if (patch.name) g.sortName = sortName(g.name);
  scheduleSave();
  return portable.expand(clone(g));
}

function putGame(game) {
  library.games[game.id] = portable.compact(game);
  scheduleSave();
}

function removeGame(id) {
  delete library.games[id];
  scheduleSave();
}

function sortName(name) {
  return String(name || '').toLowerCase().replace(/^(the|a|an|o|a|os|as)\s+/i, '').replace(/[^a-z0-9à-ú ]/gi, '').trim();
}

function addManualGame(data) {
  const id = data.id || ('manual:' + crypto.randomBytes(5).toString('hex'));
  const g = newGame({
    id,
    name: data.name || 'Novo jogo',
    source: data.source || 'manual',
    sourceId: data.sourceId || id,
    platform: data.platform || 'PC',
    installDir: data.installDir || (data.launch && data.launch.target ? path.dirname(data.launch.target) : ''),
    launch: data.launch || {},
    meta: data.meta || {}
  });
  g.sortName = sortName(g.name);
  putGame(g);
  return getGame(g.id);
}

/**
 * Merge a list of imported games coming from one source.
 * Keeps user data (playtime, favorites, media, edits). Marks missing games as uninstalled.
 */
function mergeImported(source, imported, opts = {}) {
  let added = 0; let updated = 0;
  const seen = new Set();
  for (const raw of imported) {
    const item = portable.compact(raw);
    const id = `${source}:${item.sourceId}`;
    seen.add(id);
    const existing = library.games[id];
    if (!existing) {
      const g = newGame(Object.assign({}, item, { id, source }));
      g.sortName = sortName(g.name);
      library.games[id] = g;
      added++;
    } else {
      const locked = existing.userEdited || {};
      if (!locked.name && item.name) { existing.name = item.name; existing.sortName = sortName(item.name); }
      if (!locked.launch && item.launch) existing.launch = Object.assign({}, existing.launch, item.launch);
      existing.installed = item.installed !== false;
      if (item.installDir) existing.installDir = item.installDir;
      if (item.platform && !locked.platform) existing.platform = item.platform;
      if (item.playtime && item.playtime > existing.playtime) existing.playtime = item.playtime;
      if (item.lastPlayed && item.lastPlayed > existing.lastPlayed) existing.lastPlayed = item.lastPlayed;
      if (item.meta) {
        for (const [k, v] of Object.entries(item.meta)) {
          if (v && (!existing.meta[k] || (Array.isArray(existing.meta[k]) && !existing.meta[k].length))) existing.meta[k] = v;
        }
      }
      if (item.extra) existing.extra = Object.assign({}, existing.extra, item.extra);
      updated++;
    }
  }
  if (opts.markMissing !== false) {
    for (const g of Object.values(library.games)) {
      if (g.source === source && g.id.startsWith(source + ':') && !seen.has(g.id) && (g.installed || opts.removeMissing)) {
        if (opts.removeMissing) delete library.games[g.id];
        else g.installed = false;
      }
    }
  }
  scheduleSave();
  return { added, updated };
}

function listCustomThemes() {
  try {
    return fs.readdirSync(themesDir()).filter((f) => f.endsWith('.css')).map((f) => {
      const css = fs.readFileSync(path.join(themesDir(), f), 'utf8');
      const name = (css.match(/name:\s*([^;*\n]+)/) || [])[1];
      const base = (css.match(/base:\s*([a-z]+)/) || [])[1];
      return { id: 'custom:' + f, file: f, name: (name || f.replace(/\.css$/, '')).trim(), base: base || 'series', css };
    });
  } catch (_) { return []; }
}

const OLD_EXAMPLE = "/* name: Neon Synthwave; base: aurora */\n/* Temas personalizados: copie este arquivo, troque o nome acima e o layout base\n   (series, aurora, spotlight, grid, cinema) e sobrescreva as vari\u00e1veis CSS. */\n:root {\n  --accent: #ff2bd6;\n  --accent-2: #00e5ff;\n  --bg: #0b0216;\n  --panel: rgba(30, 5, 50, .72);\n  --text: #fdf4ff;\n  --muted: #c4a7e7;\n  --radius: 4px;\n  --font: \"Segoe UI\", system-ui, sans-serif;\n}\n.card.focused { box-shadow: 0 0 0 3px var(--accent), 0 0 40px var(--accent); }\n.bg-layer::after { background: linear-gradient(180deg, rgba(11,2,22,.2), rgba(11,2,22,.95)); }\n";
const EXAMPLE_THEME = `/* name: Neon Synthwave; base: coverflow */
/* Temas personalizados: copie este arquivo, troque o nome acima e o layout base
   (series, aurora, spotlight, coast, shelves, wheel, coverflow, lumen, crt, grid, cinema)
   e sobrescreva as variáveis CSS e os estilos que quiser. */
:root {
  --accent: #ff2bd6;
  --bg: #0b0216;
  --panel: rgba(30, 5, 50, .78);
  --text: #fdf4ff;
  --muted: #c4a7e7;
  --radius: 4px;
}
/* Céu roxo e chão quadriculado em perspectiva */
body[data-theme="coverflow"] .bg-shade { background: linear-gradient(180deg, rgba(11,2,22,.55) 0%, rgba(60,0,90,.55) 55%, rgba(11,2,22,.96) 100%); }
.lay-coverflow::before { content: ""; position: absolute; left: -50%; right: -50%; bottom: 0; height: 42vh; z-index: 0; pointer-events: none;
  background: linear-gradient(transparent 0 0), repeating-linear-gradient(90deg, rgba(0,229,255,.55) 0 2px, transparent 2px 6rem), repeating-linear-gradient(0deg, rgba(255,43,214,.55) 0 2px, transparent 2px 4rem);
  transform: perspective(30rem) rotateX(62deg); transform-origin: bottom; -webkit-mask: linear-gradient(transparent, #000 60%); }
.lay-coverflow::after { content: ""; position: absolute; left: 50%; top: 12vh; width: 30rem; height: 30rem; margin-left: -15rem; border-radius: 50%; z-index: -1; pointer-events: none; opacity: .35;
  background: linear-gradient(#ffe66d, #ff2bd6); -webkit-mask: repeating-linear-gradient(180deg, #000 0 18px, transparent 18px 26px); }
.lay-coverflow .cf-stage .card { -webkit-box-reflect: below 6px linear-gradient(transparent 60%, rgba(255,43,214,.35)); }
.lay-coverflow .cf-stage .card.focused { box-shadow: 0 0 0 3px #00e5ff, 0 0 50px #ff2bd6; }
.lay-coverflow .tab.active { color: #00e5ff; text-shadow: 0 0 12px #00e5ff; }
.lay-coverflow .clock { color: #ffe66d; text-shadow: 0 0 10px #ff2bd6; }
`;

function writeExampleTheme() {
  const f = path.join(themesDir(), 'exemplo-neon.css');
  let cur = null;
  try { cur = fs.readFileSync(f, 'utf8'); } catch (_) { /* não existe */ }
  // Atualiza o exemplo antigo (que era só o Aurora com outras cores) se ninguém o editou
  if (cur === null || cur.replace(/\r\n/g, '\n') === OLD_EXAMPLE) fs.writeFileSync(f, EXAMPLE_THEME);
}

module.exports = {
  init, mediaDir, themesDir, getSettings, setSettings, listGames, getGame, updateGame, putGame, removeGame,
  addManualGame, mergeImported, safeId, newGame, sortName, listCustomThemes, flush, DEFAULT_SETTINGS
};
