'use strict';
const fs = require('fs');
const path = require('path');
const http = require('../util/http');
const w = require('../util/win');

const norm = (s) => String(s || '').toLowerCase().replace(/[™®©]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

/* ============================ SteamGridDB ============================== */
const SGDB = 'https://www.steamgriddb.com/api/v2';
const sgdb = {
  async api(key, p) {
    const r = await http.json(SGDB + p, { headers: { Authorization: `Bearer ${key}` } });
    return r && r.success ? r.data : null;
  },
  async search(key, term) {
    if (!key || !term) return [];
    try { return (await sgdb.api(key, `/search/autocomplete/${encodeURIComponent(term)}`)) || []; } catch (_) { return []; }
  },
  async bySteam(key, appid) {
    try { return await sgdb.api(key, `/games/steam/${appid}`); } catch (_) { return null; }
  },
  async findGame(key, name, steamAppId) {
    if (!key) return null;
    if (steamAppId) { const g = await sgdb.bySteam(key, steamAppId); if (g) return g; }
    const list = await sgdb.search(key, name);
    if (!list.length) return null;
    const n = norm(name);
    return list.find((g) => norm(g.name) === n) || list.find((g) => norm(g.name).startsWith(n) || n.startsWith(norm(g.name))) || list[0];
  },
  /** kind: cover | wide | hero | logo | icon */
  async assets(key, gameId, kind, opts = {}) {
    if (!key || !gameId) return [];
    const base = [`nsfw=${opts.nsfw ? 'any' : 'false'}`, `humor=${opts.humor ? 'any' : 'false'}`];
    let ep;
    if (kind === 'cover') { ep = 'grids'; base.push('dimensions=600x900,342x482,660x930'); if (opts.gridStyle && opts.gridStyle !== 'any') base.push(`styles=${opts.gridStyle}`); }
    else if (kind === 'wide') { ep = 'grids'; base.push('dimensions=460x215,920x430'); }
    else if (kind === 'hero') ep = 'heroes';
    else if (kind === 'logo') ep = 'logos';
    else if (kind === 'icon') ep = 'icons';
    else return [];
    // Estáticas e animadas em consultas separadas: assim sabemos de verdade qual é animada
    const fetchType = async (type) => {
      try { return ((await sgdb.api(key, `/${ep}/game/${gameId}?${[...base, `types=${type}`].join('&')}`)) || []).map((a) => Object.assign(a, { _animated: type === 'animated' })); } catch (_) { return []; }
    };
    const data = [...await fetchType('static'), ...(opts.allowAnimated ? await fetchType('animated') : [])];
    return data.map((a) => ({
      url: a.url, thumb: a.thumb || a.url, source: 'SteamGridDB', width: a.width, height: a.height,
      animated: a._animated, style: a.style, author: a.author && a.author.name, score: a.score
    })).filter((a) => a.url && !/\.webm$/i.test(a.url));
  }
};

/* ================================ Steam ================================ */
const CDNS = ['https://shared.steamstatic.com/store_item_assets/steam/apps', 'https://cdn.cloudflare.steamstatic.com/steam/apps', 'https://steamcdn-a.akamaihd.net/steam/apps'];
const steam = {
  async storeSearch(term, cc = 'BR', lang = 'brazilian') {
    try {
      const r = await http.json(`https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(term)}&l=${lang}&cc=${cc}`);
      return (r && r.items) || [];
    } catch (_) { return []; }
  },
  async findAppId(name) {
    const items = await steam.storeSearch(name);
    const n = norm(name);
    const hit = items.find((i) => norm(i.name) === n);
    return hit ? String(hit.id) : null;
  },
  async details(appid, lang = 'brazilian') {
    try {
      const r = await http.json(`https://store.steampowered.com/api/appdetails?appids=${appid}&l=${lang}`);
      const d = r && r[appid];
      return d && d.success ? d.data : null;
    } catch (_) { return null; }
  },
  localCache(steamPath, appid) {
    const out = {};
    if (!steamPath) return out;
    const base = path.join(steamPath, 'appcache', 'librarycache');
    const map = (name) => {
      if (/^library_600x900(_2x)?\.(jpg|png)$/i.test(name)) return 'cover';
      if (/^library_hero(_2x)?\.(jpg|png)$/i.test(name)) return 'hero';
      if (/^logo(_2x)?\.png$/i.test(name)) return 'logo';
      if (/^header\.jpg$/i.test(name) || /^library_header(_2x)?\.jpg$/i.test(name)) return 'wide';
      return null;
    };
    const walk = (d, depth) => {
      let ents = []; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
      for (const e of ents) {
        if (e.isDirectory() && depth < 2) walk(path.join(d, e.name), depth + 1);
        else { const k = map(e.name); if (k && !out[k]) out[k] = path.join(d, e.name); }
      }
    };
    walk(path.join(base, String(appid)), 0);
    for (const [k, f] of [['cover', `${appid}_library_600x900.jpg`], ['hero', `${appid}_library_hero.jpg`], ['logo', `${appid}_logo.png`], ['wide', `${appid}_header.jpg`]]) {
      if (!out[k] && w.exists(path.join(base, f))) out[k] = path.join(base, f);
    }
    return out;
  },
  cdnCandidates(appid, kind, details) {
    const files = { cover: ['library_600x900_2x.jpg', 'library_600x900.jpg'], hero: ['library_hero.jpg'], logo: ['logo.png'], wide: ['header.jpg'] }[kind] || [];
    const out = [];
    if (details) {
      // URLs com hash vêm no appdetails para jogos novos
      if (kind === 'wide' && details.header_image) out.push(details.header_image);
      if (kind === 'hero' && details.background_raw) out.push(details.background_raw);
      if (kind === 'cover' && details.header_image && /store_item_assets/.test(details.header_image)) {
        out.push(details.header_image.replace(/header(_\w+)?\.jpg/, 'library_600x900_2x.jpg'));
      }
    }
    for (const c of CDNS) for (const f of files) out.push(`${c}/${appid}/${f}`);
    return [...new Set(out)];
  }
};

/* ================================ IGDB ================================= */
let igdbToken = null;
const igdb = {
  async token(id, secret) {
    if (igdbToken && igdbToken.exp > Date.now() && igdbToken.id === id) return igdbToken.token;
    const r = await http.json(`https://id.twitch.tv/oauth2/token?client_id=${encodeURIComponent(id)}&client_secret=${encodeURIComponent(secret)}&grant_type=client_credentials`, { method: 'POST' });
    igdbToken = { id, token: r.access_token, exp: Date.now() + (r.expires_in - 60) * 1000 };
    return igdbToken.token;
  },
  async search(cfg, name, limit = 8) {
    if (!cfg.igdbClientId || !cfg.igdbSecret) return [];
    try {
      const t = await igdb.token(cfg.igdbClientId, cfg.igdbSecret);
      const body = `search "${String(name).replace(/"/g, '')}"; fields name,summary,storyline,genres.name,first_release_date,involved_companies.company.name,involved_companies.developer,involved_companies.publisher,cover.image_id,artworks.image_id,screenshots.image_id,total_rating,platforms.name; limit ${limit};`;
      const res = await http.json('https://api.igdb.com/v4/games', { method: 'POST', body, headers: { 'Client-ID': cfg.igdbClientId, Authorization: `Bearer ${t}`, 'Content-Type': 'text/plain' } });
      return res || [];
    } catch (_) { return []; }
  },
  img(id, size) { return `https://images.igdb.com/igdb/image/upload/${size}/${id}.jpg`; },
  best(list, name) {
    const n = norm(name);
    return list.find((g) => norm(g.name) === n) || list[0] || null;
  },
  toInfo(g) {
    if (!g) return null;
    const ic = g.involved_companies || [];
    return {
      description: g.summary || g.storyline || '',
      genres: (g.genres || []).map((x) => x.name),
      developer: (ic.find((c) => c.developer) || {}).company ? ic.find((c) => c.developer).company.name : '',
      publisher: (ic.find((c) => c.publisher) || {}).company ? ic.find((c) => c.publisher).company.name : '',
      releaseYear: g.first_release_date ? String(new Date(g.first_release_date * 1000).getUTCFullYear()) : '',
      rating: g.total_rating ? Math.round(g.total_rating) : null
    };
  },
  assets(g, kind) {
    if (!g) return [];
    if (kind === 'cover' && g.cover) return [{ url: igdb.img(g.cover.image_id, 't_cover_big_2x'), thumb: igdb.img(g.cover.image_id, 't_cover_big'), source: 'IGDB' }];
    if (kind === 'hero') {
      return [...(g.artworks || []), ...(g.screenshots || [])].slice(0, 12)
        .map((a) => ({ url: igdb.img(a.image_id, 't_1080p'), thumb: igdb.img(a.image_id, 't_screenshot_med'), source: 'IGDB' }));
    }
    return [];
  }
};

/* ========================== libretro-thumbnails ======================== */
const libretro = {
  safe(n) { return String(n).replace(/[&*/:`<>?\\|"]/g, '_'); },
  variants(romFile, name) {
    const base = String(romFile || '').replace(/\.[^.]+$/, '');
    const v = [base, `${name} (USA)`, `${name} (World)`, `${name} (Europe)`, `${name} (USA, Europe)`, `${name} (Japan)`, `${name} (Brazil)`, name];
    return [...new Set(v.filter(Boolean))];
  },
  async candidates(system, romFile, name, kind) {
    if (!system) return [];
    const folder = { cover: 'Named_Boxarts', hero: 'Named_Snaps', wide: 'Named_Titles' }[kind];
    if (!folder) return [];
    const out = [];
    for (const v of libretro.variants(romFile, name)) {
      const url = `https://thumbnails.libretro.com/${encodeURIComponent(system)}/${folder}/${encodeURIComponent(libretro.safe(v))}.png`;
      if (await http.exists(url)) { out.push({ url, thumb: url, source: 'libretro' }); break; }
    }
    return out;
  }
};

/* ============================== Wikipedia ============================== */
const wikipedia = {
  async summary(name, lang = 'pt') {
    try {
      const q = encodeURIComponent(`${name} jogo eletrônico`);
      const s = await http.json(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${lang === 'pt' ? q : encodeURIComponent(name + ' video game')}&format=json&srlimit=3&origin=*`);
      const hits = (s.query && s.query.search) || [];
      const n = norm(name);
      const hit = hits.find((h) => norm(h.title).includes(n) || n.includes(norm(h.title.replace(/\(.*\)/, '')))) || null;
      if (!hit) return null;
      const r = await http.json(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`);
      return r && r.extract ? { description: r.extract, source: `Wikipedia (${lang})` } : null;
    } catch (_) { return null; }
  }
};

function stripHtml(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|h\d|li|ul)>/gi, '\n').replace(/<li>/gi, '• ')
    .replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n').trim();
}

function steamInfo(d) {
  if (!d) return null;
  let desc = stripHtml(d.about_the_game || d.detailed_description || '');
  if (desc.length < 80) desc = stripHtml(d.short_description || desc);
  if (desc.length > 2600) desc = desc.slice(0, 2600).replace(/\s+\S*$/, '') + '…';
  const year = ((d.release_date && d.release_date.date) || '').match(/(19|20)\d{2}/);
  return {
    description: desc,
    genres: (d.genres || []).map((g) => g.description),
    developer: (d.developers || []).join(', '),
    publisher: (d.publishers || []).join(', '),
    releaseYear: year ? year[0] : '',
    rating: d.metacritic ? d.metacritic.score : null
  };
}

module.exports = { sgdb, steam, igdb, libretro, wikipedia, steamInfo, stripHtml, norm };
