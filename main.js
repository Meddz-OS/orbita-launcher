'use strict';
const { app, BrowserWindow, ipcMain, protocol, net, dialog, shell, globalShortcut, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const portable = require('./src/main/portable');
let hotkeyApply = null;
let updater = null;
let prepareEmulators = null;
let hotkeyStatus = null;
let hotkeyLog = null;
// Precisa vir antes de qualquer outro módulo usar app.getPath('userData')
portable.setup(app, { legacyDir: [path.join(app.getPath('appData'), 'Arcadia' + ' Launcher'), app.getPath('userData')] });
const store = require('./src/main/store');
const libraries = require('./src/main/libraries');
const metadata = require('./src/main/metadata');
const media = require('./src/main/media');
const launcher = require('./src/main/launcher');
const emulators = require('./src/main/emulators');
const demo = require('./src/main/demo');
const recompstore = require('./src/main/recompstore');
const savebackup = require('./src/main/savebackup');
const hltb = require('./src/main/hltb');
const achievements = require('./src/main/achievements');
const history = require('./src/main/history');
const screenshots = require('./src/main/screenshots');

const DEMO = process.argv.includes('--demo');
if (process.platform === 'linux') app.commandLine.appendSwitch('no-sandbox');

protocol.registerSchemesAsPrivileged([
  { scheme: 'media', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

let win = null;

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function createWindow() {
  const s = store.getSettings();
  win = new BrowserWindow({
    width: 1600,
    height: 900,
    fullscreen: s.general.startFullscreen,
    backgroundColor: '#07080c',
    autoHideMenuBar: true,
    show: false,
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required'
    }
  });
  win.setMenu(null);
  win.loadFile(path.join(__dirname, 'src', 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('enter-full-screen', () => send('window:fullscreen', true));
  win.on('leave-full-screen', () => send('window:fullscreen', false));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

// Uma instância só: abrir o Orbita de novo traz a janela que já está aberta para a frente
const gotLock = DEMO || process.argv.some((a) => a.startsWith('--shots=')) ? true : app.requestSingleInstanceLock();
if (!gotLock) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

app.whenReady().then(async () => {
  if (!gotLock) return;
  store.init(app.getPath('userData'), { demo: DEMO });
  // Atualização automática: se uma versão nova já foi baixada, instala antes de abrir a janela
  const { Updater } = require('./src/main/updater');
  updater = new Updater({ app, store, repo: require('./package.json').updateRepo || 'Meddz-OS/orbita-launcher', log: (m) => { try { const f = path.join(app.getPath('userData'), 'updates', 'update.log'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, `[${new Date().toLocaleString('pt-BR')}] ${m}\n`); } catch (_) { /* ignora */ } } });
  if (!DEMO && updater.mode() === 'auto' && updater.apply(true, { auto: true }) && await updater.waitInstallerStarted()) { app.quit(); return; }
  recompstore.init(path.dirname(store.mediaDir()));
  hltb.init(store);
  history.init(path.dirname(store.mediaDir()));
  screenshots.init({ store, dataRoot: path.dirname(store.mediaDir()), docs: (() => { try { return app.getPath('documents'); } catch { return ''; } })(), videos: (() => { try { return app.getPath('videos'); } catch { return ''; } })() });
  achievements.init({ store, dataRoot: path.dirname(store.mediaDir()), log: (m) => { try { const d = path.join(path.dirname(store.mediaDir()), 'logs'); fs.mkdirSync(d, { recursive: true }); fs.appendFileSync(path.join(d, 'conquistas.log'), `[${new Date().toLocaleString('pt-BR')}] ${m}\n`); } catch (_) {} } });
  hltb.setLogger((m) => { try { const d = path.join(path.dirname(store.mediaDir()), 'logs'); fs.mkdirSync(d, { recursive: true }); fs.appendFileSync(path.join(d, 'howlongtobeat.log'), `[${new Date().toLocaleString('pt-BR')}] ${m}\n`); } catch (_) {} });
  savebackup.init({ store, dataRoot: path.dirname(store.mediaDir()), docs: (() => { try { return app.getPath('documents'); } catch { return ''; } })(), isRunning: (id) => launcher.running().includes(id) });
  if (portable.state.migratedFrom) setTimeout(() => send('app:notice', `Sua biblioteca foi copiada de ${portable.state.migratedFrom} para a pasta do launcher.`), 3000);
  if (!portable.state.portable && portable.state.reason === 'sem permissão de escrita') setTimeout(() => send('app:notice', 'A pasta do launcher não permite gravação (ex.: Arquivos de Programas). Os dados estão indo para o AppData. Mova o Orbita para outra pasta para usar o modo portátil.'), 3000);
  if (DEMO) await demo.seed(store);

  protocol.handle('media', (req) => {
    // media://local/<gameId>/<file>  ou  media://file/<absolute path encoded>
    const u = new URL(req.url);
    let file;
    if (u.host === 'local') {
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      file = path.join(store.mediaDir(), rel);
      if (!file.startsWith(store.mediaDir())) return new Response('forbidden', { status: 403 });
    } else if (u.host === 'file') {
      file = decodeURIComponent(u.pathname.replace(/^\/+/, ''));
      if (process.platform !== 'win32' && !file.startsWith('/')) file = '/' + file;
      if (!/\.(png|jpe?g|webp|gif|ico|bmp|avif|mp3|ogg|oga|opus|flac|wav|m4a|aac|webm|mp4|m4v|mkv|mov)$/i.test(file)) return new Response('forbidden', { status: 403 });
    } else if (u.host === 'theme') {
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
      file = path.join(store.themesDir(), rel);
    }
    if (!file || !fs.existsSync(file)) return new Response('not found', { status: 404 });
    if (/\.(mp4|m4v|webm|mkv|mov|mp3|ogg|oga|opus|flac|wav|m4a|aac)$/i.test(file)) return serveRange(file, req);
    return net.fetch(pathToFileURL(file).toString());
  });

  createWindow();
  const shotsArg = process.argv.find((a) => a.startsWith('--shots='));
  if (shotsArg) require('./tools/shots')(win, shotsArg.slice(8));
  registerIpc();

  // Atalho universal do controle para fechar o jogo
  const { PadHotkey } = require('./src/main/padhotkey');
  const hotkey = new PadHotkey();
  const hkLogFile = path.join(app.getPath('userData'), 'logs', 'atalho-controle.log');
  hotkey.log = (msg) => {
    try {
      fs.mkdirSync(path.dirname(hkLogFile), { recursive: true });
      const line = `[${new Date().toLocaleString('pt-BR')}] ${msg}\n`;
      const st = fs.existsSync(hkLogFile) ? fs.statSync(hkLogFile).size : 0;
      if (st > 200000) fs.writeFileSync(hkLogFile, line); else fs.appendFileSync(hkLogFile, line);
    } catch (_) { /* ignora */ }
  };
  hotkeyLog = hotkey.log;
  launcher.events.on('log', (m) => hotkey.log(m));
  // Fica sempre lendo (é leve): assim fecha também emuladores abertos fora do Orbita
  hotkeyApply = () => { hotkey.configure(store.getSettings().general.closeHotkey); if (hotkey.cfg.enabled) hotkey.start(); };
  hotkeyApply();
  hotkeyStatus = () => hotkey.snapshot();
  // Desliga a confirmação de saída nos emuladores configurados (vale também para os abertos fora do Orbita)
  prepareEmulators = () => {
    const s = store.getSettings();
    if (!s.general.closeHotkey || s.general.closeHotkey.noConfirm === false) return;
    const ep = require('./src/main/exitprep');
    for (const e of s.emulators || []) {
      try { ep.prepare(e.presetId, e.exe).forEach((f) => hotkey.log(`Confirmação de saída desligada em ${f} (original em ${f}.orbita-bak)`)); } catch (_) { /* ignora */ }
    }
  };
  setTimeout(() => prepareEmulators(), 4000);
  // Menu dentro do jogo: toque rápido no atalho
  const overlay = require('./src/main/overlay').create({ store, launcher, hotkey, getMainWindow: () => win, log: hotkey.log, mediaDir: () => store.mediaDir() });
  hotkey.on('tap', (pad) => { if ((store.getSettings().general.closeHotkey || {}).menu !== false) overlay.toggle(pad).catch((e) => hotkey.log('Menu do jogo: erro ' + e.message)); });

  hotkey.on('trigger', async () => {
    const cfg = store.getSettings().general.closeHotkey || {};
    const EMU_SRC = ['emulator', 'recomps', 'recomp', 'recomplauncher'];
    const ids = launcher.running().filter((id) => {
      const g = store.getGame(id);
      return g && (cfg.scope === 'all' || EMU_SRC.includes(g.source) || (g.launch && g.launch.type === 'emulator'));
    }).sort((a, b) => launcher.sessionStart(b) - launcher.sessionStart(a));
    if (ids.length) {
      const g = store.getGame(ids[0]);
      hotkey.log(`Fechando "${g ? g.name : ids[0]}" (aberto pelo Orbita)`);
      send('app:notice', `Fechando ${g ? g.name : 'o jogo'} pelo atalho do controle…`);
      const r = await launcher.stop(ids[0], { graceful: true });
      hotkey.log(r ? 'Pedido de fechamento enviado' : 'Sessão não encontrada');
      return;
    }
    // Nada aberto pelo Orbita: procura um emulador conhecido aberto (ex.: aberto direto pelo atalho do Windows)
    if (win && win.isFocused()) { hotkey.log('Ignorado: o Orbita está em primeiro plano e nenhum jogo está aberto'); return; }
    const closed = await launcher.closeEmulators(store.getSettings().emulators || [], emulators.RAW_PRESETS);
    hotkey.log(closed.length ? `Emulador fechado: ${closed.join(', ')}` : 'Nenhum jogo ou emulador aberto para fechar');
    if (closed.length && win) { win.restore(); win.focus(); }
  });

  launcher.events.on('started', (g) => {
    send('game:started', g);
    hotkey.start();
    // ...e as janelas do jogo que abrirem em outro monitor são levadas para o principal
    if (store.getSettings().general.primaryMonitor !== false && screen.getAllDisplays().length > 1) {
      const dir = g.trackDir || '';
      require('./src/main/monitor').watch({ pids: [g.pid], dir, exeNames: g.exe ? [path.basename(g.exe)] : [], log: hotkey.log });
    }
    hotkey.log(`Jogo aberto: ${g.name || g.id}`);
    const s = store.getSettings();
    if (s.general.minimizeOnLaunch && win) win.minimize();
  });
  savebackup.events.on('done', (r) => send('saves:done', r));
  hltb.events.on('updated', (id) => send('game:updated', store.getGame(id)));
  achievements.events.on('updated', (id) => send('game:updated', store.getGame(id)));
  achievements.events.on('progress', (p) => send('ach:progress', p));
  achievements.events.on('error', (m) => send('ach:progress', { error: m }));
  hltb.events.on('progress', (p) => send('hltb:progress', p));
  hltb.events.on('error', (m) => send('hltb:progress', { error: m, left: 0, finished: true }));
  launcher.events.on('stopped', (info) => {
    send('game:stopped', info);
    if (!DEMO) {
      savebackup.onStopped(info.id);
      history.add(info.id, info.seconds);
      // Conquistas novas aparecem logo depois de fechar o jogo
      setTimeout(() => achievements.enqueue([info.id], { force: true }), 5000);
    }
    send('library:changed', null);
    const s = store.getSettings();
    if (s.general.restoreOnExit && win) { win.restore(); win.focus(); if (s.general.startFullscreen) win.setFullScreen(true); }
  });
  metadata.events.on('progress', (p) => send('metadata:progress', p));
  recompstore.events.on('progress', (p) => send('recomp:progress', p));
  metadata.events.on('game-updated', (id) => send('game:updated', store.getGame(id)));

  const s = store.getSettings();
  if (!DEMO && s.general.syncOnStartup) {
    setTimeout(() => runSync().catch((e) => console.error(e)), 1500);
  }
});

app.on('window-all-closed', () => app.quit());

let syncing = null;
async function runSync() {
  if (syncing) return syncing;
  syncing = (async () => {
    send('sync:progress', { stage: 'start', message: 'Sincronizando bibliotecas...' });
    const result = await libraries.syncAll(store, (p) => send('sync:progress', p));
    send('library:changed', null);
    const s = store.getSettings();
    if (s.metadata.autoDownload) {
      const ids = store.listGames().filter((g) => metadata.needsMetadata(g)).map((g) => g.id);
      if (ids.length) metadata.queue(ids, store);
      // Uma vez: troca capas horizontais antigas (SteamGridDB) pela oficial da Steam
      if (!s.metadata.wideSteamV1) {
        const wide = store.listGames().filter((g) => !ids.includes(g.id) && (g.meta.steamAppId || g.source === 'steam') && !(g.media || {}).wideUser && !(g.media || {}).wideSteam).map((g) => g.id);
        if (wide.length) metadata.queue(wide, store, { kinds: ['wide'], replace: ['wide'] });
        store.setSettings({ metadata: { wideSteamV1: true } });
      }
    }
    send('sync:progress', { stage: 'done', message: `Biblioteca sincronizada: ${result.added} novos, ${result.updated} atualizados.`, result });
    return result;
  })();
  try { return await syncing; } finally { syncing = null; }
}

function registerIpc() {
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(), platform: process.platform, demo: DEMO, locale: app.getLocale(),
    mediaBase: 'media://local/', userData: app.getPath('userData'), portable: portable.info()
  }));
  ipcMain.handle('app:quit', () => app.quit());
  ipcMain.handle('app:minimize', () => win && win.minimize());
  ipcMain.handle('app:toggleFullscreen', () => { if (win) win.setFullScreen(!win.isFullScreen()); return win && win.isFullScreen(); });
  ipcMain.handle('app:openExternal', (_e, url) => shell.openExternal(url));
  ipcMain.handle('app:openPath', (_e, p) => shell.openPath(p));
  ipcMain.handle('app:openRoot', () => shell.openPath(portable.state.root));
  ipcMain.handle('app:shutdownPc', (_e, mode) => launcher.power(mode));

  ipcMain.handle('library:list', () => store.listGames());
  ipcMain.handle('library:get', (_e, id) => store.getGame(id));
  ipcMain.handle('library:sync', () => runSync());
  ipcMain.handle('library:update', (_e, id, patch) => { const g = store.updateGame(id, patch); return g; });
  ipcMain.handle('library:remove', (_e, id) => { store.removeGame(id); media.removeGameMedia(store, id); return true; });
  ipcMain.handle('library:addManual', async (_e, data) => {
    const g = store.addManualGame(data);
    if (store.getSettings().metadata.autoDownload) metadata.queue([g.id], store);
    return g;
  });
  ipcMain.handle('library:scanFolder', async (_e, folder) => libraries.scanGameFolder(folder));
  ipcMain.handle('library:addMany', async (_e, list) => {
    const added = list.map((d) => store.addManualGame(d));
    if (store.getSettings().metadata.autoDownload) metadata.queue(added.map((g) => g.id), store);
    return added.length;
  });

  // Monitor principal: o cursor vai para lá antes do jogo abrir (muitos jogos abrem no monitor do cursor)
  const wantPrimary = () => store.getSettings().general.primaryMonitor !== false && screen.getAllDisplays().length > 1;
  ipcMain.handle('game:launch', async (_e, id) => {
    if (wantPrimary()) require('./src/main/monitor').cursorToPrimary();
    return launcher.launch(store, id);
  });
  ipcMain.handle('game:stop', async (_e, id) => launcher.stop(id));
  ipcMain.handle('game:running', () => launcher.running());
  ipcMain.handle('game:openFolder', (_e, id) => { const g = store.getGame(id); if (g && g.installDir) shell.openPath(g.installDir); });

  ipcMain.handle('settings:get', () => store.getSettings());
  ipcMain.handle('settings:set', (_e, patch) => {
    const s = store.setSettings(patch);
    if (patch.general && patch.general.closeHotkey && hotkeyApply) hotkeyApply();
    if (prepareEmulators && (patch.emulators || (patch.general && patch.general.closeHotkey))) prepareEmulators();
    if (patch.general && 'startWithWindows' in patch.general) {
      try { app.setLoginItemSettings({ openAtLogin: !!s.general.startWithWindows, args: [] }); } catch (_) { /* ignore */ }
    }
    return s;
  });

  ipcMain.handle('emulators:presets', () => emulators.PRESETS);
  ipcMain.handle('emulators:platforms', () => emulators.PLATFORMS);
  ipcMain.handle('emulators:detect', (_e, exe) => emulators.detectPreset(exe));
  // Atualizações
  updater.on('status', (st) => send('update:status', Object.assign({ mode: updater.mode() }, st)));
  if (!DEMO) {
    const from = updater.afterUpdate();
    if (from) setTimeout(() => send('update:done', { from, to: app.getVersion() }), 2500);
    updater.start();
  }
  ipcMain.handle('update:status', () => updater.status());
  ipcMain.handle('update:check', () => updater.check(true));
  ipcMain.handle('update:install', async () => {
    if (!(await updater.updateNow())) return false;
    // Só fecha quando o instalador confirmar que começou
    if (!(await updater.waitInstallerStarted())) return false;
    setTimeout(() => app.quit(), 300);
    return true;
  });
  ipcMain.handle('update:skip', (_e, version) => { store.setSettings({ general: { updates: { skip: version } } }); return true; });
  ipcMain.handle('update:openLog', () => shell.openPath(path.join(app.getPath('userData'), 'updates')));

  const setup = require('./src/main/setup');
  ipcMain.handle('setup:detect', () => setup.detectStores());
  ipcMain.handle('setup:dirs', () => setup.defaultDirs());
  ipcMain.handle('setup:scanEmulators', (_e, dirs) => setup.scanEmulators(dirs || []));
  ipcMain.handle('setup:romFolders', (_e, dirs) => setup.romFolders(dirs || []));
  ipcMain.handle('setup:testSgdb', (_e, key) => setup.testSgdb(key));
  ipcMain.handle('setup:hotkeyAvailable', () => process.platform === 'win32');
  ipcMain.handle('hotkey:status', () => (hotkeyStatus ? hotkeyStatus() : { loaded: false, error: 'não iniciado', pads: [] }));
  ipcMain.handle('hotkey:openLog', () => shell.openPath(path.join(app.getPath('userData'), 'logs')));
  ipcMain.handle('emulators:scanRoms', async () => {
    const r = await libraries.syncOnly(store, ['emulators'], (p) => send('sync:progress', p));
    send('library:changed', null);
    if (store.getSettings().metadata.autoDownload) {
      metadata.queue(store.listGames().filter((g) => metadata.needsMetadata(g)).map((g) => g.id), store);
    }
    return r;
  });

  ipcMain.handle('metadata:fetch', (_e, ids, opts) => { metadata.queue(ids, store, opts || {}); return true; });
  ipcMain.handle('metadata:fetchMissing', () => {
    const ids = store.listGames().filter((g) => metadata.needsMetadata(g)).map((g) => g.id);
    metadata.queue(ids, store);
    return ids.length;
  });
  ipcMain.handle('metadata:refetchAll', () => {
    const ids = store.listGames().map((g) => g.id);
    metadata.queue(ids, store, { force: true });
    return ids.length;
  });
  ipcMain.handle('metadata:options', (_e, id, kind) => metadata.artOptions(store, id, kind));
  ipcMain.handle('metadata:searchSgdb', (_e, term) => metadata.searchSgdb(store, term));
  ipcMain.handle('metadata:setSgdbGame', async (_e, id, sgdbId) => {
    store.updateGame(id, { meta: { sgdbId } });
    return true;
  });
  ipcMain.handle('metadata:searchInfo', (_e, term) => metadata.searchInfo(store, term));
  ipcMain.handle('metadata:applyInfo', async (_e, id, choice) => metadata.applyInfo(store, id, choice));
  ipcMain.handle('media:set', async (_e, id, kind, src) => {
    await metadata.applyCandidate(store, id, kind, src);
    store.updateGame(id, { media: { [kind + 'User']: true } });
    const g = store.getGame(id);
    send('game:updated', g);
    return g;
  });
  ipcMain.handle('media:clear', (_e, id, kind) => { media.clear(store, id, kind); const g = store.getGame(id); send('game:updated', g); return g; });
  ipcMain.handle('media:cacheSize', () => media.cacheSize(store));

  const syncRecomps = async () => {
    await libraries.syncOnly(store, ['recomps'], () => {});
    send('library:changed', null);
    const ids = store.listGames().filter((g) => g.source === 'recomps' && metadata.needsMetadata(g)).map((g) => g.id);
    if (ids.length) metadata.queue(ids, store);
  };
  ipcMain.handle('recomp:list', (_e, force) => recompstore.listing(!!force));
  ipcMain.handle('recomp:install', async (_e, id) => {
    try { const r = await recompstore.install(store, id); await syncRecomps(); return { ok: true, record: r, gameId: 'recomps:' + id }; }
    catch (e) { return { ok: false, error: e.message || String(e) }; }
  });
  ipcMain.handle('recomp:uninstall', async (_e, id) => {
    await recompstore.uninstall(id);
    store.removeGame('recomps:' + id); media.removeGameMedia(store, 'recomps:' + id);
    send('library:changed', null);
    return true;
  });
  ipcMain.handle('recomp:romInfo', (_e, id) => recompstore.romInfo(id));
  ipcMain.handle('recomp:configureRom', async (_e, id, p) => {
    try { const r = await recompstore.configureRom(store, id, p); await syncRecomps(); return r; }
    catch (e) { return { ok: false, error: e.message || String(e) }; }
  });
  ipcMain.handle('recomp:setExe', async (_e, id, exe) => { recompstore.setExe(id, exe); await syncRecomps(); return true; });
  ipcMain.handle('recomp:installs', () => recompstore.installs());
  ipcMain.handle('music:scan', (_e, folders, files) => scanMusic(folders, files));
  ipcMain.handle('music:import', (_e, src) => importMusic(src));
  ipcMain.handle('music:folder', () => portable.dir('Musicas'));
  ipcMain.handle('game:setMusic', (_e, id, file) => {
    if (!file) { store.updateGame(id, { music: '' }); return store.getGame(id); }
    const dest = path.join(store.mediaDir(), store.safeId(id));
    fs.mkdirSync(dest, { recursive: true });
    for (const f of fs.readdirSync(dest)) if (f.startsWith('music.')) fs.rmSync(path.join(dest, f), { force: true });
    const target = path.join(dest, 'music' + path.extname(file).toLowerCase());
    fs.copyFileSync(file, target);
    store.updateGame(id, { music: target });
    return store.getGame(id);
  });
  ipcMain.handle('app:copyAvatar', (_e, file) => {
    const target = path.join(path.dirname(store.mediaDir()), 'avatar' + path.extname(file).toLowerCase());
    fs.copyFileSync(file, target);
    return target;
  });
  ipcMain.handle('themes:custom', () => store.listCustomThemes());
  ipcMain.handle('themes:openFolder', () => shell.openPath(store.themesDir()));

  ipcMain.handle('emulators:cores', (_e, emuId) => { const emu = (store.getSettings().emulators || []).find((x) => x.id === emuId); return emu ? emulators.listCores(emu.exe) : []; });

  // Galeria de prints
  ipcMain.handle('shots:list', (_e, id) => (DEMO ? demoShots(id) : screenshots.list(id)));
  ipcMain.handle('shots:openFolder', (_e, id, file) => { if (file) shell.showItemInFolder(file); else shell.openPath(screenshots.folder(id)); });
  ipcMain.handle('shots:setDirs', (_e, id, dirs) => store.updateGame(id, { shotDirs: (dirs || []).filter(Boolean) }));
  ipcMain.handle('game:setEmu', (_e, id, ov) => store.updateGame(id, { emuOverride: ov && (ov.emulatorId || ov.core || ov.args) ? ov : { emulatorId: '', core: '', args: '' } }));

  // Conquistas e estatísticas
  ipcMain.handle('ach:fetch', (_e, ids, force) => (DEMO ? 0 : achievements.enqueue(ids === 'all' ? store.listGames().filter((g) => !g.hidden).map((g) => g.id) : ids, { force: !!force })));
  ipcMain.handle('ach:testRa', (_e, user, key) => achievements.testRa(user, key));
  ipcMain.handle('stats:history', () => (DEMO ? demoHistory() : history.list()));

  // Tempo para zerar (HowLongToBeat)
  ipcMain.handle('hltb:fetch', (_e, ids, force) => (DEMO ? 0 : hltb.enqueue(ids === 'all' ? store.listGames().filter((g) => !g.hidden).map((g) => g.id) : ids, { force: !!force })));
  ipcMain.handle('hltb:clear', (_e, id) => store.updateGame(id, { hltb: { checked: Date.now(), found: false, ignored: true } }));

  // Backup de saves
  ipcMain.handle('saves:info', (_e, id) => savebackup.info(id));
  ipcMain.handle('saves:backup', (_e, id) => savebackup.backup(id, { force: true, note: 'Manual' }));
  ipcMain.handle('saves:restore', (_e, id, file) => savebackup.restore(id, file));
  ipcMain.handle('saves:remove', (_e, id, file) => savebackup.remove(id, file));
  ipcMain.handle('saves:setDirs', (_e, id, dirs) => { store.updateGame(id, { saveDirs: (dirs || []).filter(Boolean) }); return savebackup.info(id); });
  ipcMain.handle('saves:openFolder', (_e, id) => {
    const g = id ? store.getGame(id) : null;
    const dir = g ? savebackup.gameFolder(g) : savebackup.backupRoot();
    fs.mkdirSync(dir, { recursive: true });
    return shell.openPath(dir);
  });
  ipcMain.handle('saves:backupAll', () => savebackup.backupAll((p) => send('saves:progress', p)));
  ipcMain.handle('saves:openLog', () => shell.openPath(path.join(path.dirname(store.mediaDir()), 'logs', 'backup-de-saves.log')));

  ipcMain.handle('dialog:openFile', async (_e, opts) => {
    const r = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: opts && opts.filters ? opts.filters : [{ name: 'Todos', extensions: ['*'] }],
      defaultPath: (opts && opts.defaultPath) || portable.state.root
    });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle('dialog:openFolder', async (_e, opts) => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], defaultPath: (opts && opts.defaultPath) || portable.state.root });
    return r.canceled ? null : r.filePaths[0];
  });
}

