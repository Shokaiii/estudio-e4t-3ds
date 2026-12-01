// Módulo LZ11 (envelope): compressão da Nintendo (primeiro byte 0x11), usada em .arc e outros arquivos.
// Um envelope não aparece como pasta na árvore: o arquivo é mostrado já descomprimido e, quando algo
// dentro dele muda, é comprimido de novo na geração do patch.
'use strict';
const L = require('./lib/lz11');

const cache = new WeakMap();      // Buffer comprimido -> Buffer descomprimido

function tentar(b) {
  if (cache.has(b)) return cache.get(b);
  let r = null;
  try {
    if (b.length >= 8 && b[0] === 0x11) {
      let tam = b.readUInt32LE(0) >>> 8;
      if (!tam) tam = b.readUInt32LE(4);
      // descomprimido não pode ser muito menor que o comprimido; e o arquivo não pode ter sobras grandes
      if (tam >= 8 && tam <= 256 * 1024 * 1024 && tam * 1.15 + 16 >= b.length) {
        const { dados, lidos } = L.descomprimirInfo(b);
        const sobra = b.subarray(lidos);
        if (sobra.length < 32 && sobra.every(x => x === 0)) r = dados;
      }
    }
  } catch { r = null; }
  cache.set(b, r);
  return r;
}

module.exports = {
  id: 'lz11', nome: 'Compressão LZ11', tipo: 'envelope',
  detectar: (nome, b) => !!tentar(b),
  abrir(b) { const d = tentar(b); if (!d) throw new Error('Não é um arquivo LZ11 válido.'); return d; },
  fechar: (dados) => L.comprimir(dados),
};
