'use strict';
let electronNet = null;
try { electronNet = require('electron').net; } catch (_) { /* plain node */ }

const UA = 'Orbita/1.3 (+https://github.com/GusthavoSantos/orbita-launcher)';

async function request(url, opts = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeout || 20000);
  try {
    const f = (electronNet && electronNet.fetch) ? electronNet.fetch.bind(electronNet) : fetch;
    const headers = Object.assign({ 'User-Agent': UA }, opts.headers || {});
    const res = await f(url, { method: opts.method || 'GET', headers, body: opts.body, signal: ctrl.signal, redirect: 'follow' });
    return res;
  } finally { clearTimeout(timer); }
}

async function json(url, opts) {
  const res = await request(url, opts);
  if (!res.ok) { const e = new Error(`HTTP ${res.status} ${url}`); e.status = res.status; throw e; }
  return res.json();
}

async function text(url, opts) {
  const res = await request(url, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.text();
}

async function buffer(url, opts) {
  const res = await request(url, Object.assign({ timeout: 45000 }, opts));
  if (!res.ok) { const e = new Error(`HTTP ${res.status} ${url}`); e.status = res.status; throw e; }
  const ab = await res.arrayBuffer();
  return { buf: Buffer.from(ab), type: res.headers.get('content-type') || '' };
}

/** HEAD-like check (some CDNs reject HEAD, so use GET with range). */
async function exists(url) {
  try {
    const res = await request(url, { headers: { Range: 'bytes=0-0' }, timeout: 10000 });
    return res.ok || res.status === 206;
  } catch (_) { return false; }
}

module.exports = { request, json, text, buffer, exists };