const AUDIO_RE = /\.(mp3|ogg|oga|opus|flac|wav|m4a|aac|webm)$/i;
function scanMusic(folders = [], files = []) {
  const out = [];
  const walk = (d, depth) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory() && depth < 5) walk(p, depth + 1);
      else if (AUDIO_RE.test(e.name)) out.push(p);
      if (out.length > 5000) return;
    }
  };
  const auto = portable.dir('Musicas');
  for (const f of [auto, ...(folders || [])]) walk(f, 0);
  for (const f of files || []) if (AUDIO_RE.test(f) && fs.existsSync(f)) out.push(f);
  return [...new Set(out)];
}

/** Copia músicas (arquivo ou pasta inteira) para a pasta Musicas do launcher */
function importMusic(src) {
  const destRoot = portable.dir('Musicas');
  fs.mkdirSync(destRoot, { recursive: true });
  let n = 0;
  const copy = (from, to) => {
    const st = fs.statSync(from);
    if (st.isDirectory()) {
      fs.mkdirSync(to, { recursive: true });
      for (const e of fs.readdirSync(from)) copy(path.join(from, e), path.join(to, e));
    } else if (AUDIO_RE.test(from)) { if (!fs.existsSync(to)) fs.copyFileSync(from, to); n++; }
  };
  copy(src, path.join(destRoot, path.basename(src)));
  return n;
}

