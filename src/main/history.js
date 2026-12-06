// Histórico de sessões de jogo (para as estatísticas): uma linha por sessão em historico-de-sessoes.jsonl
const fs = require('fs');
const path = require('path');
let file = '';
function init(dataRoot) { file = path.join(dataRoot, 'historico-de-sessoes.jsonl'); }

/** Grava uma sessão: id do jogo, quando terminou e quantos segundos durou. */
function add(id, seconds) {
  if (!file || !id || !(seconds > 0)) return;
  try { fs.appendFileSync(file, JSON.stringify({ id, end: Date.now(), secs: Math.round(seconds) }) + '\n'); } catch (_) { /* ignora */ }
}

function list() {
  try {
    return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (_) { return null; } }).filter(Boolean);
  } catch (_) { return []; }
}

module.exports = { init, add, list };
