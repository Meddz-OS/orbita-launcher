'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/** Plataformas: id, nome, nome no libretro-thumbnails, extensões padrão */
const PLATFORMS = [
  { id: 'nes', name: 'NES', libretro: 'Nintendo - Nintendo Entertainment System', exts: ['nes', 'fds', 'unf', 'zip', '7z'] },
  { id: 'snes', name: 'SNES', libretro: 'Nintendo - Super Nintendo Entertainment System', exts: ['sfc', 'smc', 'zip', '7z'] },
  { id: 'n64', name: 'Nintendo 64', libretro: 'Nintendo - Nintendo 64', exts: ['z64', 'n64', 'v64', 'zip', '7z'] },
  { id: 'gc', name: 'GameCube', libretro: 'Nintendo - GameCube', exts: ['rvz', 'iso', 'gcm', 'gcz', 'ciso', 'wbfs'] },
  { id: 'wii', name: 'Wii', libretro: 'Nintendo - Wii', exts: ['rvz', 'wbfs', 'iso', 'wad', 'ciso'] },
  { id: 'wiiu', name: 'Wii U', libretro: 'Nintendo - Wii U', exts: ['wua', 'wux', 'wud', 'rpx'] },
  { id: 'switch', name: 'Nintendo Switch', libretro: 'Nintendo - Switch', exts: ['nsp', 'xci', 'nca', 'nro'] },
  { id: 'gb', name: 'Game Boy', libretro: 'Nintendo - Game Boy', exts: ['gb', 'zip', '7z'] },
  { id: 'gbc', name: 'Game Boy Color', libretro: 'Nintendo - Game Boy Color', exts: ['gbc', 'zip', '7z'] },
  { id: 'gba', name: 'Game Boy Advance', libretro: 'Nintendo - Game Boy Advance', exts: ['gba', 'zip', '7z'] },
  { id: 'nds', name: 'Nintendo DS', libretro: 'Nintendo - Nintendo DS', exts: ['nds', 'zip', '7z'] },
  { id: '3ds', name: 'Nintendo 3DS', libretro: 'Nintendo - Nintendo 3DS', exts: ['3ds', 'cci', 'cxi', 'cia', '3dsx', 'app'] },
  { id: 'psx', name: 'PlayStation', libretro: 'Sony - PlayStation', exts: ['m3u', 'chd', 'cue', 'pbp', 'iso', 'ecm'] },
  { id: 'ps2', name: 'PlayStation 2', libretro: 'Sony - PlayStation 2', exts: ['chd', 'iso', 'cso', 'zso', 'gz', 'cue', 'elf'] },
  { id: 'ps3', name: 'PlayStation 3', libretro: 'Sony - PlayStation 3', exts: ['iso', 'pkg', 'bin'] },
  { id: 'ps4', name: 'PlayStation 4', libretro: 'Sony - PlayStation 4', exts: ['bin', 'pkg'] },
  { id: 'psp', name: 'PSP', libretro: 'Sony - PlayStation Portable', exts: ['iso', 'cso', 'chd', 'pbp'] },
  { id: 'vita', name: 'PS Vita', libretro: 'Sony - PlayStation Vita', exts: ['vpk', 'zip'] },
  { id: 'genesis', name: 'Mega Drive / Genesis', libretro: 'Sega - Mega Drive - Genesis', exts: ['md', 'gen', 'smd', 'bin', 'zip', '7z'] },
  { id: 'mastersystem', name: 'Master System', libretro: 'Sega - Master System - Mark III', exts: ['sms', 'zip', '7z'] },
  { id: 'gamegear', name: 'Game Gear', libretro: 'Sega - Game Gear', exts: ['gg', 'zip', '7z'] },
  { id: 'segacd', name: 'Sega CD', libretro: 'Sega - Mega-CD - Sega CD', exts: ['chd', 'cue', 'iso', 'm3u'] },
  { id: '32x', name: 'Sega 32X', libretro: 'Sega - 32X', exts: ['32x', 'zip', '7z'] },
  { id: 'saturn', name: 'Sega Saturn', libretro: 'Sega - Saturn', exts: ['chd', 'cue', 'm3u', 'iso', 'ccd'] },
  { id: 'dreamcast', name: 'Dreamcast', libretro: 'Sega - Dreamcast', exts: ['chd', 'gdi', 'cdi', 'cue', 'm3u'] },
  { id: 'xbox', name: 'Xbox', libretro: 'Microsoft - Xbox', exts: ['iso', 'xiso'] },
  { id: 'x360', name: 'Xbox 360', libretro: 'Microsoft - Xbox 360', exts: ['iso', 'xex', 'zar', 'god'] },
  { id: 'arcade', name: 'Arcade', libretro: 'FBNeo - Arcade Games', exts: ['zip', '7z'] },
  { id: 'neogeo', name: 'Neo Geo', libretro: 'SNK - Neo Geo', exts: ['zip', '7z'] },
  { id: 'pce', name: 'PC Engine / TurboGrafx-16', libretro: 'NEC - PC Engine - TurboGrafx 16', exts: ['pce', 'chd', 'cue', 'zip'] },
  { id: 'atari2600', name: 'Atari 2600', libretro: 'Atari - 2600', exts: ['a26', 'bin', 'zip'] },
  { id: 'dos', name: 'MS-DOS', libretro: 'DOS', exts: ['exe', 'bat', 'conf', 'zip'] },
  { id: 'other', name: 'Outro', libretro: '', exts: [] }
];

