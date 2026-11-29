'use strict';
const EventEmitter = require('events');
const path = require('path');
const { sgdb, steam, igdb, libretro, wikipedia, steamInfo } = require('./sources');
const media = require('../media');
const emulators = require('../emulators');
const w = require('../util/win');

const events = new EventEmitter();
const KINDS_AUTO = ['cover', 'hero', 'logo', 'icon', 'wide'];

function needsMetadata(g) {
  if (g.metaFetched) return false;
  const m = g.media || {};
  return !m.cover || !m.hero || !m.logo || !(g.meta && g.meta.description);
}

function isPc(g) { return !g.platform || /^(pc|windows)$/i.test(g.platform); }

async function context(store, g, s) {
  const ctx = { steamAppId: g.meta.steamAppId || null, sgdbId: g.meta.sgdbId || null, details: null, igdbGame: null, igdbList: null };
  const src = s.metadata.sources;
  if (!ctx.steamAppId && isPc(g) && src.steam) {
    ctx.steamAppId = await steam.findAppId(g.name);
    if (ctx.steamAppId) store.updateGame(g.id, { meta: { steamAppId: ctx.steamAppId } });
  }
  if (!ctx.sgdbId && s.metadata.sgdbKey && src.sgdb) {
    const hit = await sgdb.findGame(s.metadata.sgdbKey, g.name, ctx.steamAppId);
    if (hit) { ctx.sgdbId = hit.id; store.updateGame(g.id, { meta: { sgdbId: hit.id } }); }
  }
  return ctx;
}

async function steamDetails(ctx, s) {
  if (ctx.details === null && ctx.steamAppId) ctx.details = (await steam.details(ctx.steamAppId, s.metadata.language || 'brazilian')) || false;
  return ctx.details || null;
}

async function igdbGame(ctx, s, g) {
  if (ctx.igdbList === null) ctx.igdbList = await igdb.search(s.metadata, g.name);
  if (!ctx.igdbGame) ctx.igdbGame = igdb.best(ctx.igdbList, g.name);
  return ctx.igdbGame;
}

/** Candidatos de arte em ordem de preferência (SteamGridDB primeiro). */
async function candidates(store, g, kind, ctx, s, { all = false } = {}) {
  const src = s.metadata.sources;
  const out = [];
  // Artes que vieram da própria fonte (catálogo de recomps, Hydra…)
  const own = g.extra && g.extra.art && g.extra.art[kind];
  const ownLabel = { recomps: 'Catálogo de recomps', recomplauncher: 'RecompLauncher', hydra: 'Hydra' }[g.source] || 'Fonte do jogo';
  const ownCand = own ? (/^https?:/i.test(own) ? { url: own, thumb: own, source: ownLabel } : { file: own, thumb: 'media://file/' + encodeURIComponent(own), source: ownLabel }) : null;
  const ownFirst = ownCand && ['recomps', 'recomplauncher'].includes(g.source);
  if (ownFirst) out.push(ownCand);
  // Capa horizontal: a oficial da Steam (header 460x215) vem antes da SteamGridDB
  const steamFirst = kind === 'wide' && src.steam && ctx.steamAppId;
  const pushSteam = async () => {
    const local = steam.localCache((g.extra && g.extra.steamPath) || await steamPathGuess(s), ctx.steamAppId);
    if (local[kind]) out.push({ file: local[kind], thumb: 'media://file/' + encodeURIComponent(local[kind]), source: 'Steam (cache local)', steam: true });
    const d = await steamDetails(ctx, s);
    for (const url of steam.cdnCandidates(ctx.steamAppId, kind, d)) out.push({ url, thumb: url, source: 'Steam', unverified: true, steam: true });
  };
  if (steamFirst) await pushSteam();
  if (src.sgdb && ctx.sgdbId && s.metadata.sgdbKey) {
    const list = await sgdb.assets(s.metadata.sgdbKey, ctx.sgdbId, kind, s.metadata);
    out.push(...(all ? list : list.slice(0, 3)));
  }
  if (src.steam && ctx.steamAppId && kind !== 'icon' && !steamFirst) await pushSteam();
  if (ownCand && !ownFirst) out.push(ownCand);
  const epicImg = g.extra && g.extra.epic && g.extra.epic.images;
  if (src.epic && epicImg && epicImg[kind]) out.push({ url: epicImg[kind], thumb: epicImg[kind], source: 'Epic Games' });
  if (src.igdb && s.metadata.igdbClientId && (kind === 'cover' || kind === 'hero')) {
    if (all) {
      const list = ctx.igdbList || await igdb.search(s.metadata, g.name);
      ctx.igdbList = list;
      for (const it of list.slice(0, 4)) out.push(...igdb.assets(it, kind));
    } else {
      out.push(...igdb.assets(await igdbGame(ctx, s, g), kind));
    }
  }
  if (src.libretro && !isPc(g) && (kind === 'cover' || kind === 'hero' || kind === 'wide')) {
    const plat = emulators.platformById((g.extra && g.extra.platformId) || '') ;
    const system = plat.libretro || (emulators.PLATFORMS.find((p) => p.name === g.platform) || {}).libretro;
    out.push(...await libretro.candidates(system, g.extra && g.extra.romFile, g.name, kind));
  }
  if (kind === 'video') {
    const vids = [];
    if (src.steam && ctx.steamAppId) {
      const d = await steamDetails(ctx, s);
      const q = s.metadata.videoQuality === 'max' ? 'max' : '480';
      for (const mv of (d && d.movies) || []) {
        const url = (mv.mp4 && (mv.mp4[q] || mv.mp4.max || mv.mp4['480'])) || (mv.webm && (mv.webm[q] || mv.webm.max || mv.webm['480']));
        if (url) vids.push({ url: url.replace(/^http:/, 'https:'), thumb: mv.thumbnail, source: 'Steam', title: mv.name, highlight: !!mv.highlight });
      }
    }
    vids.sort((a, b) => b.highlight - a.highlight);
    return all ? vids : vids.slice(0, 2);
  }
  if (kind === 'icon' && g.launch && g.launch.type === 'exe' && /\.exe$/i.test(g.launch.target || '')) {
    out.push({ exeIcon: g.launch.target, source: 'Ícone do executável' });
  }
  return out;
}

