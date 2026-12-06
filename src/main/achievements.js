// Conquistas: Steam (Steam Web API) e RetroAchievements (jogos de emulador).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const EventEmitter = require('events');
const http = require('./util/http');

const events = new EventEmitter();
let store = null; let dataRoot = ''; let log = () => {};
function init(c) { store = c.store; dataRoot = c.dataRoot; log = c.log || log; }

const cfg = () => {
  const s = store.getSettings();
  return { steam: s.integrations.steam || {}, ra: (s.achievements && s.achievements.ra) || {}, lang: s.general.language === 'en' ? 'english' : (s.metadata.language || 'brazilian') };
};

/* ================================= STEAM ================================= */
let steamIdCache = null;
async function steamId() {
  const c = cfg().steam;
  if (c.steamId) return c.steamId;
  if (steamIdCache) return steamIdCache;
  try {
    const st = require('./libraries/steam');
    const p = await st.findSteamPath(c);
    steamIdCache = p && st.detectSteamId ? st.detectSteamId(p) : null;
  } catch (_) { steamIdCache = null; }
  return steamIdCache;
}

async function fetchSteam(g) {
  const c = cfg();
  const key = c.steam.apiKey;
  const sid = await steamId();
  if (!key || !sid) return { error: 'Configure a chave da Steam Web API (Configurações › Lojas e bibliotecas)' };
  const appid = String(g.sourceId).replace(/\D/g, '');
  const base = 'https://api.steampowered.com/ISteamUserStats';
  let schema = [];
  try {
    const sj = await http.json(`${base}/GetSchemaForGame/v2/?key=${encodeURIComponent(key)}&appid=${appid}&l=${c.lang}`, { timeout: 20000 });
    schema = (sj.game && sj.game.availableGameStats && sj.game.availableGameStats.achievements) || [];
  } catch (e) { if (e.status === 403) return { error: 'A Steam recusou a chave da Web API' }; }
  if (!schema.length) return { none: true };
  let mine = [];
  try {
    const pj = await http.json(`${base}/GetPlayerAchievements/v1/?key=${encodeURIComponent(key)}&steamid=${sid}&appid=${appid}&l=${c.lang}`, { timeout: 20000 });
    mine = (pj.playerstats && pj.playerstats.achievements) || [];
  } catch (e) {
    if (e.status === 403 || e.status === 400) return { error: 'Perfil da Steam privado: deixe “Detalhes de jogos” como público para ver as conquistas' };
    throw e;
  }
  const got = new Map(mine.map((a) => [a.apiname, a]));
  const list = schema.map((a) => {
    const m = got.get(a.name) || {};
    return { id: a.name, name: a.displayName || a.name, desc: a.description || '', icon: a.icon || '', iconLocked: a.icongray || a.icon || '', hidden: !!a.hidden, unlocked: !!m.achieved, date: m.unlocktime ? m.unlocktime * 1000 : 0 };
  });
  return { source: 'steam', total: list.length, unlocked: list.filter((a) => a.unlocked).length, list, url: `https://steamcommunity.com/profiles/${sid}/stats/${appid}/achievements/` };
}

/* ============================ RETROACHIEVEMENTS ============================ */
const RA_CONSOLES = {
  genesis: 1, n64: 2, snes: 3, gb: 4, gba: 5, gbc: 6, nes: 7, pce: 8, segacd: 9, '32x': 10, mastersystem: 11, psx: 12,
  gamegear: 15, gc: 16, nds: 18, ps2: 21, atari2600: 25, arcade: 27, neogeo: 27, saturn: 39, dreamcast: 40, psp: 41, wii: 19, '3ds': 62
};
const RA = 'https://retroachievements.org/API';
const raCacheFile = (id) => path.join(dataRoot, 'cache', `retroachievements-${id}.json`);

async function raGameList(consoleId) {
  const f = raCacheFile(consoleId);
  try { const c = JSON.parse(fs.readFileSync(f, 'utf8')); if (Date.now() - c.at < 7 * 86400e3) return c.list; } catch (_) { /* busca de novo */ }
  const list = await http.json(`${RA}/API_GetGameList.php?y=${encodeURIComponent(cfg().ra.apiKey)}&i=${consoleId}&f=1&h=1`, { timeout: 45000 });
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify({ at: Date.now(), list: (list || []).map((g) => ({ id: g.ID, title: g.Title, hashes: (g.Hashes || []).map((x) => String(x).toLowerCase()) })) }));
  return JSON.parse(fs.readFileSync(f, 'utf8')).list;
}

/** Hash do jeito do RetroAchievements para cartuchos (sem cabeçalhos de copiadora). Discos e .zip: null. */
function romHash(file, platformId) {
  try {
    if (!file || /\.(zip|7z|chd|cue|iso|m3u|rvz|cso|pbp|gdi|cdi)$/i.test(file)) return null;
    if (['psx', 'ps2', 'psp', 'segacd', 'saturn', 'dreamcast', 'gc', 'wii', '3ds', 'arcade', 'neogeo'].includes(platformId)) return null;
    const st = fs.statSync(file);
    if (st.size > 64 * 1024 * 1024) return null;
    let buf = fs.readFileSync(file);
    if (platformId === 'nes' && buf.slice(0, 4).toString('latin1') === 'NES\x1a') buf = buf.slice(16);
    else if (platformId === 'snes' && buf.length % 8192 === 512) buf = buf.slice(512);
    else if (platformId === 'pce' && buf.length % 131072 === 512) buf = buf.slice(512);
    else if (platformId === 'n64') { try { buf = require('./recompstore').toZ64(buf); } catch (_) { return null; } }
    else if (platformId === 'nds') return null; // o DS usa um hash especial (cabeçalho + binários)
    return crypto.createHash('md5').update(buf).digest('hex');
  } catch (_) { return null; }
}

