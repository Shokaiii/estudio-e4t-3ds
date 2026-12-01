// Funções comuns aos módulos de imagem. Vindas do Estúdio ACNLWA (formatos.js).
'use strict';
const T = require('./texturas');

const nomeSeguro = s => String(s).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '') || 'textura';

// Deixa os nomes das texturas únicos (nome, nome~2, nome~3...).
function nomesUnicos(lista) {
  const vistos = new Map();
  for (const t of lista) {
    const base = nomeSeguro(t.nome), k = base.toLowerCase(), n = vistos.get(k) || 0;
    t.nome = n ? `${base}~${n + 1}` : base; vistos.set(k, n + 1);
  }
  return lista;
}

// Tamanho guardado de uma textura cujo tamanho visível é W×H e cujos dados têm "bytes" bytes.
function tamanhoGuardado(fmt, W, H, bytes, mip = 1) {
  const op = [[T.potencia2(W), T.potencia2(H)], [Math.ceil(W / 8) * 8, Math.ceil(H / 8) * 8]];
  for (const [w, h] of op) if (T.tamanhoComMipmaps(fmt, w, h, mip) === bytes) return { w, h };
  return null;
}

module.exports = { nomeSeguro, nomesUnicos, tamanhoGuardado };
