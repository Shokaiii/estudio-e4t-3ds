// Codificação e decodificação das texturas da GPU do 3DS (PICA200).
//
// Todos os formatos usados no jogo: RGBA8, RGB8, RGBA5551, RGB565, RGBA4, LA8, HILO8, L8, A8, LA4,
// L4, A4, ETC1 e ETC1A4. A imagem fica guardada em blocos de 8×8 pixels ("tiles"), em ordem Z
// (morton) dentro de cada bloco; o ETC1 usa blocos de 4×4 dentro dos tiles de 8×8.
//
// Imagem em memória: { W, H, rgba } — rgba é um Buffer com W*H*4 bytes (R, G, B, A), de cima para baixo.
// A textura guardada no arquivo pode ser maior que a imagem (largura/altura arredondadas para o tile
// ou para potência de 2): "decodificar" lê a área toda e corta; "codificar" preenche a sobra
// repetindo a borda da imagem.
'use strict';

// Nomes dos formatos. Os arquivos guardam números diferentes conforme o tipo:
//   BCLIM:                 L8 A8 LA4 LA8 HILO8 RGB565 RGB8 RGBA5551 RGBA4 RGBA8 ETC1 ETC1A4 L4 A4
//   PICA (CGFX/BCFNT/...): RGBA8 RGB8 RGBA5551 RGB565 RGBA4 LA8 HILO8 L8 A8 LA4 L4 A4 ETC1 ETC1A4
const BCLIM = ['L8', 'A8', 'LA4', 'LA8', 'HILO8', 'RGB565', 'RGB8', 'RGBA5551', 'RGBA4', 'RGBA8', 'ETC1', 'ETC1A4', 'L4', 'A4'];
const PICA = ['RGBA8', 'RGB8', 'RGBA5551', 'RGB565', 'RGBA4', 'LA8', 'HILO8', 'L8', 'A8', 'LA4', 'L4', 'A4', 'ETC1', 'ETC1A4'];

const BPP = { RGBA8: 32, RGB8: 24, RGBA5551: 16, RGB565: 16, RGBA4: 16, LA8: 16, HILO8: 16, L8: 8, A8: 8, LA4: 8, L4: 4, A4: 4, ETC1: 4, ETC1A4: 8 };

// O que cada formato guarda (para avisos na interface).
const DESCRICAO = {
  RGBA8: 'cores completas com transparência', RGB8: 'cores completas, sem transparência',
  RGBA5551: 'cores reduzidas (32 tons por canal), transparência só liga/desliga',
  RGB565: 'cores reduzidas (32/64 tons por canal), sem transparência',
  RGBA4: 'cores reduzidas (16 tons por canal) com transparência',
  LA8: 'tons de cinza com transparência', HILO8: 'mapa de normais (2 canais)',
  L8: 'tons de cinza, sem transparência', A8: 'só transparência (a cor vem do jogo)',
  LA4: 'tons de cinza (16) com transparência (16 níveis)', L4: 'tons de cinza (16), sem transparência',
  A4: 'só transparência, 16 níveis (a cor vem do jogo)',
  ETC1: 'comprimido (ETC1), sem transparência — pode borrar detalhes finos',
  ETC1A4: 'comprimido (ETC1) com transparência de 16 níveis — pode borrar detalhes finos',
};

const tamanhoDados = (fmt, w, h) => (w * h * BPP[fmt]) >> 3;

// Posição (em pixels) dentro do tile 8×8 -> índice em ordem Z.
const MORTON = new Uint8Array(64);
for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
  let m = 0;
  for (let b = 0; b < 3; b++) m |= ((x >> b) & 1) << (2 * b) | ((y >> b) & 1) << (2 * b + 1);
  MORTON[y * 8 + x] = m;
}

const c5 = v => (v << 3) | (v >> 2), c6 = v => (v << 2) | (v >> 4), c4 = v => v * 17;
const q = (v, bits) => Math.round(v * ((1 << bits) - 1) / 255);
const luma = (r, g, b) => Math.round(0.299 * r + 0.587 * g + 0.114 * b);

