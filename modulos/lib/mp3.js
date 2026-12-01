// MP3 a partir de áudio decodificado, com o lamejs (LGPL, modulos\lib\lamejs).
// O MP3 só aceita algumas taxas de amostragem: as outras (ex.: 32.728 Hz) viram 44.100 Hz.
'use strict';
const { reamostrar } = require('./reamostrar');
const TAXAS_MP3 = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];
let lamejs = null;

function gravarMp3({ canais, taxa }) {
  if (!lamejs) lamejs = require('./lamejs/index.js');
  const alvo = TAXAS_MP3.includes(taxa) ? taxa : 44100;
  const nc = Math.min(2, canais.length);
  const cs = canais.slice(0, nc).map(c => {
    const r = reamostrar(c, taxa, alvo), s = new Int16Array(r.length);
    for (let i = 0; i < r.length; i++) { const v = r[i] > 1 ? 1 : r[i] < -1 ? -1 : r[i]; s[i] = Math.round(v * 32767); }
    return s;
  });
  const enc = new lamejs.Mp3Encoder(nc, alvo, nc === 2 ? 192 : 128);
  const partes = [];
  for (let i = 0; i < cs[0].length; i += 1152) {
    const b = nc === 2 ? enc.encodeBuffer(cs[0].subarray(i, i + 1152), cs[1].subarray(i, i + 1152)) : enc.encodeBuffer(cs[0].subarray(i, i + 1152));
    if (b.length) partes.push(Buffer.from(b.buffer, b.byteOffset, b.length));
  }
  const fim = enc.flush();
  if (fim.length) partes.push(Buffer.from(fim.buffer, fim.byteOffset, fim.length));
  return Buffer.concat(partes);
}

module.exports = { gravarMp3, TAXAS_MP3 };
