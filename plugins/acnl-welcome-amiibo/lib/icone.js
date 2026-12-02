// romfs\GameIcon\*.ctpk: o ícone usado dentro do jogo, guardado como textura RGB565 pura
// (sem cabeçalho, apesar da extensão): 40×40 ou 48×48. Vindo do Estúdio ACNLWA.
'use strict';
const T = require('../../../modulos/lib/texturas');

const lado = (b) => { const l = Math.sqrt(b.length / 2); return Number.isInteger(l) && l % 8 === 0 ? l : 0; };

module.exports = {
  id: 'icone-acnl', nome: 'Ícone do jogo (RGB565)', tipo: 'imagem', extensoes: ['.ctpk'],
  detectar: (nome, b) => /^game_icon_\d+\.ctpk$/i.test(nome) && !!lado(b) && b.toString('latin1', 0, 4) !== 'CTPK',
  abrir(b) { const l = lado(b); return { buf: b, texturas: [{ i: 0, nome: 'icone_' + l, W: l, H: l, w: l, h: l, formato: 'RGB565' }] }; },
  ler: (ctx, t) => T.decodificar(ctx.buf, t.formato, t.w, t.h),
  montar: (ctx, trocas) => { const img = trocas.get(0); const t = ctx.texturas[0]; return img ? T.codificar(img, 'RGB565', t.w, t.h) : Buffer.from(ctx.buf); },
};