// ---------------- ETC1 ----------------
const ETC_TAB = [[2, 8], [5, 17], [9, 29], [13, 42], [18, 60], [24, 80], [33, 106], [47, 183]];
const clamp = v => v < 0 ? 0 : v > 255 ? 255 : v;

// Decodifica um bloco ETC1 (64 bits, já como dois inteiros de 32 bits: alto e baixo) em 16 cores.
function etc1Bloco(hi, lo, out) {          // out: Uint8Array(16*3), pixel (x,y) em (x*4+y)*3? -> usamos [y*4+x]
  const diff = (hi >> 1) & 1, flip = hi & 1;
  const t1 = (hi >> 5) & 7, t2 = (hi >> 2) & 7;
  let r1, g1, b1, r2, g2, b2;
  if (diff) {
    const r = (hi >>> 27) & 31, g = (hi >>> 19) & 31, b = (hi >>> 11) & 31;
    const dr = ((hi >>> 24) & 7) << 29 >> 29, dg = ((hi >>> 16) & 7) << 29 >> 29, db = ((hi >>> 8) & 7) << 29 >> 29;
    r1 = c5(r); g1 = c5(g); b1 = c5(b);
    r2 = c5((r + dr) & 31); g2 = c5((g + dg) & 31); b2 = c5((b + db) & 31);
  } else {
    r1 = c4((hi >>> 28) & 15); r2 = c4((hi >>> 24) & 15);
    g1 = c4((hi >>> 20) & 15); g2 = c4((hi >>> 16) & 15);
    b1 = c4((hi >>> 12) & 15); b2 = c4((hi >>> 8) & 15);
  }
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
    const k = x * 4 + y;
    const seg = flip ? (y >= 2) : (x >= 2);
    const tab = ETC_TAB[seg ? t2 : t1];
    const msb = (lo >>> (16 + k)) & 1, lsb = (lo >>> k) & 1;
    const m = msb ? (lsb ? -tab[1] : -tab[0]) : (lsb ? tab[1] : tab[0]);    // 00:+a 01:+b 10:-a 11:-b
    const o = (y * 4 + x) * 3;
    out[o] = clamp((seg ? r2 : r1) + m); out[o + 1] = clamp((seg ? g2 : g1) + m); out[o + 2] = clamp((seg ? b2 : b1) + m);
  }
}

