// Módulo PNG: leitura e gravação (sem dependências; usa o zlib do Node). Vindo do Estúdio ACNLWA.
// Lê todos os tipos comuns: cinza, RGB, paleta, cinza+alfa, RGBA; 1/2/4/8/16 bits; entrelaçado (Adam7);
// transparência por tRNS. Grava sempre RGBA de 8 bits.
'use strict';
const zlib = require('zlib');

const ASSINATURA = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

function tamanhoPng(buf) {
  if (!buf || buf.length < 24 || !buf.subarray(0, 8).equals(ASSINATURA)) throw new Error('O arquivo não é um PNG válido.');
  if (buf.toString('latin1', 12, 16) !== 'IHDR') throw new Error('PNG sem bloco IHDR.');
  return { W: buf.readUInt32BE(16), H: buf.readUInt32BE(20) };
}

// CRC32 (tabela)
const CRC = new Int32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c; }
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }

function bloco(tipo, dados) {
  const t = Buffer.from(tipo, 'latin1'), len = Buffer.alloc(4), crc = Buffer.alloc(4);
  len.writeUInt32BE(dados.length); crc.writeUInt32BE(crc32(Buffer.concat([t, dados])));
  return Buffer.concat([len, t, dados, crc]);
}

// { W, H, rgba } -> PNG
function gravarPng(img) {
  const { W, H, rgba } = img;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const L = W * 4, bruto = Buffer.alloc((L + 1) * H);
  for (let y = 0; y < H; y++) {
    // filtro "Sub" ou nenhum: escolhe o de menor soma (bom o bastante e rápido)
    const lin = rgba.subarray(y * L, y * L + L), o = y * (L + 1);
    let s0 = 0, s1 = 0;
    for (let i = 0; i < L; i++) { s0 += lin[i] < 128 ? lin[i] : 256 - lin[i]; const d = (lin[i] - (i >= 4 ? lin[i - 4] : 0)) & 255; s1 += d < 128 ? d : 256 - d; }
    if (s1 < s0) { bruto[o] = 1; for (let i = 0; i < L; i++) bruto[o + 1 + i] = (lin[i] - (i >= 4 ? lin[i - 4] : 0)) & 255; }
    else { bruto[o] = 0; lin.copy(bruto, o + 1); }
  }
  return Buffer.concat([ASSINATURA, bloco('IHDR', ihdr), bloco('IDAT', zlib.deflateSync(bruto, { level: 9 })), bloco('IEND', Buffer.alloc(0))]);
}

function paeth(a, b, c) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); return pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }

// PNG -> { W, H, rgba }
function lerPng(buf) {
  const { W, H } = tamanhoPng(buf);
  let p = 8, prof, tipo, entrel, paleta = null, trns = null;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (t === 'IHDR') { prof = d[8]; tipo = d[9]; entrel = d[12]; }
    else if (t === 'PLTE') paleta = d;
    else if (t === 'tRNS') trns = d;
    else if (t === 'IDAT') idat.push(d);
    else if (t === 'IEND') break;
    p += 12 + len;
  }
  if (![0, 2, 3, 4, 6].includes(tipo)) throw new Error('Tipo de PNG não suportado: ' + tipo);
  if (tipo === 3 && !paleta) throw new Error('PNG com paleta, mas sem bloco PLTE.');
  const canais = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[tipo];
  const bppBits = canais * prof, bpp = Math.max(1, bppBits >> 3);
  const dados = zlib.inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(W * H * 4);
  const max = (1 << prof) - 1;

  let pos = 0;
  function passada(x0, y0, dx, dy) {
    const w = Math.ceil((W - x0) / dx), h = Math.ceil((H - y0) / dy);
    if (w <= 0 || h <= 0) return;
    const L = Math.ceil(w * bppBits / 8);
    let ant = Buffer.alloc(L);
    for (let y = 0; y < h; y++) {
      const f = dados[pos++], lin = Buffer.from(dados.subarray(pos, pos + L)); pos += L;
      for (let i = 0; i < L; i++) {
        const a = i >= bpp ? lin[i - bpp] : 0, b = ant[i], c = i >= bpp ? ant[i - bpp] : 0;
        if (f === 1) lin[i] = (lin[i] + a) & 255;
        else if (f === 2) lin[i] = (lin[i] + b) & 255;
        else if (f === 3) lin[i] = (lin[i] + ((a + b) >> 1)) & 255;
        else if (f === 4) lin[i] = (lin[i] + paeth(a, b, c)) & 255;
      }
      ant = lin;
      const amostra = (x, c) => {               // valor do canal c do pixel x (0..max)
        if (prof === 8) return lin[x * canais + c];
        if (prof === 16) return lin.readUInt16BE((x * canais + c) * 2);
        const bit = (x * canais + c) * prof;
        return (lin[bit >> 3] >> (8 - prof - (bit & 7))) & max;
      };
      const oito = v => prof === 16 ? v >> 8 : prof === 8 ? v : Math.round(v * 255 / max);
      for (let x = 0; x < w; x++) {
        const o = ((y0 + y * dy) * W + (x0 + x * dx)) * 4;
        let r, g, b, al = 255;
        if (tipo === 0) { const v = amostra(x, 0); r = g = b = oito(v); if (trns && trns.length >= 2 && v === trns.readUInt16BE(0)) al = 0; }
        else if (tipo === 2) { const R = amostra(x, 0), G = amostra(x, 1), B = amostra(x, 2); r = oito(R); g = oito(G); b = oito(B);
          if (trns && trns.length >= 6 && R === trns.readUInt16BE(0) && G === trns.readUInt16BE(2) && B === trns.readUInt16BE(4)) al = 0; }
        else if (tipo === 3) { const i = amostra(x, 0); r = paleta[i * 3]; g = paleta[i * 3 + 1]; b = paleta[i * 3 + 2]; if (trns && i < trns.length) al = trns[i]; }
        else if (tipo === 4) { r = g = b = oito(amostra(x, 0)); al = oito(amostra(x, 1)); }
        else { r = oito(amostra(x, 0)); g = oito(amostra(x, 1)); b = oito(amostra(x, 2)); al = oito(amostra(x, 3)); }
        out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = al;
      }
    }
  }
  if (entrel) for (const [x0, y0, dx, dy] of [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]]) passada(x0, y0, dx, dy);
  else passada(0, 0, 1, 1);
  return { W, H, rgba: out };
}

module.exports = { tamanhoPng, lerPng, gravarPng, crc32 };
