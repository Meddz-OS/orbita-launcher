'use strict';
/**
 * Loja de recomps dentro do Orbita.
 *  - Catálogo: o mesmo do RecompLauncher (recomplauncher.com/pc-catalog.json), com cópia local.
 *  - Download: release oficial do GitHub do projeto, conferida pelo SHA-256 que o GitHub publica.
 *  - Configuração da cópia do jogo: bloco "boot" do catálogo + tabela de ROMs do Hydra (MIT).
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const EventEmitter = require('events');
const { spawn } = require('child_process');
const http = require('./util/http');
const w = require('./util/win');
const portable = require('./portable');

const CATALOG_URL = 'https://recomplauncher.com/pc-catalog.json';
const CATALOG_TTL = 6 * 3600 * 1000;
const MARKER = '.orbita-recomp.json';
const OLD_MARKER = '.arcadia-recomp.json';
const events = new EventEmitter();
let hydraMeta = {};
try { hydraMeta = require('./recomp-meta.json'); } catch (_) { /* opcional */ }

let catalogMem = null;
let baseDir = null;

function init(dir) { baseDir = dir; fs.mkdirSync(path.join(dir, 'cache'), { recursive: true }); }
const cacheFile = () => path.join(baseDir, 'cache', 'pc-catalog.json');
const installsFile = () => path.join(baseDir, 'recomp-installs.json');
function rlDataDir() { return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'com.recomplauncher.app'); }

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); } catch (_) { return null; } }

/* ------------------------------- Catálogo ------------------------------- */
function simplify(raw) {
  const apps = (raw && raw.apps) || [];
  return apps.filter((a) => a && a.id && a.repo && (!a.systems || a.systems.includes('windows')))
    .map((a) => ({
      id: String(a.id), name: a.name || a.id, game: a.game || a.title || '', repo: a.repo, tag: a.tag || '', version: a.version || '',
      released: a.released || a.released_at || '', size: a.size || 0, blurb: a.blurb || '', description: a.description || '',
      needs: typeof a.needs === 'string' ? a.needs : '', author: a.author || a.dev || '', genre: a.genre || '', tags: a.tags || [],
      ai: !!a.ai, icon: a.icon || '', cover: a.cover || '', hero: a.hero || '', logo: a.logo || '', order: a.order ?? 9999,
      pattern: (a.assets && (a.assets.windows || a.assets.win)) || '', boot: a.boot || null, platform: a.platform || a.origin || '',
      stars: a.stars || 0, downloads: a.downloads || 0, title_id: a.title_id || ''
    }))
    .sort((x, y) => x.order - y.order);
}

async function catalog(force = false) {
  if (catalogMem && !force && Date.now() - catalogMem.at < CATALOG_TTL) return catalogMem;
  let raw = null; let from = 'online';
  const st = fs.existsSync(cacheFile()) ? fs.statSync(cacheFile()) : null;
  if (!force && st && Date.now() - st.mtimeMs < CATALOG_TTL) { raw = readJson(cacheFile()); from = 'cache'; }
  if (!raw) {
    try {
      raw = await http.json(CATALOG_URL, { timeout: 45000 });
      if (raw && Array.isArray(raw.apps)) fs.writeFileSync(cacheFile(), JSON.stringify(raw));
    } catch (_) { raw = null; }
  }
  if (!raw) { raw = readJson(cacheFile()); from = 'cache'; }
  if (!raw) { raw = readJson(path.join(rlDataDir(), 'cache', 'pc-catalog.json')); from = 'recomplauncher'; }
  const apps = simplify(raw);
  catalogMem = { at: Date.now(), from, apps, updated: raw && raw.updated };
  return catalogMem;
}

async function entry(id) { return (await catalog()).apps.find((a) => a.id === id) || null; }

/* ------------------------------ Instalações ------------------------------ */
function installs() { return portable.expand(readJson(installsFile()) || {}); }
function saveInstalls(obj) { fs.writeFileSync(installsFile(), JSON.stringify(portable.compact(obj), null, 2)); }
function setInstall(id, patch) { const all = installs(); all[id] = Object.assign({}, all[id] || {}, patch); saveInstalls(all); return all[id]; }

