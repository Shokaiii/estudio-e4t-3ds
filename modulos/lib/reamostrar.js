// Reamostragem com sinc janelada (Blackman), 16 pontos de cada lado. O núcleo é
// pré-calculado numa tabela (1024 posições por amostra) e interpolado.
// Veio do Estúdio Code of Princess (ferramentas\exportar.js).
'use strict';
const N_PONTOS = 16, FASES = 1024;
const nucleos = new Map();
function nucleo(fc) {
  const k = fc.toFixed(6);
  if (nucleos.has(k)) return nucleos.get(k);
  const t = new Float32Array(N_PONTOS * FASES + 2);
  for (let j = 0; j < t.length; j++) {
    const d = j / FASES, a = d / N_PONTOS;
    if (a >= 1) { t[j] = 0; continue; }
    const jan = 0.42 + 0.5 * Math.cos(Math.PI * a) + 0.08 * Math.cos(2 * Math.PI * a);
    const arg = Math.PI * fc * d;
    t[j] = (arg === 0 ? 1 : Math.sin(arg) / arg) * fc * jan;
  }
  nucleos.set(k, t);
  return t;
}
function reamostrar(x, de, para) {
  if (de === para) return x;
  const n = Math.max(1, Math.round(x.length * para / de)), out = new Float32Array(n);
  const passo = de / para, fc = Math.min(1, para / de), N = N_PONTOS, L = x.length, tab = nucleo(fc);
  for (let i = 0; i < n; i++) {
    const t = i * passo, c = Math.floor(t);
    let s = 0, w = 0;
    for (let k = c - N + 1; k <= c + N; k++) {
      const p = Math.abs(t - k) * FASES, j = p | 0;
      if (j >= N * FASES) continue;
      const h = tab[j] + (tab[j + 1] - tab[j]) * (p - j);
      w += h;
      if (k >= 0 && k < L) s += x[k] * h;
    }
    out[i] = w ? s / w : 0;
  }
  return out;
}
module.exports = { reamostrar };
