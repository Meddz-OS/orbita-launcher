// Backup de saves: guarda os saves (e save states) de emuladores, recomps e de pastas escolhidas
// pelo usuário em arquivos .zip com histórico, e restaura quando preciso.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const EventEmitter = require('events');
const AdmZip = require('adm-zip');

const events = new EventEmitter();
let ctx = null; // { store, dataRoot, docs, isRunning, log }
const busy = new Set();

function init(c) { ctx = c; }
const S = () => Object.assign({ enabled: true, keep: 10, dir: '', maxMB: 1024 }, (ctx.store.getSettings().saveBackup || {}));
const home = () => os.homedir();
const appData = () => process.env.APPDATA || path.join(home(), 'AppData', 'Roaming');
const localAppData = () => process.env.LOCALAPPDATA || path.join(home(), 'AppData', 'Local');
const docs = () => ctx.docs || path.join(home(), 'Documents');
const exists = (p) => { try { return !!p && fs.existsSync(p); } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const first = (...dirs) => dirs.find((d) => isDir(d)) || null;

function log(m) {
  try {
    const dir = path.join(ctx.dataRoot, 'logs');
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, 'backup-de-saves.log'), `[${new Date().toLocaleString('pt-BR')}] ${m}\n`);
  } catch {}
}

/* ============================ ONDE FICAM OS SAVES ============================ */
const romBase = (rom) => path.basename(String(rom || '')).replace(/\.[^.]+$/, '').toLowerCase();
/** Só arquivos cujo nome começa com o nome da ROM (ex.: "Super Metroid.srm", "Super Metroid.state1"). */
const byRom = (rom) => { const b = romBase(rom); return b ? (rel) => path.basename(rel).toLowerCase().startsWith(b) : null; };

function readRetroarchDir(emuDir, key) {
  try {
    const cfg = fs.readFileSync(path.join(emuDir, 'retroarch.cfg'), 'utf8');
    const m = cfg.match(new RegExp(`^\\s*${key}\\s*=\\s*"([^"]*)"`, 'm'));
    if (!m) return null;
    const v = m[1];
    if (v === 'default' || v === '') return 'default';
    return v.startsWith(':') ? path.join(emuDir, v.slice(1)) : v;
  } catch { return null; }
}

