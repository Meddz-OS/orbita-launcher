// Tempo para zerar (HowLongToBeat). O site não tem API pública: usamos a mesma busca da página,
// que de tempos em tempos muda de endereço. Por isso o endereço é descoberto nos scripts do site
// e, se não der, tentamos os últimos conhecidos.
const EventEmitter = require('events');
const http = require('./util/http');

const BASE = 'https://howlongtobeat.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const KNOWN = ['/api/search/site', '/api/bleed', '/api/seek', '/api/search'];
const events = new EventEmitter();

let endpoint = null; let endpointAt = 0;
let auth = null; let authAt = 0;
let lastReq = 0;
let log = () => {};

function setLogger(fn) { log = fn || (() => {}); }

/** Uma requisição por vez, com folga, para não sobrecarregar o site. */
async function pace() {
  const wait = lastReq + 1200 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastReq = Date.now();
}
const headers = (extra) => Object.assign({ 'User-Agent': UA, Referer: BASE + '/', Origin: BASE, Accept: '*/*' }, extra || {});

/** Procura nos scripts do site o caminho que tem "<caminho>/init". */
async function discover() {
  if (endpoint && Date.now() - endpointAt < 3600e3) return endpoint;
  try {
    const html = await http.text(BASE + '/', { headers: headers({ Accept: 'text/html' }), timeout: 15000 });
    const scripts = [...html.matchAll(/src="(\/_next\/static\/chunks\/[^"]+\.js)"/g)].map((m) => m[1]);
    // os chunks "pages/_app" e "pages/index" costumam ter a busca; olha esses primeiro
    scripts.sort((a, b) => (/_app|index/.test(b) ? 1 : 0) - (/_app|index/.test(a) ? 1 : 0));
    for (const src of scripts.slice(0, 25)) {
      let js = '';
      try { js = await http.text(BASE + src, { headers: headers(), timeout: 15000 }); } catch (_) { continue; }
      const m = js.match(/["'`](\/api\/[a-z0-9/_-]+)\/init/i);
      if (m && !/error|log/i.test(m[1])) { endpoint = m[1]; endpointAt = Date.now(); log(`HLTB: endereço da busca ${endpoint}`); return endpoint; }
    }
  } catch (e) { log(`HLTB: não consegui ler o site (${e.message})`); }
  endpoint = endpoint || KNOWN[0];
  endpointAt = Date.now();
  return endpoint;
}

/** Pede o token da busca (e o par chave/valor "anti-robô", quando o site manda). */
async function getAuth(path, force) {
  if (!force && auth && auth.path === path && Date.now() - authAt < 4 * 60e3) return auth;
  await pace();
  const j = await http.json(`${BASE}${path}/init?t=${Date.now()}`, { headers: headers({ Accept: 'application/json' }), timeout: 15000 });
  const keys = Object.keys(j || {});
  const kName = keys.find((k) => /key/i.test(k) && k !== 'token');
  const vName = keys.find((k) => /val/i.test(k));
  auth = { path, token: j.token || '', hpKey: kName ? j[kName] : '', hpVal: vName ? j[vName] : '' };
  authAt = Date.now();
  return auth;
}

function body(name, a) {
  const b = {
    searchType: 'games',
    searchTerms: name.split(/\s+/).filter(Boolean),
    searchPage: 1,
    size: 20,
    searchOptions: {
      games: {
        userId: 0, platform: '', sortCategory: 'popular', rangeCategory: 'main',
        rangeTime: { min: null, max: null }, gameplay: { perspective: '', flow: '', genre: '', difficulty: '' },
        rangeYear: { min: '', max: '' }, modifier: 'hide_dlc'
      },
      users: { sortCategory: 'postcount' }, lists: { sortCategory: 'follows' },
      filter: '', sort: 0, randomizer: 0
    },
    useCache: true
  };
  if (a.hpKey) b[a.hpKey] = a.hpVal;
  return b;
}

async function rawSearch(name) {
  const tryOnce = async (path, force) => {
    const a = await getAuth(path, force);
    await pace();
    const h = headers({ 'Content-Type': 'application/json', Accept: 'application/json' });
    if (a.token) h['x-auth-token'] = a.token;
    if (a.hpKey) { h['x-hp-key'] = a.hpKey; h['x-hp-val'] = a.hpVal; }
    const res = await http.request(BASE + path, { method: 'POST', headers: h, body: JSON.stringify(body(name, a)), timeout: 20000 });
    if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; throw e; }
    const j = await res.json();
    return Array.isArray(j.data) ? j.data : [];
  };
  const path = await discover();
  try { return await tryOnce(path, false); } catch (e) {
    if (![401, 403, 404, 405].includes(e.status)) throw e;
    // token vencido ou endereço trocado: descobre de novo e tenta os conhecidos
    endpoint = null;
    const fresh = await discover();
    for (const p of [fresh, ...KNOWN.filter((x) => x !== fresh)]) {
      try { const r = await tryOnce(p, true); endpoint = p; endpointAt = Date.now(); return r; } catch (e2) { if (![401, 403, 404, 405].includes(e2.status)) throw e2; }
    }
    throw new Error('A busca do HowLongToBeat mudou e não respondeu');
  }
}

/* ------------------------------ comparar nomes ------------------------------ */
const ROMAN = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };
function clean(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[™®©]/g, '')
    .replace(/\b(goty|game of the year|definitive|complete|deluxe|remastered|enhanced|edition|director'?s cut)\b/g, ' ')
    .replace(/\b(the|a|an)\b/g, ' ')
    .replace(/\b([ivx]+)\b/g, (m) => ROMAN[m] || m)
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const similar = (a, b) => {
  a = clean(a); b = clean(b);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length > 3 && b.length > 3 && (a.startsWith(b + ' ') || b.startsWith(a + ' '))) return 0.8; // "Jogo" x "Jogo: subtítulo"
  return 1 - lev(a, b) / Math.max(a.length, b.length);
};
const hours = (sec) => (sec > 0 ? Math.round(sec / 1800) / 2 : 0); // segundos → horas, de meia em meia

/** Busca um jogo e devolve { id, name, main, mainExtra, complete, similarity } em horas, ou null. */
async function lookup(name, year) {
  const q = clean(name);
  if (q.length < 2) return null;
  const list = await rawSearch(q);
  let best = null;
  for (const r of list) {
    let s = Math.max(similar(name, r.game_name), similar(name, r.game_alias || ''));
    if (year && r.release_world && +r.release_world === +year) s += 0.05;
    if (!best || s > best.s) best = { s, r };
  }
  if (!best || best.s < 0.6) return null;
  const r = best.r;
  return {
    id: r.game_id, name: r.game_name, main: hours(r.comp_main), mainExtra: hours(r.comp_plus), complete: hours(r.comp_100),
    similarity: Math.round(best.s * 100) / 100
  };
}

/* ---------------------------------- fila ---------------------------------- */
let store = null;
const queue = [];
let running = false;
function init(s) { store = s; }

/** Põe jogos na fila. force: busca de novo mesmo se já tentou recentemente. */
function enqueue(ids, { force = false } = {}) {
  for (const id of ids) {
    const g = store.getGame(id);
    if (!g) continue;
    if (!force && g.hltb && g.hltb.checked && Date.now() - g.hltb.checked < 14 * 86400e3) continue;
    if (!queue.includes(id)) queue.push(id);
  }
  run();
  return queue.length;
}

async function run() {
  if (running) return;
  running = true;
  let done = 0; let fails = 0;
  try {
    while (queue.length) {
      const id = queue.shift();
      const g = store.getGame(id);
      if (!g) continue;
      try {
        const r = await lookup(g.name, g.meta && g.meta.releaseYear);
        store.updateGame(id, { hltb: Object.assign({ id: 0, name: '', main: 0, mainExtra: 0, complete: 0 }, r || {}, { checked: Date.now(), found: !!r }) });
        events.emit('updated', id);
        fails = 0;
      } catch (e) {
        log(`HLTB: erro em "${g.name}": ${e.message}`);
        if (++fails >= 3) { log('HLTB: três erros seguidos, parando por agora'); queue.length = 0; events.emit('error', e.message); break; }
      }
      done++;
      events.emit('progress', { done, left: queue.length, name: g.name });
    }
  } finally { running = false; events.emit('progress', { done, left: 0, finished: true }); }
}

module.exports = { init, lookup, enqueue, events, setLogger, similar };
