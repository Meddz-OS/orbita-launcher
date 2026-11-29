'use strict';
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const IS_WIN = process.platform === 'win32';

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, Object.assign({ windowsHide: true, maxBuffer: 64 * 1024 * 1024, timeout: 60000 }, opts), (err, stdout, stderr) => {
      resolve({ ok: !err, stdout: stdout ? stdout.toString() : '', stderr: stderr ? stderr.toString() : '', err });
    });
  });
}

/** Run a PowerShell script and return stdout. */
async function ps(script, opts = {}) {
  if (!IS_WIN) return '';
  const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command',
    '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8;' + script], opts);
  return r.stdout;
}

async function psJson(script, opts) {
  const out = (await ps(script, opts)).trim();
  if (!out) return [];
  try {
    const v = JSON.parse(out);
    return Array.isArray(v) ? v : [v];
  } catch (_) { return []; }
}

/**
 * Query the registry recursively. Returns { [keyPath]: { valueName: value } }
 */
function fullHive(key) {
  return key.replace(/^HKLM\\/i, 'HKEY_LOCAL_MACHINE\\').replace(/^HKCU\\/i, 'HKEY_CURRENT_USER\\');
}

// Uses PowerShell (UTF-8) instead of reg.exe so paths with accents (ex.: C:\Users\João) work.
async function regQuery(key, recursive = true) {
  if (!IS_WIN) return {};
  const full = fullHive(key).replace(/'/g, "''");
  const script = `$ErrorActionPreference='SilentlyContinue';
$base='Registry::${full}';
$items=@(Get-Item -LiteralPath $base);
${recursive ? "$items+=@(Get-ChildItem -LiteralPath $base -Recurse);" : ''}
$out=@{};
foreach($k in $items){ if(-not $k){continue}; $h=@{}; foreach($n in $k.GetValueNames()){ $v=$k.GetValue($n); if($v -is [byte[]]){$v=''}; $h[$n]=$v }; $out[$k.Name]=$h }
$out | ConvertTo-Json -Depth 4 -Compress`;
  const outText = (await ps(script)).trim();
  if (!outText) return {};
  try { return JSON.parse(outText) || {}; } catch (_) { return {}; }
}

async function regValue(key, name) {
  const r = await regQuery(key, false);
  const k = Object.keys(r)[0];
  return k ? r[k][name] : undefined;
}

/** Subkeys (direct children) with their values. */
async function regChildren(key) {
  const all = await regQuery(key, true);
  const res = [];
  const base = fullHive(key).replace(/\\+$/, '').toLowerCase();
  for (const [k, v] of Object.entries(all)) {
    const kl = k.toLowerCase();
    if (!kl.startsWith(base + '\\')) continue;
    const rest = k.slice(base.length + 1);
    if (rest.includes('\\')) continue;
    res.push({ key: k, name: rest, values: v });
  }
  return res;
}

function exists(p) { try { return !!p && fs.existsSync(p); } catch (_) { return false; } }

function readText(p) {
  try {
    const buf = fs.readFileSync(p);
    if (buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le').replace(/^﻿/, '');
    return buf.toString('utf8').replace(/^﻿/, '');
  } catch (_) { return null; }
}

const BAD_EXE = /(unins|uninst|setup|install|redist|vc_?redist|vcredist|dxsetup|directx|crash|report|launcherpatcher|ue4prereq|prereq|dotnet|helper|updater|update|config|easyanticheat|eac_|battleye|be_service|cleanup|touchup|activation|cefprocess|subprocess|unitycrash|notification|benchmark|server)/i;

/** Heuristic: pick the main executable inside a folder. */
function findMainExe(dir, nameHint = '', maxDepth = 3) {
  const cands = [];
  const walk = (d, depth) => {
    let ents;
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (depth < maxDepth && !/^(redist|_commonredist|directx|support|__installer|engine\\extras|prereq|vcredist|tools|docs|crashreport)/i.test(e.name)) walk(p, depth + 1);
      } else if (/\.exe$/i.test(e.name) && !BAD_EXE.test(e.name)) {
        let size = 0; try { size = fs.statSync(p).size; } catch (_) { /* */ }
        cands.push({ p, size, depth, name: e.name });
      }
    }
  };
  walk(dir, 0);
  if (!cands.length) return null;
  const hint = norm(nameHint);
  const score = (c) => {
    let s = Math.log10(c.size + 1) * 10 - c.depth * 6;
    const n = norm(c.name.replace(/\.exe$/i, ''));
    if (hint && (hint.includes(n) || n.includes(hint))) s += 40;
    if (/shipping|win64|x64/i.test(c.name)) s += 8;
    if (/launcher/i.test(c.name)) s -= 5;
    return s;
  };
  cands.sort((a, b) => score(b) - score(a));
  return cands[0].p;
}

function norm(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

function expandEnv(p) {
  return String(p || '').replace(/%([^%]+)%/g, (_, n) => process.env[n] || process.env[n.toUpperCase()] || `%${n}%`);
}

module.exports = { IS_WIN, run, ps, psJson, regQuery, regValue, regChildren, exists, readText, findMainExe, norm, expandEnv };
