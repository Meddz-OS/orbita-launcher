'use strict';
/**
 * Atalho universal do controle para fechar o jogo aberto pelo Orbita.
 *
 * Funciona com o jogo em primeiro plano: lê o controle direto do Windows (XInput),
 * fora da janela do launcher, que fica sem foco enquanto o jogo roda. Controles
 * PlayStation ligados sem Steam Input/DSX (DirectInput) também são lidos, via winmm.
 * Só fica ativo enquanto houver um jogo aberto pelo launcher.
 */
const { EventEmitter } = require('events');

// Botões do XInput
const XI = { UP: 0x1, DOWN: 0x2, LEFT: 0x4, RIGHT: 0x8, START: 0x10, BACK: 0x20, L3: 0x40, R3: 0x80, LB: 0x100, RB: 0x200, A: 0x1000, B: 0x2000, X: 0x4000, Y: 0x8000 };

/** Combinações disponíveis (máscara XInput e equivalente nos controles PlayStation em DirectInput). */
const COMBOS = {
  'select+start': { label: 'Select + Start (Back + Start / Share + Options)', xi: XI.BACK | XI.START, ds: (1 << 8) | (1 << 9) },
  'lb+rb+select+start': { label: 'LB + RB + Select + Start', xi: XI.LB | XI.RB | XI.BACK | XI.START, ds: (1 << 4) | (1 << 5) | (1 << 8) | (1 << 9) },
  'l3+r3': { label: 'L3 + R3 (apertar os dois analógicos)', xi: XI.L3 | XI.R3, ds: (1 << 10) | (1 << 11) },
  'select+down': { label: 'Select + Direcional para baixo', xi: XI.BACK | XI.DOWN, ds: null }
};

const SONY_VID = 0x054c;

class PadHotkey extends EventEmitter {
  constructor() {
    super();
    this.cfg = { enabled: true, combo: 'select+start', hold: 1 };
    this.timer = null;
    this.heldSince = 0;
    this.armed = true;
    this.native = null;
    this.connected = [true, true, true, true];
    this.lastProbe = 0;
    this.loadError = '';
    this.dll = '';
    this.log = () => {};
  }

  /** Carrega as DLLs do Windows na primeira vez. Fora do Windows (ou sem DLL), o atalho fica desligado. */
  load() {
    if (this.native !== null) return this.native;
    this.native = false;
    if (process.platform !== 'win32') return false;
    try {
      const koffi = require('koffi');
      let xi = null;
      for (const dll of ['xinput1_4.dll', 'xinput1_3.dll', 'xinput9_1_0.dll']) { try { xi = koffi.load(dll); this.dll = dll; break; } catch (_) { /* tenta a próxima */ } }
      const GAMEPAD = koffi.struct('ORB_XINPUT_GAMEPAD', { wButtons: 'uint16', bLeftTrigger: 'uint8', bRightTrigger: 'uint8', sThumbLX: 'int16', sThumbLY: 'int16', sThumbRX: 'int16', sThumbRY: 'int16' });
      const STATE = koffi.struct('ORB_XINPUT_STATE', { dwPacketNumber: 'uint32', Gamepad: GAMEPAD });
      const VIB = koffi.struct('ORB_XINPUT_VIBRATION', { wLeftMotorSpeed: 'uint16', wRightMotorSpeed: 'uint16' });
      const n = {};
      if (xi) {
        n.getState = xi.func('uint32 __stdcall XInputGetState(uint32 idx, _Out_ ORB_XINPUT_STATE *state)');
        try {
          koffi.struct('ORB_XINPUT_BATTERY', { BatteryType: 'uint8', BatteryLevel: 'uint8' });
          n.battery = xi.func('uint32 __stdcall XInputGetBatteryInformation(uint32 idx, uint8 devType, _Out_ ORB_XINPUT_BATTERY *info)');
        } catch (_) { /* xinput antigo não tem bateria */ }
        n.setState = xi.func('uint32 __stdcall XInputSetState(uint32 idx, ORB_XINPUT_VIBRATION *vib)');
      }
      try {
        const mm = koffi.load('winmm.dll');
        koffi.struct('ORB_JOYINFOEX', { dwSize: 'uint32', dwFlags: 'uint32', dwXpos: 'uint32', dwYpos: 'uint32', dwZpos: 'uint32', dwRpos: 'uint32', dwUpos: 'uint32', dwVpos: 'uint32', dwButtons: 'uint32', dwButtonNumber: 'uint32', dwPOV: 'uint32', dwReserved1: 'uint32', dwReserved2: 'uint32' });
        koffi.struct('ORB_JOYCAPSW', { wMid: 'uint16', wPid: 'uint16', szPname: koffi.array('uint16', 32), rest: koffi.array('uint8', 660) }); // JOYCAPSW = 728 bytes
        n.joyPos = mm.func('uint32 __stdcall joyGetPosEx(uint32 id, _Inout_ ORB_JOYINFOEX *info)');
        n.joyCaps = mm.func('uint32 __stdcall joyGetDevCapsW(uintptr id, _Out_ ORB_JOYCAPSW *caps, uint32 size)');
        n.joyCapsSize = koffi.sizeof('ORB_JOYCAPSW');
      } catch (_) { /* sem winmm: só XInput */ }
      if (!n.getState && !n.joyPos) { this.loadError = 'Nenhuma DLL de controle do Windows encontrada (xinput/winmm).'; this.log(this.loadError); return false; }
      n.sony = this.findSonyPads(n);
      this.native = n;
      this.log(`Leitor do controle carregado (${this.dll || 'sem XInput'}${n.joyPos ? ' + winmm' : ''}; controles Sony em DirectInput: ${n.sony.length})`);
    } catch (e) {
      this.native = false;
      this.loadError = String((e && e.message) || e);
      this.log('Falha ao carregar o leitor do controle: ' + this.loadError);
    }
    return this.native;
  }

