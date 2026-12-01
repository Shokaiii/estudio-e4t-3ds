// Codificador HCA (CRI) — usado para inserir as dublagens no formato das vozes do jogo.
//
// Porte para JavaScript do codificador do VGAudio (CriHcaEncoder), de Alex Barney,
// licença MIT: https://github.com/Thealexbarney/VGAudio
//   Copyright (c) 2016 Alex Barney — a permissão de uso, cópia, modificação e
//   distribuição é concedida sem custo, desde que este aviso seja mantido.
//
// Diferenças em relação ao original:
//  - Não calcula a taxa de bits: copia do arquivo original os parâmetros que o jogo
//    usa (tamanho do quadro, bandas, taxa de amostragem). Assim o arquivo novo tem
//    exatamente o mesmo formato do que está na ROM (HCA 1.3, bloco "dec", sem HFR).
//  - Sem laço (loop) e sem criptografia (as vozes do jogo não usam).
'use strict';

const QuantizeSpectrumBits = [[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,2,1,2,0,0,0,0,0,0],[0,0,0,0,0,0,3,2,2,2,3,0,0,0,0,0],[0,0,0,0,0,3,3,3,2,3,3,3,0,0,0,0],[0,0,0,0,4,3,3,3,3,3,3,3,4,0,0,0],[0,0,0,4,4,4,3,3,3,3,3,4,4,4,0,0],[0,0,4,4,4,4,4,3,3,3,4,4,4,4,4,0],[0,4,4,4,4,4,4,4,3,4,4,4,4,4,4,4]];
const QuantizeSpectrumValue = [[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,3,0,2,0,0,0,0,0,0],[0,0,0,0,0,0,7,2,0,1,6,0,0,0,0,0],[0,0,0,0,0,7,5,3,0,2,4,6,0,0,0,0],[0,0,0,0,15,6,4,2,0,1,3,5,14,0,0,0],[0,0,0,15,13,11,4,2,0,1,3,10,12,14,0,0],[0,0,15,13,11,9,7,2,0,1,6,8,10,12,14,0],[0,15,13,11,9,7,5,3,0,2,4,6,8,10,12,14]];
const QuantizedSpectrumMaxBits = [0,2,3,3,4,4,4,4,5,6,7,8,9,10,11,12];
const ScaleToResolutionCurve = [15,14,14,14,14,14,14,13,13,13,13,13,13,12,12,12,12,12,12,11,11,11,11,11,11,10,10,10,10,10,10,10,9,9,9,9,9,9,8,8,8,8,8,8,7,6,6,5,4,4,4,3,3,3,2,2,2,2,1];
const MdctWindow = [0.0006905337795615196,0.0019762348383665085,0.0036738645285367966,0.005724240094423294,0.008096703328192234,0.010773181915283203,0.013742517679929733,0.01699785701930523,0.020535264164209366,0.024352902546525,0.02845051884651184,0.03282909467816353,0.03749062120914459,0.04243789613246918,0.047674428671598434,0.05320430174469948,0.05903211236000061,0.06516288220882416,0.07160200923681259,0.07835522294044495,0.08542849123477936,0.09282802045345306,0.10056015104055405,0.10863135010004044,0.11704812198877335,0.12581698596477509,0.134944349527359,0.14443650841712952,0.1542995125055313,0.1645391285419464,0.1751607209444046,0.18616916239261627,0.19756872951984406,0.2093629688024521,0.22155462205410004,0.2341454178094864,0.24713599681854248,0.26052576303482056,0.27431270480155945,0.28849318623542786,0.30306193232536316,0.31801173090934753,0.3333333432674408,0.3490152955055237,0.3650438189506531,0.3814027011394501,0.39807310700416565,0.4150335192680359,0.43225979804992676,0.44972503185272217,0.46739956736564636,0.48525115847587585,0.503244936466217,0.5213438272476196,0.5395085215568542,0.5576977729797363,0.5758689045906067,0.5939780473709106,0.6119805574417114,0.6298314332962036,0.6474860310554504,0.6649002432823181,0.6820311546325684,0.6988375782966614,0.7152804136276245,0.7313231229782104,0.7469321489334106,0.7620773315429688,0.7767318487167358,0.7908728122711182,0.8044812679290771,0.8175420165061951,0.8300440907478333,0.8419801592826843,0.8533467054367065,0.8641437888145447,0.8743748068809509,0.884046196937561,0.8931670784950256,0.9017491340637207,0.9098061323165894,0.9173536896705627,0.9244089722633362,0.9309903383255005,0.9371170401573181,0.9428090453147888,0.9480867981910706,0.9529708623886108,0.9574819207191467,0.9616405367851257,0.9654669165611267,0.9689807891845703,0.9722015857696533,0.9751479625701904,0.9778379797935486,0.9802890419960022,0.9825177192687988,0.9845398664474487,0.9863705635070801,0.988024115562439,0.9895140528678894,0.9908531904220581,0.9920534491539001,0.9931262731552124,0.9940820932388306,0.9949309825897217,0.9956821799278259,0.9963443279266357,0.9969255328178406,0.9974333047866821,0.9978746175765991,0.9982560873031616,0.9985836744308472,0.9988629221916199,0.9990991353988647,0.9992969632148743,0.9994609951972961,0.9995952248573303,0.9997034072875977,0.9997891187667847,0.9998555183410645,0.9999055862426758,0.9999419450759888,0.9999672174453735,0.9999836087226868,0.9999932646751404,0.9999980330467224,0.9999997615814209];

