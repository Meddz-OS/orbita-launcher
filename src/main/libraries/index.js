'use strict';
const crypto = require('crypto');
const { importSteam } = require('./steam');
const { importEpic } = require('./epic');
const stores = require('./stores');
const { importRecomp } = require('./recomp');
const { importRecompLauncher } = require('./recomplauncher');
const { importHydra } = require('./hydra');
const recompstore = require('../recompstore');
const emulators = require('../emulators');
const w = require('../util/win');

const SOURCES = {
  steam: { label: 'Steam', fn: (s) => importSteam(s.integrations.steam), enabled: (s) => s.integrations.steam.enabled, winOnly: true },
  epic: { label: 'Epic Games', fn: (s) => importEpic(s.integrations.epic), enabled: (s) => s.integrations.epic.enabled, winOnly: true },
  gog: { label: 'GOG', fn: (s) => stores.importGog(s.integrations.gog), enabled: (s) => s.integrations.gog.enabled, winOnly: true },
  xbox: { label: 'Xbox / Game Pass', fn: () => stores.importXbox(), enabled: (s) => s.integrations.xbox.enabled, winOnly: true },
  ubisoft: { label: 'Ubisoft Connect', fn: () => stores.importUbisoft(), enabled: (s) => s.integrations.ubisoft.enabled, winOnly: true },
  ea: { label: 'EA app', fn: () => stores.importEa(), enabled: (s) => s.integrations.ea.enabled, winOnly: true },
  battlenet: { label: 'Battle.net', fn: () => stores.importBattlenet(), enabled: (s) => s.integrations.battlenet.enabled, winOnly: true },
  amazon: { label: 'Amazon Games', fn: () => stores.importAmazon(), enabled: (s) => (s.integrations.amazon || {}).enabled !== false, winOnly: true },
  itch: { label: 'itch.io', fn: (s) => stores.importItch(s.integrations.itch), enabled: (s) => (s.integrations.itch || {}).enabled !== false, winOnly: true },
  rockstar: { label: 'Rockstar Games Launcher', fn: () => stores.importRockstar(), enabled: (s) => (s.integrations.rockstar || {}).enabled !== false, winOnly: true },
  recomplauncher: { label: 'RecompLauncher', fn: (s) => importRecompLauncher(s.integrations.recompLauncher), enabled: (s) => s.integrations.recompLauncher.enabled },
  recomps: { label: 'Recomps do Orbita', fn: async () => ({ items: recompstore.libraryItems(), found: true }), enabled: () => true },
  hydra: { label: 'Hydra Launcher', fn: (s) => importHydra(s.integrations.hydra), enabled: (s) => s.integrations.hydra.enabled },
  recomp: { label: 'N64Recomp Launcher', fn: (s) => importRecomp(s.integrations.recomp), enabled: (s) => s.integrations.recomp.enabled && !!s.integrations.recomp.launcherDir },
  folder: { label: 'Pastas de jogos', fn: (s) => importFolders(s.integrations.folders), enabled: (s) => (s.integrations.folders || []).length > 0 },
  emulators: { label: 'Emuladores', fn: (s) => importEmulated(s), enabled: (s) => (s.romFolders || []).length > 0, removeMissing: true, storeKey: 'emulator' }
};

async function importFolders(folders) {
  const items = [];
  for (const f of folders || []) {
    for (const g of stores.scanGameFolder(f.path)) {
      items.push(Object.assign(g, {
        sourceId: crypto.createHash('md5').update(g.launch.target.toLowerCase()).digest('hex').slice(0, 16),
        installed: true, platform: 'PC'
      }));
    }
  }
  return { items, found: true };
}

function m3uDir() {
  try { return require('path').join(require('electron').app.getPath('userData'), 'listas-de-discos'); } catch (_) { return require('path').join(require('os').tmpdir(), 'orbita-listas-de-discos'); }
}

async function importEmulated(s) {
  const items = [];
  for (const folder of s.romFolders || []) {
    const emu = (s.emulators || []).find((e) => e.id === folder.emulatorId);
    if (!w.exists(folder.path)) continue;
    items.push(...emulators.scanRomFolder(folder, emu, { m3uDir: m3uDir(), beside: !!(s.multiDisc && s.multiDisc.beside) }));
  }
  return { items, found: true };
}

async function syncOnly(store, keys, progress = () => {}) {
  const s = store.getSettings();
  let added = 0; let updated = 0;
  const report = {};
  for (const key of keys) {
    const src = SOURCES[key];
    if (!src || !src.enabled(s)) continue;
    if (src.winOnly && !w.IS_WIN) continue;
    progress({ stage: 'source', source: key, message: `Lendo ${src.label}...` });
    try {
      const r = await src.fn(s);
      if (!r.found && !r.items.length) { report[key] = { found: false, count: 0 }; continue; }
      const m = store.mergeImported(src.storeKey || key, r.items, { removeMissing: !!src.removeMissing });
      added += m.added; updated += m.updated;
      report[key] = { found: true, count: r.items.length };
    } catch (e) {
      console.error('import', key, e);
      report[key] = { error: String(e.message || e) };
    }
  }
  return { added, updated, report };
}

function syncAll(store, progress) {
  return syncOnly(store, Object.keys(SOURCES), progress);
}

function scanGameFolder(folder) { return stores.scanGameFolder(folder); }

module.exports = { syncAll, syncOnly, scanGameFolder, SOURCES };
