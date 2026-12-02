// CWAV (áudio padrão do 3DS): leitura, decodificação (PCM8, PCM16 e DSP-ADPCM) e montagem
// em DSP-ADPCM. Veio do Estúdio Code of Princess (ferramentas\cwav.js).
//
// O codificador DSP-ADPCM é um porte do VGAudio (GcAdpcmEncoder/GcAdpcmCoefficients),
// de Alex Barney, licença MIT: https://github.com/Thealexbarney/VGAudio
'use strict';

const clamp16 = v => v > 32767 ? 32767 : v < -32768 ? -32768 : v;
const alinhar = (n, a) => Math.ceil(n / a) * a;

// ================= CWAV =================
function lerCwav(buf) {
  if (buf.toString('latin1', 0, 4) !== 'CWAV') throw new Error('Não é um CWAV.');
  const ref = o => ({ tipo: buf.readUInt16LE(o), off: buf.readUInt32LE(o + 4) });
  const nBlocos = buf.readUInt16LE(0x10);
  let info = 0, data = 0;
  for (let i = 0; i < nBlocos; i++) {
    const r = ref(0x14 + i * 12);
    if (r.tipo === 0x7000) info = r.off; else if (r.tipo === 0x7001) data = r.off;
  }
  const ib = info + 8;                     // corpo do bloco INFO
  const c = {
    codificacao: buf[ib], laco: buf[ib + 1], taxa: buf.readUInt32LE(ib + 4),
    lacoIni: buf.readUInt32LE(ib + 8), lacoFim: buf.readUInt32LE(ib + 12), canais: [],
  };
  const tab = ib + 0x14, n = buf.readUInt32LE(tab);
  for (let i = 0; i < n; i++) {
    const ci = tab + buf.readUInt32LE(tab + 4 + i * 8 + 4);
    const amostras = data + 8 + buf.readUInt32LE(ci + 4);
    const ch = { amostras };
    const tipoInfo = buf.readUInt16LE(ci + 8);
    if (tipoInfo === 0x0300) {
      const ai = ci + buf.readUInt32LE(ci + 12);
      ch.coefs = Array.from({ length: 16 }, (_, k) => buf.readInt16LE(ai + k * 2));
      ch.ps = buf.readUInt16LE(ai + 32); ch.yn1 = buf.readInt16LE(ai + 34); ch.yn2 = buf.readInt16LE(ai + 36);
    }
    c.canais.push(ch);
  }
  c.numAmostras = c.lacoFim;               // no CWAV, "fim do laço" = total de amostras
  c.duracao = c.numAmostras / c.taxa;
  return c;
}

// Decodifica para Float32Array por canal.
function decodificarCwav(buf) {
  const c = lerCwav(buf), n = c.numAmostras;
  const pcm = c.canais.map(ch => {
    const out = new Float32Array(n);
    if (c.codificacao === 2) {                       // DSP-ADPCM
      let h1 = ch.yn1 || 0, h2 = ch.yn2 || 0, p = ch.amostras;
      for (let s = 0; s < n;) {
        const ps = buf[p++], escala = 1 << (ps & 15), k = (ps >> 4) * 2;
        const c1 = ch.coefs[k], c2 = ch.coefs[k + 1];
        for (let i = 0; i < 14 && s < n; i++, s++) {
          let nib = i & 1 ? buf[p++] & 15 : buf[p] >> 4;
          if (nib >= 8) nib -= 16;
          const v = clamp16((((nib * escala) << 11) + 1024 + c1 * h1 + c2 * h2) >> 11);
          h2 = h1; h1 = v; out[s] = v / 32768;
        }
        if (n - s <= 0) break;
      }
    } else if (c.codificacao === 1) { for (let i = 0; i < n; i++) out[i] = buf.readInt16LE(ch.amostras + i * 2) / 32768; }
    else if (c.codificacao === 0) { for (let i = 0; i < n; i++) out[i] = buf.readInt8(ch.amostras + i) / 128; }
    else throw new Error(`Codificação CWAV ${c.codificacao} não suportada.`);
    return out;
  });
  return { pcm, taxa: c.taxa, info: c };
}