/** Serve áudio/vídeo com suporte a Range (necessário para loop e busca em vídeos) */
const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mov: 'video/quicktime', mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac' };
function serveRange(file, req) {
  const { Readable } = require('stream');
  const size = fs.statSync(file).size;
  const type = MIME[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.get('range');
  const m = range && range.match(/bytes=(\d*)-(\d*)/);
  if (m) {
    let start = m[1] ? parseInt(m[1], 10) : 0;
    let end = m[2] ? parseInt(m[2], 10) : size - 1;
    if (!m[1] && m[2]) { start = size - parseInt(m[2], 10); end = size - 1; }
    end = Math.min(end, size - 1);
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status: 206, headers: { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes' } });
  }
  return new Response(Readable.toWeb(fs.createReadStream(file)), { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
}

/** Modo demonstração: sessões inventadas a partir do tempo de jogo, para mostrar as estatísticas. */
function demoHistory() {
  const out = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  for (const g of store.listGames().filter((x) => x.playtime > 0).slice(0, 30)) {
    let left = Math.min(g.playtime, 80 * 3600);
    while (left > 0) {
      const secs = Math.min(left, Math.round((0.5 + rnd() * 2.5) * 3600));
      out.push({ id: g.id, end: Date.now() - Math.round(rnd() * 330 * 86400e3), secs });
      left -= secs;
    }
  }
  return out;
}

/** Modo demonstração: usa as artes do próprio jogo como "prints". */
function demoShots(id) {
  const g = store.getGame(id);
  if (!g || !g.media) return [];
  return ['hero', 'cover', 'logo'].map((k) => g.media[k]).filter(Boolean).map((rel, i) => ({ file: path.join(store.mediaDir(), rel), date: Date.now() - i * 86400e3, size: 0, source: 'Orbita' }));
}