// Codificador ETC1: para cada bloco testa as duas divisões (2×4 / 4×2), os modos individual e
// diferencial e as 8 tabelas. A cor base é refinada (média de "pixel − modificador") e depois
// quantizada testando os vizinhos. A diferença de cor pesa menos nos pixels transparentes.
const MODS = ETC_TAB.map(([a, b]) => [a, b, -a, -b]);            // índices: 0:+a 1:+b 2:-a 3:-b
const IDX_BITS = [[0, 0], [0, 1], [1, 0], [1, 1]];                // (msb, lsb) para +a, +b, -a, -b
const PR = 0.299, PG = 0.587, PB = 0.114;
// erro de uma sub-área (8 pixels) com cor base inteira (0..255) e tabela t; idx opcional recebe os índices
function erroSub(px, w, r0, g0, b0, t, idx) {
  let err = 0;
  const md = MODS[t];
  for (let j = 0; j < 8; j++) {
    const i = j * 3; let best = 1e18, bk = 0;
    for (let k = 0; k < 4; k++) {
      const m = md[k];
      let v = r0 + m; const dr = (v < 0 ? 0 : v > 255 ? 255 : v) - px[i];
      v = g0 + m; const dg = (v < 0 ? 0 : v > 255 ? 255 : v) - px[i + 1];
      v = b0 + m; const db = (v < 0 ? 0 : v > 255 ? 255 : v) - px[i + 2];
      const e = dr * dr * PR + dg * dg * PG + db * db * PB;
      if (e < best) { best = e; bk = k; }
    }
    err += best * w[j];
    if (idx) idx[j] = bk;
  }
  return err;
}
// Para cada tabela, a cor base ideal (sem quantizar) e o erro; devolve as tabelas ordenadas.
function tabelasCandidatas(px, w) {
  let sw = 0, mr = 0, mg = 0, mb = 0;
  for (let j = 0; j < 8; j++) { sw += w[j]; mr += px[j * 3] * w[j]; mg += px[j * 3 + 1] * w[j]; mb += px[j * 3 + 2] * w[j]; }
  mr /= sw; mg /= sw; mb /= sw;
  const idx = new Uint8Array(8), res = [];
  for (let t = 0; t < 8; t++) {
    let r = mr, g = mg, b = mb;
    for (let it = 0; it < 3; it++) {
      erroSub(px, w, Math.round(r), Math.round(g), Math.round(b), t, idx);
      let nr = 0, ng = 0, nb = 0;
      for (let j = 0; j < 8; j++) { const m = MODS[t][idx[j]]; nr += (px[j * 3] - m) * w[j]; ng += (px[j * 3 + 1] - m) * w[j]; nb += (px[j * 3 + 2] - m) * w[j]; }
      r = nr / sw; g = ng / sw; b = nb / sw;
    }
    res.push({ t, r, g, b, e: erroSub(px, w, Math.round(r), Math.round(g), Math.round(b), t) });
  }
  return res.sort((x, y) => x.e - y.e);
}
// Cores quantizadas (bits por canal) perto da ideal, com o erro de cada uma.
function quantizadas(px, w, cands, bits, quantas) {
  const max = (1 << bits) - 1, exp = bits === 4 ? c4 : c5, out = [];
  for (const c of cands.slice(0, quantas)) {
    const q0 = [c.r, c.g, c.b].map(v => Math.max(0, Math.min(max, Math.round(v * max / 255))));
    for (let dr = -1; dr <= 1; dr++) for (let dg = -1; dg <= 1; dg++) for (let db = -1; db <= 1; db++) {
      const qr = q0[0] + dr, qg = q0[1] + dg, qb = q0[2] + db;
      if (qr < 0 || qg < 0 || qb < 0 || qr > max || qg > max || qb > max) continue;
      const base = [exp(qr), exp(qg), exp(qb)];
      let melhorT = c.t, melhorE = erroSub(px, w, base[0], base[1], base[2], c.t);
      out.push({ e: melhorE, t: melhorT, q: [qr, qg, qb], base });
    }
  }
  return out.sort((x, y) => x.e - y.e);
}
// bloco: Uint8Array(16*3) [y*4+x], peso: Float32Array(16). Devolve [hi, lo].
function etc1Codificar(bloco, peso) {
  let melhor = null;
  for (let flip = 0; flip < 2; flip++) {
    const sub = [new Float32Array(24), new Float32Array(24)], subW = [new Float32Array(8), new Float32Array(8)], pos = [[], []], n = [0, 0];
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
      const s = flip ? (y >= 2 ? 1 : 0) : (x >= 2 ? 1 : 0);
      const o = (y * 4 + x) * 3, j = n[s]++;
      sub[s][j * 3] = bloco[o]; sub[s][j * 3 + 1] = bloco[o + 1]; sub[s][j * 3 + 2] = bloco[o + 2];
      subW[s][j] = peso[y * 4 + x] + 1e-3; pos[s].push(x * 4 + y);
    }
    const tc = [tabelasCandidatas(sub[0], subW[0]), tabelasCandidatas(sub[1], subW[1])];
    // modo individual (4 bits por canal, cada metade independente)
    const i0 = quantizadas(sub[0], subW[0], tc[0], 4, 3)[0], i1 = quantizadas(sub[1], subW[1], tc[1], 4, 3)[0];
    const cand = [{ diff: 0, s: [i0, i1], e: i0.e + i1.e }];
    // modo diferencial (5 bits; a segunda cor = primeira + diferença de -4..3)
    const d0 = quantizadas(sub[0], subW[0], tc[0], 5, 3).slice(0, 48), d1 = quantizadas(sub[1], subW[1], tc[1], 5, 3).slice(0, 48);
    let par = null;
    for (const a of d0) { if (par && a.e >= par.e) break;
      for (const b of d1) { if (par && a.e + b.e >= par.e) break;
        if (b.q.every((v, k) => v - a.q[k] >= -4 && v - a.q[k] <= 3)) { par = { a, b, e: a.e + b.e }; break; } } }
    if (!par) {                                   // nenhum par cabe na diferença: aproxima a segunda cor
      const a = d0[0], q2 = d1[0].q.map((v, k) => Math.max(a.q[k] - 4, Math.min(a.q[k] + 3, v))), base = q2.map(c5);
      let bt = 0, be = 1e18; for (let t = 0; t < 8; t++) { const e = erroSub(sub[1], subW[1], base[0], base[1], base[2], t); if (e < be) { be = e; bt = t; } }
      par = { a, b: { e: be, t: bt, q: q2, base }, e: a.e + be };
    }
    cand.push({ diff: 1, s: [par.a, par.b], e: par.e });
    for (const c of cand) if (!melhor || c.e < melhor.e) melhor = { ...c, flip, sub, subW, pos };
  }
  const { diff, flip, s, sub, subW, pos } = melhor;
  let hi;
  if (diff) {
    const q1 = s[0].q, d = s[1].q.map((v, k) => v - q1[k]);
    hi = (q1[0] << 27) | ((d[0] & 7) << 24) | (q1[1] << 19) | ((d[1] & 7) << 16) | (q1[2] << 11) | ((d[2] & 7) << 8);
  } else {
    const q1 = s[0].q, q2 = s[1].q;
    hi = (q1[0] << 28) | (q2[0] << 24) | (q1[1] << 20) | (q2[1] << 16) | (q1[2] << 12) | (q2[2] << 8);
  }
  hi |= (s[0].t << 5) | (s[1].t << 2) | (diff << 1) | flip;
  let lo = 0;
  const idx = new Uint8Array(8);
  for (let k = 0; k < 2; k++) {
    erroSub(sub[k], subW[k], s[k].base[0], s[k].base[1], s[k].base[2], s[k].t, idx);
    for (let j = 0; j < 8; j++) { const [m, l] = IDX_BITS[idx[j]], bit = pos[k][j]; if (m) lo |= 1 << (16 + bit); if (l) lo |= 1 << bit; }
  }
  return [hi >>> 0, lo >>> 0];
}

