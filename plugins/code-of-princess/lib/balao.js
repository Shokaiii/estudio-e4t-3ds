// Peças da prévia do balão de fala: fundo e placa do nome (.rtx) e retratos (.rani).
//
// RTEX (.rtx):  "RTEX", 0x08 u16 largura, 0x0A u16 altura, 0x18 u16 formato (0x0D),
//               0x1A u16 bits por pixel (16); imagem a partir de 0x20.
// RANI (.rani): "RANI"; cabeçalho de 12 palavras com os deslocamentos de cada seção:
//   [4] texturas  (u32 n; n × {u32 desloc, u32 tamanho, u16 formato, u16 bpp, u16 larg, u16 alt, u32 ?})
//   [5] peças     (u32 n; n × {u16 u, u16 v, s16 x, s16 y, u16 larg, u16 alt})  u,v = canto na textura
//   [6] quadros   (u16 n, u16 tamanho do registro, u32 ?; registro: u16 textura, u16 ?, u16 ?, peças u16 até 0xFFFF)
//   [7] animações (u32 n; n × {u16 tipo, u16 quadros, u32 desloc}; cada quadro = u16 quadro, u16 ?)
//       tipo 3 = expressão do retrato (corpo inteiro); tipo 2 = camada (ex.: a venda do Liongate)
// Formato 0x0D = RGBA4444, em ladrilhos 8×8 (ordem Morton), guardado de baixo para cima.
'use strict';

const { decodificarRgba4 } = require('./textura');

function lerRtex(buf) {
  if (buf.toString('latin1', 0, 4) !== 'RTEX') throw new Error('Textura RTEX inválida.');
  const W = buf.readUInt16LE(8), H = buf.readUInt16LE(10), fmt = buf.readUInt16LE(0x18);
  if (fmt !== 0x0d) throw new Error(`Formato de textura não suportado (${fmt}).`);
  return { w: W, h: H, rgba: decodificarRgba4(buf.subarray(0x20), W, H) };
}

function recortar(img, x, y, w, h) {
  const out = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) out.set(img.rgba.subarray(((y + j) * img.w + x) * 4, ((y + j) * img.w + x + w) * 4), j * w * 4);
  return { w, h, rgba: out };
}

function lerRani(buf) {
  if (buf.toString('latin1', 0, 4) !== 'RANI') throw new Error('Arquivo RANI inválido.');
  const H = i => buf.readUInt32LE(i * 4);
  const nt = buf.readUInt32LE(H(4));
  const texturas = [];
  for (let i = 0; i < nt; i++) {
    const o = H(4) + 4 + i * 0x14;
    texturas.push({ off: buf.readUInt32LE(o), tam: buf.readUInt32LE(o + 4), fmt: buf.readUInt16LE(o + 8), w: buf.readUInt16LE(o + 12), h: buf.readUInt16LE(o + 14) });
  }
  const np = buf.readUInt32LE(H(5)), pecas = [];
  for (let i = 0; i < np; i++) {
    const o = H(5) + 4 + i * 12;
    pecas.push({ u: buf.readUInt16LE(o), v: buf.readUInt16LE(o + 2), x: buf.readInt16LE(o + 4), y: buf.readInt16LE(o + 6), w: buf.readUInt16LE(o + 8), h: buf.readUInt16LE(o + 10) });
  }
  const nq = buf.readUInt16LE(H(6)), tq = buf.readUInt16LE(H(6) + 2), quadros = [];
  for (let i = 0; i < nq; i++) {
    const o = H(6) + 8 + i * tq, ps = [];
    for (let k = o + 6; k + 2 <= o + tq; k += 2) { const v = buf.readUInt16LE(k); if (v === 0xffff) break; ps.push(v); }
    quadros.push({ textura: buf.readUInt16LE(o), pecas: ps });
  }
  const na = buf.readUInt32LE(H(7)), anims = [];
  for (let i = 0; i < na; i++) {
    const o = H(7) + 4 + i * 8, tipo = buf.readUInt16LE(o), n = buf.readUInt16LE(o + 2), off = buf.readUInt32LE(o + 4);
    const fr = []; for (let k = 0; k < n && off; k++) fr.push(buf.readUInt16LE(off + k * 4));
    anims.push({ tipo, quadros: fr });
  }
  return { buf, texturas, pecas, quadros, anims };
}

// Monta o retrato: expressão (animação tipo 3) + camadas fixas (tipo 2 de um quadro só).
// Devolve a imagem e a origem (ponto de apoio: base do retrato).
function comporRetrato(buf, expressao) {
  const r = lerRani(buf);
  const valida = a => a.quadros.length && a.quadros.every(q => q < r.quadros.length);
  const exprs = r.anims.map((a, i) => ({ a, i })).filter(({ a }) => a.tipo === 3 && valida(a)).map(x => x.i);
  const camadas = r.anims.filter(a => a.tipo === 2 && valida(a) && new Set(a.quadros).size === 1).map(a => a.quadros[0]);
  let usar;
  if (exprs.length) {
    const e = exprs.includes(expressao) ? expressao : exprs[0];
    usar = [r.anims[e].quadros[0], ...camadas];
    expressao = e;
  } else if (camadas.length) {
    // retratos sem expressões (ex.: Allegro com guitarra): cada "camada" é uma pose
    const poses = r.anims.map((a, i) => ({ a, i })).filter(({ a }) => a.tipo === 2 && valida(a)).map(x => x.i);
    const e = poses.includes(expressao) ? expressao : poses[0];
    usar = [r.anims[e].quadros[0]]; expressao = e;
    exprs.push(...poses);
  } else return null;

  // limites
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of usar) for (const p of r.quadros[q].pecas.map(i => r.pecas[i]))
    { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h); }
  const W = x1 - x0, H = y1 - y0, rgba = new Uint8ClampedArray(W * H * 4);   // ClampedArray: arredonda na mistura
  const cache = new Map();
  for (const q of usar) {
    const t = r.quadros[q].textura, tx = r.texturas[t];
    if (!cache.has(t)) cache.set(t, decodificarRgba4(buf.subarray(tx.off, tx.off + tx.tam), tx.w, tx.h));
    const src = cache.get(t);
    for (const p of r.quadros[q].pecas.map(i => r.pecas[i])) {
      for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
        if (p.u + x >= tx.w || p.v + y >= tx.h) continue;
        const s = ((p.v + y) * tx.w + p.u + x) * 4, a = src[s + 3] / 255;
        if (!a) continue;
        const d = ((p.y - y0 + y) * W + p.x - x0 + x) * 4, b = rgba[d + 3] / 255;
        const ao = a + b * (1 - a);
        for (let k = 0; k < 3; k++) rgba[d + k] = (src[s + k] * a + rgba[d + k] * b * (1 - a)) / ao;
        rgba[d + 3] = ao * 255;
      }
    }
  }
  return { w: W, h: H, ox: -x0, oy: -y0, rgba, expressao, expressoes: exprs };
}

// Peças do balão de fala em _spec_en/rtex/ui/common_all_ui.rtx
const BALAO = { fundo: [324, 112, 95, 76], placa: [366, 300, 144, 31] };
function pecasDoBalao(rtxBuf) {
  const img = lerRtex(rtxBuf);
  return Object.fromEntries(Object.entries(BALAO).map(([k, r]) => [k, recortar(img, ...r)]));
}

module.exports = { lerRtex, lerRani, comporRetrato, pecasDoBalao };