const SUBFRAMES = 8, SUB_BITS = 7, SUB = 1 << SUB_BITS, FRAME = SUBFRAMES * SUB;

// ---- tabelas derivadas ----
const resMax = x => x < 8 ? x : (1 << (x - 4)) - 1;
const invStep = x => resMax(x) + 0.5;
const stepSize = x => x === 0 ? 0 : 1 / invStep(x);
const dequantScale = x => Math.sqrt(128) * Math.pow(Math.pow(2, 53 / 128), x - 63);
const DequantizerScalingTable = Array.from({ length: 64 }, (_, i) => dequantScale(i));
const QuantizerScalingTable = Array.from({ length: 64 }, (_, i) => 1 / dequantScale(i));
const QuantizerInverseStepSize = Array.from({ length: 16 }, (_, i) => invStep(i));
const IntensityRatioBoundsTable = Array.from({ length: 14 }, (_, i) => (27 - i * 2) / 14);
const QuantizerDeadZone = Array.from({ length: 16 }, (_, i) => {
  // igual ao VGAudio: o limite é ajustado alguns "ulps" para baixo
  const f = new Float64Array([stepSize(i) / 2]);
  const b = new BigInt64Array(f.buffer);
  b[0] -= BigInt(resMax(i) + 1);
  return f[0];
});
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---- MDCT (porte de VGAudio.Utilities.Mdct) ----
function bitReverse(v, bits) { let r = 0; for (let i = 0; i < bits; i++) { r = (r << 1) | (v & 1); v >>= 1; } return r; }
const SIN = [], COS = [], SHUF = [];
for (let b = 0; b <= SUB_BITS; b++) {
  const n = 1 << b, s = new Float64Array(n), c = new Float64Array(n), sh = new Int32Array(n);
  for (let i = 0; i < n; i++) { const v = Math.PI * (4 * i + 1) / (4 * n); s[i] = Math.sin(v); c[i] = Math.cos(v); sh[i] = bitReverse(i ^ (i >> 1), b); }
  SIN.push(s); COS.push(c); SHUF.push(sh);
}
class Mdct {
  constructor() {
    this.bits = SUB_BITS; this.size = SUB; this.scale = Math.sqrt(2 / SUB);
    this.prev = new Float64Array(SUB); this.tmp = new Float64Array(SUB); this.dct = new Float64Array(SUB);
  }
  run(input, output) {
    const size = this.size, half = size / 2, w = MdctWindow, d = this.tmp, p = this.prev;
    for (let i = 0; i < half; i++) {
      const a = w[half - i - 1] * -input[half + i];
      const b = w[half + i] * input[half - i - 1];
      const c = w[i] * p[i];
      const e = w[size - i - 1] * p[size - i - 1];
      d[i] = a - b; d[half + i] = c - e;
    }
    this.dct4(d, output);
    p.set(input);
  }
  dct4(input, output) {
    const size = this.size, last = size - 1, halfSize = size / 2, t = this.dct;
    let sinT = SIN[this.bits], cosT = COS[this.bits];
    for (let i = 0; i < halfSize; i++) {
      const i2 = i * 2, a = input[i2], b = input[last - i2];
      t[i2] = a * cosT[i] + b * sinT[i];
      t[i2 + 1] = a * sinT[i] - b * cosT[i];
    }
    const stages = this.bits - 1;
    for (let st = 0; st < stages; st++) {
      const blocks = 1 << st, bsBits = stages - st, bhBits = bsBits - 1, bs = 1 << bsBits, bh = 1 << bhBits;
      sinT = SIN[bhBits]; cosT = COS[bhBits];
      for (let bl = 0; bl < blocks; bl++) for (let i = 0; i < bh; i++) {
        const f = (bl * bs + i) * 2, k = f + bs;
        const a = t[f] - t[k], b = t[f + 1] - t[k + 1];
        t[f] += t[k]; t[f + 1] += t[k + 1];
        t[k] = a * cosT[i] + b * sinT[i];
        t[k + 1] = a * sinT[i] - b * cosT[i];
      }
    }
    const sh = SHUF[this.bits];
    for (let i = 0; i < size; i++) output[i] = t[sh[i]] * this.scale;
  }
}