function installRoot(settings) {
  const cfg = settings.recompStore || {};
  if (cfg.installDir) return cfg.installDir;
  if (portable.state.portable) return portable.dir('Recomps');
  if (process.platform === 'win32') return `${process.env.SystemDrive || 'C:'}\\Orbita Recomps`;
  return path.join(os.homedir(), 'Games', 'Orbita Recomps');
}

function safeFolder(name) { return String(name).replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'recomp'; }

/* ------------------------------- GitHub ------------------------------- */
function ghHeaders(settings) {
  const h = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const t = settings.recompStore && settings.recompStore.githubToken;
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
}

function ghRepo(repo) {
  if (!repo || /^[a-z]+:/i.test(repo)) return null; // forgejo:/gitlab: etc.
  const m = String(repo).replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/, '').match(/^([\w.-]+)\/([\w.-]+)$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

async function release(settings, repo, tag) {
  const r = ghRepo(repo);
  if (!r) throw new Error('Este projeto não está no GitHub. Instale pelo próprio RecompLauncher.');
  const H = { headers: ghHeaders(settings), timeout: 30000 };
  if (tag) {
    try { return await http.json(`https://api.github.com/repos/${r}/releases/tags/${encodeURIComponent(tag)}`, H); } catch (_) { /* tenta a mais recente */ }
  }
  try { return await http.json(`https://api.github.com/repos/${r}/releases/latest`, H); } catch (e) {
    const list = await http.json(`https://api.github.com/repos/${r}/releases?per_page=5`, H).catch(() => null);
    if (Array.isArray(list) && list.length) return list.find((x) => !x.draft) || list[0];
    if (e.status === 403) throw new Error('Limite de consultas ao GitHub atingido. Espere alguns minutos ou adicione um token do GitHub nas configurações.');
    throw new Error('Não encontrei uma versão publicada desse projeto no GitHub.');
  }
}

function globToRe(glob) {
  return new RegExp('^' + glob.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i');
}

/** Escolhe o arquivo para Windows x64 */
function pickAsset(assets, pattern) {
  const list = (assets || []).filter((a) => a && a.name && a.browser_download_url);
  if (pattern) {
    const re = globToRe(pattern);
    const hit = list.find((a) => re.test(a.name));
    if (hit) return hit;
  }
  const score = (n) => {
    const s = n.toLowerCase();
    if (/(linux|ubuntu|appimage|macos|\bmac\b|darwin|osx|apple|android|\.apk$|\.dmg$|\.deb$|\.rpm$|\.flatpak|source|src\.|symbols|\.pdb|debug|\.sha256|\.sig$|\.asc$|\.txt$|\.json$)/.test(s)) return -1;
    if (/(arm64|aarch64|\barm\b)/.test(s)) return -1;
    let v = 0;
    if (/(windows|win64|win-x64|win_x64|\bwin\b|msvc|-pc|_pc)/.test(s)) v += 20;
    if (/(x64|x86_64|amd64|64bit)/.test(s)) v += 5;
    if (/(x86|win32|32bit|i686)/.test(s) && !/x86_64/.test(s)) v -= 8;
    if (s.endsWith('.zip')) v += 12; else if (s.endsWith('.7z')) v += 10; else if (s.endsWith('.rar')) v += 6;
    else if (s.endsWith('.exe')) v += /setup|install/.test(s) ? 2 : 6; else if (s.endsWith('.msi')) v += 2;
    else if (/\.tar\.(gz|xz|zst)$/.test(s)) v += /win/.test(s) ? 4 : -5;
    else return -1;
    return v;
  };
  return list.map((a) => ({ a, s: score(a.name) })).filter((x) => x.s >= 0).sort((x, y) => y.s - x.s).map((x) => x.a)[0] || null;
}

/* ------------------------------ Download ------------------------------ */
async function download(url, dest, onProgress, settings) {
  const headers = { Accept: 'application/octet-stream' };
  const res = await http.request(url, { headers, timeout: 600000 });
  if (!res.ok) throw new Error(`Download falhou (HTTP ${res.status})`);
  const total = parseInt(res.headers.get('content-length') || '0', 10);
  const out = fs.createWriteStream(dest);
  const hash = crypto.createHash('sha256');
  let loaded = 0; let last = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const buf = Buffer.from(value);
    hash.update(buf);
    loaded += buf.length;
    if (!out.write(buf)) await new Promise((r) => out.once('drain', r));
    if (Date.now() - last > 250) { last = Date.now(); onProgress(loaded, total); }
  }
  await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  onProgress(loaded, total);
  return hash.digest('hex');
}

/* ------------------------------ Extração ------------------------------ */
const ARCHIVE_RE = /\.(zip|7z|rar|tar|tar\.gz|tgz|tar\.xz|tar\.zst)$/i;

async function extract(file, dest) {
  fs.mkdirSync(dest, { recursive: true });
  if (/\.zip$/i.test(file)) {
    try {
      const AdmZip = require('adm-zip');
      new AdmZip(file).extractAllTo(dest, true);
      return;
    } catch (e) {
      if (!w.IS_WIN) throw e; // no Windows tenta o tar.exe abaixo
    }
  }
  const tarExe = w.IS_WIN ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  const r = await w.run(tarExe, ['-xf', file, '-C', dest], { timeout: 30 * 60000 });
  if (!r.ok) throw new Error('Não consegui extrair o arquivo (' + path.basename(file) + '). ' + (r.stderr || '').slice(0, 200));
}

async function extractNested(dest) {
  for (let i = 0; i < 3; i++) {
    const ents = fs.readdirSync(dest).filter((n) => !n.startsWith('.'));
    if (ents.length === 1 && ARCHIVE_RE.test(ents[0])) {
      const inner = path.join(dest, ents[0]);
      await extract(inner, dest);
      fs.rmSync(inner, { force: true });
    } else return;
  }
}

/** Se o arquivo extraiu tudo dentro de uma única pasta, sobe o conteúdo um nível */
function flatten(dest) {
  const ents = fs.readdirSync(dest, { withFileTypes: true }).filter((e) => !e.name.startsWith('.'));
  if (ents.length === 1 && ents[0].isDirectory()) {
    const inner = path.join(dest, ents[0].name);
    for (const n of fs.readdirSync(inner)) {
      const to = path.join(dest, n);
      if (fs.existsSync(to)) fs.rmSync(to, { recursive: true, force: true });
      fs.renameSync(path.join(inner, n), to);
    }
    fs.rmdirSync(inner);
  }
}

/* ------------------------------ Executável ------------------------------ */
function findExe(dir, e, name) {
  const meta = metaFor(e);
  const cands = [];
  if (meta && meta.executable && meta.executable.win32) cands.push(meta.executable.win32);
  if (e && e.boot && e.boot.start) cands.push(e.boot.start);
  for (const c of cands) {
    const p = path.join(dir, c.replace(/\//g, path.sep));
    if (fs.existsSync(p)) return p;
    // procura pelo nome em subpastas
    const found = walkFind(dir, path.basename(c).toLowerCase(), 4);
    if (found) return found;
  }
  return w.findMainExe(dir, name, 4);
}
function walkFind(dir, lowerName, depth) {
  let ents = []; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return null; }
  for (const x of ents) if (x.isFile() && x.name.toLowerCase() === lowerName) return path.join(dir, x.name);
  if (depth > 0) for (const x of ents) if (x.isDirectory()) { const f = walkFind(path.join(dir, x.name), lowerName, depth - 1); if (f) return f; }
  return null;
}

/* ------------------------------ Instalar ------------------------------ */
const busy = new Set();
async function install(store, id) {
  if (busy.has(id)) throw new Error('Já está instalando.');
  busy.add(id);
  const prog = (phase, extra = {}) => events.emit('progress', Object.assign({ id, phase }, extra));
  try {
    const s = store.getSettings();
    const e = await entry(id);
    if (!e) throw new Error('Projeto não encontrado no catálogo.');
    prog('release', { message: 'Consultando o GitHub…' });
    const rel = await release(s, e.repo, e.tag);
    const asset = pickAsset(rel.assets, e.pattern);
    if (!asset) throw new Error('Essa versão não tem um arquivo para Windows. Abra a página do projeto para ver as opções.');
    const prev = installs()[id];
    const root = installRoot(s);
    const dest = prev && prev.path && fs.existsSync(prev.path) ? prev.path : path.join(root, safeFolder(e.name));
    const tmpDir = path.join(root, '.downloads');
    fs.mkdirSync(tmpDir, { recursive: true });
    const tmpFile = path.join(tmpDir, asset.name);
    prog('download', { loaded: 0, total: asset.size, message: asset.name });
    const sha = await download(asset.browser_download_url, tmpFile, (loaded, total) => prog('download', { loaded, total: total || asset.size, message: asset.name }), s);
    const expected = asset.digest && /^sha256:/i.test(asset.digest) ? asset.digest.slice(7).toLowerCase() : null;
    if (expected && expected !== sha) { fs.rmSync(tmpFile, { force: true }); throw new Error('O arquivo baixado não bate com o checksum do GitHub. Tente de novo.'); }
    let exe = null;
    if (/\.(exe|msi)$/i.test(asset.name) && /(setup|install)/i.test(asset.name) || /\.msi$/i.test(asset.name)) {
      prog('installer', { message: 'Abrindo o instalador do projeto…' });
      fs.mkdirSync(dest, { recursive: true });
      const keep = path.join(dest, asset.name);
      fs.copyFileSync(tmpFile, keep);
      const cmd = /\.msi$/i.test(asset.name) ? ['msiexec.exe', ['/i', keep]] : [keep, []];
      await new Promise((r) => { const c = spawn(cmd[0], cmd[1], { detached: false, stdio: 'ignore' }); c.on('exit', r); c.on('error', r); });
      exe = null; // o jogador escolhe o executável depois
    } else if (/\.exe$/i.test(asset.name)) {
      fs.mkdirSync(dest, { recursive: true });
      exe = path.join(dest, asset.name);
      fs.copyFileSync(tmpFile, exe);
    } else {
      prog('extract', { message: 'Extraindo…' });
      const fresh = !fs.existsSync(dest) || !fs.readdirSync(dest).length;
      if (fresh) {
        await extract(tmpFile, dest);
        await extractNested(dest);
        flatten(dest);
      } else {
        // atualização: extrai numa pasta temporária e copia por cima (saves e configs ficam)
        const stage = path.join(tmpDir, 'stage-' + Date.now());
        await extract(tmpFile, stage);
        await extractNested(stage);
        flatten(stage);
        fs.cpSync(stage, dest, { recursive: true, force: true });
        fs.rmSync(stage, { recursive: true, force: true });
      }
      exe = findExe(dest, e, e.name);
    }
    fs.rmSync(tmpFile, { force: true });
    const rec = setInstall(id, {
      id, name: e.name, repo: e.repo, tag: rel.tag_name || e.tag, version: e.version || rel.tag_name, asset: asset.name, sha256: sha,
      path: dest, exe: (prev && prev.exe && fs.existsSync(prev.exe) && prev.exeManual) ? prev.exe : exe,
      installedAt: (prev && prev.installedAt) || Date.now(), updatedAt: Date.now()
    });
    try { fs.writeFileSync(path.join(dest, MARKER), JSON.stringify({ id, name: e.name, repo: e.repo, tag: rec.tag, exe: rec.exe }, null, 2)); } catch (_) { /* */ }
    prog('done', { message: prev ? 'Atualizado' : 'Instalado' });
    return rec;
  } catch (err) {
    prog('error', { message: err.message || String(err) });
    throw err;
  } finally { busy.delete(id); }
}

async function uninstall(id) {
  const rec = installs()[id];
  if (!rec) return false;
  if (rec.path && (fs.existsSync(path.join(rec.path, MARKER)) || fs.existsSync(path.join(rec.path, OLD_MARKER)))) fs.rmSync(rec.path, { recursive: true, force: true });
  const all = installs(); delete all[id]; saveInstalls(all);
  return true;
}

/* -------------------------- Cópia do jogo (ROM) -------------------------- */
function metaFor(e) {
  if (!e) return null;
  const keys = [e.id, (ghRepo(e.repo) || '').split('/')[1]].filter(Boolean).map((k) => k.toLowerCase());
  for (const k of keys) if (hydraMeta[k]) return hydraMeta[k];
  return null;
}

/** O que o jogo precisa e como o Orbita consegue configurar */
async function romInfo(id) {
  const e = await entry(id);
  const rec = installs()[id] || {};
  const meta = metaFor(e);
  const rom = meta && meta.rom;
  const files = e && e.boot && e.boot.files;
  const how = files && files.how;
  let kind = 'file'; let exts = []; let automatic = false; let note = '';
  if (rom) {
    exts = rom.extensions || [];
    if (rom.folder && rom.folder.length) kind = 'folder';
    automatic = !!(rom.copyTo || (rom.path && (rom.path.arg || rom.path.config || rom.path.env || rom.path.installer)));
  }
  if (!automatic && files) {
    const acc = String(files.accepts || '').toLowerCase();
    if (acc) exts = acc.split(/[\s,/]+|or/).filter((x) => x && x !== 'folder' && x !== 'file').map((x) => '.' + x.replace(/^\./, ''));
    if (acc.includes('folder') && !acc.includes('iso')) kind = 'folder';
    else if (acc.includes('folder')) kind = 'either';
    if (['flag', 'env', 'folder'].includes(how)) automatic = true;
    if (how === 'self') note = 'Este jogo pede a cópia na primeira vez que abre (no menu do próprio jogo). Você também pode deixar o arquivo configurado aqui para lembrar onde está.';
    if (how === 'none') note = 'Este projeto não precisa de arquivos do jogo.';
  }
  if (!rom && !files) note = 'Não tenho instruções automáticas para este projeto. Na maioria dos recomps, o próprio jogo pede o arquivo na primeira execução.';
  return {
    id, needs: (e && (e.needs || (files && files.what))) || '', what: (files && files.what) || '', kind, extensions: exts,
    automatic, note, romPath: rec.romPath || '', configured: !!rec.romConfigured, none: how === 'none'
  };
}

function resolvePlaceholders(tpl, base, romPath) {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const local = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  return String(tpl)
    .replace(/<base>/g, base).replace(/<winLocalAppData>/g, local).replace(/<winAppData>/g, appData)
    .replace(/<appData>/g, appData).replace(/<home>/g, os.homedir())
    .replace(/\{romName\}/g, romPath ? path.basename(romPath) : '')
    .replace(/\//g, path.sep);
}

function toZ64(buf) {
  const h = buf.readUInt32BE(0);
  if (h === 0x80371240) return buf;
  const c = Buffer.from(buf);
  if (h === 0x37804012) return c.swap16();
  if (h === 0x40123780) return c.swap32();
  throw new Error('O arquivo não parece uma ROM de Nintendo 64.');
}

function writeConfigValue(file, keys, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (/\.ini$/i.test(file)) {
    const key = keys[keys.length - 1];
    let text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const re = new RegExp(`^(\\s*${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=).*$`, 'm');
    text = re.test(text) ? text.replace(re, `$1${value}`) : `${text}${text && !text.endsWith('\n') ? '\n' : ''}${key}=${value}\n`;
    fs.writeFileSync(file, text);
    return;
  }
  let root = readJson(file) || {};
  let node = root;
  for (const k of keys.slice(0, -1)) { if (!node[k] || typeof node[k] !== 'object') node[k] = {}; node = node[k]; }
  node[keys[keys.length - 1]] = value;
  fs.writeFileSync(file, JSON.stringify(root, null, 2));
}

function quoteArgs(list) { return list.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' '); }

async function configureRom(store, id, picked) {
  const e = await entry(id);
  const rec = installs()[id];
  if (!rec) throw new Error('Instale o jogo primeiro.');
  if (!picked || !fs.existsSync(picked)) throw new Error('Arquivo não encontrado.');
  const meta = metaFor(e);
  const rom = meta && meta.rom;
  const files = e && e.boot && e.boot.files;
  const base = rec.exe ? path.dirname(rec.exe) : rec.path;
  const steps = []; const warnings = [];
  let args = null; const env = {};
  let romPath = picked;
  const isDir = fs.statSync(picked).isDirectory();

  if (rom) {
    const ext = path.extname(picked).toLowerCase();
    if (!isDir && rom.extensions && rom.extensions.length && !rom.extensions.includes(ext)) warnings.push(`Este projeto espera ${rom.extensions.join(', ')} (você escolheu ${ext || 'um arquivo sem extensão'}).`);
    if (!isDir && rom.sha1 && rom.sha1.length) {
      let data = fs.readFileSync(picked);
      if (rom.format === 'z64') { try { data = toZ64(data); } catch (_) { /* */ } }
      const sha1 = crypto.createHash('sha1').update(data).digest('hex');
      if (!rom.sha1.includes(sha1)) warnings.push('A ROM não é a versão que o projeto conhece. Pode funcionar, mas se der erro use a versão indicada na página do projeto.');
      else steps.push('ROM conferida: é a versão certa.');
    }
    const copyTo = rom.copyTo && rom.copyTo.win32;
    if (copyTo && !isDir) {
      const target = resolvePlaceholders(copyTo, base, picked);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      if (rom.format === 'z64') fs.writeFileSync(target, toZ64(fs.readFileSync(picked)));
      else fs.copyFileSync(picked, target);
      steps.push(`Cópia colocada em ${target}`);
      romPath = target;
    }
    const p = rom.path || {};
    if (p.config) {
      const tpl = typeof p.config.file === 'string' ? p.config.file : p.config.file.win32;
      if (tpl) { const f = resolvePlaceholders(tpl, base, picked); writeConfigValue(f, p.config.key, picked); steps.push(`Configuração escrita em ${path.basename(f)}`); }
    }
    for (const st of p.settings || []) {
      const tpl = typeof st.file === 'string' ? st.file : st.file.win32;
      if (!tpl) continue;
      const f = resolvePlaceholders(tpl, base, picked);
      if (st.seedFrom && !fs.existsSync(f)) { const seed = resolvePlaceholders(st.seedFrom, base, picked); if (fs.existsSync(seed)) fs.copyFileSync(seed, f); }
      for (const [k, v] of Object.entries(st.values || {})) writeConfigValue(f, [k], v);
    }
    if (p.arg) args = p.arg.map((a) => a.replace(/\{rom\}/g, picked));
    if (p.env) for (const [k, v] of Object.entries(p.env)) env[k] = String(v).replace(/\{rom\}/g, picked);
    if (p.installer) {
      const [prog, ...rest] = p.installer;
      const exe = prog === '{exe}' ? rec.exe : (walkFind(rec.path, prog.toLowerCase() + '.exe', 4) || walkFind(rec.path, prog.toLowerCase(), 4));
      if (!exe) throw new Error(`Não encontrei o preparador ${prog} na pasta do jogo.`);
      events.emit('progress', { id, phase: 'prepare', message: 'Preparando o jogo com a sua cópia… (pode levar alguns minutos)' });
      const code = await new Promise((r) => { const c = spawn(exe, rest.map((a) => a.replace(/\{rom\}/g, picked)), { cwd: path.dirname(exe), stdio: 'ignore', windowsHide: true }); c.on('exit', r); c.on('error', () => r(-1)); });
      if (code !== 0) throw new Error(`O preparador terminou com erro (código ${code}).`);
      steps.push('Jogo preparado com a sua cópia.');
    }
  } else if (files) {
    const how = files.how;
    const bootArgs = String((e.boot && e.boot.args) || '').trim();
    if (how === 'flag') {
      args = [...(bootArgs ? bootArgs.split(/\s+/) : []), ...(files.flag ? [files.flag] : []), picked];
      steps.push('O jogo vai abrir com a sua cópia na linha de comando.');
    } else if (how === 'env' && files.env) {
      env[files.env] = picked;
      steps.push(`A cópia vai pela variável ${files.env}.`);
    } else if (how === 'folder' && files.folder && !files.folder.includes('..')) {
      const into = path.join(rec.path, files.folder);
      fs.mkdirSync(into, { recursive: true });
      const contains = Array.isArray(files.contains) ? files.contains : [];
      if (isDir) {
        fs.cpSync(picked, into, { recursive: true, force: true });
      } else if (/\.iso$/i.test(picked) && (files.extract === 'iso9660' || contains.some((c) => /system\.cnf/i.test(c)))) {
        await extract(picked, into);
      } else if (/\.iso$/i.test(picked) && (files.extract === 'xdvdfs' || contains.some((c) => /default\.xex|default\.xbe/i.test(c)))) {
        throw new Error('Esse jogo precisa dos arquivos do disco já extraídos (imagem de Xbox). Extraia a ISO com o xdvdfs e escolha a pasta.');
      } else {
        const name = contains.length === 1 && contains[0].includes('.') ? contains[0] : path.basename(picked);
        fs.copyFileSync(picked, path.join(into, name));
      }
      if (contains.length && !contains.every((c) => /[*]/.test(c) || fs.existsSync(path.join(into, c)))) warnings.push(`Não encontrei ${contains.join(', ')} na pasta. Confira se escolheu a cópia certa.`);
      steps.push(`Arquivos do jogo colocados em ${into}`);
    } else {
      steps.push('O próprio jogo vai pedir o arquivo na primeira vez que abrir. Guardei o caminho para você achar fácil.');
    }
  }

  setInstall(id, { romPath: picked, romConfigured: true, args: args ? quoteArgs(args) : (rec.args || ''), env });
  return { ok: true, steps, warnings };
}

function setExe(id, exe) { return setInstall(id, { exe, exeManual: true }); }

/* ------------------------ Para a biblioteca do Orbita ------------------------ */
function libraryItems() {
  const out = [];
  const cat = (catalogMem && catalogMem.apps) || simplify(readJson(cacheFile()));
  for (const rec of Object.values(installs())) {
    if (!rec.path || !fs.existsSync(rec.path)) continue;
    const e = cat.find((a) => a.id === rec.id) || {};
    out.push({
      sourceId: rec.id,
      name: rec.name || e.name,
      installed: !!rec.exe && fs.existsSync(rec.exe),
      installDir: rec.path,
      platform: e.platform || guessPlatform(e),
      launch: { type: 'exe', target: rec.exe || '', args: rec.args || '', workingDir: rec.exe ? path.dirname(rec.exe) : rec.path, env: rec.env || {} },
      meta: { description: e.description || e.blurb || '', genres: e.genre ? [cap(e.genre)] : [], developer: e.author || '' },
      extra: { art: { cover: e.cover, hero: e.hero, logo: e.logo, icon: e.icon }, recompId: rec.id, version: rec.version }
    });
  }
  return out;
}

function guessPlatform(e) {
  const s = `${e.name || ''} ${e.game || ''} ${e.repo || ''}`.toLowerCase();
  if (/xbox 360|rexglue|xenon|\bx360\b/.test(s)) return 'Xbox 360';
  if (/gamecube|twilight|dusk|melee|wind waker|prime/.test(s)) return 'GameCube';
  if (/\bps2\b|playstation 2|tenkaichi/.test(s)) return 'PlayStation 2';
  if (/\bps4\b|bloodborne|nitro-fueled|second son|colossus/.test(s)) return 'PlayStation 4';
  if (/\bps1\b|psx|symphony|crash|silent hill|spyro/.test(s)) return 'PlayStation';
  if (/64|n64|zelda|banjo|mario|kart|star ?fox|dk64|perfect dark/.test(s)) return 'Nintendo 64';
  return 'PC';
}
function cap(s) { return String(s).charAt(0).toUpperCase() + String(s).slice(1); }

/** Estado de cada item do catálogo para a interface */
async function listing(force) {
  const c = await catalog(force);
  const ins = installs();
  const rl = readJson(path.join(rlDataDir(), 'library.json'));
  const rlInstalled = (rl && rl.installed) || {};
  return {
    from: c.from, updated: c.updated,
    apps: c.apps.map((a) => {
      const r = ins[a.id];
      return Object.assign({}, a, {
        installed: !!(r && r.path && fs.existsSync(r.path)),
        update: !!(r && a.tag && r.tag && r.tag !== a.tag),
        installedVersion: r ? r.version : '',
        inRecompLauncher: !!rlInstalled[a.id],
        romConfigured: !!(r && r.romConfigured),
        hasSetup: !!(metaFor(a) || (a.boot && a.boot.files && ['flag', 'env', 'folder'].includes(a.boot.files.how))),
        boot: undefined
      });
    })
  };
}

module.exports = { init, catalog, listing, install, uninstall, download, extract, romInfo, configureRom, setExe, installs, libraryItems, events, rlDataDir, pickAsset, toZ64, resolvePlaceholders, writeConfigValue, metaFor, simplify };
