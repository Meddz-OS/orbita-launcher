'use strict';
const fs = require('fs');
const path = require('path');
const http = require('./util/http');

const KINDS = ['cover', 'hero', 'logo', 'icon', 'wide', 'video'];

function extFrom(type, url) {
  if (/video\/mp4/.test(type)) return 'mp4';
  if (/video\/webm/.test(type)) return 'webm';
  const v = String(url).split('?')[0].match(/\.(mp4|m4v|webm|mkv|mov)$/i);
  if (v) return v[1].toLowerCase();
  if (/png/.test(type)) return 'png';
  if (/webp/.test(type)) return 'webp';
  if (/gif/.test(type)) return 'gif';
  if (/jpe?g/.test(type)) return 'jpg';
  if (/icon|x-icon/.test(type)) return 'ico';
  const m = String(url).split('?')[0].match(/\.(png|jpe?g|webp|gif|ico)$/i);
  return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
}

function gameDir(store, id) {
  const d = path.join(store.mediaDir(), store.safeId(id));
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function writeKind(store, id, kind, buf, ext) {
  const dir = gameDir(store, id);
  for (const f of fs.readdirSync(dir)) if (f.startsWith(kind + '.')) { try { fs.unlinkSync(path.join(dir, f)); } catch (_) { /* */ } }
  const file = `${kind}.${ext}`;
  fs.writeFileSync(path.join(dir, file), buf);
  const rel = `${store.safeId(id)}/${file}`;
  store.updateGame(id, { media: { [kind]: rel, [kind + 'V']: Date.now() } });
  return rel;
}

function writeKindFile(store, id, kind, file, ext) {
  const dir = gameDir(store, id);
  for (const f of fs.readdirSync(dir)) if (f.startsWith(kind + '.')) { try { fs.unlinkSync(path.join(dir, f)); } catch (_) { /* */ } }
  fs.copyFileSync(file, path.join(dir, `${kind}.${ext}`));
  const rel = `${store.safeId(id)}/${kind}.${ext}`;
  store.updateGame(id, { media: { [kind]: rel, [kind + 'V']: Date.now() } });
  return rel;
}

async function downloadTo(store, id, kind, url) {
  const { buf, type } = await http.buffer(url);
  if (!buf || buf.length < 200) throw new Error('Imagem vazia');
  if (/text\/html|application\/json/.test(type)) throw new Error('Não é imagem');
  return writeKind(store, id, kind, buf, extFrom(type, url));
}

async function setFromSource(store, id, kind, src) {
  if (!KINDS.includes(kind)) throw new Error('Tipo inválido');
  if (src && src.file) {
    if (kind === 'video') return writeKindFile(store, id, kind, src.file, extFrom('', src.file));
    const buf = fs.readFileSync(src.file);
    return writeKind(store, id, kind, buf, extFrom('', src.file));
  }
  if (src && src.url) return downloadTo(store, id, kind, src.url);
  throw new Error('Fonte inválida');
}

function clear(store, id, kind) {
  const dir = path.join(store.mediaDir(), store.safeId(id));
  try { for (const f of fs.readdirSync(dir)) if (f.startsWith(kind + '.')) fs.unlinkSync(path.join(dir, f)); } catch (_) { /* */ }
  store.updateGame(id, { media: { [kind]: '', [kind + 'V']: Date.now() } });
}

function removeGameMedia(store, id) {
  try { fs.rmSync(path.join(store.mediaDir(), store.safeId(id)), { recursive: true, force: true }); } catch (_) { /* */ }
}

function cacheSize(store) {
  let total = 0;
  const walk = (d) => { let e = []; try { e = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; } for (const x of e) { const p = path.join(d, x.name); if (x.isDirectory()) walk(p); else { try { total += fs.statSync(p).size; } catch (_) { /* */ } } } };
  walk(store.mediaDir());
  return total;
}

module.exports = { setFromSource, downloadTo, writeKind, clear, removeGameMedia, cacheSize, KINDS };
