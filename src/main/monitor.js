'use strict';
/**
 * Abre jogos e emuladores no monitor principal.
 *
 * O Windows não deixa um launcher escolher onde outro programa abre, então:
 *  1. antes do jogo abrir, o cursor vai para o centro do monitor principal (muitos jogos e
 *     emuladores abrem no monitor do cursor);
 *  2. por 45 s, as janelas do jogo que aparecerem em outro monitor são movidas para o principal
 *     (janela normal, maximizada ou tela cheia sem bordas). Cada janela é movida uma vez só,
 *     para não brigar com o usuário se ele arrastar de volta.
 * Tela cheia exclusiva não pode ser movida depois de aberta; para essa, vale o passo 1.
 */
const path = require('path');

let api = null;
function load() {
  if (api !== null) return api;
  api = false;
  if (process.platform !== 'win32') return false;
  try {
    const koffi = require('koffi');
    const u = koffi.load('user32.dll');
    const k = koffi.load('kernel32.dll');
    const RECT = koffi.struct('ORB_RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
    const POINT = koffi.struct('ORB_POINT', { x: 'int32', y: 'int32' });
    koffi.struct('ORB_MONITORINFO', { cbSize: 'uint32', rcMonitor: RECT, rcWork: RECT, dwFlags: 'uint32' });
    const EnumProc = koffi.proto('bool __stdcall ORB_EnumWindowsProc(void *hwnd, intptr lParam)');
    // Teclado: INPUT com KEYBDINPUT (40 bytes no Windows 64 bits)
    const KEYBDINPUT = koffi.struct('ORB_KEYBDINPUT', { wVk: 'uint16', wScan: 'uint16', dwFlags: 'uint32', time: 'uint32', dwExtraInfo: 'uintptr' });
    koffi.struct('ORB_INPUT', { type: 'uint32', ki: KEYBDINPUT, pad: koffi.array('uint8', 8) });
    api = {
      koffi,
      SendInput: u.func('uint32 __stdcall SendInput(uint32 n, ORB_INPUT *inputs, int size)'),
      SetForegroundWindow: u.func('bool __stdcall SetForegroundWindow(void *hwnd)'),
      BringWindowToTop: u.func('bool __stdcall BringWindowToTop(void *hwnd)'),
      IsWindow: u.func('bool __stdcall IsWindow(void *hwnd)'),
      EnumWindows: u.func('bool __stdcall EnumWindows(ORB_EnumWindowsProc *cb, intptr lParam)'),
      IsWindowVisible: u.func('bool __stdcall IsWindowVisible(void *hwnd)'),
      GetWindowThreadProcessId: u.func('uint32 __stdcall GetWindowThreadProcessId(void *hwnd, _Out_ uint32 *pid)'),
      GetWindowRect: u.func('bool __stdcall GetWindowRect(void *hwnd, _Out_ ORB_RECT *rect)'),
      GetWindowTextLengthW: u.func('int __stdcall GetWindowTextLengthW(void *hwnd)'),
      GetWindow: u.func('void * __stdcall GetWindow(void *hwnd, uint32 cmd)'),
      MonitorFromWindow: u.func('void * __stdcall MonitorFromWindow(void *hwnd, uint32 flags)'),
      MonitorFromPoint: u.func('void * __stdcall MonitorFromPoint(ORB_POINT pt, uint32 flags)'),
      GetMonitorInfoW: u.func('bool __stdcall GetMonitorInfoW(void *mon, _Inout_ ORB_MONITORINFO *info)'),
      IsZoomed: u.func('bool __stdcall IsZoomed(void *hwnd)'),
      IsIconic: u.func('bool __stdcall IsIconic(void *hwnd)'),
      ShowWindow: u.func('bool __stdcall ShowWindow(void *hwnd, int cmd)'),
      SetWindowPos: u.func('bool __stdcall SetWindowPos(void *hwnd, void *after, int x, int y, int cx, int cy, uint32 flags)'),
      SetCursorPos: u.func('bool __stdcall SetCursorPos(int x, int y)'),
      OpenProcess: k.func('void * __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)'),
      CloseHandle: k.func('bool __stdcall CloseHandle(void *h)'),
      QueryFullProcessImageNameW: k.func('bool __stdcall QueryFullProcessImageNameW(void *h, uint32 flags, _Out_ uint16 *buf, _Inout_ uint32 *size)')
    };
  } catch (e) {
    api = false;
  }
  return api;
}

const addr = (p) => (p ? String(api.koffi.address(p)) : '0');

function monitorInfo(mon) {
  const info = { cbSize: 40, rcMonitor: {}, rcWork: {}, dwFlags: 0 };
  if (!api.GetMonitorInfoW(mon, info)) return null;
  return info;
}
function primaryMonitor() { return api.MonitorFromPoint({ x: 0, y: 0 }, 1 /* MONITOR_DEFAULTTOPRIMARY */); }

function exePath(pid) {
  const h = api.OpenProcess(0x1000 /* PROCESS_QUERY_LIMITED_INFORMATION */, false, pid);
  if (!h) return '';
  try {
    const buf = new Uint16Array(1024);
    const size = [1024];
    if (!api.QueryFullProcessImageNameW(h, 0, buf, size)) return '';
    return String.fromCharCode(...buf.subarray(0, size[0]));
  } finally { api.CloseHandle(h); }
}

/** Leva o cursor para o centro do monitor principal (antes de o jogo abrir). */
function cursorToPrimary() {
  if (!load()) return false;
  try {
    const mi = monitorInfo(primaryMonitor());
    if (!mi) return false;
    const r = mi.rcMonitor;
    return api.SetCursorPos(Math.round((r.left + r.right) / 2), Math.round((r.top + r.bottom) / 2));
  } catch (_) { return false; }
}

/** Janelas principais visíveis de um processo que pertence ao jogo. */
function gameWindows(belongs) {
  const out = [];
  const pidCache = new Map();
  api.EnumWindows((hwnd) => {
    try {
      if (!api.IsWindowVisible(hwnd)) return true;
      if (api.GetWindow(hwnd, 4 /* GW_OWNER */)) return true; // diálogos e janelas filhas
      const pid = [0];
      api.GetWindowThreadProcessId(hwnd, pid);
      if (!pid[0] || pid[0] === process.pid) return true;
      if (!pidCache.has(pid[0])) pidCache.set(pid[0], belongs(pid[0]));
      if (!pidCache.get(pid[0])) return true;
      const r = {};
      api.GetWindowRect(hwnd, r);
      if (r.right - r.left < 320 || r.bottom - r.top < 200) return true; // ícones de bandeja, splash minúsculo
      out.push({ hwnd, rect: r, pid: pid[0] });
    } catch (_) { /* ignora a janela */ }
    return true;
  }, 0);
  return out;
}

/** Move a janela para o monitor principal, mantendo o jeito dela (normal, maximizada ou tela cheia). */
function moveToPrimary(win) {
  const prim = primaryMonitor();
  const cur = api.MonitorFromWindow(win.hwnd, 2 /* MONITOR_DEFAULTTONEAREST */);
  if (addr(cur) === addr(prim)) return false;
  const src = monitorInfo(cur);
  const dst = monitorInfo(prim);
  if (!src || !dst) return false;
  const r = win.rect;
  const w = r.right - r.left;
  const hgt = r.bottom - r.top;
  const sm = src.rcMonitor;
  const dm = dst.rcMonitor;
  const dw = dst.rcWork;
  const FLAGS = 0x0004 | 0x0010; // SWP_NOZORDER | SWP_NOACTIVATE
  if (api.IsIconic(win.hwnd)) return false;
  if (api.IsZoomed(win.hwnd)) {
    api.ShowWindow(win.hwnd, 9 /* SW_RESTORE */);
    api.SetWindowPos(win.hwnd, null, dw.left + 40, dw.top + 40, 0, 0, FLAGS | 0x0001 /* SWP_NOSIZE */);
    api.ShowWindow(win.hwnd, 3 /* SW_MAXIMIZE */);
    return true;
  }
  const fullscreen = Math.abs(w - (sm.right - sm.left)) <= 2 && Math.abs(hgt - (sm.bottom - sm.top)) <= 2 && Math.abs(r.left - sm.left) <= 2 && Math.abs(r.top - sm.top) <= 2;
  if (fullscreen) return api.SetWindowPos(win.hwnd, null, dm.left, dm.top, dm.right - dm.left, dm.bottom - dm.top, FLAGS | 0x0020 /* SWP_FRAMECHANGED */);
  // Janela normal: mesma posição relativa, sem sair da área útil do monitor principal
  const nw = Math.min(w, dw.right - dw.left);
  const nh = Math.min(hgt, dw.bottom - dw.top);
  let x = dw.left + (r.left - src.rcWork.left);
  let y = dw.top + (r.top - src.rcWork.top);
  x = Math.max(dw.left, Math.min(x, dw.right - nw));
  y = Math.max(dw.top, Math.min(y, dw.bottom - nh));
  return api.SetWindowPos(win.hwnd, null, x, y, nw, nh, FLAGS);
}

/**
 * Vigia as janelas do jogo por alguns segundos e leva para o monitor principal.
 * pids: processos lançados pelo Orbita; dir: pasta do jogo (jogos de loja abertos pelo cliente da loja).
 */
function watch({ pids = [], dir = '', exeNames = [], seconds = 45, log = () => {} }) {
  if (!load()) return () => {};
  const want = new Set(pids.filter(Boolean));
  const dirLow = dir ? path.resolve(dir).toLowerCase() + path.sep : '';
  const names = exeNames.map((n) => n.toLowerCase());
  const belongs = (pid) => {
    if (want.has(pid)) return true;
    if (!dirLow && !names.length) return false;
    const p = exePath(pid).toLowerCase();
    if (!p) return false;
    return (dirLow && p.startsWith(dirLow)) || names.includes(path.basename(p));
  };
  const moved = new Set();
  const t0 = Date.now();
  const timer = setInterval(() => {
    if (Date.now() - t0 > seconds * 1000) { clearInterval(timer); return; }
    let wins = [];
    try { wins = gameWindows(belongs); } catch (_) { return; }
    for (const win of wins) {
      const key = addr(win.hwnd);
      if (moved.has(key)) continue;
      try {
        moved.add(key);
        if (moveToPrimary(win)) log(`Janela do jogo movida para o monitor principal (PID ${win.pid})`);
      } catch (_) { /* ignora */ }
    }
  }, 700);
  return () => clearInterval(timer);
}

/** Janela principal do jogo (a maior visível entre os processos dele). */
function mainGameWindow({ pids = [], dir = '', exeNames = [] }) {
  if (!load()) return null;
  const want = new Set(pids.filter(Boolean));
  const dirLow = dir ? path.resolve(dir).toLowerCase() + path.sep : '';
  const names = exeNames.map((n) => n.toLowerCase());
  const belongs = (pid) => {
    if (want.has(pid)) return true;
    const p = exePath(pid).toLowerCase();
    return !!p && ((dirLow && p.startsWith(dirLow)) || names.includes(path.basename(p)));
  };
  let best = null;
  try {
    for (const w of gameWindows(belongs)) {
      const area = (w.rect.right - w.rect.left) * (w.rect.bottom - w.rect.top);
      if (!best || area > best.area) best = Object.assign(w, { area });
    }
  } catch (_) { return null; }
  return best;
}

/** Traz a janela do jogo de volta para a frente. */
function focusWindow(hwnd) {
  if (!load() || !hwnd) return false;
  try {
    if (!api.IsWindow(hwnd)) return false;
    if (api.IsIconic(hwnd)) api.ShowWindow(hwnd, 9 /* SW_RESTORE */);
    api.BringWindowToTop(hwnd);
    return api.SetForegroundWindow(hwnd);
  } catch (_) { return false; }
}

// Teclas (código virtual e scan code, que é o que jogos e emuladores costumam ler)
const KEYS = { F1: [0x70, 0x3b], F2: [0x71, 0x3c], F3: [0x72, 0x3d], F4: [0x73, 0x3e], F5: [0x74, 0x3f], F7: [0x76, 0x41], SHIFT: [0x10, 0x2a] };

/** Envia um atalho como "Shift+F1" para a janela em primeiro plano. */
function sendKeys(combo) {
  if (!load()) return false;
  const parts = String(combo).toUpperCase().split('+').map((k) => KEYS[k.trim()]).filter(Boolean);
  if (!parts.length) return false;
  const ev = (k, up) => ({ type: 1 /* INPUT_KEYBOARD */, ki: { wVk: k[0], wScan: k[1], dwFlags: 0x0008 /* SCANCODE */ | (up ? 0x0002 : 0), time: 0, dwExtraInfo: 0 }, pad: [0, 0, 0, 0, 0, 0, 0, 0] });
  const seq = [...parts.map((k) => ev(k, false)), ...parts.slice().reverse().map((k) => ev(k, true))];
  try { return api.SendInput(seq.length, seq, api.koffi.sizeof('ORB_INPUT')) === seq.length; } catch (_) { return false; }
}

const hwndId = (hwnd) => (hwnd && load() ? Number(api.koffi.address(hwnd)) : 0);

module.exports = { cursorToPrimary, watch, mainGameWindow, focusWindow, sendKeys, hwndId, available: () => !!load() };
