'use strict';
/** Ajudantes da configuração rápida: detecta lojas, procura emuladores e pastas de ROMs, testa a chave da SteamGridDB. */
const fs = require('fs');
const path = require('path');
const emulators = require('./emulators');
const portable = require('./portable');

const env = (k, d) => process.env[k] || d;
const exists = (p) => { try { return !!p && fs.existsSync(p); } catch (_) { return false; } };

async function detectStores() {
  const pf = env('ProgramFiles', 'C:\\Program Files');
  const pf86 = env('ProgramFiles(x86)', 'C:\\Program Files (x86)');
  const pd = env('ProgramData', 'C:\\ProgramData');
  const ad = env('APPDATA', '');
  const lad = env('LOCALAPPDATA', '');
  let steamPath = null;
  try { steamPath = await require('./libraries/steam').findSteamPath({}); } catch (_) { /* ignora */ }
  const win = process.platform === 'win32';
  return {
    steam: { found: !!steamPath, where: steamPath || '' },
    epic: { found: exists(path.join(pd, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests')) },
    gog: { found: exists(path.join(pd, 'GOG.com')) || exists(path.join(pf86, 'GOG Galaxy')) },
    xbox: { found: win },
    ubisoft: { found: exists(path.join(pf86, 'Ubisoft', 'Ubisoft Game Launcher')) },
    ea: { found: exists(path.join(pf, 'Electronic Arts', 'EA Desktop')) },
    battlenet: { found: exists(path.join(pd, 'Battle.net')) || exists(path.join(pf86, 'Battle.net')) },
    amazon: { found: exists(path.join(lad, 'Amazon Games', 'App')) },
    itch: { found: exists(path.join(ad, 'itch')) },
    rockstar: { found: exists(path.join(pf, 'Rockstar Games', 'Launcher')) || exists(path.join(pf86, 'Rockstar Games', 'Launcher')) },
    hydra: { found: exists(path.join(ad, 'hydralauncher')) },
    recomplauncher: { found: exists(path.join(ad, 'com.recomplauncher.app')) || exists(path.join(lad, 'com.recomplauncher.app')) }
  };
}

/** Procura executáveis de emuladores conhecidos numa pasta (até 3 níveis). */
function scanEmulators(dirs) {
  const found = [];
  const seen = new Set();
  const walk = (d, depth) => {
    let ents;
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (depth < 3 && !/^(cores|system|saves?|states|roms?|shaders|assets|cache|logs?|screenshots|thumbnails|playlists)$/i.test(e.name)) walk(p, depth + 1); continue; }
      if (!/\.exe$/i.test(e.name)) continue;
      const preset = emulators.RAW_PRESETS.find((x) => x.exe && x.exe.test(e.name));
      if (!preset || seen.has(preset.id + '|' + p.toLowerCase())) continue;
      if (/(updater|uninst|crash|setup|install)/i.test(e.name)) continue;
      seen.add(preset.id + '|' + p.toLowerCase());
      found.push({ exe: p, preset: emulators.detectPreset(p) });
    }
  };
  for (const d of dirs.filter(exists)) walk(d, 0);
  // Um por emulador (o caminho mais curto costuma ser o principal)
  const best = {};
  for (const f of found) { const k = f.preset.id; if (!best[k] || f.exe.length < best[k].exe.length) best[k] = f; }
  return Object.values(best);
}

/** Subpastas de uma pasta de ROMs, cada uma com o sistema adivinhado pelo nome. */
function romFolders(dirs) {
  const out = [];
  for (const d of dirs.filter(exists)) {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()); } catch (_) { /* ignora */ }
    for (const e of ents) out.push({ path: path.join(d, e.name), name: e.name, platform: guessPlatform(e.name) });
  }
  return out;
}

function guessPlatform(name) {
  const n = String(name).toLowerCase().replace(/[_-]+/g, ' ').trim();
  const map = { snes: 'snes', 'super nintendo': 'snes', sfc: 'snes', nes: 'nes', famicom: 'nes', n64: 'n64', 'nintendo 64': 'n64', gamecube: 'gc', gc: 'gc', ngc: 'gc', wii: 'wii', 'wii u': 'wiiu', wiiu: 'wiiu', switch: 'switch', gba: 'gba', 'game boy advance': 'gba', gbc: 'gbc', 'game boy color': 'gbc', gb: 'gb', 'game boy': 'gb', nds: 'nds', ds: 'nds', '3ds': '3ds', psx: 'psx', ps1: 'psx', playstation: 'psx', 'playstation 1': 'psx', ps2: 'ps2', 'playstation 2': 'ps2', ps3: 'ps3', 'playstation 3': 'ps3', ps4: 'ps4', psp: 'psp', vita: 'vita', 'ps vita': 'vita', psvita: 'vita', genesis: 'genesis', megadrive: 'genesis', 'mega drive': 'genesis', md: 'genesis', 'master system': 'mastersystem', sms: 'mastersystem', 'game gear': 'gamegear', gg: 'gamegear', segacd: 'segacd', 'sega cd': 'segacd', '32x': '32x', saturn: 'saturn', dreamcast: 'dreamcast', dc: 'dreamcast', xbox: 'xbox', xbox360: 'x360', 'xbox 360': 'x360', x360: 'x360', arcade: 'arcade', mame: 'arcade', fbneo: 'arcade', neogeo: 'neogeo', 'neo geo': 'neogeo', pce: 'pce', 'pc engine': 'pce', tg16: 'pce', atari: 'atari2600', 'atari 2600': 'atari2600', dos: 'dos', msdos: 'dos' };
  if (map[n]) return map[n];
  const hit = Object.keys(map).sort((a, b) => b.length - a.length).find((k) => k.length > 2 && n.includes(k));
  return hit ? map[hit] : 'other';
}

async function testSgdb(key) {
  if (!key) return { ok: false, error: 'Cole a chave primeiro.' };
  try {
    const { sgdb } = require('./metadata/sources');
    const r = await sgdb.api(key.trim(), '/search/autocomplete/mario');
    return r ? { ok: true } : { ok: false, error: 'A SteamGridDB recusou a chave. Confira se copiou ela inteira.' };
  } catch (e) {
    return { ok: false, error: /401|403/.test(String(e && e.message)) ? 'Chave inválida.' : 'Não foi possível falar com a SteamGridDB. Verifique a internet.' };
  }
}

function defaultDirs() {
  const pi = portable.info();
  return { emulators: portable.dir('Emuladores'), roms: portable.dir('ROMs'), portable: !!pi.portable };
}

module.exports = { detectStores, scanEmulators, romFolders, guessPlatform, testSgdb, defaultDirs };
