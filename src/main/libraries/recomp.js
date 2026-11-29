'use strict';
/**
 * Integração com o N64Recomp Launcher / GitHub Launcher (SirDiabo) e afins.
 * Estrutura: <pastaDoLauncher>/apps.json (ou games.json legado), settings.json (AppsPath),
 * jogos instalados em <AppsPath ou pastaDoLauncher\Apps>\<folderName>\ com selected_executable.txt opcional.
 */
const fs = require('fs');
const path = require('path');
const w = require('../util/win');

const RECOMP_EXE_HINT = /(recomp|recompiled|unleashed|n64|launcher)/i;

function readJsonSafe(f) { try { return JSON.parse(w.readText(f)); } catch (_) { return null; } }

function launcherExe(dir) {
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => /\.exe$/i.test(f)); } catch (_) { return null; }
  const pref = files.find((f) => /n64recomplauncher|githublauncher|recomplauncher/i.test(f)) || files.find((f) => /launcher/i.test(f)) || files[0];
  return pref ? path.join(dir, pref) : null;
}

function listApps(dir) {
  const apps = [];
  for (const f of ['apps.json', 'games.json', 'app_catalog_cache.json']) {
    const data = readJsonSafe(path.join(dir, f));
    if (!data) continue;
    const arrays = [];
    if (Array.isArray(data)) arrays.push(data);
    if (Array.isArray(data.apps)) arrays.push(data.apps);
    for (const s of ['standard', 'experimental', 'custom', 'games']) if (Array.isArray(data[s])) arrays.push(data[s]);
    for (const arr of arrays) {
      for (const a of arr) {
        if (!a || !(a.folderName || a.installPath)) continue;
        if (apps.some((x) => (x.repository || x.folderName) === (a.repository || a.folderName))) continue;
        apps.push({
          name: a.name || a.folderName, repository: a.repository || '', folderName: a.folderName || '',
          installPath: a.installPath || '', icon: a.appIconUrl || a.gameIconUrl || a.customDefaultIconUrl || null
        });
      }
    }
  }
  return apps;
}

function pickExe(gameDir, name) {
  const sel = path.join(gameDir, 'selected_executable.txt');
  if (w.exists(sel)) {
    const p = (w.readText(sel) || '').trim();
    if (p) {
      const abs = path.isAbsolute(p) ? p : path.join(gameDir, p);
      if (w.exists(abs)) return abs;
    }
  }
  return w.findMainExe(gameDir, name, 3);
}

async function importRecomp(cfg) {
  const dir = cfg.launcherDir;
  if (!dir || !w.exists(dir)) return { items: [], found: false };
  const lset = readJsonSafe(path.join(dir, 'settings.json')) || {};
  const appsFolder = lset.AppsPath && w.exists(lset.AppsPath) ? lset.AppsPath : path.join(dir, 'Apps');
  const exeLauncher = launcherExe(dir);
  const apps = listApps(dir);
  const items = [];
  const seenDirs = new Set();

  const add = (name, gameDir, extra) => {
    if (!w.exists(gameDir) || seenDirs.has(gameDir.toLowerCase())) return;
    const exe = pickExe(gameDir, name);
    if (!exe) return;
    seenDirs.add(gameDir.toLowerCase());
    const useLauncher = cfg.launchMode === 'launcher' && exeLauncher && extra && extra.name;
    items.push({
      sourceId: (extra && extra.repository) || path.basename(gameDir),
      name: prettify(name),
      installed: true,
      installDir: gameDir,
      platform: guessPlatform(name, extra && extra.repository),
      launch: useLauncher
        ? { type: 'exe', target: exeLauncher, args: `--run "${extra.name}"`, workingDir: dir, trackDir: gameDir }
        : { type: 'exe', target: exe, workingDir: path.dirname(exe) },
      extra: { recomp: Object.assign({ exe, launcher: exeLauncher }, extra || {}) }
    });
  };

  for (const a of apps) {
    const gameDir = a.installPath || path.join(appsFolder, a.folderName);
    add(a.name, gameDir, a);
  }
  // Pastas instaladas que não estão no apps.json
  try {
    for (const e of fs.readdirSync(appsFolder, { withFileTypes: true })) {
      if (e.isDirectory()) add(e.name, path.join(appsFolder, e.name), null);
    }
  } catch (_) { /* ignore */ }

  return { items, found: true };
}

function prettify(n) {
  return String(n).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function guessPlatform(name, repo) {
  const s = `${name} ${repo || ''}`.toLowerCase();
  if (/unleashed|xenon|xbox ?360|rexglue|budokai|skate ?3/.test(s)) return 'Xbox 360';
  if (/gamecube|wind ?waker|animal crossing|dusk|twilight/.test(s)) return 'GameCube';
  if (/ps2|playstation 2|vice city stories/.test(s)) return 'PlayStation 2';
  if (/ps1|psx|playstation/.test(s)) return 'PlayStation';
  if (/snes|super nintendo/.test(s)) return 'SNES';
  return 'Nintendo 64';
}

module.exports = { importRecomp, RECOMP_EXE_HINT };
