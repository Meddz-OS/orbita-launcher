'use strict';
const fs = require('fs');
const path = require('path');
const w = require('../util/win');

function programData() { return process.env.ProgramData || process.env.PROGRAMDATA || 'C:\\ProgramData'; }

function launchUrl(ns, id, appName, action = 'launch') {
  return `com.epicgames.launcher://apps/${encodeURIComponent(`${ns}:${id}:${appName}`)}?action=${action}&silent=true`;
}

function readManifests() {
  const dir = path.join(programData(), 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
  const out = [];
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.item')); } catch (_) { return out; }
  for (const f of files) {
    try {
      const m = JSON.parse(w.readText(path.join(dir, f)));
      if (m.bIsIncompleteInstall) continue;
      const cats = (m.AppCategories || []).map((c) => String(c).toLowerCase());
      if (cats.length && !cats.includes('games')) continue;
      if (m.MainGameAppName && m.MainGameAppName !== m.AppName) continue; // DLC
      out.push(m);
    } catch (_) { /* ignore */ }
  }
  return out;
}

/** catcache.bin = base64 JSON com os itens de catálogo que a conta possui (inclui não instalados). */
function readCatalogCache() {
  const f = path.join(programData(), 'Epic', 'EpicGamesLauncher', 'Data', 'Catalog', 'catcache.bin');
  try {
    const raw = fs.readFileSync(f, 'utf8');
    const data = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
    return Array.isArray(data) ? data : [];
  } catch (_) { return []; }
}

function pickImages(keyImages) {
  const by = {};
  for (const k of keyImages || []) by[k.type] = k.url;
  return {
    cover: by.DieselGameBoxTall || by.OfferImageTall || by.Thumbnail || null,
    hero: by.DieselGameBox || by.OfferImageWide || by.DieselStoreFrontWide || null,
    logo: by.DieselGameBoxLogo || null
  };
}

async function importEpic(cfg) {
  const items = new Map();
  const catalog = readCatalogCache();
  const catById = new Map(catalog.map((c) => [c.id, c]));

  for (const m of readManifests()) {
    const cat = catById.get(m.CatalogItemId);
    const exe = m.LaunchExecutable ? path.join(m.InstallLocation, m.LaunchExecutable) : '';
    items.set(m.AppName, {
      sourceId: m.AppName,
      name: m.DisplayName || (cat && cat.title) || m.AppName,
      installed: true,
      installDir: m.InstallLocation,
      platform: 'PC',
      launch: { type: 'url', url: launchUrl(m.CatalogNamespace, m.CatalogItemId, m.AppName), exe },
      meta: cat ? { description: cat.description || '', developer: cat.developer || '' } : {},
      extra: { epic: { ns: m.CatalogNamespace, id: m.CatalogItemId, images: cat ? pickImages(cat.keyImages) : {} } }
    });
  }

  if (cfg.importUninstalled) {
    for (const c of catalog) {
      const cats = (c.categories || []).map((x) => x.path);
      if (!cats.includes('games') || c.mainGameItem) continue;
      const rel = (c.releaseInfo || [])[0];
      const appName = rel && rel.appId;
      if (!appName || items.has(appName)) continue;
      if (/unreal engine|\bue[45]\b/i.test(c.title || '')) continue;
      items.set(appName, {
        sourceId: appName,
        name: c.title,
        installed: false,
        platform: 'PC',
        launch: { type: 'url', url: launchUrl(c.namespace, c.id, appName, 'install') },
        meta: { description: c.description || '', developer: c.developer || '' },
        extra: { epic: { ns: c.namespace, id: c.id, images: pickImages(c.keyImages) } }
      });
    }
  }
  return { items: [...items.values()], found: items.size > 0 || catalog.length > 0 };
}

module.exports = { importEpic };
