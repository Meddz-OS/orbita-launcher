'use strict';
const { spawn, execFile } = require('child_process');
const path = require('path');
const EventEmitter = require('events');
const w = require('./util/win');
const emulators = require('./emulators');

let shell = null;
try { shell = require('electron').shell; } catch (_) { /* node */ }

const events = new EventEmitter();
const sessions = new Map(); // id -> session

function spawnDetached(exe, args, cwd, env) {
  const opts = { cwd: cwd && w.exists(cwd) ? cwd : path.dirname(exe), detached: true, stdio: 'ignore', windowsHide: false };
  if (env && Object.keys(env).length) opts.env = Object.assign({}, process.env, env);
  if (w.IS_WIN && args) {
    opts.windowsVerbatimArguments = true;
    opts.argv0 = `"${exe}"`;
    return spawn(exe, [args], opts);
  }
  return spawn(exe, args ? splitArgs(args) : [], opts);
}

function splitArgs(s) {
  const out = []; let cur = ''; let q = false;
  for (const c of String(s)) {
    if (c === '"') { q = !q; continue; }
    if (c === ' ' && !q) { if (cur) out.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (cur) out.push(cur);
  return out;
}

async function processesInDir(dir) {
  if (!w.IS_WIN || !dir) return [];
  const d = dir.replace(/'/g, "''").replace(/\\+$/, '') + '\\';
  const out = await w.ps(`Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith('${d}', [System.StringComparison]::OrdinalIgnoreCase) } | Select-Object -ExpandProperty Id`, { timeout: 15000 });
  return out.split(/\s+/).map((x) => parseInt(x, 10)).filter(Boolean);
}

async function launch(store, id) {
  const game = store.getGame(id);
  if (!game) throw new Error('Jogo não encontrado');
  if (sessions.has(id)) return { ok: true, already: true };
  const s = store.getSettings();
  const L = game.launch || {};
  let child = null;
  let trackDir = L.trackDir || (L.type !== 'emulator' ? game.installDir : '');

  try {
    if (!game.installed && L.url) {
      await openUrl(L.url);
      return { ok: true, installing: true };
    }
    if (L.type === 'url') {
      await openUrl(L.url);
    } else if (L.type === 'emulator') {
      // Emulador escolhido só para este jogo (Y › Emulador e core) vale mais que o da pasta de ROMs
      const ov = game.emuOverride || {};
      const emu = (s.emulators || []).find((e) => e.id === (ov.emulatorId || L.emulatorId));
      if (!emu || !emu.exe) throw new Error('Emulador não configurado para este jogo. Edite o jogo ou vá em Configurações › Emuladores.');
      if (!w.exists(emu.exe)) throw new Error(`Executável do emulador não encontrado: ${emu.exe}`);
      if (!w.exists(L.romPath)) throw new Error(`ROM não encontrada: ${L.romPath}`);
      const noConfirm = ((s.general || {}).closeHotkey || {}).noConfirm !== false;
      if (noConfirm) {
        try {
          const changed = require('./exitprep').prepare(emu.presetId, emu.exe);
          changed.forEach((f) => events.emit('log', `Confirmação de saída desligada em ${f} (cópia do original em ${f}.orbita-bak)`));
        } catch (_) { /* ignora */ }
      }
      const cmd = emulators.buildCommand(emu, game, { noConfirm });
      child = spawnDetached(cmd.exe, cmd.args, cmd.cwd);
      trackDir = '';
    } else {
      const target = L.target;
      if (!target) throw new Error('Nenhum executável definido. Edite o jogo para escolher o arquivo.');
      if (/^[a-z][a-z0-9+.-]*:\/\//i.test(target)) { await openUrl(target); }
      else if (/\.(lnk|url|bat|cmd)$/i.test(target)) {
        if (shell) { const err = await shell.openPath(target); if (err) throw new Error(err); }
        trackDir = trackDir || path.dirname(target);
      } else {
        if (!w.exists(target)) throw new Error(`Arquivo não encontrado: ${target}`);
        child = spawnDetached(target, L.args, L.workingDir, L.env);
        trackDir = trackDir || path.dirname(target);
      }
    }
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }

  const session = { id, start: Date.now(), firstSeen: null, lastSeen: null, child, trackDir, timer: null, done: false };
  sessions.set(id, session);
  store.updateGame(id, { lastPlayed: Date.now() });
  events.emit('started', { id, name: game.name, pid: child && child.pid, trackDir, installDir: game.installDir || '', exe: (game.launch && game.launch.type === 'emulator' ? (((store.getSettings().emulators || []).find((e) => e.id === ((game.emuOverride || {}).emulatorId || game.launch.emulatorId)) || {}).exe) : game.launch && game.launch.exe) || '' });

  if (child) {
    child.on('error', () => finish(store, session));
    child.on('exit', () => {
      const lived = Date.now() - session.start;
      session.child = null;
      if (lived < 20000 && session.trackDir) poll(store, session); // era só um bootstrap/launcher
      else { session.lastSeen = Date.now(); session.firstSeen = session.firstSeen || session.start; finish(store, session); }
    });
    session.firstSeen = Date.now();
    child.unref();
  } else {
    poll(store, session);
  }
  return { ok: true };
}

function poll(store, session) {
  const tick = async () => {
    if (session.done) return;
    const pids = session.trackDir ? await processesInDir(session.trackDir) : [];
    const now = Date.now();
    if (pids.length) {
      session.firstSeen = session.firstSeen || now;
      session.lastSeen = now;
      session.misses = 0;
    } else if (session.firstSeen) {
      session.misses = (session.misses || 0) + 1;
      if (session.misses >= 2) return finish(store, session);
    } else if (now - session.start > 240000 || !w.IS_WIN || !session.trackDir) {
      return finish(store, session); // nunca apareceu
    }
    session.timer = setTimeout(tick, 5000);
  };
  session.timer = setTimeout(tick, 4000);
}

function finish(store, session) {
  if (session.done) return;
  session.done = true;
  clearTimeout(session.timer);
  sessions.delete(session.id);
  const secs = session.firstSeen && session.lastSeen ? Math.max(0, Math.round((session.lastSeen - session.firstSeen) / 1000)) : 0;
  const g = store.getGame(session.id);
  if (g) {
    store.updateGame(session.id, {
      playtime: (g.playtime || 0) + secs,
      lastPlayed: Date.now(),
      playCount: (g.playCount || 0) + (secs > 0 ? 1 : 0)
    });
  }
  events.emit('stopped', { id: session.id, seconds: secs });
}

async function openUrl(url) {
  if (/^shell:/i.test(url)) {
    spawn('explorer.exe', [url], { detached: true, stdio: 'ignore' }).unref();
    return;
  }
  if (shell) await shell.openExternal(url);
}

function taskkill(pids, force) {
  return new Promise((resolve) => {
    const args = [];
    pids.forEach((p) => args.push('/PID', String(p)));
    args.push('/T');
    if (force) args.push('/F');
    try { execFile('taskkill.exe', args, { windowsHide: true }, () => resolve()); } catch (_) { resolve(); }
  });
}
/** Quais destes PIDs ainda existem (tasklist é bem mais rápido que o PowerShell). */
function pidsAlive(pids) {
  if (!pids.length) return Promise.resolve([]);
  if (!w.IS_WIN) return Promise.resolve(pids.filter((p) => { try { process.kill(p, 0); return true; } catch (_) { return false; } }));
  return new Promise((resolve) => {
    execFile('tasklist.exe', ['/FO', 'CSV', '/NH'], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, out) => {
      if (err) return resolve(pids);
      const live = new Set();
      String(out).split(/\r?\n/).forEach((l) => { const m = l.match(/^"[^"]*","(\d+)"/); if (m) live.add(parseInt(m[1], 10)); });
      resolve(pids.filter((p) => live.has(p)));
    });
  });
}
/** Processos abertos: [{pid, name}] via tasklist. */
function listProcesses() {
  return new Promise((resolve) => {
    execFile('tasklist.exe', ['/FO', 'CSV', '/NH'], { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, out) => {
      if (err) return resolve([]);
      resolve(String(out).split(/\r?\n/).map((l) => { const m = l.match(/^"([^"]*)","(\d+)"/); return m ? { name: m[1], pid: parseInt(m[2], 10) } : null; }).filter(Boolean));
    });
  });
}
async function sessionPids(s) {
  const pids = [];
  if (s.child && s.child.pid) pids.push(s.child.pid);
  if (s.trackDir) { try { pids.push(...await processesInDir(s.trackDir)); } catch (_) { /* ignore */ } }
  return [...new Set(pids)];
}

/**
 * Fecha o jogo. Com graceful, pede para a janela fechar (o emulador pode salvar a memória
 * do cartucho e as configurações) e só força depois de alguns segundos.
 */
async function stop(id, opts = {}) {
  const s = sessions.get(id);
  if (!s) return false;
  try {
    let pids = await sessionPids(s);
    if (opts.graceful && w.IS_WIN && pids.length) {
      await taskkill(pids, false);
      // Espera até ~2,5 s o emulador fechar sozinho (salvando), conferindo a cada 150 ms
      for (let i = 0; i < 17 && !s.done; i++) {
        await new Promise((r) => setTimeout(r, 150));
        const alive = await pidsAlive(pids);
        if (!alive.length) { pids = []; break; }
      }
      if (s.done) return true;
      pids = await sessionPids(s);
    }
    if (pids.length) {
      if (w.IS_WIN) await taskkill(pids, true);
      else pids.forEach((p) => { try { process.kill(p); } catch (_) { /* ignore */ } });
    }
  } catch (_) { /* ignore */ }
  return true;
}

/** Fecha emuladores conhecidos que estejam abertos (mesmo fora do Orbita). Devolve os nomes fechados. */
async function closeEmulators(configured, presets) {
  if (!w.IS_WIN) return [];
  const list = await listProcesses();
  const names = configured.map((e) => path.basename(e.exe || '').toLowerCase()).filter(Boolean);
  const hits = list.filter((p) => !/^orbita\.exe$/i.test(p.name) && (names.includes(p.name.toLowerCase()) || presets.some((x) => x.exe && x.exe.test(p.name))));
  if (!hits.length) return [];
  const pids = hits.map((h) => h.pid);
  await taskkill(pids, false);
  let alive = pids;
  for (let i = 0; i < 17 && alive.length; i++) { await new Promise((r) => setTimeout(r, 150)); alive = await pidsAlive(alive); }
  if (alive.length) await taskkill(alive, true); // ainda aberto (ex.: janela de "tem certeza?"): força
  return [...new Set(hits.map((h) => h.name))];
}

function running() { return [...sessions.keys()]; }
function sessionStart(id) { const s = sessions.get(id); return s ? s.start : 0; }
function sessionInfo(id) { const s = sessions.get(id); return s ? { pid: s.child && s.child.pid, trackDir: s.trackDir || '' } : {}; }

async function power(mode) {
  if (!w.IS_WIN) return false;
  if (mode === 'shutdown') w.run('shutdown.exe', ['/s', '/t', '0']);
  else if (mode === 'restart') w.run('shutdown.exe', ['/r', '/t', '0']);
  else if (mode === 'sleep') w.run('rundll32.exe', ['powrprof.dll,SetSuspendState', '0,1,0']);
  return true;
}

module.exports = { launch, stop, running, sessionStart, sessionInfo, closeEmulators, power, events };
