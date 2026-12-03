// zlib com tamanho EXATO: para pacotes em que o espaço comprimido de cada arquivo não pode mudar
// (ex.: o img.bin do New Love Plus+). Comprime com o zlib do Node e, se não couber, com o zopfli
// (modulos\lib\zopfli: código do Google, Apache-2.0, compilado para WASM sem libc).
//
// Montagem: 78 DA · deflate cru sem bloco final · blocos vazios que completam o tamanho · bloco final vazio · adler32.
//   bloco fixo vazio = 10 bits; bloco "stored" vazio = 3 bits + alinhamento + 4 bytes; final fixo vazio = 10 bits.
// Combinando os três dá para acertar qualquer tamanho a partir de ~8 bytes acima do deflate.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

let Z = null;
function zopfli() {
  if (Z) return Z;
  const m = new WebAssembly.Module(fs.readFileSync(path.join(__dirname, 'zopfli', 'zopfli.wasm')));
  Z = new WebAssembly.Instance(m, {}).exports;
  return Z;
}
// deflate cru sem o bloco final -> { bytes, bits }
function cruZlib(dados, nivel = 9) {
  const b = zlib.deflateRawSync(dados, { level: nivel, memLevel: 9, finishFlush: zlib.constants.Z_SYNC_FLUSH });
  return { bytes: b, bits: b.length * 8 };
}
function cruZopfli(dados, iteracoes = 15) {
  const z = zopfli();
  const p = z.zop_buffer(Math.max(1, dados.length));
  new Uint8Array(z.memory.buffer, p, dados.length).set(dados);
  const n = z.zop_comprimir(p, dados.length, iteracoes);
  const s = z.zop_saida(), bp = z.zop_bp();
  const bytes = Buffer.from(new Uint8Array(z.memory.buffer, s, n));
  z.zop_liberar(p);
  return { bytes, bits: n * 8 - (bp ? 8 - bp : 0) };
}

const adler32 = (d) => { let a = 1, b = 0; for (let i = 0; i < d.length; i++) { a = (a + d[i]) % 65521; b = (b + a) % 65521; } return ((b << 16) | a) >>> 0; };

// completa o deflate cru até "bytesCorpo" bytes; -> Buffer ou null
function completar(cru, bytesCorpo) {
  const R = cru.bits;
  for (let a = 0; a < 8; a++) for (const s of [0, 1]) {
    let bit = R + 10 * a, k = 0;
    if (s) {
      bit = ((bit + 3 + 7) & ~7) + 32;                // stored vazio (alinha)
      const resto = bytesCorpo - (bit / 8) - 2;      // final fixo vazio ocupa 10 bits = 2 bytes (alinhado)
      if (resto < 0 || resto % 5) continue;
      k = resto / 5; bit += k * 40;
    }
    bit += 10;
    if (Math.ceil(bit / 8) !== bytesCorpo) continue;
    // escreve
    const out = Buffer.alloc(bytesCorpo);
    cru.bytes.copy(out, 0, 0, Math.ceil(R / 8));
    let p = R;
    const put = (v, n) => { for (let i = 0; i < n; i++, p++) if ((v >> i) & 1) out[p >> 3] |= 1 << (p & 7); };
    const fixoVazio = (final) => { put(final ? 1 : 0, 1); put(1, 2); put(0, 7); };
    for (let i = 0; i < a; i++) fixoVazio(false);
    if (s) {
      put(0, 1); put(0, 2); p = (p + 7) & ~7;
      for (let i = 0; i <= k; i++) { out[p >> 3] = 0; out[(p >> 3) + 1] = 0; out[(p >> 3) + 2] = 0xFF; out[(p >> 3) + 3] = 0xFF; p += 32; if (i < k) { put(0, 1); put(0, 2); p = (p + 7) & ~7; } }
    }
    fixoVazio(true);
    return out;
  }
  return null;
}

// -> Buffer com exatamente "alvo" bytes, ou { falta } (quantos bytes passaram no melhor caso)
function zlibExato(dados, alvo, { lento = true } = {}) {
  const ad = Buffer.alloc(4); ad.writeUInt32BE(adler32(dados));
  const corpoAlvo = alvo - 6;
  let melhor = Infinity;
  const tentar = (cru) => {
    melhor = Math.min(melhor, Math.ceil(cru.bits / 8) + 2 - corpoAlvo);
    const c = completar(cru, corpoAlvo);
    return c ? Buffer.concat([Buffer.from([0x78, 0xDA]), c, ad]) : null;
  };
  let r = tentar(cruZlib(dados, 9)) || tentar(cruZlib(dados, 6));
  if (r) return r;
  if (lento) for (const it of dados.length > (2 << 20) ? [5] : dados.length > (256 << 10) ? [5, 15] : [10, 40]) {
    r = tentar(cruZopfli(dados, it));
    if (r) return r;
  }
  return { falta: Math.max(1, melhor) };
}

module.exports = { zlibExato, cruZlib, cruZopfli, completar };
