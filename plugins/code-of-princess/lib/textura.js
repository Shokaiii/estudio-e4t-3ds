// Formatos de textura do Code of Princess (todos guardados como na GPU do 3DS:
// ladrilhos 8×8 em ordem Z, imagem de baixo para cima).
//
//   0x000D  RGBA4444 — 2 bytes por pixel (interface, retratos)
//   0x1002  ETC1A4   — 1 byte por pixel: blocos 4×4 de 16 bytes (8 de alfa 4 bits + 8 de ETC1)
//   0x0078  paleta de 256 cores RGBA4444 + índices de 8 bits comprimidos:
//           0x00 nn nn = sequência de nnnn (u16 big-endian) pixels com índice 0 (transparente);
//           outro byte = índice literal; os zeros do fim são omitidos.
//
// Todas as funções trabalham com RGBA 8 bits, linha 0 = topo da imagem.
'use strict';

const FORMATOS = {
  0x000D: { nome: 'RGBA4444', bpp: 2 },
  0x1002: { nome: 'ETC1A4', bpp: 1 },
  0x0078: { nome: 'Paleta 8 bits (RLE)', bpp: 0 },
};
const nomeFormato = f => (f === 'rgb565' ? 'RGB565' : FORMATOS[f] ? FORMATOS[f].nome : 'desconhecido 0x' + f.toString(16).toUpperCase().padStart(4, '0'));

// Ordem Z dentro do ladrilho 8×8
const MORTON = (() => {
  const m = [];
  for (let i = 0; i < 64; i++) {
    let x = 0, y = 0;
    for (let b = 0; b < 3; b++) { x |= ((i >> (2 * b)) & 1) << b; y |= ((i >> (2 * b + 1)) & 1) << b; }
    m.push([x, y]);
  }
  return m;
})();

// Para cada posição na memória, o índice do pixel na imagem (linha 0 = topo).
// virar = true: guardada de baixo para cima (texturas do jogo); false: de cima para baixo (ícone SMDH).
const cacheOrdem = new Map();
function ordem(W, H, virar = true) {
  const k = W + 'x' + H + (virar ? 'v' : '');
  if (cacheOrdem.has(k)) return cacheOrdem.get(k);
  const r = new Int32Array(W * H);
  let i = 0;
  for (let ty = 0; ty < H; ty += 8) for (let tx = 0; tx < W; tx += 8)
    for (const [x, y] of MORTON) r[i++] = (virar ? H - 1 - (ty + y) : ty + y) * W + tx + x;
  if (cacheOrdem.size > 40) cacheOrdem.delete(cacheOrdem.keys().next().value);
  cacheOrdem.set(k, r);
  return r;
}

// ---------- RGBA4444 ----------
function decodificarRgba4(d, W, H) {
  const out = new Uint8Array(W * H * 4), ord = ordem(W, H);
  for (let i = 0; i < W * H; i++) {
    const v = d[i * 2] | (d[i * 2 + 1] << 8), o = ord[i] * 4;
    out[o] = (v >> 12) * 17; out[o + 1] = ((v >> 8) & 15) * 17; out[o + 2] = ((v >> 4) & 15) * 17; out[o + 3] = (v & 15) * 17;
  }
  return out;
}
const q4 = v => (v * 15 + 127) / 255 | 0;          // 0..255 -> 0..15 (arredondado)
function codificarRgba4(rgba, W, H) {
  const out = Buffer.alloc(W * H * 2), ord = ordem(W, H);
  for (let i = 0; i < W * H; i++) {
    const o = ord[i] * 4;
    out.writeUInt16LE((q4(rgba[o]) << 12) | (q4(rgba[o + 1]) << 8) | (q4(rgba[o + 2]) << 4) | q4(rgba[o + 3]), i * 2);
  }
  return out;
}

// ---------- RGB565 (ícone do menu HOME, SMDH) ----------
function decodificarRgb565(d, W, H, virar = false) {
  const out = new Uint8Array(W * H * 4), ord = ordem(W, H, virar);
  for (let i = 0; i < W * H; i++) {
    const v = d[i * 2] | (d[i * 2 + 1] << 8), o = ord[i] * 4;
    const r = v >> 11, g = (v >> 5) & 63, b = v & 31;
    out[o] = (r << 3) | (r >> 2); out[o + 1] = (g << 2) | (g >> 4); out[o + 2] = (b << 3) | (b >> 2); out[o + 3] = 255;
  }
  return out;
}
function codificarRgb565(rgba, W, H, virar = false) {
  const out = Buffer.alloc(W * H * 2), ord = ordem(W, H, virar);
  for (let i = 0; i < W * H; i++) {
    const o = ord[i] * 4;
    const r = Math.round(rgba[o] * 31 / 255), g = Math.round(rgba[o + 1] * 63 / 255), b = Math.round(rgba[o + 2] * 31 / 255);
    out.writeUInt16LE((r << 11) | (g << 5) | b, i * 2);
  }
  return out;
}

