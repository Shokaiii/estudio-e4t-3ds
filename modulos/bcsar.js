// Módulo BCSAR (pacote de som do 3DS, "CSAR"): mostra os sons de dentro dele como arquivos .bcwav.
//   Cabeçalho: "CSAR" · u16 FEFF · u16 0x40 · u32 versão · u32 tamanho · u16 blocos, e uma tabela
//   (u16 tipo, u32 posição, u32 tamanho) para STRG (0x2000, nomes), INFO (0x2001) e FILE (0x2002).
//   INFO tem tabelas de referências (u16 tipo, s32 posição): sons 0x2100, bancos 0x2101, arquivos
//   de ondas 0x2103, arquivos 0x2106... Cada arquivo interno diz (posição no FILE, tamanho); os
//   externos (streams .bcstm) só têm o caminho e ficam fora da lista.
//   Os sons curtos ficam em CWAR (arquivos de ondas), cada um com um ou mais CWAV. O nome vem do
//   banco (CBNK) que usa aquele CWAR: BANK_SE_SYS_CURSOR -> SE_SYS_CURSOR.bcwav (com _1, _2... se o
//   CWAR tiver mais de uma onda). Sem banco, o nome é onda_<n>_<k>.bcwav. Ondas que só existem dentro de
//   grupos (CGRP, posição -1 na tabela) não aparecem.
// A remontagem refaz os CWAR alterados e o bloco FILE, mantendo o alinhamento de 0x20 do original, e
// corrige posições e tamanhos. Sem alterações, o resultado é idêntico ao original.
'use strict';

const ALIN = 0x20;
const alinhar = (n) => (n + ALIN - 1) & ~(ALIN - 1);

function blocos(b, inicio) {
  const n = b.readUInt16LE(inicio + 0x10), r = {};
  for (let i = 0; i < n; i++) {
    const q = inicio + 0x14 + i * 12;
    r[b.readUInt16LE(q)] = { q, pos: inicio + b.readUInt32LE(q + 4), tam: b.readUInt32LE(q + 8) };
  }
  return r;
}

function tabelaRefs(b, t) {
  const n = b.readUInt32LE(t), r = [];
  for (let i = 0; i < n; i++) { const o = b.readInt32LE(t + 8 + i * 8); r.push(o < 0 ? null : t + o); }
  return r;
}

// CWAR: header 0x40, INFO (n, entradas de 12 bytes: u16 0x1F00, u32 posição no corpo do FILE, u32 tamanho), FILE
function lerCwar(b, p) {
  if (b.toString('latin1', p, p + 4) !== 'CWAR') throw new Error('CWAR esperado em 0x' + p.toString(16));
  const bl = blocos(b, p), info = bl[0x6800], file = bl[0x6801];
  const n = b.readUInt32LE(info.pos + 8), ondas = [];
  for (let k = 0; k < n; k++) {
    const q = info.pos + 0xC + k * 12;
    ondas.push({ k, q: q - p, pos: file.pos + 8 + b.readUInt32LE(q + 4), tam: b.readUInt32LE(q + 8) });
  }
  return { ondas, info, file };
}