// ---- escrita de bits ----
class BitWriter {
  constructor(buf) { this.buf = buf; this.pos = 0; }
  write(value, bits) {
    for (let i = bits - 1; i >= 0; i--) {
      if ((value >>> i) & 1) this.buf[this.pos >> 3] |= 0x80 >> (this.pos & 7);
      this.pos++;
    }
  }
}
const CRC_TAB = (() => { const t = new Uint16Array(256);
  for (let i = 0; i < 256; i++) { let c = i << 8; for (let j = 0; j < 8; j++) c = (c & 0x8000) ? ((c << 1) ^ 0x8005) & 0xffff : (c << 1) & 0xffff; t[i] = c; }
  return t; })();
function crc16(buf, n) { let c = 0; for (let i = 0; i < n; i++) c = ((c << 8) ^ CRC_TAB[(c >> 8) ^ buf[i]]) & 0xffff; return c; }

// ---- canais e quadro ----
const DISCRETO = 0, PRIMARIO = 1, SECUNDARIO = 2;
const mat = (a, b) => Array.from({ length: a }, () => new Float64Array(b));
class Canal {
  constructor(tipo, coded) {
    this.tipo = tipo; this.coded = coded;
    this.pcm = mat(SUBFRAMES, SUB); this.spectra = mat(SUBFRAMES, SUB);
    this.scaled = mat(SUB, SUBFRAMES);
    this.quant = Array.from({ length: SUBFRAMES }, () => new Int32Array(SUB));
    this.intensity = new Int32Array(SUBFRAMES);
    this.mdct = new Mdct();
    this.sf = new Int32Array(SUB); this.res = new Int32Array(SUB);
    this.headerBits = 0; this.deltaBits = 0;
  }
}

function resolucao(sf, noise) {
  if (sf === 0) return 0;
  const p = clamp(noise - Math.trunc(5 * sf / 2) + 2, 0, 58);
  return ScaleToResolutionCurve[p];
}
function acharEscala(v) {
  let lo = 0, hi = 63;
  while (lo < hi) { const m = (lo + hi) >> 1; if (DequantizerScalingTable[m] <= v) lo = m + 1; else hi = m; }
  return lo;
}