// ---------------- decodificação ----------------
// dados: Buffer com a textura; fmt: nome; w,h: tamanho guardado (múltiplos de 8).
// Devolve rgba (w*h*4), de cima para baixo.
function decodificarBruto(dados, fmt, w, h) {
  if (!BPP[fmt]) throw new Error('Formato de textura desconhecido: ' + fmt);
  const precisa = tamanhoDados(fmt, w, h);
  if (dados.length < precisa) throw new Error(`Dados curtos para ${fmt} ${w}×${h}: ${dados.length} de ${precisa} bytes.`);
  const out = Buffer.alloc(w * h * 4);
  const set = (x, y, r, g, b, a) => { const o = (y * w + x) * 4; out[o] = r; out[o + 1] = g; out[o + 2] = b; out[o + 3] = a; };
  if (fmt === 'ETC1' || fmt === 'ETC1A4') {
    const alfa = fmt === 'ETC1A4';
    let p = 0;
    const cor = new Uint8Array(48);
    for (let ty = 0; ty < h; ty += 8) for (let tx = 0; tx < w; tx += 8)
      for (let bi = 0; bi < 4; bi++) {
        const bx = tx + (bi & 1) * 4, by = ty + (bi >> 1) * 4;
        let aLo = 0, aHi = 0;
        if (alfa) { aLo = dados.readUInt32LE(p); aHi = dados.readUInt32LE(p + 4); p += 8; }
        const lo = dados.readUInt32LE(p), hi = dados.readUInt32LE(p + 4); p += 8;
        etc1Bloco(hi, lo, cor);
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          const k = x * 4 + y;
          let a = 255;
          if (alfa) { const n = k < 8 ? (aLo >>> (k * 4)) & 15 : (aHi >>> ((k - 8) * 4)) & 15; a = n * 17; }
          const o = (y * 4 + x) * 3;
          set(bx + x, by + y, cor[o], cor[o + 1], cor[o + 2], a);
        }
      }
    return out;
  }
  const bpp = BPP[fmt];
  let p = 0;
  for (let ty = 0; ty < h; ty += 8) for (let tx = 0; tx < w; tx += 8) {
    for (let k = 0; k < 64; k++) {
      // índice em ordem Z -> posição
      const m = k;
      let x = 0, y = 0;
      for (let b = 0; b < 3; b++) { x |= ((m >> (2 * b)) & 1) << b; y |= ((m >> (2 * b + 1)) & 1) << b; }
      const X = tx + x, Y = ty + y;
      let r, g, b, a = 255, v;
      switch (fmt) {
        case 'RGBA8': a = dados[p]; b = dados[p + 1]; g = dados[p + 2]; r = dados[p + 3]; break;
        case 'RGB8': b = dados[p]; g = dados[p + 1]; r = dados[p + 2]; break;
        case 'RGBA5551': v = dados.readUInt16LE(p); r = c5(v >> 11 & 31); g = c5(v >> 6 & 31); b = c5(v >> 1 & 31); a = (v & 1) * 255; break;
        case 'RGB565': v = dados.readUInt16LE(p); r = c5(v >> 11 & 31); g = c6(v >> 5 & 63); b = c5(v & 31); break;
        case 'RGBA4': v = dados.readUInt16LE(p); r = c4(v >> 12 & 15); g = c4(v >> 8 & 15); b = c4(v >> 4 & 15); a = c4(v & 15); break;
        case 'LA8': a = dados[p]; r = g = b = dados[p + 1]; break;
        case 'HILO8': g = dados[p]; r = dados[p + 1]; b = 0; break;
        case 'L8': r = g = b = dados[p]; break;
        case 'A8': r = g = b = 0; a = dados[p]; break;
        case 'LA4': v = dados[p]; r = g = b = c4(v >> 4); a = c4(v & 15); break;
        case 'L4': v = (dados[p >> 1] >> ((p & 1) * 4)) & 15; r = g = b = c4(v); break;
        case 'A4': v = (dados[p >> 1] >> ((p & 1) * 4)) & 15; r = g = b = 0; a = c4(v); break;
      }
      set(X, Y, r, g, b, a);
      p += bpp === 4 ? 1 : bpp >> 3;           // nos formatos de 4 bits "p" conta pixels
    }
  }
  return out;
}