let cachedSteamPath;
async function steamPathGuess(s) {
  if (cachedSteamPath !== undefined) return cachedSteamPath;
  try { cachedSteamPath = await require('../libraries/steam').findSteamPath(s.integrations.steam); } catch (_) { cachedSteamPath = null; }
  return cachedSteamPath;
}

async function applyCandidate(store, id, kind, c) {
  if (c.file) return media.setFromSource(store, id, kind, { file: c.file });
  if (c.exeIcon) return exeIcon(store, id, kind, c.exeIcon);
  return media.downloadTo(store, id, kind, c.url);
}

async function exeIcon(store, id, kind, exe) {
  let app; try { app = require('electron').app; } catch (_) { return null; }
  const img = await app.getFileIcon(exe, { size: 'large' });
  const buf = img.toPNG();
  if (!buf || buf.length < 300) throw new Error('sem ícone');
  return media.writeKind(store, id, kind, buf, 'png');
}

async function processGame(store, id, opts = {}) {
  const s = store.getSettings();
  let g = store.getGame(id);
  if (!g) return;
  const ctx = await context(store, g, s);
  g = store.getGame(id);

  const kinds = opts.kinds || (s.metadata.downloadVideos ? [...KINDS_AUTO, 'video'] : KINDS_AUTO);
  for (const kind of kinds) {
    const has = g.media && g.media[kind];
    if (g.media && g.media[kind + 'User']) continue;
    if (has && !opts.force && !(opts.replace || []).includes(kind)) continue;
    if (kind === 'icon' && !opts.force && has) continue;
    const list = await candidates(store, g, kind, ctx, s);
    for (const c of list) {
      if (c.animated && !s.metadata.allowAnimated) continue;
      try { await applyCandidate(store, id, kind, c); if (kind === 'wide') store.updateGame(id, { media: { wideSteam: !!c.steam } }); break; } catch (_) { /* tenta o próximo */ }
    }
  }

  if (opts.kinds) { events.emit('game-updated', id); return; }
  // Informações (descrição, gêneros, desenvolvedora…)
  g = store.getGame(id);
  const locked = g.userEdited || {};
  if (s.metadata.downloadDescriptions && (!g.meta.description || opts.force) && !locked.description) {
    let info = null;
    if (s.metadata.sources.steam && ctx.steamAppId) info = steamInfo(await steamDetails(ctx, s));
    if ((!info || !info.description) && s.metadata.sources.igdb && s.metadata.igdbClientId) info = mergeInfo(info, igdb.toInfo(await igdbGame(ctx, s, g)));
    if ((!info || !info.description) && s.metadata.sources.wikipedia) {
      const wk = (await wikipedia.summary(g.name, 'pt')) || (await wikipedia.summary(g.name, 'en'));
      info = mergeInfo(info, wk);
    }
    if (info) store.updateGame(id, { meta: cleanInfo(info, g) });
  }
  store.updateGame(id, { metaFetched: Date.now() });
  events.emit('game-updated', id);
}

