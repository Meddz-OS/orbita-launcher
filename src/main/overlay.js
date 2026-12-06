'use strict';
/**
 * Menu dentro do jogo: uma janela transparente por cima do jogo, aberta com um toque no
 * atalho do controle (segurar continua fechando o jogo direto).
 */
const fs = require('fs');
const path = require('path');
const { BrowserWindow, screen, desktopCapturer, ipcMain } = require('electron');
const monitor = require('./monitor');

/** Atalhos padrão de salvar/carregar estado (slot 1) de cada emulador. */
const STATE_KEYS = {
  retroarch: { save: 'F2', load: 'F4' },
  ppsspp: { save: 'F2', load: 'F4' },
  pcsx2: { save: 'F1', load: 'F3' },
  dolphin: { save: 'Shift+F1', load: 'F1' },
  mgba: { save: 'Shift+F1', load: 'F1' },
  snes9x: { save: 'Shift+F1', load: 'F1' },
  mesen: { save: 'Shift+F1', load: 'F1' },
  melonds: { save: 'Shift+F1', load: 'F1' },
  project64: { save: 'F5', load: 'F7' }
};

function create({ store, launcher, hotkey, getMainWindow, log, mediaDir }) {
  let ow = null;          // janela do menu
  let ctx = null;         // { id, game, hwnd, display, shot, padForBattery }
  let busy = false;

  const ensureWindow = () => {
    if (ow && !ow.isDestroyed()) return ow;
    ow = new BrowserWindow({
      show: false, frame: false, transparent: true, resizable: false, movable: false, minimizable: false,
      maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, hasShadow: false,
      backgroundColor: '#00000000',
      webPreferences: { preload: path.join(__dirname, '..', '..', 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
    });
    ow.setAlwaysOnTop(true, 'screen-saver');
    ow.setMenu(null);
    ow.loadFile(path.join(__dirname, '..', 'renderer', 'overlay.html'));
    ow.on('closed', () => { ow = null; });
    return ow;
  };

  const sessionGame = () => {
    const ids = launcher.running().sort((a, b) => launcher.sessionStart(b) - launcher.sessionStart(a));
    for (const id of ids) { const g = store.getGame(id); if (g) return { id, game: g }; }
    return null;
  };

  const emulatorOf = (g) => {
    if (!g.launch || g.launch.type !== 'emulator') return null;
    return (store.getSettings().emulators || []).find((e) => e.id === ((g.emuOverride || {}).emulatorId || g.launch.emulatorId)) || null;
  };

  /** Abre o menu (ou fecha, se já estiver aberto). */
  async function toggle(pad) {
    if (busy) return;
    if (ow && !ow.isDestroyed() && ow.isVisible()) { resume(); return; }
    const main = getMainWindow();
    if (main && main.isFocused()) return; // navegando no Orbita: o toque é do próprio launcher
    const sg = sessionGame();
    if (!sg) { log('Menu do jogo: nenhum jogo aberto pelo Orbita'); return; }
    busy = true;
    try {
      const g = sg.game;
      const emu = emulatorOf(g);
      const s = launcher.sessionInfo ? launcher.sessionInfo(sg.id) : {};
      const gw = monitor.mainGameWindow({ pids: [s.pid], dir: s.trackDir || '', exeNames: emu && emu.exe ? [path.basename(emu.exe)] : [] });
      // Monitor do jogo (as coordenadas do Windows são em pixels reais; o Electron usa DIP)
      let display = screen.getPrimaryDisplay();
      if (gw) {
        const r = gw.rect;
        const dip = process.platform === 'win32' ? screen.screenToDipRect(null, { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top }) : null;
        if (dip) display = screen.getDisplayMatching(dip);
      }
      // Captura de tela feita antes do menu aparecer (para não sair nela)
      let shot = null;
      try {
        const sz = display.size; const sf = display.scaleFactor || 1;
        const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(sz.width * sf), height: Math.round(sz.height * sf) } });
        const src = sources.find((x) => String(x.display_id) === String(display.id)) || sources[0];
        if (src && !src.thumbnail.isEmpty()) shot = src.thumbnail.toPNG();
      } catch (_) { /* sem captura */ }
      const keys = emu ? STATE_KEYS[emu.presetId] || null : null;
      ctx = { id: sg.id, game: g, hwnd: gw ? gw.hwnd : null, shot, keys, display, start: launcher.sessionStart(sg.id), pad };
      const w = ensureWindow();
      w.setBounds(display.bounds);
      const send = () => w.webContents.send('overlay:open', info());
      if (w.webContents.isLoading()) w.webContents.once('did-finish-load', send); else send();
      w.show(); w.focus();
      log(`Menu do jogo aberto (${g.name})`);
    } finally { busy = false; }
  }

  function info() {
    if (!ctx) return null;
    const g = ctx.game;
    const s = store.getSettings();
    const mediaUrl = (kind) => (g.media && g.media[kind] ? 'media://local/' + g.media[kind].split('/').map(encodeURIComponent).join('/') : null);
    return {
      name: g.name, platform: g.platform, source: g.source,
      cover: mediaUrl('cover'), logo: mediaUrl('logo'), hero: mediaUrl('hero'),
      sessionStart: ctx.start, playtime: g.playtime || 0,
      canState: !!ctx.keys, hasShot: !!ctx.shot,
      battery: hotkey.battery(ctx.pad),
      language: s.general.language || 'auto', locale: require('electron').app.getLocale(), clock24: s.appearance && s.appearance.clock24 !== false,
      swapAB: !!s.general.swapAB
    };
  }

  function hide() { if (ow && !ow.isDestroyed()) ow.hide(); }

  function resume() {
    hide();
    if (ctx && ctx.hwnd) setTimeout(() => monitor.focusWindow(ctx.hwnd), 60);
  }

  async function action(name) {
    if (!ctx) return { ok: false };
    const c = ctx;
    switch (name) {
      case 'resume': resume(); return { ok: true };
      case 'home': {
        hide();
        const main = getMainWindow();
        if (main) { if (main.isMinimized()) main.restore(); main.show(); main.focus(); }
        return { ok: true };
      }
      case 'save':
      case 'load': {
        if (!c.keys) return { ok: false };
        hide();
        monitor.focusWindow(c.hwnd);
        await new Promise((r) => setTimeout(r, 350));
        const ok = monitor.sendKeys(c.keys[name]);
        log(`Menu do jogo: ${name === 'save' ? 'salvar' : 'carregar'} estado (${c.keys[name]}) ${ok ? 'enviado' : 'falhou'}`);
        return { ok };
      }
      case 'screenshot': {
        if (!c.shot) return { ok: false };
        const safe = String(c.game.name).replace(/[<>:"/\\|?*]+/g, '').trim().slice(0, 60) || c.id;
        const dir = path.join(mediaDir(), '..', 'capturas', safe);
        fs.mkdirSync(dir, { recursive: true });
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const file = path.join(dir, `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.png`);
        fs.writeFileSync(file, c.shot);
        c.shot = null; // uma captura por abertura do menu
        log(`Captura salva: ${file}`);
        return { ok: true, file };
      }
      case 'close': {
        hide();
        launcher.stop(c.id, { graceful: true });
        return { ok: true };
      }
      default: return { ok: false };
    }
  }

  ipcMain.handle('overlay:info', () => info());
  ipcMain.handle('overlay:action', (_e, name) => action(name));
  // Ao fechar o jogo, o menu some junto
  launcher.events.on('stopped', (s) => { if (ctx && s && s.id === ctx.id) { hide(); ctx = null; } });

  return { toggle, hide };
}

module.exports = { create, STATE_KEYS };