// Corta (ou recorta) uma imagem rgba.
function cortar(rgba, w, W, H) {
  const out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) rgba.copy(out, y * W * 4, y * w * 4, y * w * 4 + W * 4);
  return out;
}
function virarVertical(rgba, W, H) {
  const out = Buffer.alloc(rgba.length), L = W * 4;
  for (let y = 0; y < H; y++) rgba.copy(out, (H - 1 - y) * L, y * L, y * L + L);
  return out;
}

// Decodifica e devolve { W, H, rgba } já cortada no tamanho visível.
// opcoes.virar: a textura está guardada de baixo para cima (CGFX).
function decodificar(dados, fmt, w, h, W = w, H = h, opcoes = {}) {
  let rgba = decodificarBruto(dados, fmt, w, h);
  if (opcoes.virar) rgba = virarVertical(rgba, w, h);
  return { W, H, rgba: (W === w && H === h) ? rgba : cortar(rgba, w, W, H) };
}

// Estende a imagem até w×h repetindo a última coluna/linha.
function estender(img, w, h) {
  const { W, H, rgba } = img;
  if (W === w && H === h) return rgba;
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.min(x, W - 1), sy = Math.min(y, H - 1), s = (sy * W + sx) * 4, o = (y * w + x) * 4;
    out[o] = rgba[s]; out[o + 1] = rgba[s + 1]; out[o + 2] = rgba[s + 2]; out[o + 3] = rgba[s + 3];
  }
  return out;
}

