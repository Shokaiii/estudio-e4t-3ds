// Módulo BCLIM (imagem): textura de layout, quase sempre dentro de um .arc (DARC).
// O cabeçalho fica no FIM do arquivo ("CLIM" ... bloco "imag" com largura, altura e formato).
// A imagem editada mantém o tamanho e o formato originais. Vindo do Estúdio ACNLWA.
'use strict';
const T = require('./lib/texturas');
const { tamanhoGuardado } = require('./lib/util-imagem');

function info(f) {
  if (f.length < 0x28 || f.toString('latin1', f.length - 0x28, f.length - 0x24) !== 'CLIM') return null;
  const im = f.length - 0x14;
  if (f.toString('latin1', im, im + 4) !== 'imag') return null;
  return { W: f.readUInt16LE(im + 8), H: f.readUInt16LE(im + 10), codigo: f.readUInt32LE(im + 12) };
}

module.exports = {
  id: 'bclim', nome: 'Textura BCLIM', tipo: 'imagem', extensoes: ['.bclim'],
  // (um .arc cujo último arquivo é um BCLIM também termina em "CLIM": pacotes ficam de fora)
  detectar: (nome, b) => b.toString('latin1', 0, 4) !== 'darc' && !!info(b),
  abrir(b) {
    const i = info(b);
    if (!i) throw new Error('Cabeçalho BCLIM não reconhecido.');
    const formato = T.BCLIM[i.codigo];
    const nome = 'textura';
    if (!formato) return { buf: b, texturas: [{ i: 0, nome, W: i.W, H: i.H, formato: 'formato ' + i.codigo, problema: 'formato de pixel desconhecido' }] };
    const bytes = b.readUInt32LE(b.length - 4);
    const g = tamanhoGuardado(formato, i.W, i.H, bytes);
    const t = { i: 0, nome, W: i.W, H: i.H, formato, inicio: 0 };
    if (!g) t.problema = `tamanho dos dados (${bytes} bytes) não confere com ${i.W}×${i.H} ${formato}`;
    else Object.assign(t, g);
    return { buf: b, texturas: [t] };
  },
  ler: (ctx, t) => T.decodificar(ctx.buf.subarray(t.inicio), t.formato, t.w, t.h, t.W, t.H),
  montar(ctx, trocas) {
    const buf = Buffer.from(ctx.buf);
    for (const [i, img] of trocas) { const t = ctx.texturas[i]; T.codificar(img, t.formato, t.w, t.h, { original: ctx.buf.subarray(t.inicio) }).copy(buf, t.inicio); }
    return buf;
  },
};