function bitsUsados(canais, noise, evalB) {
  let len = 48;
  for (const ch of canais) {
    len += ch.headerBits;
    for (let i = 0; i < ch.coded; i++) {
      const r = resolucao(ch.sf[i], i < evalB ? noise - 1 : noise);
      const sc = ch.scaled[i];
      if (r >= 8) {
        const bits = QuantizedSpectrumMaxBits[r] - 1, dz = QuantizerDeadZone[r];
        for (let s = 0; s < SUBFRAMES; s++) { len += bits; if (Math.abs(sc[s]) >= dz) len++; }
      } else {
        const inv = QuantizerInverseStepSize[r], up = inv + 1, down = Math.trunc(inv + 0.5 - 8);
        const tb = QuantizeSpectrumBits[r];
        for (let s = 0; s < SUBFRAMES; s++) len += tb[Math.trunc(sc[s] * inv + up) - down];
      }
    }
  }
  return len;
}
function buscaNivel(canais, disp, lo, hi) {
  const max = hi; let mv = 0;
  while (lo !== hi) {
    const m = (lo + hi) >> 1; mv = bitsUsados(canais, m, 0);
    if (mv > disp) lo = m + 1; else hi = m;
  }
  return lo === max && mv > disp ? -1 : lo;
}
function buscaLimite(canais, disp, noise, lo, hi) {
  const max = hi;
  while (Math.abs(hi - lo) > 1) {
    const m = (lo + hi) >> 1, mv = bitsUsados(canais, noise, m);
    if (disp < mv) hi = m - 1; else lo = m;
  }
  if (lo === hi) return lo < max ? lo : -1;
  return bitsUsados(canais, noise, hi) > disp ? lo : hi;
}
function deltaOtimo(ch) {
  let vazio = true;
  for (let i = 0; i < ch.coded; i++) if (ch.sf[i] !== 0) { vazio = false; break; }
  if (vazio) { ch.headerBits = 3; ch.deltaBits = 0; return; }
  let minBits = 6, minLen = 3 + 6 * ch.coded;
  for (let db = 1; db < 6; db++) {
    const maxD = (1 << (db - 1)) - 1; let len = 9;
    for (let b = 1; b < ch.coded; b++) { const d = ch.sf[b] - ch.sf[b - 1]; len += Math.abs(d) > maxD ? db + 6 : db; }
    if (len < minLen) { minLen = len; minBits = db; }
  }
  ch.headerBits = minLen; ch.deltaBits = minBits;
}

class CodificadorHca {
  // p: { canais, taxa, tamQuadro, totalBandas, bandasBase, bandasEstereo }
  constructor(p) {
    this.p = p;
    const tipos = p.canais === 2 && p.bandasEstereo > 0 ? [PRIMARIO, SECUNDARIO] : Array(p.canais).fill(DISCRETO);
    this.canais = tipos.map(t => new Canal(t, t === SECUNDARIO ? p.bandasBase : p.bandasBase + p.bandasEstereo));
  }

  quadro(pcm, ini, saida) {      // pcm: Float32Array[] (−1..1); codifica 1024 amostras a partir de "ini"
    const { p, canais } = this;
    for (let c = 0; c < canais.length; c++) {
      const src = pcm[c], ch = canais[c];
      for (let sf = 0, k = ini; sf < SUBFRAMES; sf++) for (let i = 0; i < SUB; i++, k++) {
        const v = k < src.length ? src[k] : 0;
        ch.pcm[sf][i] = Math.round(clamp(v, -1, 1) * 32767) / 32768;     // mesmo arredondamento de PCM 16 bits
      }
      for (let sf = 0; sf < SUBFRAMES; sf++) ch.mdct.run(ch.pcm[sf], ch.spectra[sf]);
    }
    this.estereo();
    for (const ch of canais) {                                   // fatores de escala
      for (let b = 0; b < ch.coded; b++) {
        let mx = 0; for (let sf = 0; sf < SUBFRAMES; sf++) mx = Math.max(mx, Math.abs(ch.spectra[sf][b]));
        ch.sf[b] = acharEscala(mx);
      }
      ch.sf.fill(0, ch.coded);
      for (let b = 0; b < ch.coded; b++) {                         // espectro escalado
        const s = ch.sf[b], q = QuantizerScalingTable[s], o = ch.scaled[b];
        for (let sf = 0; sf < SUBFRAMES; sf++) o[sf] = s === 0 ? 0 : clamp(ch.spectra[sf][b] * q, -0.999999999999, 0.999999999999);
      }
    }
    this.cabecalhos();
    // nível de ruído aceitável
    const disp = p.tamQuadro * 8;
    let alta = p.bandasBase + p.bandasEstereo - 1;
    let nivel = buscaNivel(canais, disp, 0, 255);
    while (nivel < 0) {
      alta -= 2;
      if (alta < 0) throw new Error('Taxa de bits baixa demais para este áudio.');
      for (const ch of canais) { ch.sf[alta + 1] = 0; ch.sf[alta + 2] = 0; }
      this.cabecalhos();
      nivel = buscaNivel(canais, disp, 0, 255);
    }
    const limite = nivel === 0 ? 0 : buscaLimite(canais, disp, nivel, 0, 127);
    if (limite < 0) throw new Error('Falha ao calcular o limite de avaliação do quadro HCA.');
    for (const ch of canais) {
      for (let i = 0; i < ch.coded; i++) ch.res[i] = resolucao(ch.sf[i], i < limite ? nivel - 1 : nivel);
      ch.res.fill(0, ch.coded);
      for (let i = 0; i < ch.coded; i++) {                         // quantização
        const r = ch.res[i], inv = QuantizerInverseStepSize[r], up = inv + 1, down = Math.trunc(inv + 0.5), sc = ch.scaled[i];
        for (let sf = 0; sf < SUBFRAMES; sf++) ch.quant[sf][i] = Math.trunc(sc[sf] * inv + up) - down;
      }
    }
    // empacotamento
    saida.fill(0);
    const w = new BitWriter(saida);
    w.write(0xffff, 16); w.write(nivel, 9); w.write(limite, 7);
    for (const ch of canais) {
      this.escalas(w, ch);
      if (ch.tipo === SECUNDARIO) for (let i = 0; i < SUBFRAMES; i++) w.write(ch.intensity[i], 4);
    }
    for (let sf = 0; sf < SUBFRAMES; sf++) for (const ch of canais) {
      for (let i = 0; i < ch.coded; i++) {
        const r = ch.res[i], q = ch.quant[sf][i];
        if (r === 0) continue;
        if (r < 8) w.write(QuantizeSpectrumValue[r][q + 8], QuantizeSpectrumBits[r][q + 8]);
        else { w.write(Math.abs(q), QuantizedSpectrumMaxBits[r] - 1); if (q !== 0) w.write(q > 0 ? 0 : 1, 1); }
      }
    }
    if (w.pos > (p.tamQuadro - 2) * 8) throw new Error('Quadro HCA excedeu o tamanho.');
    const c = crc16(saida, p.tamQuadro - 2);
    saida[p.tamQuadro - 2] = c >> 8; saida[p.tamQuadro - 1] = c & 0xff;
  }

