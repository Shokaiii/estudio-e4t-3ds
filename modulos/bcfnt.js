// Módulo BCFNT (imagem): fontes do 3DS. Cada "folha" é uma imagem com vários caracteres.
// Aqui as folhas podem ser vistas, exportadas e trocadas. Acrescentar caracteres novos à fonte é
// assunto da aba Textos (etapa 4). Vindo do Estúdio ACNLWA.
'use strict';
const T = require('./lib/texturas');

function lerFonte(b) {
  if (b.toString('latin1', 0, 4) !== 'CFNT') throw new Error('Assinatura "CFNT" não encontrada.');
  const fi = b.readUInt16LE(6);
  if (b.toString('latin1', fi, fi + 4) !== 'FINF') throw new Error('Bloco FINF não encontrado.');
  const tg = b.readUInt32LE(fi + 0x10) - 8, cm = b.readUInt32LE(fi + 0x18);
  if (b.toString('latin1', tg, tg + 4) !== 'TGLP') throw new Error('Bloco TGLP não encontrado.');
  const f = {
    celula: [b[tg + 8], b[tg + 9]], base: b[tg + 10], tamFolha: b.readUInt32LE(tg + 12), folhas: b.readUInt16LE(tg + 16),
    formato: T.PICA[b.readUInt16LE(tg + 18) & 0x7FFF], colunas: b.readUInt16LE(tg + 20), linhas: b.readUInt16LE(tg + 22),
    W: b.readUInt16LE(tg + 24), H: b.readUInt16LE(tg + 26), dados: b.readUInt32LE(tg + 28),
  };
  const mapa = new Map();
  for (let p = cm, voltas = 0; p && voltas < 4096; voltas++) {
    const c = p - 8;
    if (b.toString('latin1', c, c + 4) !== 'CMAP') break;
    const a = b.readUInt16LE(c + 8), z = b.readUInt16LE(c + 10), m = b.readUInt16LE(c + 12), prox = b.readUInt32LE(c + 16);
    if (m === 0) { const off = b.readUInt16LE(c + 20); for (let k = a; k <= z; k++) mapa.set(k, k - a + off); }
    else if (m === 1) { for (let k = a; k <= z; k++) { const v = b.readUInt16LE(c + 20 + (k - a) * 2); if (v !== 0xFFFF) mapa.set(k, v); } }
    else { const n = b.readUInt16LE(c + 20); for (let i = 0; i < n; i++) mapa.set(b.readUInt16LE(c + 22 + i * 4), b.readUInt16LE(c + 24 + i * 4)); }
    p = prox;
  }
  f.mapa = mapa;
  f.porFolha = f.colunas * f.linhas;
  return f;
}

module.exports = {
  id: 'bcfnt', nome: 'Fonte BCFNT', tipo: 'imagem', extensoes: ['.bcfnt'],
  lerFonte,
  detectar: (nome, b) => b.length >= 0x20 && b.toString('latin1', 0, 4) === 'CFNT',
  abrir(b) {
    const f = lerFonte(b);
    if (!f.formato) throw new Error('Formato das folhas da fonte desconhecido.');
    const porGlifo = new Map();
    for (const [c, g] of f.mapa) porGlifo.set(g, c);
    const texturas = [];
    for (let k = 0; k < f.folhas; k++) {
      let chars = '';
      for (let g = k * f.porFolha; g < (k + 1) * f.porFolha; g++) { const c = porGlifo.get(g); if (c != null) chars += String.fromCharCode(c); }
      texturas.push({ i: k, nome: 'folha_' + String(k).padStart(3, '0'), W: f.W, H: f.H, w: f.W, h: f.H, formato: f.formato,
        inicio: f.dados + k * f.tamFolha, detalhe: chars ? `${[...chars].length} caracteres: ${chars.slice(0, 60)}${chars.length > 60 ? '…' : ''}` : '' });
    }
    return { buf: b, fonte: f, texturas };
  },
  ler: (ctx, t) => T.decodificar(ctx.buf.subarray(t.inicio), t.formato, t.w, t.h),
  montar(ctx, trocas) {
    const buf = Buffer.from(ctx.buf);
    for (const [i, img] of trocas) { const t = ctx.texturas[i]; T.codificar(img, t.formato, t.w, t.h).copy(buf, t.inicio); }
    return buf;
  },
};