const RA_CORES = {
  nes: 'mesen', snes: 'snes9x', n64: 'mupen64plus_next', gb: 'gambatte', gbc: 'gambatte', gba: 'mgba', nds: 'melonds',
  genesis: 'genesis_plus_gx', mastersystem: 'genesis_plus_gx', gamegear: 'genesis_plus_gx', segacd: 'genesis_plus_gx',
  '32x': 'picodrive', saturn: 'mednafen_saturn', psx: 'swanstation', pce: 'mednafen_pce_fast', arcade: 'fbneo',
  neogeo: 'fbneo', atari2600: 'stella', dreamcast: 'flycast', psp: 'ppsspp', dos: 'dosbox_pure', gc: 'dolphin', wii: 'dolphin', '3ds': 'citra'
};

/** Presets de emuladores. {rom} {romName} {romDir} {emuDir} {core} são substituídos ao abrir. */
const PRESETS = [
  { id: 'retroarch', name: 'RetroArch', exe: /^retroarch\.exe$/i, args: '-f -L "{emuDir}\\cores\\{core}_libretro.dll" "{rom}"', platforms: Object.keys(RA_CORES), cores: RA_CORES },
  { id: 'duckstation', name: 'DuckStation', exe: /^duckstation.*\.exe$/i, args: '-batch -fullscreen -- "{rom}"', platforms: ['psx'] },
  { id: 'pcsx2', name: 'PCSX2', exe: /^pcsx2.*\.exe$/i, args: '-batch -nogui -fullscreen -- "{rom}"', platforms: ['ps2'] },
  { id: 'rpcs3', name: 'RPCS3', exe: /^rpcs3\.exe$/i, args: '--no-gui "{rom}"', platforms: ['ps3'] },
  { id: 'shadps4', name: 'shadPS4', exe: /^shadps4.*\.exe$/i, args: '-g "{rom}"', platforms: ['ps4'] },
  { id: 'ppsspp', name: 'PPSSPP', exe: /^ppsspp.*\.exe$/i, args: '--fullscreen "{rom}"', platforms: ['psp'] },
  { id: 'vita3k', name: 'Vita3K', exe: /^vita3k\.exe$/i, args: '"{rom}"', platforms: ['vita'] },
  { id: 'dolphin', name: 'Dolphin', exe: /^dolphin.*\.exe$/i, args: '-b -e "{rom}"', platforms: ['gc', 'wii'] },
  { id: 'cemu', name: 'Cemu', exe: /^cemu\.exe$/i, args: '-f -g "{rom}"', platforms: ['wiiu'] },
  { id: 'ryujinx', name: 'Ryujinx / Ryubing', exe: /^ryujinx.*\.exe$/i, args: '--fullscreen "{rom}"', platforms: ['switch'] },
  { id: 'yuzufork', name: 'Eden / Citron / Sudachi (forks do yuzu)', exe: /^(eden|citron|sudachi|suyu|yuzu|torzu)\.exe$/i, args: '-f -g "{rom}"', platforms: ['switch'] },
  { id: 'azahar', name: 'Azahar / Lime3DS / Citra', exe: /^(azahar|lime3ds|citra-qt|citra)\.exe$/i, args: '-f "{rom}"', platforms: ['3ds'] },
  { id: 'melonds', name: 'melonDS', exe: /^melonds\.exe$/i, args: '-f "{rom}"', platforms: ['nds'] },
  { id: 'mgba', name: 'mGBA', exe: /^mgba\.exe$/i, args: '-f "{rom}"', platforms: ['gba', 'gb', 'gbc'] },
  { id: 'snes9x', name: 'Snes9x', exe: /^snes9x.*\.exe$/i, args: '-fullscreen "{rom}"', platforms: ['snes'] },
  { id: 'mesen', name: 'Mesen', exe: /^mesen\.exe$/i, args: '--fullscreen "{rom}"', platforms: ['nes', 'snes', 'gb', 'gbc', 'gba', 'pce', 'mastersystem', 'gamegear'] },
  { id: 'project64', name: 'Project64', exe: /^project64\.exe$/i, args: '"{rom}"', platforms: ['n64'] },
  { id: 'simple64', name: 'simple64 / RMG', exe: /^(simple64-gui|rmg)\.exe$/i, args: '--fullscreen "{rom}"', platforms: ['n64'] },
  { id: 'flycast', name: 'Flycast', exe: /^flycast\.exe$/i, args: '"{rom}"', platforms: ['dreamcast', 'arcade'] },
  { id: 'redream', name: 'Redream', exe: /^redream\.exe$/i, args: '"{rom}"', platforms: ['dreamcast'] },
  { id: 'xemu', name: 'xemu', exe: /^xemu\.exe$/i, args: '-full-screen -dvd_path "{rom}"', platforms: ['xbox'] },
  { id: 'xenia', name: 'Xenia / Xenia Canary', exe: /^xenia.*\.exe$/i, args: '--fullscreen "{rom}"', platforms: ['x360'] },
  { id: 'mame', name: 'MAME', exe: /^mame.*\.exe$/i, args: '"{romName}" -rompath "{romDir}"', platforms: ['arcade', 'neogeo'] },
  { id: 'dosbox', name: 'DOSBox-X / Staging', exe: /^dosbox.*\.exe$/i, args: '-fullscreen "{rom}"', platforms: ['dos'] },
  { id: 'custom', name: 'Personalizado', exe: null, args: '"{rom}"', platforms: [] }
];