  cabecalhos() {
    for (const ch of this.canais) { deltaOtimo(ch); if (ch.tipo === SECUNDARIO) ch.headerBits += 32; }
  }
  escalas(w, ch) {
    const db = ch.deltaBits, s = ch.sf;
    w.write(db, 3);
    if (db === 0) return;
    if (db === 6) { for (let i = 0; i < ch.coded; i++) w.write(s[i], 6); return; }
    w.write(s[0], 6);
    const maxD = (1 << (db - 1)) - 1, esc = (1 << db) - 1;
    for (let i = 1; i < ch.coded; i++) {
      const d = s[i] - s[i - 1];
      if (Math.abs(d) > maxD) { w.write(esc, db); w.write(s[i], 6); } else w.write(maxD + d, db);
    }
  }
  estereo() {
    const { p, canais } = this;
    if (p.bandasEstereo <= 0) return;
    for (let c = 0; c < canais.length; c++) {
      if (canais[c].tipo !== PRIMARIO) continue;
      for (let sf = 0; sf < SUBFRAMES; sf++) {
        const l = canais[c].spectra[sf], r = canais[c + 1].spectra[sf];
        let eL = 0, eR = 0, eT = 0;
        for (let b = p.bandasBase; b < p.totalBandas; b++) { eL += Math.abs(l[b]); eR += Math.abs(r[b]); eT += Math.abs(l[b] + r[b]); }
        eT *= 2;
        const eLR = eR + eL, guardado = 2 * eL / eLR;
        let razao = clamp(eLR / eT, 0.5, Math.SQRT2 / 2), q = 1;
        if (eR > 0 || eL > 0) { while (q < 13 && IntensityRatioBoundsTable[q] >= guardado) q++; }
        else { q = 0; razao = 1; }
        canais[c + 1].intensity[sf] = q;
        for (let b = p.bandasBase; b < p.totalBandas; b++) { l[b] = (l[b] + r[b]) * razao; r[b] = 0; }
      }
    }
  }
}