function mergeInfo(a, b) {
  if (!a) return b; if (!b) return a;
  const r = Object.assign({}, a);
  for (const [k, v] of Object.entries(b)) if (v && (!r[k] || (Array.isArray(r[k]) && !r[k].length))) r[k] = v;
  return r;
}
function cleanInfo(info, g) {
  const out = {};
  for (const k of ['description', 'genres', 'developer', 'publisher', 'releaseYear', 'rating']) {
    if ((g.userEdited || {})[k]) continue;
    if (info[k] && (!Array.isArray(info[k]) || info[k].length)) out[k] = info[k];
  }
  return out;
}

/* ------------------------------- Fila ---------------------------------- */
const q = [];
let active = 0; let total = 0; let done = 0;
const CONC = 3;

function queue(ids, store, opts = {}) {
  for (const id of ids) if (!q.some((x) => x.id === id)) { q.push({ id, opts }); total++; }
  pump(store);
}
function pump(store) {
  while (active < CONC && q.length) {
    const job = q.shift();
    active++;
    const g = store.getGame(job.id);
    events.emit('progress', { done, total, current: g ? g.name : '', active: true });
    processGame(store, job.id, job.opts)
      .catch((e) => console.error('metadata', job.id, e))
      .finally(() => {
        active--; done++;
        events.emit('progress', { done, total, active: q.length > 0 || active > 0 });
        if (!q.length && !active) { total = 0; done = 0; }
        pump(store);
      });
  }
}

/* --------------------------- Para a interface --------------------------- */
async function artOptions(store, id, kind) {
  const s = store.getSettings();
  const g = store.getGame(id);
  if (!g) return [];
  const ctx = await context(store, g, s);
  const list = await candidates(store, g, kind, ctx, Object.assign({}, s, { metadata: Object.assign({}, s.metadata, { allowAnimated: true }) }), { all: true });
  // Remove candidatos da Steam CDN que não existem
  const checked = await Promise.all(list.map(async (c) => {
    if (c.unverified) return (await require('../util/http').exists(c.url)) ? c : null;
    return c;
  }));
  const seen = new Set();
  return checked.filter((c) => c && !seen.has(c.url || c.file || c.exeIcon) && seen.add(c.url || c.file || c.exeIcon))
    .map((c) => Object.assign({}, c, { sgdbId: ctx.sgdbId, steamAppId: ctx.steamAppId }));
}

async function searchSgdb(store, term) {
  const s = store.getSettings();
  return sgdb.search(s.metadata.sgdbKey, term);
}

async function searchInfo(store, term) {
  const s = store.getSettings();
  const [st, ig] = await Promise.all([
    s.metadata.sources.steam ? steam.storeSearch(term) : [],
    s.metadata.igdbClientId ? igdb.search(s.metadata, term, 10) : []
  ]);
  return [
    ...st.map((i) => ({ source: 'Steam', id: String(i.id), name: i.name, image: i.tiny_image })),
    ...ig.map((i) => ({ source: 'IGDB', id: String(i.id), name: i.name, year: i.first_release_date ? new Date(i.first_release_date * 1000).getUTCFullYear() : '', image: i.cover ? igdb.img(i.cover.image_id, 't_cover_small') : '', info: igdb.toInfo(i), raw: { cover: i.cover, artworks: i.artworks, screenshots: i.screenshots } }))
  ];
}

async function applyInfo(store, id, choice) {
  const s = store.getSettings();
  let info = null;
  if (choice.source === 'Steam') {
    store.updateGame(id, { meta: { steamAppId: choice.id, sgdbId: null } });
    info = steamInfo(await steam.details(choice.id, s.metadata.language || 'brazilian'));
  } else if (choice.source === 'IGDB') info = choice.info;
  const g = store.getGame(id);
  if (info) {
    const patch = {};
    for (const k of ['description', 'genres', 'developer', 'publisher', 'releaseYear', 'rating']) if (info[k]) patch[k] = info[k];
    store.updateGame(id, { meta: patch, userEdited: { description: false } });
  }
  if (choice.alsoArt) await processGame(store, id, { force: true });
  events.emit('game-updated', id);
  return store.getGame(id) || g;
}

module.exports = { events, needsMetadata, queue, processGame, artOptions, searchSgdb, searchInfo, applyInfo, applyCandidate };
