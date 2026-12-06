'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const invoke = (ch) => (...args) => ipcRenderer.invoke(ch, ...args);
const on = (ch) => (cb) => {
  const fn = (_e, payload) => cb(payload);
  ipcRenderer.on(ch, fn);
  return () => ipcRenderer.removeListener(ch, fn);
};

contextBridge.exposeInMainWorld('api', {
  app: {
    info: invoke('app:info'), quit: invoke('app:quit'), minimize: invoke('app:minimize'),
    toggleFullscreen: invoke('app:toggleFullscreen'), openExternal: invoke('app:openExternal'),
    openPath: invoke('app:openPath'), power: invoke('app:shutdownPc'), openRoot: invoke('app:openRoot'), copyAvatar: invoke('app:copyAvatar')
  },
  library: {
    list: invoke('library:list'), get: invoke('library:get'), sync: invoke('library:sync'),
    update: invoke('library:update'), remove: invoke('library:remove'), addManual: invoke('library:addManual'),
    scanFolder: invoke('library:scanFolder'), addMany: invoke('library:addMany')
  },
  game: {
    launch: invoke('game:launch'), stop: invoke('game:stop'), running: invoke('game:running'),
    openFolder: invoke('game:openFolder'), setEmu: invoke('game:setEmu')
  },
  settings: { get: invoke('settings:get'), set: invoke('settings:set') },
  emulators: {
    presets: invoke('emulators:presets'), platforms: invoke('emulators:platforms'),
    detect: invoke('emulators:detect'), scanRoms: invoke('emulators:scanRoms'), cores: invoke('emulators:cores')
  },
  update: {
    status: invoke('update:status'), check: invoke('update:check'), install: invoke('update:install'), skip: invoke('update:skip'), openLog: invoke('update:openLog')
  },
  overlay: { info: invoke('overlay:info'), action: invoke('overlay:action'), onOpen: on('overlay:open') },
  setup: {
    detect: invoke('setup:detect'), dirs: invoke('setup:dirs'), scanEmulators: invoke('setup:scanEmulators'),
    romFolders: invoke('setup:romFolders'), testSgdb: invoke('setup:testSgdb'), hotkeyAvailable: invoke('setup:hotkeyAvailable'),
    hotkeyStatus: invoke('hotkey:status'), openHotkeyLog: invoke('hotkey:openLog')
  },
  metadata: {
    fetch: invoke('metadata:fetch'), fetchMissing: invoke('metadata:fetchMissing'), refetchAll: invoke('metadata:refetchAll'),
    options: invoke('metadata:options'), searchSgdb: invoke('metadata:searchSgdb'), setSgdbGame: invoke('metadata:setSgdbGame'),
    searchInfo: invoke('metadata:searchInfo'), applyInfo: invoke('metadata:applyInfo')
  },
  media: { set: invoke('media:set'), clear: invoke('media:clear'), cacheSize: invoke('media:cacheSize') },
  themes: { custom: invoke('themes:custom'), openFolder: invoke('themes:openFolder') },
  music: { scan: invoke('music:scan'), import: invoke('music:import'), folder: invoke('music:folder'), setGameMusic: invoke('game:setMusic') },
  recomp: {
    list: invoke('recomp:list'), install: invoke('recomp:install'), uninstall: invoke('recomp:uninstall'),
    romInfo: invoke('recomp:romInfo'), configureRom: invoke('recomp:configureRom'), setExe: invoke('recomp:setExe'), installs: invoke('recomp:installs')
  },
  shots: { list: invoke('shots:list'), openFolder: invoke('shots:openFolder'), setDirs: invoke('shots:setDirs') },
  achievements: { fetch: invoke('ach:fetch'), testRa: invoke('ach:testRa') },
  stats: { history: invoke('stats:history') },
  hltb: { fetch: invoke('hltb:fetch'), clear: invoke('hltb:clear') },
  saves: {
    info: invoke('saves:info'), backup: invoke('saves:backup'), restore: invoke('saves:restore'), remove: invoke('saves:remove'),
    setDirs: invoke('saves:setDirs'), openFolder: invoke('saves:openFolder'), backupAll: invoke('saves:backupAll'), openLog: invoke('saves:openLog')
  },
  dialog: { openFile: invoke('dialog:openFile'), openFolder: invoke('dialog:openFolder') },
  on: {
    libraryChanged: on('library:changed'), gameUpdated: on('game:updated'), syncProgress: on('sync:progress'),
    metadataProgress: on('metadata:progress'), gameStarted: on('game:started'), gameStopped: on('game:stopped'),
    fullscreen: on('window:fullscreen'), recompProgress: on('recomp:progress'), notice: on('app:notice'), updateStatus: on('update:status'), updateDone: on('update:done'), savesDone: on('saves:done'), hltbProgress: on('hltb:progress'), achProgress: on('ach:progress'), savesProgress: on('saves:progress')
  }
});