// ---------------- codificação ----------------
// img: { W, H, rgba }; devolve Buffer no formato fmt com tamanho w×h (múltiplos de 8).
// opcoes.original: os bytes originais da textura. Os blocos de 8×8 cujos pixels não mudaram ficam com os bytes
// originais (assim só o que foi editado é codificado de novo: no ETC1 o resto não perde qualidade, e o arquivo
// comprime como antes). Pixels totalmente transparentes contam como iguais, qualquer que seja a cor.
function codificar(img, fmt, w, h, opcoes = {}) {
  if (!BPP[fmt]) throw new Error('Formato de textura desconhecido: ' + fmt);
  const orig = opcoes.original && opcoes.original.length >= tamanhoDados(fmt, w, h) ? opcoes.original : null;
  const antes = orig ? decodificarBruto(orig, fmt, w, h) : null;
  let px;
  if (antes && (img.W < w || img.H < h)) {
    // a parte fora da área visível fica como no original
    px = Buffer.from(opcoes.virar ? virarVertical(antes, w, h) : antes);
    for (let y = 0; y < img.H; y++) px.set(img.rgba.subarray(y * img.W * 4, (y + 1) * img.W * 4), y * w * 4);
  } else px = estender(img, w, h);
  if (opcoes.virar) px = virarVertical(px, w, h);
  const out = codificarPx(px, fmt, w, h);
  if (orig) {
    const porBloco = (BPP[fmt] * 64) >> 3;
    let k = 0;
    for (let ty = 0; ty < h; ty += 8) for (let tx = 0; tx < w; tx += 8, k++) {
      let igual = true;
      for (let y = 0; y < 8 && igual; y++) for (let x = 0; x < 8; x++) {
        const o = ((ty + y) * w + tx + x) * 4;
        if (px[o + 3] === 0 && antes[o + 3] === 0) continue;
        if (px[o] !== antes[o] || px[o + 1] !== antes[o + 1] || px[o + 2] !== antes[o + 2] || px[o + 3] !== antes[o + 3]) { igual = false; break; }
      }
      if (igual) orig.copy(out, k * porBloco, k * porBloco, (k + 1) * porBloco);
    }
  }
  return out;
}
function codificarPx(px, fmt, w, h) {
  const out = Buffer.alloc(tamanhoDados(fmt, w, h));
  const get = (x, y) => (y * w + x) * 4;
  if (fmt === 'ETC1' || fmt === 'ETC1A4') {
    const alfa = fmt === 'ETC1A4';
    let p = 0;
    const bloco = new Uint8Array(48), peso = new Float32Array(16);
    for (let ty = 0; ty < h; ty += 8) for (let tx = 0; tx < w; tx += 8)
      for (let bi = 0; bi < 4; bi++) {
        const bx = tx + (bi & 1) * 4, by = ty + (bi >> 1) * 4;
        let aLo = 0, aHi = 0;
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          const o = get(bx + x, by + y), k = x * 4 + y;
          bloco[(y * 4 + x) * 3] = px[o]; bloco[(y * 4 + x) * 3 + 1] = px[o + 1]; bloco[(y * 4 + x) * 3 + 2] = px[o + 2];
          peso[y * 4 + x] = alfa ? 0.35 + 0.65 * px[o + 3] / 255 : 1;      // nos modelos 3D a transparência às vezes é máscara: a cor nunca é ignorada
          if (alfa) { const n = q(px[o + 3], 4); if (k < 8) aLo |= n << (k * 4); else aHi |= n << ((k - 8) * 4); }
        }
        if (alfa) { out.writeUInt32LE(aLo >>> 0, p); out.writeUInt32LE(aHi >>> 0, p + 4); p += 8; }
        const [hi, lo] = etc1Codificar(bloco, peso);
        out.writeUInt32LE(lo, p); out.writeUInt32LE(hi, p + 4); p += 8;
      }
    return out;
  }
  const bpp = BPP[fmt];
  let p = 0;
  for (let ty = 0; ty < h; ty += 8) for (let tx = 0; tx < w; tx += 8) {
    for (let k = 0; k < 64; k++) {
      let x = 0, y = 0;
      for (let b = 0; b < 3; b++) { x |= ((k >> (2 * b)) & 1) << b; y |= ((k >> (2 * b + 1)) & 1) << b; }
      const o = get(tx + x, ty + y);
      const r = px[o], g = px[o + 1], b = px[o + 2], a = px[o + 3];
      switch (fmt) {
        case 'RGBA8': out[p] = a; out[p + 1] = b; out[p + 2] = g; out[p + 3] = r; break;
        case 'RGB8': out[p] = b; out[p + 1] = g; out[p + 2] = r; break;
        case 'RGBA5551': out.writeUInt16LE(q(r, 5) << 11 | q(g, 5) << 6 | q(b, 5) << 1 | (a >= 128 ? 1 : 0), p); break;
        case 'RGB565': out.writeUInt16LE(q(r, 5) << 11 | q(g, 6) << 5 | q(b, 5), p); break;
        case 'RGBA4': out.writeUInt16LE(q(r, 4) << 12 | q(g, 4) << 8 | q(b, 4) << 4 | q(a, 4), p); break;
        case 'LA8': out[p] = a; out[p + 1] = luma(r, g, b); break;
        case 'HILO8': out[p] = g; out[p + 1] = r; break;
        case 'L8': out[p] = luma(r, g, b); break;
        case 'A8': out[p] = a; break;
        case 'LA4': out[p] = q(luma(r, g, b), 4) << 4 | q(a, 4); break;
        case 'L4': out[p >> 1] |= q(luma(r, g, b), 4) << ((p & 1) * 4); break;
        case 'A4': out[p >> 1] |= q(a, 4) << ((p & 1) * 4); break;
      }
      p += bpp === 4 ? 1 : bpp >> 3;
    }
  }
  return out;
}