  /** IDs do winmm que são controles Sony (só eles usam o mapa DirectInput acima). */
  findSonyPads(n) {
    const ids = [];
    if (!n.joyCaps) return ids;
    for (let id = 0; id < 16; id++) {
      try {
        const caps = {};
        if (n.joyCaps(id, caps, n.joyCapsSize) === 0 && caps.wMid === SONY_VID) ids.push(id);
      } catch (_) { /* ignora */ }
    }
    return ids;
  }

  configure(cfg) {
    this.cfg = Object.assign({}, this.cfg, cfg || {});
    if (!this.cfg.enabled) this.stop();
  }

  /** Liga a leitura (chamado quando um jogo começa). */
  start() {
    if (!this.cfg.enabled || this.timer) return;
    const n = this.load();
    if (!n) return;
    n.sony = this.findSonyPads(n);
    this.heldSince = 0; this.armed = true;
    this.timer = setInterval(() => this.tick(), 40);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.heldSince = 0;
  }

  /** Lê todos os controles e devolve {pressed, pad} para a combinação configurada. */
  read() {
    const n = this.native;
    const combo = COMBOS[this.cfg.combo] || COMBOS['select+start'];
    const now = Date.now();
    // Índices desconectados do XInput são lentos para consultar: re-testa a cada 2 s
    const probe = now - this.lastProbe > 2000;
    if (probe) this.lastProbe = now;
    if (n.getState) {
      for (let i = 0; i < 4; i++) {
        if (!this.connected[i] && !probe) continue;
        const st = {};
        const r = n.getState(i, st);
        this.connected[i] = r === 0;
        if (r === 0 && (st.Gamepad.wButtons & combo.xi) === combo.xi) return { pressed: true, pad: { type: 'xi', idx: i } };
      }
    }
    if (n.joyPos && combo.ds != null) {
      for (const id of n.sony) {
        const info = { dwSize: 52, dwFlags: 0xff };
        if (n.joyPos(id, info) === 0 && (info.dwButtons & combo.ds) === combo.ds) return { pressed: true, pad: { type: 'ds', idx: id } };
      }
    }
    return { pressed: false };
  }