async function findRaGame(g) {
  const plat = (g.extra && g.extra.platformId) || '';
  const consoleId = RA_CONSOLES[plat];
  if (!consoleId) return null;
  if (g.extra && g.extra.raGameId) return g.extra.raGameId;
  const list = await raGameList(consoleId);
  const rom = g.launch && g.launch.romPath;
  const hash = romHash(rom, plat);
  if (hash) { const hit = list.find((x) => x.hashes.includes(hash)); if (hit) return hit.id; }
  const { similar } = require('./hltb');
  const clean = (s) => String(s || '').replace(/\s*[([][^)\]]*[)\]]/g, '').replace(/~[^~]*~/g, '').trim();
  let best = null;
  for (const x of list) {
    if (/^~(hack|homebrew|prototype|demo|unlicensed|test kit)~/i.test(x.title)) continue;
    const s = similar(g.name, clean(x.title));
    if (!best || s > best.s) best = { s, id: x.id };
  }
  return best && best.s >= 0.85 ? best.id : null;
}

async function fetchRa(g) {
  const c = cfg().ra;
  if (!c.user || !c.apiKey) return { error: 'Configure o RetroAchievements (Configurações › Conquistas)' };
  const gameId = await findRaGame(g);
  if (!gameId) return { none: true };
  const j = await http.json(`${RA}/API_GetGameInfoAndUserProgress.php?y=${encodeURIComponent(c.apiKey)}&u=${encodeURIComponent(c.user)}&g=${gameId}`, { timeout: 30000 });
  const ach = Object.values((j && j.Achievements) || {}).sort((a, b) => (a.DisplayOrder || 0) - (b.DisplayOrder || 0) || a.ID - b.ID);
  if (!ach.length) return { none: true, raGameId: gameId };
  const hard = c.hardcore === true;
  const list = ach.map((a) => {
    const d = hard ? a.DateEarnedHardcore : (a.DateEarned || a.DateEarnedHardcore);
    return {
      id: String(a.ID), name: a.Title, desc: a.Description || '', points: a.Points || 0,
      icon: `https://media.retroachievements.org/Badge/${a.BadgeName}.png`, iconLocked: `https://media.retroachievements.org/Badge/${a.BadgeName}_lock.png`,
      unlocked: !!d, date: d ? Date.parse(String(d).replace(' ', 'T') + 'Z') || 0 : 0, hardcore: !!a.DateEarnedHardcore
    };
  });
  return {
    source: 'ra', total: list.length, unlocked: list.filter((a) => a.unlocked).length, list, raGameId: gameId,
    points: list.filter((a) => a.unlocked).reduce((s, a) => s + a.points, 0), pointsTotal: list.reduce((s, a) => s + a.points, 0),
    url: `https://retroachievements.org/game/${gameId}`
  };
}

/* ================================== FILA ================================== */
function supported(g) {
  if (!g) return false;
  const c = cfg();
  if (g.source === 'steam') return !!c.steam.apiKey;
  if (g.source === 'emulator') return !!(c.ra.user && c.ra.apiKey && RA_CONSOLES[(g.extra && g.extra.platformId) || '']);
  return false;
}

const queue = [];
let running = false;
function enqueue(ids, { force = false, maxAge = 6 * 3600e3 } = {}) {
  for (const id of ids) {
    const g = store.getGame(id);
    if (!supported(g)) continue;
    const a = g.achievements;
    if (!force && a && a.checked && Date.now() - a.checked < (a.none ? 7 * 86400e3 : maxAge)) continue;
    if (!queue.includes(id)) queue.push(id);
  }
  run();
  return queue.length;
}

async function run() {
  if (running) return;
  running = true;
  let done = 0;
  try {
    while (queue.length) {
      const id = queue.shift();
      const g = store.getGame(id);
      if (!g) continue;
      try {
        const r = g.source === 'steam' ? await fetchSteam(g) : await fetchRa(g);
        if (r.error) {
          log(`Conquistas: ${g.name}: ${r.error}`);
          events.emit('error', r.error);
          // Conta não configurada ou recusada: tira da fila os outros jogos da mesma origem
          if (/configure|recusou|privado/i.test(r.error)) { const left = queue.filter((x) => { const o = store.getGame(x); return o && o.source !== g.source; }); queue.length = 0; queue.push(...left); }
          continue;
        }
        const patch = { achievements: Object.assign({ checked: Date.now() }, r.none ? { none: true, total: 0, unlocked: 0, list: [] } : r) };
        if (r.raGameId) patch.extra = { raGameId: r.raGameId };
        delete patch.achievements.raGameId;
        store.updateGame(id, patch);
        events.emit('updated', id);
      } catch (e) { log(`Conquistas: erro em "${g.name}": ${e.message}`); }
      done++;
      events.emit('progress', { done, left: queue.length, name: g.name });
      await new Promise((r) => setTimeout(r, 400));
    }
  } finally { running = false; events.emit('progress', { done, left: 0, finished: true }); }
}

/** Testa a conta do RetroAchievements. */
async function testRa(user, apiKey) {
  try {
    const j = await http.json(`${RA}/API_GetUserProfile.php?y=${encodeURIComponent(apiKey)}&u=${encodeURIComponent(user)}`, { timeout: 20000 });
    if (!j || !j.User) return { ok: false, reason: 'Usuário não encontrado' };
    return { ok: true, user: j.User, points: j.TotalPoints || 0, avatar: j.UserPic ? `https://media.retroachievements.org${j.UserPic}` : '' };
  } catch (e) { return { ok: false, reason: e.status === 401 || e.status === 403 ? 'Chave da API recusada' : e.message }; }
}

module.exports = { init, enqueue, supported, events, testRa, romHash, RA_CONSOLES };