// ---------- ETC1 / ETC1A4 ----------
const TAB = [[2, 8, -2, -8], [5, 17, -5, -17], [9, 29, -9, -29], [13, 42, -13, -42],
  [18, 60, -18, -60], [24, 80, -24, -80], [33, 106, -33, -106], [47, 183, -47, -183]];
const lim = v => (v < 0 ? 0 : v > 255 ? 255 : v);

// bloco ETC1 (hi, lo = metades de 32 bits) -> cores[16][3], índice y*4+x
function blocoEtc1(hi, lo, cores) {
  const diff = (hi >>> 1) & 1, flip = hi & 1;
  const t1 = (hi >>> 5) & 7, t2 = (hi >>> 2) & 7;
  let c1, c2;
  if (diff) {
    const e = x => (x << 3) | (x >> 2), d = x => (x > 3 ? x - 8 : x);
    const r = (hi >>> 27) & 31, g = (hi >>> 19) & 31, b = (hi >>> 11) & 31;
    c1 = [e(r), e(g), e(b)];
    c2 = [e((r + d((hi >>> 24) & 7)) & 31), e((g + d((hi >>> 16) & 7)) & 31), e((b + d((hi >>> 8) & 7)) & 31)];
  } else {
    c1 = [((hi >>> 28) & 15) * 17, ((hi >>> 20) & 15) * 17, ((hi >>> 12) & 15) * 17];
    c2 = [((hi >>> 24) & 15) * 17, ((hi >>> 16) & 15) * 17, ((hi >>> 8) & 15) * 17];
  }
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
    const i = x * 4 + y;
    const idx = (((lo >>> (16 + i)) & 1) << 1) | ((lo >>> i) & 1);
    const seg = flip ? y >= 2 : x >= 2;
    const base = seg ? c2 : c1, t = TAB[seg ? t2 : t1][idx];
    const c = cores[y * 4 + x];
    c[0] = lim(base[0] + t); c[1] = lim(base[1] + t); c[2] = lim(base[2] + t);
  }
}

// Percorre os blocos 4×4 na ordem da memória: cb(k, X0, Y0) com Y0 = topo do bloco na imagem final
function blocos(W, H, cb) {
  let k = 0;
  for (let ty = 0; ty < H; ty += 8) for (let tx = 0; tx < W; tx += 8)
    for (const [bx, by] of [[0, 0], [4, 0], [0, 4], [4, 4]]) cb(k++, tx + bx, ty + by);
}
// pixel (x, y) do bloco (y para baixo na memória) -> índice na imagem
const pxImg = (W, H, X0, Y0, x, y) => (H - 1 - (Y0 + y)) * W + X0 + x;

function decodificarEtc1a4(d, W, H) {
  const out = new Uint8Array(W * H * 4), cores = Array.from({ length: 16 }, () => [0, 0, 0]);
  blocos(W, H, (k, X0, Y0) => {
    const o = k * 16;
    const aLo = d.readUInt32LE(o), aHi = d.readUInt32LE(o + 4);
    blocoEtc1(d.readUInt32LE(o + 12), d.readUInt32LE(o + 8), cores);
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
      const ai = x * 4 + y;
      const a = ((ai < 8 ? aLo >>> (ai * 4) : aHi >>> ((ai - 8) * 4)) & 15) * 17;
      const p = pxImg(W, H, X0, Y0, x, y) * 4, c = cores[y * 4 + x];
      out[p] = c[0]; out[p + 1] = c[1]; out[p + 2] = c[2]; out[p + 3] = a;
    }
  });
  return out;
}

