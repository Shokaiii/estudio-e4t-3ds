// Formato: BCSTM (.bcstm) — áudio em "stream" do 3DS, usado para músicas e jingles.
// Lê PCM8, PCM16 e DSP-ADPCM. A dublagem (ou música nova) é gravada no mesmo codec do original
// (DSP-ADPCM ou PCM16), com a mesma taxa, os mesmos canais, o mesmo tamanho de bloco e o laço
// do original (quando há laço, ele passa a cobrir o áudio inteiro).
//
// Estrutura: cabeçalho "CSTM" + blocos INFO (informações do stream e de cada canal),
// SEEK (histórico do decodificador no início de cada bloco) e DATA (blocos intercalados por canal).
'use strict';
const cw = require('./lib/cwav');

const CODEC = { 0: 'PCM 8 bits', 1: 'PCM 16 bits', 2: 'DSP-ADPCM', 3: 'IMA-ADPCM' };
const alinhar = (n, a) => Math.ceil(n / a) * a;

function ler(b) {
  if (b.length < 0x40 || b.toString('latin1', 0, 4) !== 'CSTM') throw new Error('Não é um BCSTM.');
  if (b.readUInt16LE(4) !== 0xFEFF) throw new Error('BCSTM em big-endian não é suportado.');
  const blocos = {};
  for (let i = 0, n = b.readUInt16LE(0x10); i < n; i++) {
    const o = 0x14 + i * 12, tipo = b.readUInt16LE(o);
    const nome = { 0x4000: 'INFO', 0x4001: 'SEEK', 0x4002: 'DATA' }[tipo];
    if (nome) blocos[nome] = { ref: o, off: b.readUInt32LE(o + 4), tam: b.readUInt32LE(o + 8) };
  }
  if (!blocos.INFO || !blocos.DATA) throw new Error('BCSTM sem os blocos INFO e DATA.');
  const h = blocos.INFO.off + 8;
  const s = h + b.readInt32LE(h + 4);
  const st = {
    pos: s, codec: b[s], laco: b[s + 1], nc: b[s + 2], taxa: b.readUInt32LE(s + 4), lacoIni: b.readUInt32LE(s + 8),
    amostras: b.readUInt32LE(s + 12), nb: b.readUInt32LE(s + 16), bt: b.readUInt32LE(s + 20), ba: b.readUInt32LE(s + 24),
    ubt: b.readUInt32LE(s + 28), uba: b.readUInt32LE(s + 32), ubp: b.readUInt32LE(s + 36), dadosRel: b.readUInt32LE(s + 52),
  };
  // tabela de canais
  const tab = h + b.readInt32LE(h + 20), nCanais = b.readUInt32LE(tab);
  st.canais = [];
  for (let c = 0; c < nCanais; c++) {
    const ci = tab + b.readInt32LE(tab + 4 + c * 8 + 4);
    const ch = { pos: ci };
    if (b.readUInt16LE(ci) === 0x0300) {
      const a = ci + b.readInt32LE(ci + 4);
      ch.dsp = a;
      ch.coefs = Array.from({ length: 16 }, (_, k) => b.readInt16LE(a + k * 2));
      ch.yn1 = b.readInt16LE(a + 34); ch.yn2 = b.readInt16LE(a + 36);
    }
    st.canais.push(ch);
  }
  st.dados = blocos.DATA.off + 8 + st.dadosRel;
  st.blocos = blocos;
  return st;
}

// bytes de um canal (todos os blocos juntos, sem o preenchimento do último)
function bytesDoCanal(b, st, c) {
  const partes = [];
  for (let k = 0; k < st.nb; k++) {
    const ultimo = k === st.nb - 1;
    const ini = st.dados + k * st.bt * st.nc + c * (ultimo ? st.ubp : st.bt);
    partes.push(b.subarray(ini, ini + (ultimo ? st.ubt : st.bt)));
  }
  return Buffer.concat(partes);
}

function decodificar(b) {
  const st = ler(b), n = st.amostras;
  const canais = st.canais.map((ch, c) => {
    const d = bytesDoCanal(b, st, c), out = new Float32Array(n);
    if (st.codec === 2) { const s16 = cw.decodificarDsp(d, 0, n, ch.coefs, ch.yn1 || 0, ch.yn2 || 0); for (let i = 0; i < n; i++) out[i] = s16[i] / 32768; }
    else if (st.codec === 1) for (let i = 0; i < n && i * 2 + 1 < d.length; i++) out[i] = d.readInt16LE(i * 2) / 32768;
    else if (st.codec === 0) for (let i = 0; i < n && i < d.length; i++) out[i] = d.readInt8(i) / 128;
    else throw new Error(`Codec ${CODEC[st.codec] || st.codec} não suportado.`);
    return out;
  });
  return { canais, taxa: st.taxa };
}

