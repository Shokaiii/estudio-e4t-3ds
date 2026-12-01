// Compressão LZ11 da Nintendo (primeiro byte 0x11), usada em .arc e no banner. Vinda do Estúdio ACNLWA.
'use strict';

// Devolve { dados, lidos } — lidos = quantos bytes da entrada foram usados.
function descomprimirInfo(buf) {
  if (buf[0] !== 0x11) throw new Error('Não é LZ11.');
  let tam = buf.readUInt32LE(0) >>> 8, p = 4;
  if (tam === 0) { tam = buf.readUInt32LE(4); p = 8; }
  const out = Buffer.alloc(tam);
  let o = 0;
  while (o < tam && p < buf.length) {
    const flags = buf[p++];
    for (let b = 7; b >= 0 && o < tam; b--) {
      if (!(flags & (1 << b))) { out[o++] = buf[p++]; continue; }
      if (p >= buf.length) throw new Error('LZ11 terminou antes do tamanho esperado.');
      const a = buf[p], ind = a >> 4;
      let len, disp;
      if (ind === 0) { len = (((a & 0xF) << 4) | (buf[p + 1] >> 4)) + 0x11; disp = (((buf[p + 1] & 0xF) << 8) | buf[p + 2]) + 1; p += 3; }
      else if (ind === 1) { len = (((a & 0xF) << 12) | (buf[p + 1] << 4) | (buf[p + 2] >> 4)) + 0x111; disp = (((buf[p + 2] & 0xF) << 8) | buf[p + 3]) + 1; p += 4; }
      else { len = ind + 1; disp = (((a & 0xF) << 8) | buf[p + 1]) + 1; p += 2; }
      if (disp > o) throw new Error('LZ11 inválido (referência antes do início).');
      for (let k = 0; k < len && o < tam; k++, o++) out[o] = out[o - disp];
    }
  }
  if (o < tam) throw new Error('LZ11 terminou antes do tamanho esperado.');
  return { dados: out, lidos: p };
}
const descomprimir = (buf) => descomprimirInfo(buf).dados;

// Comprime procurando a repetição mais longa na janela de 4 KB (cadeia de hash de 3 bytes).
function comprimir(dados) {
  const n = dados.length;
  const saida = [];
  const cab = n < 0x1000000 ? Buffer.from([0x11, n & 255, (n >> 8) & 255, (n >> 16) & 255])
    : Buffer.from([0x11, 0, 0, 0, n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]);
  const JANELA = 0x1000, MAXLEN = 0x10110, CADEIA = 256;
  const cabeca = new Int32Array(1 << 16).fill(-1), anterior = new Int32Array(n).fill(-1);
  const hash = i => ((dados[i] << 8) ^ (dados[i + 1] << 4) ^ dados[i + 2]) & 0xFFFF;
  const inserir = i => { if (i + 2 < n) { const h = hash(i); anterior[i] = cabeca[h]; cabeca[h] = i; } };
  let i = 0;
  while (i < n) {
    const flagPos = saida.length; saida.push(0);
    let flags = 0;
    for (let b = 7; b >= 0 && i < n; b--) {
      let melhorLen = 0, melhorDisp = 0;
      if (i + 2 < n) {
        let c = cabeca[hash(i)], voltas = 0;
        const lim = Math.min(MAXLEN, n - i);
        while (c >= 0 && i - c <= JANELA && voltas++ < CADEIA) {
          if (i - c >= 1) {
            let l = 0;
            while (l < lim && dados[c + l] === dados[i + l]) l++;
            if (l > melhorLen) { melhorLen = l; melhorDisp = i - c; if (l === lim) break; }
          }
          c = anterior[c];
        }
      }
      if (melhorLen >= 3) {
        flags |= 1 << b;
        const d = melhorDisp - 1;
        if (melhorLen <= 0x10) saida.push(((melhorLen - 1) << 4) | (d >> 8), d & 255);
        else if (melhorLen <= 0x110) { const l = melhorLen - 0x11; saida.push(l >> 4, ((l & 15) << 4) | (d >> 8), d & 255); }
        else { const l = melhorLen - 0x111; saida.push(0x10 | (l >> 12), (l >> 4) & 255, ((l & 15) << 4) | (d >> 8), d & 255); }
        for (let k = 0; k < melhorLen; k++) inserir(i + k);
        i += melhorLen;
      } else { saida.push(dados[i]); inserir(i); i++; }
    }
    saida[flagPos] = flags;
  }
  const corpo = Buffer.from(saida);
  const pad = (4 - ((cab.length + corpo.length) % 4)) % 4;
  return Buffer.concat([cab, corpo, Buffer.alloc(pad)]);
}

module.exports = { descomprimir, descomprimirInfo, comprimir };
