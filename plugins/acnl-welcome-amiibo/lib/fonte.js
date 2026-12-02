// Fonte das falas (romfs\Font\Garden_msg_size16.bcfnt) para a prévia: medidas reais (CWDH) e as
// folhas juntas numa imagem só. Se as folhas foram editadas na aba Imagens, valem as editadas.
// Vindo do Estúdio ACNLWA (ferramentas\fonte.js).
'use strict';
const bcfnt = require('../../../modulos/bcfnt');

const ARQ_FONTE = 'romfs/Font/Garden_msg_size16.bcfnt';

// buf: o .bcfnt original · editada(i) -> { W, H, rgba } | null (folha editada no projeto)
function carregar(buf, editada = () => null) {
  const ctx = bcfnt.abrir(buf), f = ctx.fonte;
  const fi = buf.readUInt16LE(6);
  const alter = buf.readUInt16LE(fi + 0x0A);
  const padrao = [buf.readInt8(fi + 0x0C), buf[fi + 0x0D], buf[fi + 0x0E]];
  const ascendente = buf[fi + 0x1E] || f.base;
  // CWDH: blocos encadeados (primeiro glifo, último, próximo) + 3 bytes por glifo
  const larg = [];
  for (let p = buf.readUInt32LE(fi + 0x14), voltas = 0; p && voltas < 1024; voltas++) {
    const c = p - 8;
    if (buf.toString('latin1', c, c + 4) !== 'CWDH') break;
    const a = buf.readUInt16LE(c + 8), z = buf.readUInt16LE(c + 10);
    for (let g = a; g <= z; g++) larg[g] = [buf.readInt8(c + 16 + (g - a) * 3), buf[c + 17 + (g - a) * 3], buf[c + 18 + (g - a) * 3]];
    p = buf.readUInt32LE(c + 12);
  }
  // atlas: folhas empilhadas (W × H·folhas), só o alfa (a cor vem da prévia)
  const W = f.W, H = f.H * f.folhas, alfa = new Uint8Array(W * H);
  for (const t of ctx.texturas) {
    const img = editada(t.i) || bcfnt.ler(ctx, t);
    for (let y = 0; y < f.H; y++) for (let x = 0; x < f.W; x++) alfa[(t.i * f.H + y) * W + x] = img.rgba[(y * img.W + x) * 4 + 3];
  }
  return {
    info: { celula: f.celula, colunas: f.colunas, linhas: f.linhas, porFolha: f.porFolha, folhas: f.folhas, W: f.W, H: f.H, ascendente, alter, padrao },
    mapa: [...f.mapa], larg, alfa,
  };
}

module.exports = { carregar, ARQ_FONTE };