/** Pastas de save conhecidas de cada emulador (Windows). Cada item: { dir, label, match? }. */
function emulatorRoots(presetId, exe, rom) {
  const emuDir = exe ? path.dirname(exe) : '';
  const romDir = rom ? path.dirname(rom) : '';
  const m = byRom(rom);
  const out = [];
  const add = (dir, label, match, shallow) => { if (dir && isDir(dir)) out.push({ dir, label, match: match || null, shallow: !!shallow || dir === romDir }); };
  const portable = (...f) => f.some((x) => exists(path.join(emuDir, x)));
  switch (presetId) {
    case 'retroarch': {
      for (const [key, def, label] of [['savefile_directory', 'saves', 'Saves'], ['savestate_directory', 'states', 'Save states']]) {
        const v = readRetroarchDir(emuDir, key);
        add(v === 'default' ? romDir : (v || path.join(emuDir, def)), label, m);
      }
      break;
    }
    case 'duckstation': {
      const base = portable('portable.txt') ? emuDir : first(path.join(docs(), 'DuckStation'), path.join(localAppData(), 'DuckStation'));
      if (base) { add(path.join(base, 'memcards'), 'Cartões de memória'); add(path.join(base, 'savestates'), 'Save states'); }
      break;
    }
    case 'pcsx2': {
      const base = portable('portable.ini', 'portable.txt') ? emuDir : first(path.join(docs(), 'PCSX2'));
      if (base) { add(path.join(base, 'memcards'), 'Cartões de memória'); add(path.join(base, 'sstates'), 'Save states'); }
      break;
    }
    case 'rpcs3': add(path.join(emuDir, 'dev_hdd0', 'home', '00000001', 'savedata'), 'Saves'); break;
    case 'shadps4': add(first(path.join(emuDir, 'user', 'savedata'), path.join(appData(), 'shadPS4', 'savedata')), 'Saves'); break;
    case 'ppsspp': {
      const psp = first(path.join(emuDir, 'memstick', 'PSP'), path.join(docs(), 'PPSSPP', 'PSP'));
      if (psp) { add(path.join(psp, 'SAVEDATA'), 'Saves'); add(path.join(psp, 'PPSSPP_STATE'), 'Save states', m); }
      break;
    }
    case 'vita3k': add(first(path.join(emuDir, 'ux0', 'user', '00', 'savedata'), path.join(appData(), 'Vita3K', 'Vita3K', 'ux0', 'user', '00', 'savedata')), 'Saves'); break;
    case 'dolphin': {
      const user = portable('portable.txt') ? path.join(emuDir, 'User') : first(path.join(emuDir, 'User'), path.join(appData(), 'Dolphin Emulator'), path.join(docs(), 'Dolphin Emulator'));
      if (user) { add(path.join(user, 'GC'), 'GameCube'); add(path.join(user, 'Wii', 'title'), 'Wii'); add(path.join(user, 'StateSaves'), 'Save states'); }
      break;
    }
    case 'cemu': add(first(path.join(emuDir, 'mlc01', 'usr', 'save'), path.join(appData(), 'Cemu', 'mlc01', 'usr', 'save')), 'Saves'); break;
    case 'ryujinx': add(first(path.join(emuDir, 'portable', 'bis', 'user', 'save'), path.join(appData(), 'Ryujinx', 'bis', 'user', 'save')), 'Saves'); break;
    case 'yuzufork': {
      const name = path.basename(exe || '').replace(/\.exe$/i, '');
      add(first(path.join(emuDir, 'user', 'nand', 'user', 'save'), path.join(appData(), name, 'nand', 'user', 'save')), 'Saves');
      break;
    }
    case 'azahar': {
      const name = path.basename(exe || '').replace(/(-qt)?\.exe$/i, '');
      const base = first(path.join(emuDir, 'user'), path.join(appData(), name), path.join(appData(), 'Azahar'), path.join(appData(), 'Citra'));
      if (base) { add(path.join(base, 'sdmc', 'Nintendo 3DS'), 'Saves'); add(path.join(base, 'states'), 'Save states'); }
      break;
    }
    case 'melonds': case 'mgba': add(romDir, 'Saves (junto da ROM)', (rel) => m && m(rel) && !/\.(nds|gba|gbc?|zip|7z)$/i.test(rel)); break;
    case 'snes9x': add(path.join(emuDir, 'Saves'), 'Saves', m); break;
    case 'mesen': {
      const base = first(path.join(emuDir, 'Saves')) ? emuDir : first(path.join(docs(), 'Mesen2'));
      if (base) { add(path.join(base, 'Saves'), 'Saves', m); add(path.join(base, 'SaveStates'), 'Save states', m); }
      break;
    }
    case 'project64': add(path.join(emuDir, 'Save'), 'Saves'); break;
    case 'simple64': add(first(path.join(emuDir, 'Save'), path.join(emuDir, 'Data', 'Save')), 'Saves'); break;
    case 'flycast': add(path.join(emuDir, 'data'), 'Cartões de memória (VMU)', (rel) => /^vmu_save/i.test(path.basename(rel))); break;
    case 'xenia': add(first(path.join(emuDir, 'content'), path.join(docs(), 'Xenia', 'content')), 'Saves'); break;
    case 'mame': {
      const b = romBase(rom);
      add(path.join(emuDir, 'nvram'), 'NVRAM', (rel) => rel.toLowerCase().split(/[\\/]/)[0] === b);
      add(path.join(emuDir, 'sta'), 'Save states', (rel) => rel.toLowerCase().split(/[\\/]/)[0] === b);
      break;
    }
    default: break;
  }
  return out;
}

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** Recomps: pasta "saves" junto do jogo ou no AppData com nome parecido com o do jogo. */
function recompRoots(game) {
  const out = [];
  const inst = game.installDir || '';
  for (const n of ['saves', 'save', 'Saves']) { const d = path.join(inst, n); if (inst && isDir(d)) { out.push({ dir: d, label: 'Saves' }); break; } }
  if (out.length) return out;
  const exe = game.launch && game.launch.target ? path.basename(game.launch.target).replace(/\.exe$/i, '') : '';
  const keys = [norm(exe), norm(game.name)].filter((k) => k.length >= 4);
  for (const base of [localAppData(), appData()]) {
    let names = [];
    try { names = fs.readdirSync(base); } catch {}
    for (const n of names) {
      const k = norm(n);
      if (k.length < 4 || !keys.some((x) => x.startsWith(k) || k.startsWith(x))) continue;
      const d = path.join(base, n);
      const s = ['saves', 'save', 'Saves'].map((x) => path.join(d, x)).find(isDir);
      if (s) out.push({ dir: s, label: 'Saves' });
    }
  }
  return out;
}