function abrir(b) {
  if (b.length < 0x40 || b.toString('latin1', 0, 4) !== 'CSAR') throw new Error('Assinatura "CSAR" não encontrada.');
  const bl = blocos(b, 0), strg = bl[0x2000], info = bl[0x2001], file = bl[0x2002];
  if (!info || !file) throw new Error('BCSAR sem os blocos INFO e FILE.');
  const corpoFile = file.pos + 8;

  // nomes (STRG: referência 0x2400 para a tabela de textos)
  const textos = [];
  if (strg) {
    const sb = strg.pos + 8;
    for (let i = 0; i < 2; i++) if (b.readUInt16LE(sb + i * 8) === 0x2400) {
      const t = sb + b.readInt32LE(sb + i * 8 + 4), n = b.readUInt32LE(t);
      for (let k = 0; k < n; k++) { const o = b.readInt32LE(t + 8 + k * 12), l = b.readUInt32LE(t + 12 + k * 12); textos.push(b.toString('latin1', t + o, t + o + Math.max(0, l - 1))); }
    }
  }

  // tabelas do INFO
  const ib = info.pos + 8, tabs = {};
  for (let i = 0; i < 8; i++) { const tipo = b.readUInt16LE(ib + i * 8); if (tipo >= 0x2100 && tipo <= 0x2106) tabs[tipo] = ib + b.readInt32LE(ib + i * 8 + 4); }
  if (!tabs[0x2106]) throw new Error('BCSAR sem tabela de arquivos.');

  // arquivos internos
  const arquivos = tabelaRefs(b, tabs[0x2106]).map((e, i) => {
    if (!e || b.readUInt16LE(e) !== 0x220C) return { i, externo: true };
    const d = e + b.readInt32LE(e + 4), off = b.readUInt32LE(d + 4);
    if (off === 0xFFFFFFFF) return { i, externo: true };
    return { i, q: d + 4, off, tam: b.readUInt32LE(d + 8), pos: corpoFile + off };
  });

  // arquivo de ondas (índice) -> arquivo
  const warcs = tabs[0x2103] ? tabelaRefs(b, tabs[0x2103]).map(e => (e ? b.readUInt32LE(e) : null)) : [];

  // nomes das ondas a partir dos bancos: (warc, onda) -> nome do banco
  const nomeOnda = new Map(), ondasDoBanco = new Map();
  if (tabs[0x2101]) for (const e of tabelaRefs(b, tabs[0x2101])) try {
    if (!e) continue;
    const fid = b.readUInt32LE(e), flags = b.readUInt32LE(e + 12);
    const nome = flags & 1 ? textos[b.readUInt32LE(e + 16)] : null, a = arquivos[fid];
    if (!nome || !a || a.externo || b.toString('latin1', a.pos, a.pos + 4) !== 'CBNK') continue;
    const cb = blocos(b, a.pos)[0x5800];
    if (!cb) continue;
    const cib = cb.pos + 8;
    if (b.readUInt16LE(cib) !== 0x0100) continue;
    const t = cib + b.readInt32LE(cib + 4), n = b.readUInt32LE(t);
    const base = nome.replace(/^BANK_/, '');
    for (let k = 0; k < n; k++) {
      const w = b.readUInt32LE(t + 4 + k * 8) & 0xFFFFFF, onda = b.readUInt32LE(t + 8 + k * 8), ch = w + ':' + onda;
      if (!nomeOnda.has(ch)) nomeOnda.set(ch, base);
    }
    ondasDoBanco.set(base, (ondasDoBanco.get(base) || 0) + n);
  } catch { /* banco diferente do esperado: as ondas dele ficam com o nome onda_<n>_<k> */ }

  // entradas visíveis: cada CWAV de cada CWAR interno
  const ents = [], usados = new Set();
  warcs.forEach((fid, w) => {
    const a = fid == null ? null : arquivos[fid];
    if (!a || a.externo || b.toString('latin1', a.pos, a.pos + 4) !== 'CWAR') return;
    const cw = lerCwar(b, a.pos);
    for (const o of cw.ondas) {
      const base = nomeOnda.get(w + ':' + o.k);
      let nome = base ? (cw.ondas.length > 1 || ondasDoBanco.get(base) > 1 ? `${base}_${o.k + 1}` : base) : `onda_${String(w).padStart(2, '0')}_${o.k}`;
      if (usados.has(nome)) nome += `_w${w}`;
      usados.add(nome);
      ents.push({ caminho: nome + '.bcwav', warc: w, arquivo: fid, k: o.k, pos: o.pos, tamanho: o.tam });
    }
  });
  return { bl, file, corpoFile, arquivos, ents, textos };
}