function serializablePresets() {
  return PRESETS.map((p) => ({ id: p.id, name: p.name, args: p.args, platforms: p.platforms, cores: p.cores || null }));
}

function detectPreset(exePath) {
  const base = path.basename(String(exePath || ''));
  const p = PRESETS.find((x) => x.exe && x.exe.test(base));
  return p ? { id: p.id, name: p.name, args: p.args, platforms: p.platforms, cores: p.cores || null } : { id: 'custom', name: base.replace(/\.exe$/i, ''), args: '"{rom}"', platforms: [] };
}

function platformById(id) { return PLATFORMS.find((p) => p.id === id) || PLATFORMS[PLATFORMS.length - 1]; }

function cleanRomName(file) {
  let n = path.basename(file).replace(/\.[^.]+$/, '');
  n = n.replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/[_]+/g, ' ').replace(/\s*-\s*disc\s*\d+$/i, '').replace(/\s+/g, ' ').trim();
  // "Legend of Zelda, The" -> "The Legend of Zelda"
  const m = n.match(/^(.*), (The|A|An)(\s*-.*)?$/i);
  if (m) n = `${m[2]} ${m[1]}${m[3] || ''}`;
  return n;
}

/** Sistemas cujos emuladores aceitam lista .m3u para jogos de vários discos (PS2 não aceita). */
const M3U_PLATS = ['psx', 'segacd', 'saturn', 'dreamcast', 'gc', 'wii', 'pce'];
const discNumber = (f) => { const m = path.basename(f).match(/(?:^|[\s_(\[-])(?:disc|disk|cd)[\s_-]*(\d{1,2})(?=\D|$)/i); return m ? parseInt(m[1], 10) : null; };

function readJsonSafe(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (_) { return null; } }
function writeIfChanged(f, text) {
  try { if (fs.readFileSync(f, 'utf8') === text) return; } catch (_) { /* novo */ }
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text, 'utf8');
}

/**
 * opts.m3uDir: pasta onde o Orbita guarda as listas de discos que ele mesmo cria.
 * opts.beside: cria a lista ao lado dos discos (vale também abrindo o emulador direto).
 */
function scanRomFolder(folder, emulator, opts = {}) {
  const plat = platformById(folder.platform);
  const exts = (folder.extensions && String(folder.extensions).trim()
    ? String(folder.extensions).split(/[,; ]+/) : plat.exts).map((e) => e.replace(/^\./, '').toLowerCase()).filter(Boolean);
  const files = [];
  const walk = (d, depth) => {
    let ents;
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (folder.recursive !== false && depth < 4) walk(p, depth + 1); continue; }
      const ext = path.extname(e.name).slice(1).toLowerCase();
      if (exts.includes(ext)) files.push(p);
      // PS3: pastas de jogo com EBOOT.BIN
      if (plat.id === 'ps3' && /^eboot\.bin$/i.test(e.name) && /usrdir$/i.test(d)) files.push(p);
    }
  };
  walk(folder.path, 0);

  // Prioridade por extensão para evitar duplicatas (ex.: .m3u > .cue > .bin)
  const prio = (f) => { const i = exts.indexOf(path.extname(f).slice(1).toLowerCase()); return i < 0 ? 99 : i; };
  const byKey = new Map();
  const m3uRefs = new Set();
  for (const f of files.filter((x) => /\.m3u$/i.test(x))) {
    try {
      fs.readFileSync(f, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
        .forEach((l) => m3uRefs.add(path.resolve(path.dirname(f), l).toLowerCase()));
    } catch (_) { /* */ }
  }
  // Jogos de vários discos sem .m3u: o Orbita cria a lista para o emulador poder trocar de disco
  const multiDisc = [];
  const besideIndexFile = opts.m3uDir ? path.join(opts.m3uDir, 'ao-lado-dos-discos.json') : null;
  const besideIndex = (besideIndexFile && readJsonSafe(besideIndexFile)) || {};
  if (M3U_PLATS.includes(plat.id) && opts.m3uDir) {
    const groups = new Map();
    for (const f of files) {
      if (/\.m3u$/i.test(f) || m3uRefs.has(f.toLowerCase())) continue;
      const n = discNumber(f);
      if (!n) continue;
      if (/\.bin$/i.test(f) && files.some((o) => /\.cue$/i.test(o) && path.dirname(o) === path.dirname(f))) continue;
      const key = `${path.dirname(f).toLowerCase()}|${cleanRomName(f).toLowerCase()}`;
      if (!groups.has(key)) groups.set(key, new Map());
      const g = groups.get(key);
      if (!g.has(n) || prio(f) < prio(g.get(n))) g.set(n, f);
    }
    for (const g of groups.values()) {
      if (g.size < 2 || !g.has(1)) continue;
      const discs = [...g.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
      const name = cleanRomName(discs[0]);
      let m3u;
      try {
        if (opts.beside) {
          m3u = path.join(path.dirname(discs[0]), `${name.replace(/[<>:"/\\|?*]+/g, '')}.m3u`);
          if (!fs.existsSync(m3u) || besideIndex[m3u.toLowerCase()]) {
            writeIfChanged(m3u, discs.map((d) => path.basename(d)).join('\r\n') + '\r\n');
            besideIndex[m3u.toLowerCase()] = discs[0];
          }
        } else {
          const id = crypto.createHash('md5').update(discs[0].toLowerCase()).digest('hex').slice(0, 10);
          m3u = path.join(opts.m3uDir, `${name.replace(/[<>:"/\\|?*]+/g, '').slice(0, 60)} [${id}].m3u`);
          writeIfChanged(m3u, discs.join('\r\n') + '\r\n');
        }
      } catch (_) { continue; } // sem permissão: abre pelo disco 1, como antes
      discs.forEach((d) => m3uRefs.add(d.toLowerCase()));
      files.forEach((o) => { if (discNumber(o) && cleanRomName(o) === name && path.dirname(o) === path.dirname(discs[0])) m3uRefs.add(o.toLowerCase()); });
      if (opts.beside) m3uRefs.add(m3u.toLowerCase());
      multiDisc.push({ rom: m3u, first: discs[0], discs });
    }
    if (opts.beside && besideIndexFile) { try { writeIfChanged(besideIndexFile, JSON.stringify(besideIndex, null, 1)); } catch (_) { /* ignora */ } }
  }

  for (const f of files) {
    if (m3uRefs.has(f.toLowerCase())) continue;
    if (/\.bin$/i.test(f) && plat.id !== 'ps3' && plat.id !== 'ps4' && files.some((o) => /\.cue$/i.test(o) && path.dirname(o) === path.dirname(f))) continue;
    let name = cleanRomName(f);
    if (plat.id === 'ps3' && /eboot\.bin$/i.test(f)) name = cleanRomName(path.dirname(path.dirname(path.dirname(f))));
    if (/disc\s*[2-9]/i.test(path.basename(f)) && files.some((o) => o !== f && cleanRomName(o) === name)) continue;
    const key = `${path.dirname(f).toLowerCase()}|${name.toLowerCase()}`;
    const cur = byKey.get(key);
    if (!cur || prio(f) < prio(cur)) byKey.set(key, f);
  }

  const discEntries = multiDisc.map((md) => ({
    // Mesmo id de quando o jogo abria pelo disco 1: mantém tempo de jogo, artes e favoritos
    sourceId: crypto.createHash('md5').update(md.first.toLowerCase()).digest('hex').slice(0, 16),
    name: cleanRomName(md.first),
    installed: true,
    installDir: path.dirname(md.first),
    platform: plat.name,
    launch: { type: 'emulator', emulatorId: emulator ? emulator.id : folder.emulatorId, romPath: md.rom, args: folder.args || '' },
    extra: { platformId: plat.id, romFile: path.basename(md.first), discs: md.discs.length }
  }));

  return discEntries.concat([...byKey.values()].map((rom) => ({
    // Lista criada pelo Orbita ao lado dos discos mantém o id do disco 1
    sourceId: crypto.createHash('md5').update((besideIndex[rom.toLowerCase()] || rom).toLowerCase()).digest('hex').slice(0, 16),
    name: plat.id === 'ps3' && /eboot\.bin$/i.test(rom) ? cleanRomName(path.dirname(path.dirname(path.dirname(rom)))) : cleanRomName(rom),
    installed: true,
    installDir: path.dirname(rom),
    platform: plat.name,
    launch: { type: 'emulator', emulatorId: emulator ? emulator.id : folder.emulatorId, romPath: rom, args: folder.args || '' },
    extra: { platformId: plat.id, romFile: path.basename(rom) }
  })));
}

/** Monta exe + args para um jogo emulado */
function buildCommand(emulator, game, opts = {}) {
  const rom = game.launch.romPath;
  const emuDir = path.dirname(emulator.exe);
  const platId = (game.extra && game.extra.platformId) || '';
  const preset = PRESETS.find((p) => p.id === emulator.presetId);
  const ov = game.emuOverride || {};
  const core = ov.core || (emulator.cores && emulator.cores[platId]) || (preset && preset.cores && preset.cores[platId]) || '';
  const tpl = (ov.args && ov.args.trim()) || (game.launch.args && game.launch.args.trim()) || emulator.args || '"{rom}"';
  const args = tpl
    .replace(/\{rom\}/g, rom)
    .replace(/\{romName\}/g, path.basename(rom).replace(/\.[^.]+$/, ''))
    .replace(/\{romDir\}/g, path.dirname(rom))
    .replace(/\{emuDir\}/g, emuDir)
    .replace(/\{core\}/g, core);
  let finalArgs = args;
  // Dolphin: desliga só nesta sessão a pergunta "parar a emulação?", para o atalho do controle fechar na hora
  if (opts.noConfirm !== false && (emulator.presetId === 'dolphin' || /dolphin/i.test(path.basename(emulator.exe))) && !/ConfirmStop/i.test(finalArgs)) {
    finalArgs = '-C Dolphin.Interface.ConfirmStop=False ' + finalArgs;
  }
  return { exe: emulator.exe, args: finalArgs, cwd: emuDir };
}

/** Cores do RetroArch instalados (arquivos cores/*_libretro.dll). */
function listCores(exe) {
  try {
    return fs.readdirSync(path.join(path.dirname(exe), 'cores')).filter((f) => /_libretro\.(dll|so|dylib)$/i.test(f))
      .map((f) => f.replace(/_libretro\.(dll|so|dylib)$/i, '')).sort();
  } catch (_) { return []; }
}

module.exports = { listCores, PLATFORMS, PRESETS: serializablePresets(), RAW_PRESETS: PRESETS, detectPreset, platformById, scanRomFolder, buildCommand, cleanRomName };