// Reduz a imagem pela metade (média de 2×2), para os mipmaps.
function metade(img) {
  const W = Math.max(1, img.W >> 1), H = Math.max(1, img.H >> 1), out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = [0, 0, 0, 0], n = 0;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const sx = Math.min(img.W - 1, x * 2 + dx), sy = Math.min(img.H - 1, y * 2 + dy), o = (sy * img.W + sx) * 4;
      for (let c = 0; c < 4; c++) s[c] += img.rgba[o + c]; n++;
    }
    for (let c = 0; c < 4; c++) out[(y * W + x) * 4 + c] = Math.round(s[c] / n);
  }
  return { W, H, rgba: out };
}
// Redimensiona (vizinho mais próximo com média de área), usado para gerar o ícone pequeno.
function redimensionar(img, W, H) {
  const out = Buffer.alloc(W * H * 4), fx = img.W / W, fy = img.H / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx)), y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
    const s = [0, 0, 0, 0]; let n = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const o = (yy * img.W + xx) * 4; for (let c = 0; c < 4; c++) s[c] += img.rgba[o + c]; n++; }
    for (let c = 0; c < 4; c++) out[(y * W + x) * 4 + c] = Math.round(s[c] / n);
  }
  return { W, H, rgba: out };
}

// Codifica a imagem com todos os níveis de mipmap (cada nível tem metade do tamanho do anterior).
function codificarComMipmaps(img, fmt, w, h, niveis, opcoes = {}) {
  const partes = [];
  let atual = img, cw = w, ch = h;
  for (let n = 0; n < Math.max(1, niveis); n++) {
    if (n) { atual = metade(atual); cw = Math.max(8, cw >> 1); ch = Math.max(8, ch >> 1); }
    partes.push(codificar(atual, fmt, cw, ch, opcoes));
  }
  return Buffer.concat(partes);
}
function tamanhoComMipmaps(fmt, w, h, niveis) {
  let t = 0, cw = w, ch = h;
  for (let n = 0; n < Math.max(1, niveis); n++) { if (n) { cw = Math.max(8, cw >> 1); ch = Math.max(8, ch >> 1); } t += tamanhoDados(fmt, cw, ch); }
  return t;
}

// Como a imagem fica depois de passar pelo formato (prévia "no jogo").
function simular(img, fmt) {
  const w = Math.ceil(img.W / 8) * 8, h = Math.ceil(img.H / 8) * 8;
  return decodificar(codificar(img, fmt, w, h), fmt, w, h, img.W, img.H);
}

const potencia2 = v => { let p = 8; while (p < v) p <<= 1; return p; };

module.exports = {
  BCLIM, PICA, BPP, DESCRICAO, tamanhoDados, decodificar, decodificarBruto, codificar, codificarComMipmaps,
  tamanhoComMipmaps, simular, metade, redimensionar, virarVertical, potencia2, MORTON,
};