  tick() {
    let r;
    try { r = this.read(); } catch (_) { return; }
    this.step(r.pressed, Date.now(), r.pad);
  }

  /** Lógica de "segurar": separada da leitura para poder ser testada. */
  step(pressed, now, pad) {
    if (pressed) this.lastPad = pad || this.lastPad;
    if (!pressed) {
      // Soltou antes do tempo de segurar: foi um toque (abre o menu dentro do jogo)
      if (this.armed && this.heldSince && now - this.heldSince >= 30) { this.heldSince = 0; this.emit('tap', this.lastPad || null); return false; }
      this.heldSince = 0; this.armed = true; return false;
    }
    if (!this.armed) return false;
    if (!this.heldSince) { this.heldSince = now; return false; }
    if (now - this.heldSince >= (Number(this.cfg.hold) || 1) * 1000) {
      this.armed = false; // precisa soltar antes de disparar de novo
      this.heldSince = 0;
      this.rumble(pad);
      this.log(`Atalho disparado (${pad ? (pad.type === 'xi' ? 'XInput ' + (pad.idx + 1) : 'DirectInput ' + (pad.idx + 1)) : 'teste'})`);
      this.emit('trigger', pad || null);
      return true;
    }
    return false;
  }

  rumble(pad) {
    const n = this.native;
    if (!n || !n.setState || !pad || pad.type !== 'xi') return;
    try {
      n.setState(pad.idx, { wLeftMotorSpeed: 30000, wRightMotorSpeed: 30000 });
      setTimeout(() => { try { n.setState(pad.idx, { wLeftMotorSpeed: 0, wRightMotorSpeed: 0 }); } catch (_) { /* ignora */ } }, 220);
    } catch (_) { /* ignora */ }
  }

  available() { return !!this.load(); }

  /** Bateria do controle (XInput): { wired } ou { level: 0..3 } ou null. */
  battery(pad) {
    const n = this.load();
    if (!n || !n.battery) return null;
    const idx = pad && pad.type === 'xi' ? pad.idx : this.connected.findIndex(Boolean);
    if (idx < 0) return null;
    try {
      const info = {};
      if (n.battery(idx, 0, info) !== 0) return null;
      if (info.BatteryType === 1) return { wired: true };      // BATTERY_TYPE_WIRED
      if (info.BatteryType === 0 || info.BatteryType === 0xff) return null; // desconectado / desconhecido
      return { level: info.BatteryLevel };                      // 0 vazia … 3 cheia
    } catch (_) { return null; }
  }

  /** Estado bruto dos controles como o Windows vê (para a tela de teste). */
  snapshot() {
    const n = this.load();
    const combo = COMBOS[this.cfg.combo] || COMBOS['select+start'];
    const out = { platform: process.platform, loaded: !!n, error: this.loadError, dll: this.dll, running: !!this.timer, combo: this.cfg.combo, hold: this.cfg.hold, pads: [] };
    if (!n) return out;
    const NAMES = Object.entries(XI);
    if (n.getState) {
      for (let i = 0; i < 4; i++) {
        const st = {};
        try {
          if (n.getState(i, st) !== 0) continue;
          const b = st.Gamepad.wButtons;
          out.pads.push({ kind: 'XInput', idx: i + 1, buttons: NAMES.filter(([, m]) => b & m).map(([k]) => k), match: (b & combo.xi) === combo.xi });
        } catch (_) { /* ignora */ }
      }
    }
    if (n.joyPos) {
      n.sony = this.findSonyPads(n);
      for (const id of n.sony) {
        const info = { dwSize: 52, dwFlags: 0xff };
        try {
          if (n.joyPos(id, info) !== 0) continue;
          const b = info.dwButtons;
          const names = [];
          for (let k = 0; k < 16; k++) if (b & (1 << k)) names.push('B' + (k + 1));
          out.pads.push({ kind: 'PlayStation (DirectInput)', idx: id + 1, buttons: names, match: combo.ds != null && (b & combo.ds) === combo.ds });
        } catch (_) { /* ignora */ }
      }
    }
    return out;
  }
}

module.exports = { PadHotkey, COMBOS };
