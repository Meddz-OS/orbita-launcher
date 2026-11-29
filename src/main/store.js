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
    deadzone: 0.5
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
    recomp: { enabled: true, launcherDir: '', launchMode: 'direct' },
    recompLauncher: { enabled: true, launchMode: 'launcher', exePath: '', dataDir: '' },
    hydra: { enabled: true, launchMode: 'hydra', importUninstalled: false, dataDir: '' },
    folders: [] // [{ path, depth }]
  },
  recompStore: { installDir: '', githubToken: '', autoUpdateCheck: true },
  emulators: [],   // [{ id, name, exe, args, presetId, platforms: [] }]
  romFolders: [],  // [{ id, path, emulatorId, platform, extensions, recursive }]
  metadata: {
    autoDownload: true,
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

function writeExampleTheme() {
  const f = path.join(themesDir(), 'exemplo-neon.css');
  if (fs.existsSync(f)) return;
  fs.writeFileSync(f, `/* name: Neon Synthwave; base: aurora */
/* Temas personalizados: copie este arquivo, troque o nome acima e o layout base
   (series, aurora, spotlight, grid, cinema) e sobrescreva as variáveis CSS. */
:root {
  --accent: #ff2bd6;
  --accent-2: #00e5ff;
  --bg: #0b0216;
  --panel: rgba(30, 5, 50, .72);
  --text: #fdf4ff;
  --muted: #c4a7e7;
  --radius: 4px;
  --font: "Segoe UI", system-ui, sans-serif;
}
.card.focused { box-shadow: 0 0 0 3px var(--accent), 0 0 40px var(--accent); }
.bg-layer::after { background: linear-gradient(180deg, rgba(11,2,22,.2), rgba(11,2,22,.95)); }
`);
}

module.exports = {
  init, mediaDir, themesDir, getSettings, setSettings, listGames, getGame, updateGame, putGame, removeGame,
  addManualGame, mergeImported, safeId, newGame, sortName, listCustomThemes, flush, DEFAULT_SETTINGS
};
