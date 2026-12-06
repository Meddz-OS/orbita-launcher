'use strict';
const fs = require('fs');
const path = require('path');
const vdf = require('../util/vdf');
const w = require('../util/win');
const http = require('../util/http');

// Ferramentas/redistribuíveis que não são jogos
const SKIP_IDS = new Set(['228980', '250820', '1070560', '1391110', '1628350', '1493710', '1887720', '2180100', '961940', '1161040', '1580130', '858280', '1245040', '1826330']);
const SKIP_NAME = /(redistributable|steamworks common|proton|steam linux runtime|steamvr|dedicated server|soundtrack|sdk$|wallpaper engine)/i;

async function findSteamPath(cfg) {
  if (cfg.path && w.exists(cfg.path)) return cfg.path;
  const cands = [];
  const hkcu = await w.regValue('HKCU\\Software\\Valve\\Steam', 'SteamPath');
  if (hkcu) cands.push(hkcu.replace(/\//g, '\\'));
  const hklm = await w.regValue('HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath');
  if (hklm) cands.push(hklm);
  cands.push('C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam');
  return cands.find((p) => w.exists(path.join(p, 'steamapps'))) || null;
}

function libraryFolders(steamPath) {
  const res = [path.join(steamPath, 'steamapps')];
  const f = path.join(steamPath, 'steamapps', 'libraryfolders.vdf');
  const txt = w.readText(f);
  if (txt) {
    const data = vdf.parse(txt).libraryfolders || {};
    for (const v of Object.values(data)) {
      const p = typeof v === 'string' ? v : v && v.path;
      if (p) res.push(path.join(p.replace(/\\\\/g, '\\'), 'steamapps'));
    }
  }
  return [...new Set(res.map((p) => path.normalize(p).toLowerCase()))]
    .map((lp) => res.find((r) => path.normalize(r).toLowerCase() === lp))
    .filter((p) => w.exists(p));
}

function detectSteamId(steamPath) {
  const txt = w.readText(path.join(steamPath, 'config', 'loginusers.vdf'));
  if (!txt) return null;
  const users = vdf.parse(txt).users || {};
  let best = null;
  for (const [id, u] of Object.entries(users)) {
    if (!best || u.mostrecent === '1' || u.MostRecent === '1') best = id;
  }
  return best;
}

/** Local playtime from userdata/<accountid>/config/localconfig.vdf */
function localPlaytimes(steamPath, steamId64) {
  const out = {};
  try {
    const accounts = steamId64 ? [String(BigInt(steamId64) - 76561197960265728n)] : fs.readdirSync(path.join(steamPath, 'userdata'));
    for (const acc of accounts) {
      const txt = w.readText(path.join(steamPath, 'userdata', acc, 'config', 'localconfig.vdf'));
      if (!txt) continue;
      const root = vdf.parse(txt);
      const apps = (((((root.userlocalconfigstore || {}).software || {}).valve || {}).steam || {}).apps) || {};
      for (const [appid, a] of Object.entries(apps)) {
        const pt = parseInt(a.playtime || '0', 10) * 60;
        const lp = parseInt(a.lastplayed || '0', 10) * 1000;
        if (pt || lp) out[appid] = { playtime: Math.max(pt, (out[appid] || {}).playtime || 0), lastPlayed: Math.max(lp, (out[appid] || {}).lastPlayed || 0) };
      }
    }
  } catch (_) { /* ignore */ }
  return out;
}

async function importSteam(cfg) {
  const steamPath = await findSteamPath(cfg);
  const items = new Map();
  if (steamPath) {
    const steamId = cfg.steamId || detectSteamId(steamPath);
    const times = localPlaytimes(steamPath, steamId);
    for (const lib of libraryFolders(steamPath)) {
      let files = [];
      try { files = fs.readdirSync(lib).filter((f) => /^appmanifest_\d+\.acf$/i.test(f)); } catch (_) { /* */ }
      for (const f of files) {
        const txt = w.readText(path.join(lib, f));
        if (!txt) continue;
        const st = (vdf.parse(txt).appstate) || {};
        const appid = String(st.appid || f.match(/\d+/)[0]);
        const name = st.name || `Steam App ${appid}`;
        if (SKIP_IDS.has(appid) || SKIP_NAME.test(name)) continue;
        const installDir = st.installdir ? path.join(lib, 'common', st.installdir) : '';
        const t = times[appid] || {};
        items.set(appid, {
          sourceId: appid,
          name,
          installed: true,
          installDir,
          platform: 'PC',
          launch: { type: 'url', url: `steam://rungameid/${appid}` },
          playtime: t.playtime || 0,
          lastPlayed: t.lastPlayed || (parseInt(st.lastplayed || '0', 10) * 1000) || 0,
          meta: { steamAppId: appid },
          extra: { steamPath, sizeOnDisk: parseInt(st.sizeondisk || '0', 10) }
        });
      }
    }
  }

  // Jogos não instalados (requer chave da Steam Web API + SteamID64 público)
  if (cfg.importUninstalled && cfg.apiKey) {
    const steamId = cfg.steamId || (steamPath && detectSteamId(steamPath));
    if (steamId) {
      const url = `https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=${encodeURIComponent(cfg.apiKey)}&steamid=${steamId}&include_appinfo=1&include_played_free_games=1&format=json`;
      const data = await http.json(url).catch(() => null);
      const games = (data && data.response && data.response.games) || [];
      for (const g of games) {
        const appid = String(g.appid);
        if (SKIP_IDS.has(appid) || SKIP_NAME.test(g.name || '')) continue;
        const cur = items.get(appid);
        const playtime = (g.playtime_forever || 0) * 60;
        const lastPlayed = (g.rtime_last_played || 0) * 1000;
        if (cur) {
          cur.playtime = Math.max(cur.playtime, playtime);
          cur.lastPlayed = Math.max(cur.lastPlayed, lastPlayed);
        } else {
          items.set(appid, {
            sourceId: appid, name: g.name, installed: false, platform: 'PC',
            launch: { type: 'url', url: `steam://install/${appid}` },
            playtime, lastPlayed, meta: { steamAppId: appid }
          });
        }
      }
    }
  }
  return { items: [...items.values()], found: !!steamPath, steamPath };
}

module.exports = { importSteam, findSteamPath, detectSteamId };
