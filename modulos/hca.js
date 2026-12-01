// Formato: HCA (CRI Middleware) — .hca e .hcamx. Muito usado em jogos com o middleware da CRI.
// Decodificação: porte do CriTools (MIT). Codificação: porte do VGAudio (MIT), usando o
// cabeçalho do arquivo original como modelo (mesma taxa, canais, tamanho de quadro e bandas).
// Não suporta HCA criptografado nem a versão 2.x com HFR (o programa avisa).
'use strict';
const { decodeHca } = require('./lib/hca');
const { codificarHca, lerCabecalho } = require('./lib/hca-codificador');

const ehHca = (b) => b.length >= 8 && (b.readUInt32LE(0) & 0x7F7F7F7F) === 0x00414348;

module.exports = {
  id: 'hca', nome: 'Áudio HCA (CRI)', tipo: 'audio', extensoes: ['.hca', '.hcamx'],
  detectar: (nome, b) => ehHca(b),
  info(b) {
    const h = lerCabecalho(b);
    return { codec: 'HCA', taxa: h.taxa, canais: h.canais, amostras: h.amostras, duracao: h.duracao, laco: !!h.laco,
      problema: h.cripto ? 'HCA criptografado: dá para ouvir, mas não para trocar' : h.bandasHfr ? 'HCA com HFR (versão 2.x): não dá para trocar' : null };
  },
  // -> { canais: [Float32Array], taxa }, sem as amostras de preenchimento do começo e do fim
  decodificar(b) {
    const h = lerCabecalho(b);
    const d = decodeHca(b);
    const ch = d.channelCount, total = d.pcmData.length / ch;
    const ini = h.inseridas, n = Math.max(0, Math.min(h.amostras, total - ini));
    const canais = Array.from({ length: ch }, (_, c) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = d.pcmData[(ini + i) * ch + c]; return a; });
    return { canais, taxa: h.taxa };
  },
  // canais já na taxa e no número de canais do original
  codificar: (original, canais) => codificarHca(canais, original),
};
