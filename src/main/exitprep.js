'use strict';
/**
 * Desliga a pergunta "tem certeza que quer sair?" dos emuladores, para o atalho do controle
 * fechar o jogo na hora (o emulador ainda fecha normalmente e salva).
 *
 * Regras de segurança: só altera a linha da confirmação de saída, só se ela já existir no
 * arquivo e estiver ligada. Nunca cria arquivos nem mexe em outras opções.
 * O Dolphin não precisa disto: ele aceita a opção só para a sessão pela linha de comando.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');

const env = (k) => process.env[k] || '';
const docs = () => path.join(os.homedir(), 'Documents');

/** Onde cada emulador guarda a configuração (portátil ao lado do .exe ou na pasta do usuário). */
const TARGETS = {
  pcsx2: (dir) => ({ files: [path.join(dir, 'inis', 'PCSX2.ini'), path.join(docs(), 'PCSX2', 'inis', 'PCSX2.ini')], keys: ['ConfirmShutdown'] }),
  duckstation: (dir) => ({ files: [path.join(dir, 'settings.ini'), path.join(env('LOCALAPPDATA'), 'DuckStation', 'settings.ini'), path.join(docs(), 'DuckStation', 'settings.ini')], keys: ['ConfirmPowerOff'] }),
  rpcs3: (dir) => ({ files: [path.join(dir, 'GuiConfigs', 'CurrentSettings.ini')], keys: ['confirmationBoxExitGame'] }),
  ryujinx: (dir) => ({ files: [path.join(dir, 'portable', 'Config.json'), path.join(env('APPDATA'), 'Ryujinx', 'Config.json')], json: ['show_confirm_exit'] }),
  yuzufork: (dir) => ({
    files: [path.join(dir, 'user', 'config', 'qt-config.ini'), ...['eden', 'citron', 'sudachi', 'suyu', 'yuzu', 'torzu'].map((n) => path.join(env('APPDATA'), n, 'config', 'qt-config.ini'))],
    // confirmStop é um número: 0 = sempre perguntar, 1 = depende do jogo, 2 = nunca perguntar
    keys: ['confirmClose', { k: 'confirmStop', from: '0|1', to: '2' }]
  }),
  azahar: (dir) => ({
    files: [path.join(dir, 'user', 'config', 'qt-config.ini'), ...['Azahar', 'Lime3DS', 'Citra'].map((n) => path.join(env('APPDATA'), n, 'config', 'qt-config.ini'))],
    keys: ['confirmClose']
  })
};

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Troca "Chave = true" por "Chave = false" (e "Chave\default=true" do Qt), mantendo o resto do arquivo igual. */
function patchIni(text, keys) {
  let out = text;
  let changed = false;
  for (const key of keys) {
    const k = typeof key === 'string' ? key : key.k;
    const from = typeof key === 'string' ? 'true|1' : key.from;
    const to = typeof key === 'string' ? 'false' : key.to;
    // Valor: "Chave = true" vira "Chave = false"
    const re = new RegExp(`^(\\s*${esc(k)}\\s*=\\s*)(${from})(\\s*)$`, 'gmi');
    out = out.replace(re, (_m, a, _v, b) => { changed = true; return `${a}${to}${b}`; });
    // Qt: "Chave\\default=true" faz o emulador ignorar o valor; vira false para valer o que gravamos
    const reDef = new RegExp(`^(\\s*${esc(k)}\\\\default\\s*=\\s*)(true)(\\s*)$`, 'gmi');
    if (changed) out = out.replace(reDef, (_m, a, _v, b) => `${a}false${b}`);
  }
  return { text: out, changed };
}

function patchJson(text, keys) {
  let out = text;
  let changed = false;
  for (const k of keys) {
    const re = new RegExp(`("${esc(k)}"\\s*:\\s*)true`, 'g');
    out = out.replace(re, (_m, a) => { changed = true; return `${a}false`; });
  }
  return { text: out, changed };
}

/**
 * Prepara o emulador antes de abrir. Devolve a lista de arquivos alterados (para o registro).
 * presetId vem do emulador configurado; exe é o caminho do executável.
 */
function prepare(presetId, exe) {
  const t = TARGETS[presetId];
  if (!t || !exe) return [];
  const cfg = t(path.dirname(exe));
  const changed = [];
  for (const f of [...new Set(cfg.files)]) {
    let text;
    try { text = fs.readFileSync(f, 'utf8'); } catch (_) { continue; }
    const r = cfg.json ? patchJson(text, cfg.json) : patchIni(text, cfg.keys);
    if (!r.changed) continue;
    try {
      if (!fs.existsSync(f + '.orbita-bak')) fs.writeFileSync(f + '.orbita-bak', text); // cópia do original, uma vez
      fs.writeFileSync(f, r.text);
      changed.push(f);
    } catch (_) { /* sem permissão: segue sem alterar */ }
  }
  return changed;
}

module.exports = { prepare, patchIni, patchJson, TARGETS };
