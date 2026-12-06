// Galeria de prints: junta as capturas de um jogo de vários lugares
// (menu do jogo do Orbita, Steam, emuladores, Xbox Game Bar e pastas escolhidas).
const fs = require('fs');
const os = require('os');
const path = require('path');

let store = null; let dataRoot = ''; let docs = ''; let videos = '';
function init(c) { store = c.store; dataRoot = c.dataRoot; docs = c.docs || path.join(os.homedir(), 'Documents'); videos = c.videos || path.join(os.homedir(), 'Videos'); }

const IMG = /\.(png|jpe?g|webp|bmp|gif)$/i;
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[™®©]/g, '').replace(/[^a-z0-9]/g, '');

/** Imagens de uma pasta (com subpastas até depth), filtradas por nome. */
function images(dir, { match, depth = 2, source } = {}) {
  const out = [];
  const go = (d, lvl) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (lvl < depth && !/^thumbnails$/i.test(e.name)) go(p, lvl + 1); continue; }
      if (!IMG.test(e.name) || (match && !match(e.name, p))) continue;
      try { const st = fs.statSync(p); out.push({ file: p, date: st.mtimeMs, size: st.size, source }); } catch { /* ignora */ }
    }
  };
  if (dir && isDir(dir)) go(dir, 0);
  return out;
}

/** Nome do arquivo começa com o nome do jogo (Game Bar, DuckStation, PCSX2…). */
const byName = (name) => { const k = norm(name); return k.length >= 4 ? (f) => norm(f).startsWith(k) : null; };
/** Nome do arquivo começa com o nome da ROM (RetroArch, mGBA, melonDS…). */
const byRom = (rom) => { const b = path.basename(String(rom || '')).replace(/\.[^.]+$/, '').toLowerCase(); return b ? (f) => f.toLowerCase().startsWith(b) : null; };

async function steamShots(g) {
  if (g.source !== 'steam') return [];
  const appid = String(g.sourceId).replace(/\D/g, '');
  let steamPath = null;
  try { steamPath = await require('./libraries/steam').findSteamPath(store.getSettings().integrations.steam || {}); } catch { return []; }
  if (!steamPath) return [];
  const out = [];
  let accts = [];
  try { accts = fs.readdirSync(path.join(steamPath, 'userdata')); } catch { return []; }
  for (const a of accts) out.push(...images(path.join(steamPath, 'userdata', a, '760', 'remote', appid, 'screenshots'), { depth: 0, source: 'Steam' }));
  return out;
}

function emulatorShots(g) {
  const L = g.launch || {};
  if (L.type !== 'emulator') return [];
  const emu = (store.getSettings().emulators || []).find((e) => e.id === ((g.emuOverride || {}).emulatorId || L.emulatorId));
  if (!emu || !emu.exe) return [];
  const emuDir = path.dirname(emu.exe);
  const rom = L.romPath;
  const romDir = rom ? path.dirname(rom) : '';
  const name = emu.name || 'Emulador';
  const first = (...d) => d.find(isDir) || null;
  switch (emu.presetId) {
    case 'retroarch': {
      let dir = path.join(emuDir, 'screenshots');
      try {
        const m = fs.readFileSync(path.join(emuDir, 'retroarch.cfg'), 'utf8').match(/^\s*screenshot_directory\s*=\s*"([^"]*)"/m);
        if (m && m[1] && m[1] !== 'default') dir = m[1].startsWith(':') ? path.join(emuDir, m[1].slice(1)) : m[1];
        else if (m && m[1] === 'default') dir = romDir;
      } catch { /* usa o padrão */ }
      return images(dir, { match: byRom(rom), depth: dir === romDir ? 0 : 2, source: name });
    }
    case 'mgba': case 'melonds': return images(romDir, { match: byRom(rom), depth: 0, source: name });
    case 'duckstation': {
      const base = fs.existsSync(path.join(emuDir, 'portable.txt')) ? emuDir : first(path.join(docs, 'DuckStation'));
      return base ? images(path.join(base, 'screenshots'), { match: byName(g.name), source: name }) : [];
    }
    case 'pcsx2': {
      const base = fs.existsSync(path.join(emuDir, 'portable.ini')) || fs.existsSync(path.join(emuDir, 'portable.txt')) ? emuDir : first(path.join(docs, 'PCSX2'));
      return base ? images(path.join(base, 'snaps'), { match: byName(g.name), source: name }) : [];
    }
    case 'snes9x': return images(path.join(emuDir, 'Screenshots'), { match: byRom(rom), depth: 0, source: name });
    case 'mesen': return images(first(path.join(emuDir, 'Screenshots'), path.join(docs, 'Mesen2', 'Screenshots')), { match: byRom(rom), depth: 0, source: name });
    case 'mame': return images(path.join(emuDir, 'snap', path.basename(String(rom || '')).replace(/\.[^.]+$/, '')), { depth: 0, source: name });
    default: return [];
  }
}

/** Todas as imagens do jogo, mais novas primeiro (sem repetidas). */
async function list(id) {
  const g = store.getGame(id);
  if (!g) return [];
  const safe = String(g.name).replace(/[<>:"/\\|?*]+/g, '').trim().slice(0, 60) || g.id;
  const all = [
    ...images(path.join(dataRoot, 'capturas', safe), { depth: 0, source: 'Orbita' }),
    ...(await steamShots(g)),
    ...emulatorShots(g),
    ...images(path.join(videos, 'Captures'), { match: byName(g.name), depth: 0, source: 'Xbox Game Bar' }),
    ...(g.shotDirs || []).flatMap((d) => images(d, { depth: 1, source: 'Pasta escolhida' }))
  ];
  const seen = new Set();
  return all.filter((x) => { const k = x.file.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => b.date - a.date).slice(0, 500);
}

/** Pasta onde abrir o "Abrir pasta": a das capturas do Orbita (criada se preciso). */
function folder(id) {
  const g = store.getGame(id);
  if (!g) return dataRoot;
  const safe = String(g.name).replace(/[<>:"/\\|?*]+/g, '').trim().slice(0, 60) || g.id;
  const d = path.join(dataRoot, 'capturas', safe);
  fs.mkdirSync(d, { recursive: true });
  return d;
}

module.exports = { init, list, folder };