// Monta um CWAV DSP-ADPCM (mesma estrutura dos arquivos do jogo).
function montarCwav(canaisPcm, taxa, laco) {
  const n = canaisPcm[0].length;
  const cods = canaisPcm.map(f => {
    const s16 = new Int16Array(n);
    for (let i = 0; i < n; i++) s16[i] = clamp16(Math.round(f[i] * 32767));
    const coefs = calcularCoeficientes(s16);
    return { coefs, adpcm: codificarDsp(s16, coefs) };
  });
  const nc = cods.length;
  const tamAmostras = alinhar(cods[0].adpcm.length, 0x20);
  // INFO: cabeçalho 8 + 0x14 + tabela (4 + 8·nc) + infos de canal (0x14 cada) + infos ADPCM (0x2E → 0x30)
  const tabOff = 0x14, tabTam = 4 + 8 * nc, chTam = 0x14, adTam = 0x30;
  const infoBloco = alinhar(8 + tabOff + tabTam + nc * chTam + nc * adTam, 0x20);   // inclui "INFO" + tamanho
  const infoIni = 0x40, dataIni = infoIni + infoBloco;
  const dataCorpoIni = 0x18;               // amostras começam 0x20 bytes após o início do bloco DATA
  const dataTam = 8 + dataCorpoIni + tamAmostras * nc;
  const out = Buffer.alloc(dataIni + dataTam);
  // cabeçalho
  out.write('CWAV', 0, 'latin1'); out.writeUInt16LE(0xfeff, 4); out.writeUInt16LE(0x40, 6);
  out.writeUInt32LE(0x02010000, 8); out.writeUInt32LE(out.length, 12); out.writeUInt16LE(2, 0x10);
  out.writeUInt16LE(0x7000, 0x14); out.writeUInt32LE(infoIni, 0x18); out.writeUInt32LE(dataIni - infoIni, 0x1c);
  out.writeUInt16LE(0x7001, 0x20); out.writeUInt32LE(dataIni, 0x24); out.writeUInt32LE(dataTam, 0x28);
  // INFO
  out.write('INFO', infoIni, 'latin1'); out.writeUInt32LE(dataIni - infoIni, infoIni + 4);
  const ib = infoIni + 8;
  out[ib] = 2; out[ib + 1] = laco ? 1 : 0;
  out.writeUInt32LE(taxa, ib + 4); out.writeUInt32LE(0, ib + 8); out.writeUInt32LE(n, ib + 12);
  const tab = ib + tabOff;
  out.writeUInt32LE(nc, tab);
  for (let c = 0; c < nc; c++) {
    const ci = tabTam + c * chTam;                       // relativo à tabela
    out.writeUInt16LE(0x7100, tab + 4 + c * 8); out.writeUInt32LE(ci, tab + 4 + c * 8 + 4);
    const ad = tabTam + nc * chTam + c * adTam;
    const p = tab + ci;
    out.writeUInt16LE(0x1f00, p); out.writeUInt32LE(dataCorpoIni + c * tamAmostras, p + 4);
    out.writeUInt16LE(0x0300, p + 8); out.writeUInt32LE(ad - ci, p + 12);
    const a = tab + ad;
    cods[c].coefs.forEach((v, k) => out.writeInt16LE(v, a + k * 2));
    out.writeUInt16LE(cods[c].adpcm[0], a + 32);           // contexto: escala/preditor do 1º quadro, hist. 0
    out.writeUInt16LE(cods[c].adpcm[0], a + 38);           // contexto do laço (início = 0)
  }
  // DATA
  out.write('DATA', dataIni, 'latin1'); out.writeUInt32LE(dataTam, dataIni + 4);
  cods.forEach((c, i) => c.adpcm.copy(out, dataIni + 8 + dataCorpoIni + i * tamAmostras));
  return out;
}

// ---- DSP-ADPCM: codificação (porte do VGAudio) ----
const amostrasParaBytes = n => { const q = Math.floor(n / 14), r = n % 14; return Math.ceil((q * 16 + (r ? r + 2 : 0)) / 2); };

