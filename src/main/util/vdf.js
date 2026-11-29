'use strict';
/** Minimal parser for Valve's text KeyValues (VDF/ACF). Keys are lower-cased. */
function parse(text) {
  let i = 0;
  const n = text.length;
  const root = {};
  const stack = [root];

  function skipWs() {
    while (i < n) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n') { i++; continue; }
      if (c === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n') i++; continue; }
      break;
    }
  }
  function readToken() {
    skipWs();
    if (i >= n) return null;
    const c = text[i];
    if (c === '{' || c === '}') { i++; return { t: c }; }
    if (c === '"') {
      i++;
      let s = '';
      while (i < n && text[i] !== '"') {
        if (text[i] === '\\' && i + 1 < n) {
          const nx = text[i + 1];
          s += nx === 'n' ? '\n' : nx === 't' ? '\t' : nx;
          i += 2; continue;
        }
        s += text[i++];
      }
      i++;
      return { t: 's', v: s };
    }
    let s = '';
    while (i < n && !/\s|[{}"]/.test(text[i])) s += text[i++];
    return { t: 's', v: s };
  }

  let key = null;
  for (;;) {
    const tok = readToken();
    if (!tok) break;
    const cur = stack[stack.length - 1];
    if (tok.t === '}') { stack.pop(); if (!stack.length) break; key = null; continue; }
    if (tok.t === '{') {
      const obj = {};
      if (key !== null) cur[key.toLowerCase()] = obj;
      stack.push(obj);
      key = null;
      continue;
    }
    if (key === null) { key = tok.v; } else { cur[key.toLowerCase()] = tok.v; key = null; }
  }
  return root;
}

module.exports = { parse };