// Grava um BCSTM com o áudio novo, copiando a estrutura do original.
function codificar(original, canais) {
  const st = ler(original);
  if (st.codec !== 2 && st.codec !== 1) throw new Error(`Gravar em ${CODEC[st.codec] || 'codec ' + st.codec} não é suportado.`);
  if (canais.length !== st.nc) throw new Error(`O original tem ${st.nc} canal(is).`);
  const n = canais[0].length;
  if (!n) throw new Error('Áudio vazio.');
  const s16 = canais.map(f => { const r = new Int16Array(n); for (let i = 0; i < n; i++) r[i] = cw.clamp16(Math.round(f[i] * 32767)); return r; });
  const nb = Math.ceil(n / st.ba), ua = n - (nb - 1) * st.ba;
  const porAmostras = st.codec === 2 ? cw.amostrasParaBytes : (q) => q * 2;
  const ubt = porAmostras(ua), ubp = alinhar(ubt, 0x20);
  let cods;
  if (st.codec === 2) {
    cods = s16.map(p => { const coefs = cw.calcularCoeficientes(p); const adpcm = cw.codificarDsp(p, coefs); return { coefs, adpcm, dec: cw.decodificarDsp(adpcm, 0, n, coefs) }; });
  } else {
    cods = s16.map(p => { const d = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) d.writeInt16LE(p[i], i * 2); return { adpcm: d, dec: p }; });
  }
  // INFO: mesmo bloco, com os campos do stream e dos canais atualizados
  const info = Buffer.from(original.subarray(st.blocos.INFO.off, st.blocos.INFO.off + st.blocos.INFO.tam));
  const rel = (p) => p - st.blocos.INFO.off;
  const s = rel(st.pos);
  info.writeUInt32LE(0, s + 8);                       // laço desde o início
  info.writeUInt32LE(n, s + 12); info.writeUInt32LE(nb, s + 16);
  info.writeUInt32LE(ubt, s + 28); info.writeUInt32LE(ua, s + 32); info.writeUInt32LE(ubp, s + 36);
  if (st.codec === 2) st.canais.forEach((ch, c) => {
    if (!ch.dsp) return;
    const a = rel(ch.dsp), k = cods[c];
    k.coefs.forEach((v, i) => info.writeInt16LE(v, a + i * 2));
    info.writeUInt16LE(k.adpcm[0], a + 32); info.writeInt16LE(0, a + 34); info.writeInt16LE(0, a + 36);
    info.writeUInt16LE(k.adpcm[0], a + 38); info.writeInt16LE(0, a + 40); info.writeInt16LE(0, a + 42);
  });
  // SEEK: histórico (amostra anterior e a antes dela) no início de cada bloco, por canal
  const seekCorpo = nb * st.nc * 4;
  const seekTam = alinhar(8 + seekCorpo, 0x20);
  const seek = Buffer.alloc(seekTam);
  seek.write('SEEK', 0, 'latin1'); seek.writeUInt32LE(seekTam, 4);
  for (let k = 0; k < nb; k++) for (let c = 0; c < st.nc; c++) {
    const i0 = k * st.ba, d = cods[c].dec;
    seek.writeInt16LE(i0 > 0 ? d[i0 - 1] : 0, 8 + (k * st.nc + c) * 4);
    seek.writeInt16LE(i0 > 1 ? d[i0 - 2] : 0, 8 + (k * st.nc + c) * 4 + 2);
  }
  // DATA: blocos intercalados por canal
  const ini = 8 + st.dadosRel;
  const dataTam = ini + (nb - 1) * st.bt * st.nc + ubp * st.nc;
  const data = Buffer.alloc(dataTam);
  data.write('DATA', 0, 'latin1'); data.writeUInt32LE(dataTam, 4);
  for (let k = 0; k < nb; k++) {
    const ultimo = k === nb - 1, tb = ultimo ? ubt : st.bt;
    for (let c = 0; c < st.nc; c++) {
      const src = cods[c].adpcm, de = k * st.bt;
      src.copy(data, ini + k * st.bt * st.nc + c * (ultimo ? ubp : st.bt), de, Math.min(de + tb, src.length));
    }
  }
  // cabeçalho: INFO no mesmo lugar, SEEK logo depois, DATA no fim
  const cab = Buffer.from(original.subarray(0, st.blocos.INFO.off));
  const infoFim = st.blocos.INFO.off + info.length;
  const temSeek = !!st.blocos.SEEK;
  const seekOff = alinhar(infoFim, 0x20), dataOff = temSeek ? seekOff + seekTam : seekOff;
  if (temSeek) { cab.writeUInt32LE(seekOff, st.blocos.SEEK.ref + 4); cab.writeUInt32LE(seekTam, st.blocos.SEEK.ref + 8); }
  cab.writeUInt32LE(dataOff, st.blocos.DATA.ref + 4); cab.writeUInt32LE(dataTam, st.blocos.DATA.ref + 8);
  const partes = [cab, info, Buffer.alloc(seekOff - infoFim)];
  if (temSeek) partes.push(seek);
  partes.push(data);
  const out = Buffer.concat(partes);
  out.writeUInt32LE(out.length, 12);
  return out;
}

module.exports = {
  id: 'bcstm', nome: 'Áudio BCSTM (3DS)', tipo: 'audio', extensoes: ['.bcstm'],
  detectar: (nome, b) => b.length >= 0x40 && b.toString('latin1', 0, 4) === 'CSTM',
  info(b) {
    const st = ler(b);
    return { codec: CODEC[st.codec] || 'codec ' + st.codec, taxa: st.taxa, canais: st.nc, amostras: st.amostras,
      duracao: st.amostras / st.taxa, laco: !!st.laco, problema: st.codec > 2 ? 'codec não suportado' : st.codec === 0 ? 'só para ouvir (PCM 8 bits)' : null };
  },
  decodificar,
  codificar,
};
