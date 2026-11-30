'use strict';
/**
 * Modo portátil: tudo fica na pasta do executável.
 *
 *   Orbita.exe
 *   Orbita Data\      configurações, biblioteca, imagens e vídeos baixados, cache
 *   Musicas\           músicas (lidas sozinhas; as que você adiciona são copiadas pra cá)
 *   Temas\             temas CSS personalizados
 *   Recomps\           recomps instalados pela loja
 *
 * Caminhos dentro da pasta do launcher são gravados como "@/..." (relativos), então a pasta
 * pode ser movida ou ficar num pendrive que muda de letra.
 * Se a pasta não for gravável (ex.: Arquivos de Programas), usa %APPDATA% e avisa.
 */
const fs = require('fs');
const path = require('path');

const state = { root: null, data: null, portable: false, reason: '', migratedFrom: null };
const TOKEN = '@/';

function canWrite(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, `.write-test-${process.pid}`);
    fs.writeFileSync(f, 'ok');
    fs.unlinkSync(f);
    return true;
  } catch (_) { return false; }
}

/** Deve ser chamado antes do app ficar pronto. */
function setup(app, opts = {}) {
  const root = app.isPackaged ? path.dirname(process.execPath) : path.resolve(__dirname, '..', '..');
  state.root = root;
  const optOut = fs.existsSync(path.join(root, 'nao-portatil.txt')) || fs.existsSync(path.join(root, 'not-portable.txt'));
  const data = path.join(root, 'Orbita Data');
  // Versões antigas (Arcadia) usavam "Arcadia Data": renomeia na primeira execução
  const old = path.join(root, 'Arcadia' + ' Data');
  if (!fs.existsSync(data) && fs.existsSync(old)) { try { fs.renameSync(old, data); state.migratedFrom = old; } catch (_) { /* em uso: segue */ } }
  if (!optOut && canWrite(data)) {
    state.portable = true;
    state.data = data;
  } else {
    state.portable = false;
    state.reason = optOut ? 'desligado' : 'sem permissão de escrita';
    state.data = app.getPath('userData');
  }
  app.setPath('userData', state.data);
  try { app.setPath('sessionData', path.join(state.data, 'chromium')); } catch (_) { /* versões antigas */ }
  if (state.portable) {
    for (const d of ['Musicas', 'Temas', 'Recomps', 'Emuladores', 'ROMs', path.join('Orbita Data', 'media')]) fs.mkdirSync(path.join(root, d), { recursive: true });
    const notes = {
      Emuladores: 'Coloque aqui seus emuladores (uma pasta para cada) para que eles viajem junto com o Orbita.\r\nDepois adicione cada um em Configurações > Emuladores.\r\n',
      ROMs: 'Coloque aqui suas ROMs, de preferência uma pasta por console (snes, n64, ps2, gamecube…).\r\nDepois adicione as pastas em Configurações > Emuladores > Pastas de ROMs.\r\n'
    };
    for (const [d, t] of Object.entries(notes)) { const f = path.join(root, d, 'LEIA-ME.txt'); if (!fs.existsSync(f)) fs.writeFileSync(f, t); }
    const readme = path.join(root, 'Musicas', 'LEIA-ME.txt');
    if (!fs.existsSync(readme)) fs.writeFileSync(readme, 'Coloque aqui suas músicas (MP3, OGG, FLAC, WAV, M4A, OPUS).\r\nO Orbita lê esta pasta sozinho, inclusive subpastas.\r\nEm Configurações > Música, escolha "Minhas músicas" ou "Misturar".\r\n');
    // Os mesmos avisos em inglês (as pastas mantêm o nome em português em qualquer idioma)
    const notesEn = {
      Emuladores: 'Put your emulators here (one folder each) so they travel with Orbita.\r\nThen add each one in Settings > Emulators.\r\n',
      ROMs: 'Put your ROMs here, ideally one folder per console (snes, n64, ps2, gamecube...).\r\nThen add the folders in Settings > Emulators > ROM folders.\r\n',
      Musicas: 'Put your music here (MP3, OGG, FLAC, WAV, M4A, OPUS).\r\nOrbita reads this folder on its own, including subfolders.\r\nIn Settings > Music, choose "My music" or "Mix both".\r\n'
    };
    for (const [d, t] of Object.entries(notesEn)) { const f = path.join(root, d, 'README.txt'); if (!fs.existsSync(f)) fs.writeFileSync(f, t); }
    for (const legacy of [].concat(opts.legacyDir || [])) { if (!state.migratedFrom) migrate(legacy); }
  }
  return state;
}

/** Copia a biblioteca da versão instalada (AppData) na primeira execução portátil. */
function migrate(legacy) {
  try {
    const marker = path.join(state.data, 'settings.json');
    if (fs.existsSync(marker) || !fs.existsSync(path.join(legacy, 'settings.json'))) return;
    for (const f of ['settings.json', 'library.json', 'recomp-installs.json']) {
      if (fs.existsSync(path.join(legacy, f))) fs.copyFileSync(path.join(legacy, f), path.join(state.data, f));
    }
    for (const d of ['media', 'cache']) {
      if (fs.existsSync(path.join(legacy, d))) fs.cpSync(path.join(legacy, d), path.join(state.data, d), { recursive: true, force: false });
    }
    if (fs.existsSync(path.join(legacy, 'themes'))) fs.cpSync(path.join(legacy, 'themes'), path.join(state.root, 'Temas'), { recursive: true, force: false });
    state.migratedFrom = legacy;
  } catch (e) { console.error('migração', e); }
}

const norm = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);

function compactPath(p) {
  if (!state.portable || typeof p !== 'string' || !p || p.startsWith(TOKEN) || !path.isAbsolute(p)) return p;
  const rel = path.relative(state.root, p);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || norm(path.resolve(state.root, rel)) !== norm(path.resolve(p))) return p;
  return TOKEN + rel.split(path.sep).join('/');
}

function expandPath(p) {
  if (typeof p !== 'string' || !p.startsWith(TOKEN)) return p;
  return path.join(state.root, ...p.slice(TOKEN.length).split('/'));
}

/** Aplica em profundidade (objetos e listas). Argumentos tipo "-L "C:\x\core.dll" "{rom}"" também. */
function deep(obj, fn) {
  if (typeof obj === 'string') return fn(obj);
  if (Array.isArray(obj)) return obj.map((x) => deep(x, fn));
  if (obj && typeof obj === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(obj)) out[k] = deep(v, fn);
    return out;
  }
  return obj;
}

function compactString(s) {
  if (!state.portable || typeof s !== 'string' || !s) return s;
  if (path.isAbsolute(s) && !s.includes('"')) return compactPath(s);
  // caminhos entre aspas dentro de argumentos
  return s.replace(/"([A-Za-z]:\\[^"]+|\/[^"]+)"/g, (m, p) => `"${compactPath(p)}"`);
}
function expandString(s) {
  if (typeof s !== 'string' || !s.includes(TOKEN)) return s;
  if (s.startsWith(TOKEN)) return expandPath(s);
  return s.replace(/"(@\/[^"]+)"/g, (m, p) => `"${expandPath(p)}"`);
}

const compact = (o) => deep(o, compactString);
const expand = (o) => deep(o, expandString);

function info() {
  return { portable: state.portable, root: state.root, data: state.data, reason: state.reason, migratedFrom: state.migratedFrom };
}
function dir(name) { return state.portable ? path.join(state.root, name) : path.join(state.data, name.toLowerCase()); }

module.exports = { setup, compact, expand, compactPath, expandPath, info, dir, state };
