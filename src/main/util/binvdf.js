// Leitor do formato KeyValues binário da Steam (appcache/stats/*.bin).
// Cada item: 1 byte de tipo, nome terminado em \0 e o valor. 0x08 fecha o bloco atual.
function parse(buf) {
  let i = 0;
  const str = () => { const s = i; while (i < buf.length && buf[i] !== 0) i++; const out = buf.toString('utf8', s, i); i++; return out; };
  const node = () => {
    const obj = {};
    while (i < buf.length) {
      const t = buf[i++];
      if (t === 0x08 || t === 0x0b) return obj;
      const name = str();
      switch (t) {
        case 0x00: obj[name] = node(); break;
        case 0x01: obj[name] = str(); break;
        case 0x02: case 0x04: case 0x06: obj[name] = buf.readInt32LE(i); i += 4; break;
        case 0x03: obj[name] = buf.readFloatLE(i); i += 4; break;
        case 0x05: { const s = i; while (i + 1 < buf.length && (buf[i] || buf[i + 1])) i += 2; obj[name] = buf.toString('utf16le', s, i); i += 2; break; }
        case 0x07: obj[name] = buf.readBigUInt64LE(i).toString(); i += 8; break;
        case 0x0a: obj[name] = buf.readBigInt64LE(i).toString(); i += 8; break;
        default: throw new Error(`tipo desconhecido 0x${t.toString(16)} em ${i}`);
      }
    }
    return obj;
  };
  return node();
}

/** Monta um arquivo binário (usado só nos testes). */
function build(obj) {
  const parts = [];
  const cstr = (s) => Buffer.concat([Buffer.from(String(s), 'utf8'), Buffer.from([0])]);
  const walk = (o) => {
    for (const [k, v] of Object.entries(o)) {
      if (v && typeof v === 'object') { parts.push(Buffer.from([0x00]), cstr(k)); walk(v); parts.push(Buffer.from([0x08])); }
      else if (typeof v === 'number') { const b = Buffer.alloc(4); b.writeInt32LE(v); parts.push(Buffer.from([0x02]), cstr(k), b); }
      else parts.push(Buffer.from([0x01]), cstr(k), cstr(v));
    }
  };
  walk(obj);
  parts.push(Buffer.from([0x08]));
  return Buffer.concat(parts);
}

module.exports = { parse, build };