// refaz um CWAR com algumas ondas trocadas (Map k -> Buffer)
function montarCwar(b, p, tamOrig, novas) {
  const cw = lerCwar(b, p), corpo = cw.file.pos + 8;
  const cab = Buffer.from(b.subarray(p, corpo));                 // header + INFO + cabeçalho do FILE
  const partes = [cab]; let tam = cab.length;
  const ordem = [...cw.ondas].sort((x, y) => x.pos - y.pos);
  for (const o of ordem) {
    const d = novas.has(o.k) ? novas.get(o.k) : b.subarray(o.pos, o.pos + o.tam);
    const pad = alinhar(tam) - tam; if (pad) { partes.push(Buffer.alloc(pad)); tam += pad; }
    cab.writeUInt32LE(tam - (corpo - p), o.q + 4); cab.writeUInt32LE(d.length, o.q + 8);
    partes.push(d); tam += d.length;
  }
  const fileRel = cw.file.pos - p;
  cab.writeUInt32LE(tam - fileRel, fileRel + 4);                    // tamanho do bloco FILE
  cab.writeUInt32LE(tam - fileRel, cw.file.q - p + 8);              // e na tabela do header
  cab.writeUInt32LE(tam, 0xC);                                      // tamanho do CWAR
  return Buffer.concat(partes, tam);
}

function montar(b, trocas) {
  const p = abrir(b);
  const porArquivo = new Map();                                     // arquivo -> Map(k -> Buffer)
  for (const e of p.ents) if (trocas.has(e.caminho)) {
    if (!porArquivo.has(e.arquivo)) porArquivo.set(e.arquivo, new Map());
    porArquivo.get(e.arquivo).set(e.k, trocas.get(e.caminho));
  }
  const cab = Buffer.from(b.subarray(0, p.corpoFile));
  const partes = [cab]; let tam = cab.length;
  const internos = p.arquivos.filter(a => !a.externo).sort((x, y) => x.off - y.off);
  const feitos = new Map();                                         // mesma posição -> mesmo resultado
  for (const a of internos) {
    let nv = feitos.get(a.off);
    if (!nv) {
      const d = porArquivo.has(a.i) ? montarCwar(b, a.pos, a.tam, porArquivo.get(a.i)) : b.subarray(a.pos, a.pos + a.tam);
      const pad = alinhar(tam) - tam; if (pad) { partes.push(Buffer.alloc(pad)); tam += pad; }
      nv = { off: tam - p.corpoFile, tam: d.length };
      partes.push(d); tam += d.length; feitos.set(a.off, nv);
    }
    cab.writeUInt32LE(nv.off, a.q); cab.writeUInt32LE(nv.tam, a.q + 4);
  }
  const fim = tam;
  cab.writeUInt32LE(fim - p.file.pos, p.file.pos + 4);              // tamanho do bloco FILE
  cab.writeUInt32LE(fim - p.file.pos, p.file.q + 8);                // e na tabela do header
  cab.writeUInt32LE(fim, 0xC);                                      // tamanho do arquivo
  return Buffer.concat(partes, fim);
}

module.exports = {
  id: 'bcsar', nome: 'Pacote de som BCSAR (3DS)', tipo: 'conteiner', extensoes: ['.bcsar'],
  abrir, montar,
  detectar: (nome, b) => b.length >= 0x40 && b.toString('latin1', 0, 4) === 'CSAR',
  listar: (b) => abrir(b).ents.map(e => ({ nome: e.caminho, tamanho: e.tamanho })),
  extrair(b, nome) {
    const e = abrir(b).ents.find(x => x.caminho === nome);
    if (!e) throw new Error('Não existe no pacote: ' + nome);
    return b.subarray(e.pos, e.pos + e.tamanho);
  },
  // trocas: Map(nome -> Buffer)
  substituir(b, trocas) {
    const nomes = new Set(abrir(b).ents.map(e => e.caminho));
    for (const k of trocas.keys()) if (!nomes.has(k)) throw new Error('Não existe no pacote: ' + k);
    if (!trocas.size) return Buffer.from(b);
    return montar(b, trocas);
  },
};
