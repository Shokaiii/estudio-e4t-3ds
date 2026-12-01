// Módulo SMDH (imagem): ícone do menu HOME (48×48 e 24×24, RGB565).
// O exefs\icon.bin não é aplicado pelo LayeredFS, então lá ele é só visualização. Vindo do Estúdio ACNLWA.
'use strict';
const T = require('./lib/texturas');

module.exports = {
  id: 'smdh', nome: 'Ícone SMDH', tipo: 'imagem', extensoes: ['.icn', '.smdh'],
  detectar: (nome, b) => b.length >= 0x36C0 && b.toString('latin1', 0, 4) === 'SMDH',
  abrir: (b) => ({ buf: b, texturas: [
    { i: 0, nome: 'icone_48', W: 48, H: 48, w: 48, h: 48, formato: 'RGB565', inicio: 0x24C0, detalhe: 'Ícone grande (menu HOME)' },
    { i: 1, nome: 'icone_24', W: 24, H: 24, w: 24, h: 24, formato: 'RGB565', inicio: 0x2040, detalhe: 'Ícone pequeno (gerado do grande se não for editado)' },
  ] }),
  ler: (ctx, t) => T.decodificar(ctx.buf.subarray(t.inicio), t.formato, t.w, t.h),
  montar(ctx, trocas) {
    const buf = Buffer.from(ctx.buf);
    if (trocas.has(0) && !trocas.has(1)) trocas = new Map([...trocas, [1, T.redimensionar(trocas.get(0), 24, 24)]]);
    for (const [i, img] of trocas) { const t = ctx.texturas[i]; T.codificar(img, t.formato, t.w, t.h).copy(buf, t.inicio); }
    return buf;
  },
};
