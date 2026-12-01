// WAV em memória: gravar PCM 16 bits e ler os tipos mais comuns (PCM 8/16/24/32 e float 32).
// Áudio decodificado = { canais: [Float32Array, ...], taxa }   (valores entre -1 e 1)
'use strict';

function gravarWav({ canais, taxa }) {
  const ch = canais.length, n = ch ? canais[0].length : 0;
  const out = Buffer.alloc(44 + n * ch * 2);
  out.write('RIFF', 0, 'latin1'); out.writeUInt32LE(36 + n * ch * 2, 4); out.write('WAVEfmt ', 8, 'latin1');
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(ch, 22);
  out.writeUInt32LE(taxa, 24); out.writeUInt32LE(taxa * ch * 2, 28); out.writeUInt16LE(ch * 2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36, 'latin1'); out.writeUInt32LE(n * ch * 2, 40);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) {
    let v = canais[c][i]; v = v > 1 ? 1 : v < -1 ? -1 : v;
    out.writeInt16LE(Math.round(v * 32767), o); o += 2;
  }
  return out;
}

function lerWav(buf) {
  if (buf.length < 12 || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') throw new Error('Não é um arquivo WAV.');
  let o = 12, fmt = null, dados = null;
  while (o + 8 <= buf.length) {
    const id = buf.toString('latin1', o, o + 4), tam = buf.readUInt32LE(o + 4), ini = o + 8;
    if (id === 'fmt ') fmt = { tipo: buf.readUInt16LE(ini), canais: buf.readUInt16LE(ini + 2), taxa: buf.readUInt32LE(ini + 4), bits: buf.readUInt16LE(ini + 14),
      sub: tam >= 40 ? buf.readUInt16LE(ini + 24) : null };
    else if (id === 'data') dados = buf.subarray(ini, Math.min(buf.length, ini + tam));
    o = ini + tam + (tam & 1);
  }
  if (!fmt || !dados) throw new Error('WAV sem os blocos "fmt" ou "data".');
  const tipo = fmt.tipo === 0xFFFE ? fmt.sub : fmt.tipo;
  const passo = fmt.bits / 8, ch = fmt.canais, n = Math.floor(dados.length / (passo * ch));
  let ler;
  if (tipo === 3 && fmt.bits === 32) ler = (p) => dados.readFloatLE(p);
  else if (tipo === 1 && fmt.bits === 16) ler = (p) => dados.readInt16LE(p) / 32768;
  else if (tipo === 1 && fmt.bits === 8) ler = (p) => (dados[p] - 128) / 128;
  else if (tipo === 1 && fmt.bits === 24) ler = (p) => dados.readIntLE(p, 3) / 8388608;
  else if (tipo === 1 && fmt.bits === 32) ler = (p) => dados.readInt32LE(p) / 2147483648;
  else throw new Error(`WAV em formato não suportado (tipo ${tipo}, ${fmt.bits} bits).`);
  const canais = Array.from({ length: ch }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) canais[c][i] = ler((i * ch + c) * passo);
  return { canais, taxa: fmt.taxa };
}

module.exports = { gravarWav, lerWav };