function codificarDsp(pcm, coefs) {
  const n = pcm.length, quadros = Math.ceil(n / 14);
  const out = Buffer.alloc(amostrasParaBytes(n));
  const buf = new Int16Array(16), q = new Uint8Array(8);
  for (let f = 0; f < quadros; f++) {
    const qtd = Math.min(n - f * 14, 14);
    buf.fill(0, 2);
    for (let i = 0; i < qtd; i++) buf[2 + i] = pcm[f * 14 + i];
    quadroDsp(buf, 14, q, coefs);
    const bytes = Math.ceil((qtd + 2) / 2);
    for (let i = 0; i < bytes; i++) out[f * 8 + i] = q[i];
    buf[0] = buf[14]; buf[1] = buf[15];
  }
  return out;
}
function quadroDsp(pcm, qtd, saida, coefsIn) {
  let melhor = 0, min = Infinity, res = null;
  for (let k = 0; k < 8; k++) {
    const r = coefDsp(pcm, qtd, [coefsIn[k * 2], coefsIn[k * 2 + 1]]);
    if (r.dist < min) { min = r.dist; melhor = k; res = r; }
  }
  for (let s = 0; s < qtd; s++) pcm[s + 2] = res.pcmOut[s + 2];
  saida[0] = ((melhor & 15) << 4) | (res.escala & 15);
  for (let s = qtd; s < 14; s++) res.adpcm[s] = 0;
  for (let i = 0; i < 7; i++) saida[i + 1] = ((res.adpcm[i * 2] & 15) << 4) | (res.adpcm[i * 2 + 1] & 15);
}
function coefDsp(pcmIn, qtd, coefs) {
  const pcmOut = new Int32Array(16), adpcm = new Int32Array(14);
  let maxDist = 0, maxOver, total;
  pcmOut[0] = pcmIn[0]; pcmOut[1] = pcmIn[1];
  for (let s = 0; s < qtd; s++) {
    const prev = Math.trunc((pcmIn[s] * coefs[1] + pcmIn[s + 1] * coefs[0]) / 2048);
    const d = clamp16(pcmIn[s + 2] - prev);
    if (Math.abs(d) > Math.abs(maxDist)) maxDist = d;
  }
  let esc = 0;
  while (esc <= 12 && (maxDist > 7 || maxDist < -8)) { maxDist = Math.trunc(maxDist / 2); esc++; }
  esc = esc <= 1 ? -1 : esc - 2;
  const f32 = Math.fround, MEIO = Math.fround(0.4999999);
  do {
    esc++;
    const escala = (1 << esc) * 2048;
    total = 0; maxOver = 0;
    for (let s = 0; s < qtd; s++) {
      const ent = pcmIn[s + 2] * 2048;
      const prev = pcmOut[s] * coefs[1] + pcmOut[s + 1] * coefs[0];
      const d = ent - prev;
      const fq = f32(f32(d) / escala);
      const v = d > 0 ? Math.trunc(fq + MEIO) : Math.trunc(fq - MEIO);
      const a = v > 7 ? 7 : v < -8 ? -8 : v;
      if (a !== v) { const ov = Math.abs(v - a); if (ov > maxOver) maxOver = ov; }
      adpcm[s] = a;
      pcmOut[s + 2] = clamp16((prev + a * escala + 1024) >> 11);
      const real = pcmIn[s + 2] - pcmOut[s + 2];
      total += real * real;
    }
    for (let x = maxOver + 8; x > 256; x >>= 1) if (++esc >= 12) esc = 11;
  } while (esc < 12 && maxOver > 1);
  return { pcmOut, adpcm, escala: esc, dist: total };
}