/** Todas as pastas de save de um jogo: as escolhidas pelo usuário + as detectadas. */
function rootsFor(game) {
  const own = (game.saveDirs || []).filter(Boolean).map((d) => ({ dir: d, label: 'Pasta escolhida', custom: true }));
  let auto = [];
  const L = game.launch || {};
  if (L.type === 'emulator') {
    const emu = (ctx.store.getSettings().emulators || []).find((e) => e.id === ((game.emuOverride || {}).emulatorId || L.emulatorId));
    if (emu) auto = emulatorRoots(emu.presetId, emu.exe, L.romPath);
  } else if (game.source === 'recomp' || game.source === 'recomps' || (game.extra && game.extra.recompId)) {
    auto = recompRoots(game);
  }
  const seen = new Set();
  return [...own, ...auto].filter((r) => { const k = path.resolve(r.dir).toLowerCase() + '|' + (r.match ? 'm' : ''); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Lista os arquivos de uma pasta. shallow: não desce em subpastas (pasta das ROMs). */
function walk(root, match, cap, shallow) {
  const files = [];
  let size = 0;
  const go = (dir, depth) => {
    if (depth > 12 || files.length > 20000) return;
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) { if (!shallow) go(abs, depth + 1); continue; }
      if (!e.isFile()) continue;
      const rel = path.relative(root, abs);
      if (match && !match(rel)) continue;
      let st; try { st = fs.statSync(abs); } catch { continue; }
      files.push({ abs, rel, size: st.size, mtime: Math.round(st.mtimeMs) });
      size += st.size;
      if (cap && size > cap) return;
    }
  };
  go(root, 0);
  return { files, size };
}

/* ================================ BACKUPS ================================ */
function backupRoot() { return S().dir || path.join(ctx.dataRoot, 'backups-de-saves'); }
function gameFolder(game) {
  const safe = String(game.name || game.id).replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'jogo';
  return path.join(backupRoot(), `${safe} [${crypto.createHash('md5').update(game.id).digest('hex').slice(0, 6)}]`);
}
const indexFile = (game) => path.join(gameFolder(game), 'index.json');
function readIndex(game) { try { return JSON.parse(fs.readFileSync(indexFile(game), 'utf8')); } catch { return { sig: '', items: [] }; } }
function writeIndex(game, idx) { fs.mkdirSync(gameFolder(game), { recursive: true }); fs.writeFileSync(indexFile(game), JSON.stringify(idx, null, 2)); }

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

function collect(game) {
  const cap = S().maxMB * 1024 * 1024;
  const roots = rootsFor(game);
  const parts = roots.map((r) => Object.assign({}, r, walk(r.dir, r.match, cap + 1, r.shallow)));
  const size = parts.reduce((a, p) => a + p.size, 0);
  const count = parts.reduce((a, p) => a + p.files.length, 0);
  const sig = crypto.createHash('sha1').update(parts.map((p, i) => p.files.map((f) => `${i}|${f.rel}|${f.size}|${f.mtime}`).sort().join('\n')).join('\n#\n')).digest('hex');
  return { roots, parts, size, count, sig };
}

/**
 * Faz o backup de um jogo. Só cria arquivo novo quando algo mudou desde o último (a não ser com force).
 * Devolve { ok, skipped?, reason?, file?, size?, count? }.
 */
async function backup(id, { force = false, note = '', notify = false } = {}) {
  const game = ctx.store.getGame(id);
  if (!game) return { ok: false, reason: 'Jogo não encontrado' };
  if (busy.has(id)) return { ok: false, reason: 'Já há um backup deste jogo em andamento' };
  busy.add(id);
  try {
    const c = collect(game);
    if (!c.roots.length) return { ok: false, skipped: true, reason: 'Não encontrei a pasta de saves deste jogo' };
    if (!c.count) return { ok: false, skipped: true, reason: 'Ainda não há saves para guardar' };
    if (c.size > S().maxMB * 1024 * 1024) { log(`${game.name}: pulado, saves com mais de ${S().maxMB} MB`); return { ok: false, skipped: true, reason: `Os saves passam de ${S().maxMB} MB (limite nas configurações)` }; }
    const idx = readIndex(game);
    if (!force && idx.sig === c.sig) return { ok: true, skipped: true, reason: 'Nada mudou desde o último backup' };
    const zip = new AdmZip();
    c.parts.forEach((p, i) => { for (const f of p.files) { try { zip.addLocalFile(f.abs, path.join(`r${i}`, path.dirname(f.rel)).replace(/\\/g, '/'), path.basename(f.rel)); } catch {} } });
    const manifest = { app: 'Orbita', version: 1, game: { id: game.id, name: game.name }, date: Date.now(), note, roots: c.parts.map((p) => ({ dir: p.dir, label: p.label, files: p.files.length })) };
    zip.addFile('orbita-backup.json', Buffer.from(JSON.stringify(manifest, null, 2)));
    const dir = gameFolder(game);
    fs.mkdirSync(dir, { recursive: true });
    let name = stamp() + '.zip';
    if (exists(path.join(dir, name))) name = stamp() + '-' + Date.now() % 1000 + '.zip';
    const file = path.join(dir, name);
    await zip.writeZipPromise(file);
    const size = fs.statSync(file).size;
    idx.sig = c.sig;
    idx.items = [{ file: name, date: manifest.date, size, count: c.count, note }, ...(idx.items || []).filter((x) => exists(path.join(dir, x.file)))];
    // Mantém só os N mais recentes (os marcados como "antes de restaurar" contam também)
    const keep = Math.max(1, +S().keep || 10);
    for (const old of idx.items.slice(keep)) { try { fs.unlinkSync(path.join(dir, old.file)); } catch {} }
    idx.items = idx.items.slice(0, keep);
    writeIndex(game, idx);
    log(`${game.name}: backup ${name} (${c.count} arquivos, ${(size / 1024).toFixed(0)} KB)${note ? ' — ' + note : ''}`);
    if (notify) events.emit('done', { id, name: game.name, file: name, size, count: c.count });
    return { ok: true, file: name, size, count: c.count };
  } catch (e) {
    log(`${game.name}: erro no backup: ${e.message}`);
    return { ok: false, reason: e.message };
  } finally { busy.delete(id); }
}

function info(id) {
  const game = ctx.store.getGame(id);
  if (!game) return null;
  const roots = rootsFor(game).map((r) => { const w = walk(r.dir, r.match, 0, r.shallow); return { dir: r.dir, label: r.label, custom: !!r.custom, files: w.files.length, size: w.size }; });
  const idx = readIndex(game);
  const dir = gameFolder(game);
  const backups = (idx.items || []).filter((x) => exists(path.join(dir, x.file)));
  return { roots, backups, folder: dir, settings: S() };
}

/** Restaura um backup. Antes, guarda os saves atuais (para dar para voltar atrás). */
async function restore(id, file) {
  const game = ctx.store.getGame(id);
  if (!game) return { ok: false, reason: 'Jogo não encontrado' };
  if (ctx.isRunning && ctx.isRunning(id)) return { ok: false, reason: 'Feche o jogo antes de restaurar os saves' };
  const zipPath = path.join(gameFolder(game), path.basename(file));
  if (!exists(zipPath)) return { ok: false, reason: 'Backup não encontrado' };
  const zip = new AdmZip(zipPath);
  let manifest;
  try { manifest = JSON.parse(zip.readAsText('orbita-backup.json')); } catch { return { ok: false, reason: 'Arquivo de backup inválido' }; }
  await backup(id, { force: true, note: 'Antes de restaurar' });
  let n = 0;
  for (const e of zip.getEntries()) {
    const m = e.entryName.match(/^r(\d+)\/(.+)$/);
    if (!m || e.isDirectory) continue;
    const root = manifest.roots[+m[1]];
    if (!root) continue;
    const dest = path.resolve(root.dir, m[2]);
    if (!dest.toLowerCase().startsWith(path.resolve(root.dir).toLowerCase() + path.sep)) continue; // nada fora da pasta de saves
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, e.getData());
    n++;
  }
  // O próximo backup automático não deve achar que "nada mudou"
  const idx = readIndex(game); idx.sig = ''; writeIndex(game, idx);
  log(`${game.name}: restaurado ${path.basename(file)} (${n} arquivos)`);
  return { ok: true, count: n };
}

