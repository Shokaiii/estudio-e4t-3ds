// Formato: CWAV (.bcwav) — o áudio padrão do 3DS. Também aparece dentro de pacotes (ex.: .dat no
// RARC do Code of Princess). Lê PCM8, PCM16 e DSP-ADPCM; a dublagem é gravada em DSP-ADPCM, com a
// taxa e o laço do original.
'use strict';
const cw = require('./lib/cwav');
const CODEC = { 0: 'PCM 8 bits', 1: 'PCM 16 bits', 2: 'DSP-ADPCM', 3: 'IMA-ADPCM' };

module.exports = {
  id: 'cwav', nome: 'Áudio CWAV (3DS)', tipo: 'audio', extensoes: ['.bcwav', '.cwav'],
  detectar: (nome, b) => b.length >= 0x40 && b.toString('latin1', 0, 4) === 'CWAV',
  info(b) {
    const c = cw.lerCwav(b);
    return { codec: CODEC[c.codificacao] || 'codificação ' + c.codificacao, taxa: c.taxa, canais: c.canais.length, amostras: c.numAmostras,
      duracao: c.duracao, laco: !!c.laco, problema: c.codificacao > 2 ? 'codificação não suportada' : null };
  },
  decodificar(b) { const r = cw.decodificarCwav(b); return { canais: r.pcm, taxa: r.taxa }; },
  codificar(original, canais) { const c = cw.lerCwav(original); return cw.montarCwav(canais, c.taxa, c.laco); },
};
