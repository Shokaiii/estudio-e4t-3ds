// Siren14 (ITU-T G.722.1 anexo C): 32 kHz, mono, quadros de 20 ms (640 amostras).
// O codec é o código de referência da ITU-T/Polycom (cópia do pjproject, third_party/g7221), compilado para
// WebAssembly em siren14.wasm (o fonte da ponte está em siren14.c). Os quadros são guardados como palavras de
// 16 bits little-endian; "bytes" = tamanho de cada quadro (ex.: 46 = 18,4 kbit/s; 60 = 24 kbit/s).
//
// decodificar(buf, bytes) -> Int16Array (amostras)        codificar(amostras Int16Array, bytes) -> Buffer
// Codificar acrescenta um quadro de silêncio no fim: o decodificador devolve tudo atrasado em um quadro
// (640 amostras), como nos arquivos originais.
'use strict';
const fs = require('fs');
const path = require('path');

const AMOSTRAS = 640, TAXA = 32000;
let inst = null;
function wasm() {
  if (inst) return inst;
  const mod = new WebAssembly.Module(fs.readFileSync(path.join(__dirname, 'siren14.wasm')));
  const e = new WebAssembly.Instance(mod, {}).exports;
  inst = { e, max: e.s14_max() };
  return inst;
}

function decodificar(buf, bytes = 46) {
  const { e, max } = wasm();
  const n = Math.floor(buf.length / bytes);
  const out = new Int16Array(n * AMOSTRAS);
  e.s14_iniciar();
  for (let q = 0; q < n; q += max) {
    const k = Math.min(max, n - q);
    new Uint8Array(e.memory.buffer, e.s14_bits(), k * bytes).set(buf.subarray(q * bytes, (q + k) * bytes));
    e.s14_decodificar(k, bytes);
    out.set(new Int16Array(e.memory.buffer, e.s14_pcm(), k * AMOSTRAS), q * AMOSTRAS);
  }
  return out;
}

function codificar(amostras, bytes = 46) {
  const { e, max } = wasm();
  const n = Math.ceil(amostras.length / AMOSTRAS) + 1;
  const ent = new Int16Array(n * AMOSTRAS); ent.set(amostras);
  const out = Buffer.alloc(n * bytes);
  e.s14_iniciar();
  for (let q = 0; q < n; q += max) {
    const k = Math.min(max, n - q);
    new Int16Array(e.memory.buffer, e.s14_pcm(), k * AMOSTRAS).set(ent.subarray(q * AMOSTRAS, (q + k) * AMOSTRAS));
    e.s14_codificar(k, bytes);
    out.set(new Uint8Array(e.memory.buffer, e.s14_bits(), k * bytes), q * bytes);
  }
  return out;
}

module.exports = { AMOSTRAS, TAXA, decodificar, codificar };