function remove(id, file) {
  const game = ctx.store.getGame(id);
  if (!game) return false;
  const dir = gameFolder(game);
  try { fs.unlinkSync(path.join(dir, path.basename(file))); } catch {}
  const idx = readIndex(game);
  idx.items = (idx.items || []).filter((x) => x.file !== path.basename(file));
  writeIndex(game, idx);
  return true;
}

/** Backup de todos os jogos que têm pasta de saves conhecida. */
async function backupAll(progress) {
  const games = ctx.store.listGames().filter((g) => (g.launch && g.launch.type === 'emulator') || g.source === 'recomp' || (g.saveDirs && g.saveDirs.length) || (g.extra && g.extra.recompId));
  let done = 0, made = 0;
  for (const g of games) {
    const r = await backup(g.id);
    done++; if (r.ok && !r.skipped) made++;
    if (progress) progress({ done, total: games.length, name: g.name });
    await new Promise((res) => setImmediate(res));
  }
  return { total: games.length, made };
}

/** Chamado quando um jogo fecha: espera o emulador terminar de gravar e faz o backup. */
function onStopped(id) {
  if (!S().enabled) return;
  setTimeout(() => { backup(id, { notify: true }).catch(() => {}); }, 4000);
}

module.exports = { init, events, rootsFor, emulatorRoots, info, backup, backupAll, restore, remove, onStopped, gameFolder, backupRoot, log };