// ---- DSP-ADPCM: cálculo dos coeficientes (porte do VGAudio) ----
function calcularCoeficientes(src) {
  const quadros = Math.ceil(src.length / 14);
  const hist = new Int16Array(28), coefs = new Array(16).fill(0);
  const vec1 = [0, 0, 0], vec2 = [0, 0, 0], buffer = [0, 0, 0];
  const mtx = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], idx = [0, 0, 0];
  const recs = []; const melhores = Array.from({ length: 8 }, () => [0, 0, 0]);
  for (let s = 0, rest = src.length; s < src.length; s += 14, rest -= 14) {
    hist.fill(0, 14);
    for (let i = 0; i < Math.min(14, rest); i++) hist[14 + i] = src[s + i];
    produtoInterno(vec1, hist);
    if (Math.abs(vec1[0]) > 10) {
      produtoExterno(mtx, hist);
      if (!analisarFaixas(mtx, idx, buffer)) {
        filtroBidirecional(mtx, idx, vec1);
        if (!fusaoQuadratica(vec1)) { const r = [0, 0, 0]; finalizar(vec1, r); recs.push(r); }
      }
    }
    hist.copyWithin(0, 14, 28);
  }
  vec1[0] = 1; vec1[1] = 0; vec1[2] = 0;
  for (const r of recs) { filtroMatriz(r, melhores[0], mtx); for (let y = 1; y <= 2; y++) vec1[y] += melhores[0][y]; }
  for (let y = 1; y <= 2; y++) vec1[y] /= recs.length;
  fusaoFinal(vec1, melhores[0]);
  let exp = 1;
  for (let w = 0; w < 3;) {
    vec2[0] = 0; vec2[1] = -1; vec2[2] = 0;
    for (let i = 0; i < exp; i++) for (let y = 0; y <= 2; y++) melhores[exp + i][y] = 0.01 * vec2[y] + melhores[i][y];
    ++w; exp = 1 << w;
    filtrarRegistros(melhores, exp, recs);
  }
  const s16 = d => d > 0 ? (d > 32767 ? 32767 : Math.round(d)) : (d < -32768 ? -32768 : Math.round(d));
  for (let z = 0; z < 8; z++) { coefs[z * 2] = s16(-melhores[z][1] * 2048); coefs[z * 2 + 1] = s16(-melhores[z][2] * 2048); }
  // C# Math.Round arredonda .5 para o par; diferença irrelevante para a qualidade
  return coefs.map(v => (Object.is(v, -0) ? 0 : v));
}
function produtoInterno(o, b) { for (let i = 0; i <= 2; i++) { o[i] = 0; for (let x = 0; x < 14; x++) o[i] -= b[14 + x - i] * b[14 + x]; } }
function produtoExterno(m, b) { for (let x = 1; x <= 2; x++) for (let y = 1; y <= 2; y++) { m[x][y] = 0; for (let z = 0; z < 14; z++) m[x][y] += b[14 + z - x] * b[14 + z - y]; } }
function analisarFaixas(m, idx, rec) {
  let val, tmp, min, max;
  for (let x = 1; x <= 2; x++) { val = Math.max(Math.abs(m[x][1]), Math.abs(m[x][2])); if (val < Number.EPSILON) return true; rec[x] = 1 / val; }
  let maxI = 0;
  for (let i = 1; i <= 2; i++) {
    for (let x = 1; x < i; x++) { tmp = m[x][i]; for (let y = 1; y < x; y++) tmp -= m[x][y] * m[y][i]; m[x][i] = tmp; }
    val = 0;
    for (let x = i; x <= 2; x++) {
      tmp = m[x][i]; for (let y = 1; y < i; y++) tmp -= m[x][y] * m[y][i]; m[x][i] = tmp;
      tmp = Math.abs(tmp) * rec[x]; if (tmp >= val) { val = tmp; maxI = x; }
    }
    if (maxI !== i) { for (let y = 1; y <= 2; y++) { tmp = m[maxI][y]; m[maxI][y] = m[i][y]; m[i][y] = tmp; } rec[maxI] = rec[i]; }
    idx[i] = maxI;
    if (i !== 2) { tmp = 1 / m[i][i]; for (let x = i + 1; x <= 2; x++) m[x][i] *= tmp; }
  }
  min = 1e10; max = 0;
  for (let i = 1; i <= 2; i++) { tmp = Math.abs(m[i][i]); if (tmp < min) min = tmp; if (tmp > max) max = tmp; }
  return min / max < 1e-10;
}
function filtroBidirecional(m, idx, v) {
  let tmp;
  for (let i = 1, x = 0; i <= 2; i++) {
    const k = idx[i]; tmp = v[k]; v[k] = v[i];
    if (x !== 0) for (let y = x; y <= i - 1; y++) tmp -= v[y] * m[i][y];
    else if (tmp !== 0) x = i;
    v[i] = tmp;
  }
  for (let i = 2; i > 0; i--) { tmp = v[i]; for (let y = i + 1; y <= 2; y++) tmp -= v[y] * m[i][y]; v[i] = tmp / m[i][i]; }
  v[0] = 1;
}
function fusaoQuadratica(v) {
  const v2 = v[2], tmp = 1 - v2 * v2;
  if (tmp === 0) return true;
  const v0 = (v[0] - v2 * v2) / tmp, v1 = (v[1] - v[1] * v2) / tmp;
  v[0] = v0; v[1] = v1;
  return Math.abs(v1) > 1;
}
function finalizar(e, s) {
  for (let z = 1; z <= 2; z++) { if (e[z] >= 1) e[z] = 0.9999999999; else if (e[z] <= -1) e[z] = -0.9999999999; }
  s[0] = 1; s[1] = e[2] * e[1] + e[1]; s[2] = e[2];
}
function filtroMatriz(src, dst, m) {
  m[2][0] = 1;
  for (let i = 1; i <= 2; i++) m[2][i] = -src[i];
  for (let i = 2; i > 0; i--) { const v = 1 - m[i][i] * m[i][i]; for (let y = 1; y <= i; y++) m[i - 1][y] = (m[i][i] * m[i][y] + m[i][y]) / v; }
  dst[0] = 1;
  for (let i = 1; i <= 2; i++) { dst[i] = 0; for (let y = 1; y <= i; y++) dst[i] += m[i][y] * dst[i - y]; }
}
function fusaoFinal(src, dst) {
  const tmp = [0, 0, 0]; let val = src[0];
  dst[0] = 1;
  for (let i = 1; i <= 2; i++) {
    let v2 = 0; for (let y = 1; y < i; y++) v2 += dst[y] * src[i - y];
    dst[i] = val > 0 ? -(v2 + src[i]) / val : 0;
    tmp[i] = dst[i];
    for (let y = 1; y < i; y++) dst[y] += dst[i] * dst[i - y];
    val *= 1 - dst[i] * dst[i];
  }
  finalizar(tmp, dst);
}
function contraste(a, r) {
  const val = (r[2] * r[1] + -r[1]) / (1 - r[2] * r[2]);
  const v1 = a[0] * a[0] + a[1] * a[1] + a[2] * a[2], v2 = a[0] * a[1] + a[1] * a[2], v3 = a[0] * a[2];
  return v1 + 2 * val * v2 + 2 * (-r[1] * val + -r[2]) * v3;
}
function filtrarRegistros(melhores, exp, recs) {
  const lista = Array.from({ length: 8 }, () => [0, 0, 0]), m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const cont = new Array(8).fill(0), b2 = [0, 0, 0];
  for (let x = 0; x < 2; x++) {
    for (let y = 0; y < exp; y++) { cont[y] = 0; lista[y][0] = lista[y][1] = lista[y][2] = 0; }
    for (const r of recs) {
      let k = 0, v = 1e30;
      for (let i = 0; i < exp; i++) { const t = contraste(melhores[i], r); if (t < v) { v = t; k = i; } }
      cont[k]++;
      filtroMatriz(r, b2, m);
      for (let i = 0; i <= 2; i++) lista[k][i] += b2[i];
    }
    for (let i = 0; i < exp; i++) if (cont[i] > 0) for (let y = 0; y <= 2; y++) lista[i][y] /= cont[i];
    for (let i = 0; i < exp; i++) fusaoFinal(lista[i], melhores[i]);
  }
}

// Decodifica um trecho DSP-ADPCM (quadros de 8 bytes = 14 amostras) para Int16Array.
function decodificarDsp(buf, inicio, n, coefs, h1 = 0, h2 = 0) {
  const out = new Int16Array(n);
  let p = inicio;
  for (let s = 0; s < n;) {
    const ps = buf[p++], escala = 1 << (ps & 15), k = (ps >> 4) * 2;
    const c1 = coefs[k], c2 = coefs[k + 1];
    for (let i = 0; i < 14 && s < n; i++, s++) {
      let nib = i & 1 ? buf[p++] & 15 : buf[p] >> 4;
      if (nib >= 8) nib -= 16;
      const v = clamp16((((nib * escala) << 11) + 1024 + c1 * h1 + c2 * h2) >> 11);
      h2 = h1; h1 = v; out[s] = v;
    }
  }
  return out;
}

module.exports = { lerCwav, decodificarCwav, montarCwav, codificarDsp, calcularCoeficientes, decodificarDsp, amostrasParaBytes, clamp16 };
