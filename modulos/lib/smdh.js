// Módulo SMDH: ícone e títulos do menu HOME (exefs\icon.bin).
//   0x0000  "SMDH"
//   0x0008  16 títulos de 0x200 bytes: nome curto (0x80), nome longo (0x100), editora (0x80), em UTF-16LE
//   0x2040  ícone 24×24 RGB565
//   0x24C0  ícone 48×48 RGB565
// As texturas do 3DS são guardadas em blocos de 8×8, com os pixels em ordem "Z" (morton) dentro do bloco.
'use strict';

const IDIOMAS = ['Japonês', 'Inglês', 'Francês', 'Alemão', 'Italiano', 'Espanhol', 'Chinês simplificado',
  'Coreano', 'Holandês', 'Português', 'Russo', 'Chinês tradicional'];

const ehSmdh = (buf) => buf && buf.length >= 0x36C0 && buf.toString('latin1', 0, 4) === 'SMDH';

function texto(buf, ini, tam) {
  const s = buf.toString('utf16le', ini, ini + tam);
  const z = s.indexOf('\0');
  return (z < 0 ? s : s.slice(0, z)).trim();
}

function titulos(buf) {
  return IDIOMAS.map((idioma, k) => {
    const b = 0x8 + k * 0x200;
    return { idioma, curto: texto(buf, b, 0x80), longo: texto(buf, b + 0x80, 0x100), editora: texto(buf, b + 0x180, 0x80) };
  });
}

// Título preferido: inglês; se vazio, o primeiro idioma que tiver nome.
function tituloPrincipal(buf) {
  const t = titulos(buf);
  return [t[1], ...t].find(x => x.curto || x.longo) || { curto: '', longo: '', editora: '' };
}

const c5 = (v) => (v << 3) | (v >> 2), c6 = (v) => (v << 2) | (v >> 4);

// Decodifica um ícone RGB565 (lado×lado) -> { W, H, rgba }
function icone(buf, grande = true) {
  const lado = grande ? 48 : 24, ini = grande ? 0x24C0 : 0x2040;
  const rgba = Buffer.alloc(lado * lado * 4);
  let p = ini;
  for (let ty = 0; ty < lado; ty += 8) for (let tx = 0; tx < lado; tx += 8) for (let i = 0; i < 64; i++) {
    const x = tx + ((i & 1) | ((i >> 1) & 2) | ((i >> 2) & 4));
    const y = ty + (((i >> 1) & 1) | ((i >> 2) & 2) | ((i >> 3) & 4));
    const v = buf.readUInt16LE(p); p += 2;
    const o = (y * lado + x) * 4;
    rgba[o] = c5(v >> 11 & 31); rgba[o + 1] = c6(v >> 5 & 63); rgba[o + 2] = c5(v & 31); rgba[o + 3] = 255;
  }
  return { W: lado, H: lado, rgba };
}

module.exports = { IDIOMAS, ehSmdh, titulos, tituloPrincipal, icone };