// Melhor tabela/índices para um sub-bloco com cor base já quantizada.
// px: [[r,g,b,peso], ...]  ->  { erro, tabela, idx[] }
function melhorTabela(px, base) {
  let melhor = null;
  for (let t = 0; t < 8; t++) {
    let erro = 0;
    const idx = [];
    for (const [r, g, b, w] of px) {
      let be = Infinity, bi = 0;
      for (let m = 0; m < 4; m++) {
        const v = TAB[t][m];
        const dr = lim(base[0] + v) - r, dg = lim(base[1] + v) - g, db = lim(base[2] + v) - b;
        const e = dr * dr * 2 + dg * dg * 4 + db * db * 3;          // peso perceptual simples
        if (e < be) { be = e; bi = m; }
      }
      erro += be * w; idx.push(bi);
      if (melhor && erro >= melhor.erro) break;
    }
    if (!melhor || erro < melhor.erro) melhor = { erro, tabela: t, idx };
  }
  return melhor;
}
const media = px => {
  let r = 0, g = 0, b = 0, w = 0;
  for (const p of px) { r += p[0] * p[3]; g += p[1] * p[3]; b += p[2] * p[3]; w += p[3]; }
  return w ? [r / w, g / w, b / w] : [0, 0, 0];
};

// Codifica um bloco 4×4: cor[y*4+x] = [r,g,b,peso] -> { hi, lo }
function codificarBlocoEtc1(cor) {
  let melhor = null;
  for (const flip of [0, 1]) {
    const sub = [[], []], pos = [[], []];
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
      const s = flip ? (y >= 2 ? 1 : 0) : (x >= 2 ? 1 : 0);
      sub[s].push(cor[y * 4 + x]); pos[s].push(x * 4 + y);
    }
    const m = [media(sub[0]), media(sub[1])];
    // modo diferencial (5 bits + diferença de -4..3)
    const q5 = m.map(c => c.map(v => Math.max(0, Math.min(31, Math.round(v * 31 / 255)))));
    const dd = [0, 1, 2].map(i => q5[1][i] - q5[0][i]);
    const tent = [];
    if (dd.every(v => v >= -4 && v <= 3)) {
      const e5 = x => (x << 3) | (x >> 2);
      tent.push({ diff: 1, bases: [q5[0].map(e5), q5[1].map(e5)], q: q5 });
    }
    // modo individual (4 bits cada)
    const q4b = m.map(c => c.map(v => Math.max(0, Math.min(15, Math.round(v / 17)))));
    tent.push({ diff: 0, bases: [q4b[0].map(v => v * 17), q4b[1].map(v => v * 17)], q: q4b });
    for (const t of tent) {
      const r0 = melhorTabela(sub[0], t.bases[0]), r1 = melhorTabela(sub[1], t.bases[1]);
      const erro = r0.erro + r1.erro;
      if (!melhor || erro < melhor.erro) melhor = { erro, flip, t, r: [r0, r1], pos };
    }
  }
  const { flip, t, r, pos } = melhor;
  let hi;
  if (t.diff) {
    const [a, b] = t.q, d = i => (b[i] - a[i]) & 7;
    hi = (a[0] << 27) | (d(0) << 24) | (a[1] << 19) | (d(1) << 16) | (a[2] << 11) | (d(2) << 8);
  } else {
    const [a, b] = t.q;
    hi = (a[0] << 28) | (b[0] << 24) | (a[1] << 20) | (b[1] << 16) | (a[2] << 12) | (b[2] << 8);
  }
  hi |= (r[0].tabela << 5) | (r[1].tabela << 2) | (t.diff << 1) | flip;
  let lo = 0;
  for (let s = 0; s < 2; s++) r[s].idx.forEach((m, j) => {
    const i = pos[s][j];
    lo |= ((m & 1) << i) | (((m >> 1) & 1) << (16 + i));
  });
  return { hi: hi >>> 0, lo: lo >>> 0 };
}

// Codifica ETC1A4. Se "original" (bytes da textura original) for dado, cada bloco cujos
// pixels não mudaram é copiado do original sem perda.
function codificarEtc1a4(rgba, W, H, original) {
  const out = Buffer.alloc(W * H);
  const antes = original ? decodificarEtc1a4(original, W, H) : null;
  const cor = Array.from({ length: 16 }, () => [0, 0, 0, 1]);
  let copiados = 0;
  blocos(W, H, (k, X0, Y0) => {
    const o = k * 16;
    if (antes) {
      let igual = true;
      for (let y = 0; y < 4 && igual; y++) for (let x = 0; x < 4; x++) {
        const p = pxImg(W, H, X0, Y0, x, y) * 4;
        if (antes[p] !== rgba[p] || antes[p + 1] !== rgba[p + 1] || antes[p + 2] !== rgba[p + 2] || antes[p + 3] !== rgba[p + 3]) { igual = false; break; }
      }
      if (igual) { original.copy(out, o, o, o + 16); copiados++; return; }
    }
    let aLo = 0, aHi = 0, opaco = 0;
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
      const p = pxImg(W, H, X0, Y0, x, y) * 4, ai = x * 4 + y, a = q4(rgba[p + 3]);
      if (ai < 8) aLo |= a << (ai * 4); else aHi |= a << ((ai - 8) * 4);
      const c = cor[y * 4 + x];
      c[0] = rgba[p]; c[1] = rgba[p + 1]; c[2] = rgba[p + 2];
      c[3] = 1 + rgba[p + 3];          // pixels transparentes pesam pouco
      if (rgba[p + 3]) opaco++;
    }
    out.writeUInt32LE(aLo >>> 0, o); out.writeUInt32LE(aHi >>> 0, o + 4);
    const { hi, lo } = opaco || !antes ? codificarBlocoEtc1(cor) : { hi: original.readUInt32LE(o + 12), lo: original.readUInt32LE(o + 8) };
    out.writeUInt32LE(lo, o + 8); out.writeUInt32LE(hi, o + 12);
  });
  return { dados: out, copiados };
}

