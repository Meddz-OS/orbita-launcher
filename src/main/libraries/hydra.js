'use strict';
/**
 * Integração com o Hydra Launcher (github.com/hydralauncher/hydra).
 * A biblioteca fica num LevelDB em %APPDATA%\hydralauncher\hydra-db. Como o Hydra trava o banco
 * enquanto está aberto, lemos uma cópia temporária.
 *  - Jogos da biblioteca (com executável, tempo de jogo e artes)
 *  - Recomps instalados pelo Hydra (<downloads>\recompilations\*\.hydra-recompilation.json)
 *  - Abrir: hydralauncher://run?shop=…&objectId=… (o Hydra conta tempo e conquistas) ou o .exe direto
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const w = require('../util/win');

function hydraDir(cfg) {
  if (cfg && cfg.dataDir) return cfg.dataDir;
  return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'hydralauncher');
}

function copyDb(src) {
  const tmp = path.join(os.tmpdir(), 'orbita-hydra-' + process.pid + '-' + Date.now());
  fs.mkdirSync(tmp, { recursive: true });
  for (const f of fs.readdirSync(src)) {
    if (f === 'LOCK') continue;
    try { fs.copyFileSync(path.join(src, f), path.join(tmp, f)); } catch (_) { /* arquivo em uso: segue */ }
  }
  return tmp;
}

async function readDb(dbDir) {
  let ClassicLevel;
  try { ({ ClassicLevel } = require('classic-level')); } catch (e) { throw new Error('Leitor de LevelDB indisponível: ' + e.message); }
  const tmp = copyDb(dbDir);
  const db = new ClassicLevel(tmp, { valueEncoding: 'json', createIfMissing: false });
  const games = [];
  let prefs = null;
  try {
    await db.open();
    const sub = db.sublevel('games', { valueEncoding: 'json' });
    for await (const [key, value] of sub.iterator()) games.push({ key, value });
    try { prefs = await db.get('userPreferences', { valueEncoding: 'json' }); } catch (_) { prefs = null; }
  } finally {
    try { await db.close(); } catch (_) { /* */ }
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) { /* */ }
  }
  return { games, prefs };
}

function img(u) {
  if (!u) return undefined;
  if (u.startsWith('local:')) return u.slice(6);
  return u;
}

async function importHydra(cfg = {}) {
  const dir = hydraDir(cfg);
  const dbDir = ['hydra-db', 'hydra-db-staging'].map((d) => path.join(dir, d)).find((d) => w.exists(d));
  if (!dbDir) return { items: [], found: false };
  const { games, prefs } = await readDb(dbDir);
  const items = [];
  const seenExe = new Set();
  for (const { key, value: g } of games) {
    if (!g || g.isDeleted || !g.title) continue;
    const exe = g.executablePath && w.exists(g.executablePath) ? g.executablePath : null;
    if (!exe && !cfg.importUninstalled) continue;
    if (exe) seenExe.add(exe.toLowerCase());
    const shop = g.shop || String(key).split(':')[0];
    const objectId = g.objectId || String(key).split(':').slice(1).join(':');
    const runUrl = `hydralauncher://run?shop=${encodeURIComponent(shop)}&objectId=${encodeURIComponent(objectId)}`;
    const viaHydra = cfg.launchMode !== 'direct' || !exe;
    items.push({
      sourceId: `${shop}:${objectId}`,
      name: g.title,
      installed: !!exe,
      installDir: exe ? path.dirname(exe) : '',
      platform: g.platform && !/windows|pc/i.test(g.platform) ? g.platform : 'PC',
      launch: viaHydra
        ? { type: 'url', url: runUrl, trackDir: exe ? path.dirname(exe) : '' }
        : { type: 'exe', target: exe, args: g.launchOptions || '', workingDir: path.dirname(exe) },
      playtime: Math.round((g.playTimeInMilliseconds || 0) / 1000),
      lastPlayed: g.lastTimePlayed ? new Date(g.lastTimePlayed).getTime() || 0 : 0,
      meta: shop === 'steam' ? { steamAppId: objectId } : {},
      extra: {
        hydra: { shop, objectId },
        art: {
          cover: img(g.customCoverImageUrl) || img(g.coverImageUrl) || img(g.libraryImageUrl),
          hero: img(g.customHeroImageUrl) || img(g.libraryHeroImageUrl),
          logo: img(g.customLogoImageUrl) || img(g.logoImageUrl),
          icon: img(g.customIconUrl) || img(g.iconUrl)
        }
      }
    });
    if (g.favorite) items[items.length - 1].favoriteHint = true;
  }

  // Recomps instalados pelo Hydra
  const downloads = (prefs && prefs.downloadsPath) || path.join(os.homedir(), 'Downloads');
  const recDir = path.join(downloads, 'recompilations');
  let dirs = [];
  try { dirs = fs.readdirSync(recDir, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch (_) { /* */ }
  for (const d of dirs) {
    const m = (() => { try { return JSON.parse(fs.readFileSync(path.join(recDir, d.name, '.hydra-recompilation.json'), 'utf8')); } catch (_) { return null; } })();
    if (!m || !m.executablePath || !w.exists(m.executablePath) || seenExe.has(m.executablePath.toLowerCase())) continue;
    items.push({
      sourceId: `recomp:${m.slug || d.name}`,
      name: m.name || d.name,
      installed: true,
      installDir: path.join(recDir, d.name),
      platform: 'PC',
      launch: cfg.launchMode !== 'direct' && m.objectId
        ? { type: 'url', url: `hydralauncher://run?shop=launchbox&objectId=${encodeURIComponent(m.objectId)}`, trackDir: path.join(recDir, d.name) }
        : { type: 'exe', target: m.executablePath, workingDir: path.dirname(m.executablePath) },
      extra: { art: { icon: m.iconUrl || undefined }, recompId: m.slug }
    });
  }
  return { items, found: true };
}

module.exports = { importHydra, hydraDir };
