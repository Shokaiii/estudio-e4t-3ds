// Fonte do jogo (_spec_en/font/*.fnt).
// Formato ("FD"):
//   0x14 u16  quantidade de caracteres
//   0x16 u16  tamanho da fonte; 0x18 u16 largura da célula; 0x1A u16 altura da célula
//   0x20      tabela de códigos (u16 UTF-16, um por caractere)
//   depois    tabela de glifos, 12 bytes cada: float x (÷256), float y (÷1024), u32 avanço
//   resto     textura 256×1024 em ETC1A4 (blocos 4×4 em ladrilhos 8×8, guardada de baixo para cima;
//             depois de desvirar a imagem, (x, y) da tabela apontam o canto superior do glifo)
// Canal de cor = letra (branca); canal alfa = contorno.
'use strict';

const TAB = [[2, 8, -2, -8], [5, 17, -5, -17], [9, 29, -9, -29], [13, 42, -13, -42],
  [18, 60, -18, -60], [24, 80, -24, -80], [33, 106, -33, -106], [47, 183, -47, -183]];
const lim = v => v < 0 ? 0 : v > 255 ? 255 : v;

// Bloco ETC1 (64 bits, como dois inteiros de 32: alto e baixo) -> 16 cores [y][x]
function blocoEtc1(hi, lo, out) {
  const diff = (hi >>> 1) & 1, flip = hi & 1;
  const t1 = (hi >>> 5) & 7, t2 = (hi >>> 2) & 7;
  let c1, c2;
  if (diff) {
    const e = x => (x << 3) | (x >> 2), d = x => (x > 3 ? x - 8 : x);
    const r = (hi >>> 27) & 31, g = (hi >>> 19) & 31, b = (hi >>> 11) & 31;
    const dr = d((hi >>> 24) & 7), dg = d((hi >>> 16) & 7), db = d((hi >>> 8) & 7);
    c1 = [e(r), e(g), e(b)]; c2 = [e(r + dr), e(g + dg), e(b + db)];
  } else {
    const e = x => x * 17;
    c1 = [e((hi >>> 28) & 15), e((hi >>> 20) & 15), e((hi >>> 12) & 15)];
    c2 = [e((hi >>> 24) & 15), e((hi >>> 16) & 15), e((hi >>> 8) & 15)];
  }
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
    const i = x * 4 + y;
    const idx = (((lo >>> (16 + i)) & 1) << 1) | ((lo >>> i) & 1);
    const seg = flip ? y >= 2 : x >= 2;
    const base = seg ? c2 : c1, t = TAB[seg ? t2 : t1][idx];
    out[y * 4 + x] = [lim(base[0] + t), lim(base[1] + t), lim(base[2] + t)];
  }
}

// Decodifica ETC1A4 -> RGBA (linha 0 = topo da imagem, já desvirada)
function decodificarEtc1a4(d, W, H) {
  const rgba = new Uint8ClampedArray(W * H * 4);
  const cores = new Array(16);
  let k = 0;
  for (let ty = 0; ty < H; ty += 8) for (let tx = 0; tx < W; tx += 8) {
    for (const [bx, by] of [[0, 0], [4, 0], [0, 4], [4, 4]]) {
      const aLo = d.readUInt32LE(k), aHi = d.readUInt32LE(k + 4);
      const lo = d.readUInt32LE(k + 8), hi = d.readUInt32LE(k + 12);
      k += 16;
      blocoEtc1(hi, lo, cores);
      for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
        const ai = x * 4 + y;
        const a = ((ai < 8 ? aLo >>> (ai * 4) : aHi >>> ((ai - 8) * 4)) & 15) * 17;
        const X = tx + bx + x, Y = H - 1 - (ty + by + y);
        const o = (Y * W + X) * 4, c = cores[y * 4 + x];
        rgba[o] = c[0]; rgba[o + 1] = c[1]; rgba[o + 2] = c[2]; rgba[o + 3] = a;
      }
    }
  }
  return rgba;
}

function lerFonte(buf) {
  if (buf.toString('latin1', 0, 2) !== 'FD') throw new Error('Arquivo de fonte desconhecido.');
  const n = buf.readUInt16LE(0x14);
  const celulaL = buf.readUInt16LE(0x18), celulaA = buf.readUInt16LE(0x1a);
  const glifos = {};
  const tab = 0x20 + n * 2;
  for (let i = 0; i < n; i++) {
    const c = buf.readUInt16LE(0x20 + i * 2), o = tab + i * 12;
    glifos[String.fromCharCode(c)] = {
      x: Math.round(buf.readFloatLE(o) * 256), y: Math.round(buf.readFloatLE(o + 4) * 1024), w: buf.readUInt32LE(o + 8),
    };
  }
  const tex = tab + n * 12;
  const W = 256, H = (buf.length - tex) / W;
  return { tamanho: buf.readUInt16LE(0x16), celulaL, celulaA, W, H, glifos, rgba: decodificarEtc1a4(buf.subarray(tex), W, H) };
}

module.exports = { lerFonte };