// ---------- Paleta + RLE ----------
function descomprimirRle(src, total) {
  const idx = new Uint8Array(total);
  let q = 0, p = 0;
  while (p < src.length && q < total) {
    const c = src[p++];
    if (c === 0) {
      if (p + 1 >= src.length) break;
      q += (src[p] << 8) | src[p + 1]; p += 2;          // índice 0 já é o valor inicial
    } else idx[q++] = c;
  }
  return idx;          // o que faltar fica 0 (zeros finais omitidos)
}
function comprimirRle(idx) {
  let fim = idx.length;
  while (fim > 0 && idx[fim - 1] === 0) fim--;          // zeros finais omitidos, como no original
  const out = [];
  for (let i = 0; i < fim;) {
    if (idx[i] !== 0) { out.push(idx[i++]); continue; }
    let n = 1;
    while (i + n < fim && idx[i + n] === 0 && n < 0xFFFF) n++;
    out.push(0, n >> 8, n & 255); i += n;
  }
  return Buffer.from(out);
}
const corPaleta = v => [(v >> 12) * 17, ((v >> 8) & 15) * 17, ((v >> 4) & 15) * 17, (v & 15) * 17];

function decodificarPaleta(src, W, H, paleta) {
  const idx = descomprimirRle(src, W * H), ord = ordem(W, H), out = new Uint8Array(W * H * 4);
  const cores = paleta.map(corPaleta);
  for (let i = 0; i < W * H; i++) {
    const c = cores[idx[i]], o = ord[i] * 4;
    out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = c[3];
  }
  return out;
}

// Reaproveita a paleta original (ela é compartilhada por todos os quadros do arquivo):
// cada pixel vira a cor mais próxima da paleta.
function codificarPaleta(rgba, W, H, paleta) {
  const cores = paleta.map(corPaleta), ord = ordem(W, H);
  const transp = cores.findIndex(c => c[3] === 0);
  const memo = new Map();
  cores.forEach((c, k) => { const ch = ((c[0] << 24) | (c[1] << 16) | (c[2] << 8) | c[3]) >>> 0; if (!memo.has(ch)) memo.set(ch, { i: k, exato: true }); });
  const idx = new Uint8Array(W * H);
  let aproximados = 0;
  for (let i = 0; i < W * H; i++) {
    const o = ord[i] * 4, r = rgba[o], g = rgba[o + 1], b = rgba[o + 2], a = rgba[o + 3];
    const chave = ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
    let m = memo.get(chave);
    if (m === undefined) {
      if (a === 0 && transp >= 0) m = { i: transp, exato: true };
      else {
        let be = Infinity, bi = 0;
        for (let k = 0; k < cores.length; k++) {
          const c = cores[k], dr = c[0] - r, dg = c[1] - g, db = c[2] - b, da = c[3] - a;
          const e = (dr * dr * 2 + dg * dg * 4 + db * db * 3) * (a + c[3] + 2) / 512 + da * da * 6;
          if (e < be) { be = e; bi = k; }
        }
        m = { i: bi, exato: false };
      }
      memo.set(chave, m);
    }
    if (!m.exato) aproximados++;
    idx[i] = m.i;
  }
  return { dados: comprimirRle(idx), aproximados };
}

module.exports = {
  FORMATOS, nomeFormato, ordem,
  decodificarRgba4, codificarRgba4, decodificarRgb565, codificarRgb565,
  decodificarEtc1a4, codificarEtc1a4,
  descomprimirRle, comprimirRle, decodificarPaleta, codificarPaleta,
};
