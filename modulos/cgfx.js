// Módulo CGFX (imagem): arquivos .bcres (modelos 3D, cenários) — mostra e troca as texturas de dentro.
// DATA -> dicionário de texturas -> TXOB. As texturas mantêm tamanho, formato e mipmaps originais.
// Vindo do Estúdio ACNLWA.
'use strict';
const T = require('./lib/texturas');
const { nomesUnicos } = require('./lib/util-imagem');

function lerNome(b, p) { let z = p; while (z < b.length && b[z]) z++; return b.toString('utf8', p, z); }

function texturas(b) {
  if (b.toString('latin1', 0, 4) !== 'CGFX') throw new Error('Assinatura "CGFX" não encontrada.');
  const D = b.readUInt16LE(6);
  if (b.toString('latin1', D, D + 4) !== 'DATA') throw new Error('Bloco DATA não encontrado.');
  const p = D + 8 + 8, n = b.readUInt32LE(p);
  const lista = [];
  if (!n) return lista;
  const dict = p + 4 + b.readUInt32LE(p + 4);
  if (b.toString('latin1', dict, dict + 4) !== 'DICT') throw new Error('Dicionário de texturas não encontrado.');
  for (let k = 0; k < n; k++) {
    const e = dict + 0x1C + k * 16;
    const nome = lerNome(b, e + 8 + b.readUInt32LE(e + 8));
    const o = e + 12 + b.readUInt32LE(e + 12);
    const t = { nome, txob: o };
    if (b.toString('latin1', o + 4, o + 8) !== 'TXOB') { t.problema = 'não é TXOB'; lista.push(t); continue; }
    const tipo = b.readUInt32LE(o);
    if (tipo !== 0x20000011) { t.problema = tipo === 0x20000009 ? 'textura de cubo (não suportada)' : 'referência a textura externa'; lista.push(t); continue; }
    const H = b.readUInt32LE(o + 0x18), W = b.readUInt32LE(o + 0x1C), mip = b.readUInt32LE(o + 0x28) || 1;
    const formato = T.PICA[b.readUInt32LE(o + 0x34)];
    const bytes = b.readUInt32LE(o + 0x44), dados = o + 0x48 + b.readUInt32LE(o + 0x48);
    Object.assign(t, { W, H, w: W, h: H, mip, formato: formato || '?', bytes, dados });
    if (!formato) t.problema = 'formato desconhecido ' + b.readUInt32LE(o + 0x34);
    else if (T.tamanhoComMipmaps(formato, W, H, mip) !== bytes || dados + bytes > b.length) t.problema = 'tamanho dos dados não confere';
    lista.push(t);
  }
  return lista;
}

module.exports = {
  id: 'cgfx', nome: 'Modelo/texturas CGFX', tipo: 'imagem', extensoes: ['.bcres', '.cgfx'],
  detectar: (nome, b) => b.length >= 0x20 && b.toString('latin1', 0, 4) === 'CGFX',
  abrir: (b) => ({ buf: b, texturas: nomesUnicos(texturas(b)).map((t, i) => ({ ...t, i })) }),
  ler: (ctx, t) => T.decodificar(ctx.buf.subarray(t.dados), t.formato, t.w, t.h),
  montar(ctx, trocas) {
    const buf = Buffer.from(ctx.buf);
    for (const [i, img] of trocas) { const t = ctx.texturas[i]; T.codificarComMipmaps(img, t.formato, t.w, t.h, t.mip).copy(buf, t.dados); }
    return buf;
  },
};
