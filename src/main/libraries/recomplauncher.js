'use strict';
/**
 * Integração com o RecompLauncher (github.com/elripalda/RecompLauncher).
 *  - Biblioteca: %APPDATA%\com.recomplauncher.app\library.json (ou "data\" ao lado do .exe no modo portátil)
 *  - Abrir: RecompLauncher.exe --play <id> (o launcher abre só o jogo, com saves na nuvem etc.) ou o .exe direto
 *  - Artes: catálogo em cache do próprio launcher
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const w = require('../util/win');
const stores = require('./stores');

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch (_) { return null; } }

async function findExe(cfg) {
  if (cfg.exePath && w.exists(cfg.exePath)) return cfg.exePath;
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const cands = [
    path.join(local, 'RecompLauncher', 'RecompLauncher.exe'),
    path.join(local, 'Programs', 'RecompLauncher', 'RecompLauncher.exe'),
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'RecompLauncher', 'RecompLauncher.exe')
  ];
  const hit = cands.find((p) => w.exists(p));
  if (hit) return hit;
  if (w.IS_WIN) {
    const un = await stores.uninstallEntries();
    const e = un.find((u) => /^recomp ?launcher/i.test(u.name || ''));
    if (e) {
      const loc = (e.loc || '').replace(/"/g, '');
      const p = loc ? path.join(loc, 'RecompLauncher.exe') : String(e.icon || '').replace(/"/g, '').replace(/,\d+$/, '');
      if (p && w.exists(p)) return p;
    }
  }
  return null;
}

function dataDir(exe) {
  if (exe) {
    const d = path.dirname(exe);
    if (w.exists(path.join(d, 'portable')) || w.exists(path.join(d, 'portable.txt'))) return path.join(d, 'data');
  }
  return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'com.recomplauncher.app');
}

async function importRecompLauncher(cfg) {
  const exe = await findExe(cfg || {});
  const dir = (cfg && cfg.dataDir) || dataDir(exe);
  const lib = readJson(path.join(dir, 'library.json'));
  if (!lib) return { items: [], found: !!exe };
  const cat = readJson(path.join(dir, 'cache', 'pc-catalog.json'));
  const byId = new Map(((cat && cat.apps) || []).map((a) => [String(a.id), a]));
  const items = [];
  for (const [id, g] of Object.entries(lib.installed || {})) {
    if (!g || !g.path) continue;
    const base = g.path;
    const exePath = g.exe ? (path.isAbsolute(g.exe) ? g.exe : path.join(base, g.exe)) : w.findMainExe(base, g.name, 4);
    const a = byId.get(id) || {};
    const viaLauncher = cfg && cfg.launchMode === 'launcher' && exe;
    const secs = (t) => (t > 1e12 ? t : t * 1000);
    items.push({
      sourceId: id,
      name: g.name || a.name || id,
      installed: w.exists(base),
      installDir: base,
      platform: 'PC',
      launch: viaLauncher
        ? { type: 'exe', target: exe, args: `--play ${id}`, workingDir: path.dirname(exe), trackDir: base }
        : { type: 'exe', target: exePath || '', workingDir: exePath ? path.dirname(exePath) : base },
      playtime: g.played_secs || 0,
      lastPlayed: g.last_played ? secs(g.last_played) : 0,
      meta: { description: a.description || a.blurb || '', developer: a.author || a.dev || '', genres: a.genre ? [a.genre.charAt(0).toUpperCase() + a.genre.slice(1)] : [] },
      extra: { art: { cover: a.cover, hero: a.hero, logo: a.logo, icon: a.icon }, recompId: id, version: g.version || g.tag }
    });
  }
  return { items, found: true };
}

module.exports = { importRecompLauncher, findExe, dataDir };