// ---- Cabeçalho ----
// Lê os blocos do cabeçalho de um HCA (versões 1.x "dec" e 2.x "comp").
function lerCabecalho(buf) {
  const u16 = o => buf.readUInt16BE(o), u32 = o => buf.readUInt32BE(o);
  const nome = o => String.fromCharCode(...[0, 1, 2, 3].map(i => buf[o + i] & 0x7f)).replace(/\0+$/, '');
  if (nome(0) !== 'HCA') throw new Error('Não é um arquivo HCA.');
  const h = { versao: u16(4), tamCab: u16(6), blocos: {} };
  let o = 8;
  while (o < h.tamCab - 2) {
    const n = nome(o);
    h.blocos[n] = o;
    if (n === 'fmt') {
      h.canais = buf[o + 4]; h.taxa = (buf[o + 5] << 16) | u16(o + 6); h.quadros = u32(o + 8);
      h.inseridas = u16(o + 12); h.anexadas = u16(o + 14); o += 16;
    } else if (n === 'comp') {
      h.tamQuadro = u16(o + 4); h.resMin = buf[o + 6]; h.resMax = buf[o + 7]; h.trilhas = buf[o + 8]; h.config = buf[o + 9];
      h.totalBandas = buf[o + 10]; h.bandasBase = buf[o + 11]; h.bandasEstereo = buf[o + 12]; h.bandasHfr = buf[o + 13]; o += 16;
    } else if (n === 'dec') {
      h.tamQuadro = u16(o + 4); h.resMin = buf[o + 6]; h.resMax = buf[o + 7];
      h.totalBandas = buf[o + 8] + 1; h.bandasBase = buf[o + 9] + 1; h.trilhas = buf[o + 10] >> 4; h.config = buf[o + 10] & 15;
      const tipoEst = buf[o + 11];
      if (tipoEst === 0) h.bandasBase = h.totalBandas;
      h.bandasEstereo = h.totalBandas - h.bandasBase; h.bandasHfr = 0; o += 12;
    } else if (n === 'loop') { h.laco = true; o += 16; }
    else if (n === 'ath' || n === 'ciph') { if (n === 'ciph') h.cripto = u16(o + 4); else h.ath = u16(o + 4); o += 6; }
    else if (n === 'vbr') o += 8;
    else if (n === 'rva') o += 8;
    else break;          // "pad", "comm": fim dos blocos conhecidos
  }
  h.amostras = h.quadros * FRAME - h.inseridas - h.anexadas;
  h.duracao = h.amostras / h.taxa;
  return h;
}

// Codifica PCM (Float32Array por canal, já na taxa e no número de canais do original)
// usando o cabeçalho do HCA original como modelo. Retorna o arquivo HCA completo.
function codificarHca(pcm, original) {
  const h = lerCabecalho(original);
  if (h.cripto) throw new Error('HCA original criptografado — não suportado.');
  if (h.bandasHfr) throw new Error('HCA original usa HFR (versão 2.x) — não suportado.');
  if (h.resMin !== 1 || h.resMax !== 15) throw new Error(`Resolução ${h.resMin}–${h.resMax} não suportada.`);
  if (pcm.length !== h.canais) throw new Error(`O áudio precisa ter ${h.canais} canal(is).`);
  const n = pcm[0].length;
  const inseridas = 128;                       // atraso da MDCT (igual ao original)
  const quadros = Math.ceil((n + inseridas) / FRAME);
  const anexadas = quadros * FRAME - inseridas - n;
  const enc = new CodificadorHca({
    canais: h.canais, taxa: h.taxa, tamQuadro: h.tamQuadro,
    totalBandas: h.totalBandas, bandasBase: h.bandasBase, bandasEstereo: h.bandasEstereo,
  });
  const out = Buffer.alloc(h.tamCab + quadros * h.tamQuadro);
  original.copy(out, 0, 0, h.tamCab);
  const f = h.blocos.fmt;
  out.writeUInt32BE(quadros, f + 8); out.writeUInt16BE(inseridas, f + 12); out.writeUInt16BE(anexadas, f + 14);
  if (h.laco) {                                // laço: do início ao fim do áudio novo
    const l = h.blocos.loop;
    out.writeUInt32BE(0, l + 4); out.writeUInt32BE(quadros - 1, l + 8); out.writeUInt16BE(inseridas, l + 12); out.writeUInt16BE(anexadas, l + 14);
  }
  const crc = crc16(out, h.tamCab - 2);
  out.writeUInt16BE(crc, h.tamCab - 2);
  const q = Buffer.alloc(h.tamQuadro);
  for (let i = 0; i < quadros; i++) {
    enc.quadro(pcm, i * FRAME, q);
    q.copy(out, h.tamCab + i * h.tamQuadro);
  }
  return out;
}

module.exports = { codificarHca, lerCabecalho };
