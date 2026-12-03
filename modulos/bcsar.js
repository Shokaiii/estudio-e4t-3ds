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
// corrige posições e tamanhos. Sem alterações, o resultado é idêntico ao original. Arquivos embutidos num
// grupo (CGRP) são refeitos dentro do grupo, e as posições deles no CSAR acompanham.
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

// Grupo (CGRP) com arquivos embutidos: header, INFO (0x7800: u32 n + referências 0x7900 para entradas
// {u32 arquivo, ref 0x1F00 (posição no corpo do FILE), u32 tamanho}), FILE (0x7801) e INFX (0x7802). Os arquivos
// embutidos também aparecem na tabela de arquivos do CSAR, apontando para dentro do grupo (ex.: os SE_SYS do NLP+).
function lerCgrp(b, g) {
  const bl = blocos(b, g.pos), info = bl[0x7800], file = bl[0x7801];
  if (!info || !file) return null;
  const t = info.pos + 8, n = b.readUInt32LE(t), itens = [];
  for (let k = 0; k < n; k++) {
    if (b.readUInt16LE(t + 4 + k * 8) !== 0x7900) continue;
    const e = t + b.readInt32LE(t + 8 + k * 8), off = b.readInt32LE(e + 8);
    if (b.readUInt16LE(e + 4) !== 0x1F00 || off < 0) continue;
    itens.push({ arquivo: b.readUInt32LE(e), q: e + 8 - g.pos, rel: file.pos + 8 - g.pos + off, tam: b.readUInt32LE(e + 12) });
  }
  return { bl, file, itens };
}
// refaz o grupo com alguns arquivos trocados (Map arquivo -> Buffer); -> { buf, rel: Map(arquivo -> {rel, tam}) }
function montarCgrp(b, g, cg, novos) {
  const corpo = cg.file.pos + 8 - g.pos;
  const cab = Buffer.from(b.subarray(g.pos, g.pos + corpo));
  const partes = [cab]; let tam = corpo;
  const rel = new Map(), feitos = new Map();
  for (const it of [...cg.itens].sort((x, y) => x.rel - y.rel)) {
    let nv = feitos.get(it.rel);
    if (!nv) {
      const d = novos.has(it.arquivo) ? novos.get(it.arquivo) : b.subarray(g.pos + it.rel, g.pos + it.rel + it.tam);
      const pad = alinhar(tam) - tam; if (pad) { partes.push(Buffer.alloc(pad)); tam += pad; }
      nv = { rel: tam, tam: d.length }; partes.push(d); tam += d.length; feitos.set(it.rel, nv);
    }
    cab.writeInt32LE(nv.rel - corpo, it.q); cab.writeUInt32LE(nv.tam, it.q + 4);
    rel.set(it.arquivo, nv);
  }
  // o que vem depois do FILE (INFX...) segue alinhado, com as posições corrigidas na tabela do header
  const fimFile = cg.file.pos + cg.file.tam - g.pos;
  { const pad = alinhar(tam) - tam; if (pad) { partes.push(Buffer.alloc(pad)); tam += pad; } }
  const novoFimFile = tam, desl = novoFimFile - fimFile;
  const tamOrig = b.readUInt32LE(g.pos + 0xC);
  if (tamOrig > fimFile) { partes.push(b.subarray(g.pos + fimFile, g.pos + tamOrig)); tam += tamOrig - fimFile; }
  cab.writeUInt32LE(novoFimFile - (cg.file.pos - g.pos), cg.file.pos - g.pos + 4);   // tamanho do bloco FILE
  cab.writeUInt32LE(novoFimFile - (cg.file.pos - g.pos), cg.file.q - g.pos + 8);      // e na tabela do header
  for (const [tipo, x] of Object.entries(cg.bl)) if (x.pos - g.pos >= fimFile) cab.writeUInt32LE(x.pos - g.pos + desl, x.q - g.pos + 4);
  cab.writeUInt32LE(tam, 0xC);
  return { buf: Buffer.concat(partes, tam), rel };
}

function montar(b, trocas) {
  const p = abrir(b);
  const porArquivo = new Map();                                     // arquivo -> Map(k -> Buffer)
  for (const e of p.ents) if (trocas.has(e.caminho)) {
    if (!porArquivo.has(e.arquivo)) porArquivo.set(e.arquivo, new Map());
    porArquivo.get(e.arquivo).set(e.k, trocas.get(e.caminho));
  }
  const novoDe = (a) => (porArquivo.has(a.i) ? montarCwar(b, a.pos, a.tam, porArquivo.get(a.i)) : null);
  const internos = p.arquivos.filter(a => !a.externo).sort((x, y) => x.off - y.off);
  // grupos com arquivos dentro: os de dentro andam junto com o grupo
  const grupos = new Map();                                         // arquivo do grupo -> { cg, dentro: Set }
  const dentroDe = new Map();                                       // arquivo -> grupo
  for (const a of internos) if (b.toString('latin1', a.pos, a.pos + 4) === 'CGRP') {
    const cg = lerCgrp(b, a); if (!cg || !cg.itens.length) continue;
    grupos.set(a.i, { a, cg });
    for (const x of internos) if (x !== a && x.off >= a.off && x.off + x.tam <= a.off + a.tam) dentroDe.set(x.i, a.i);
  }
  const cab = Buffer.from(b.subarray(0, p.corpoFile));
  const partes = [cab]; let tam = cab.length;
  const feitos = new Map();                                         // mesma posição -> mesmo resultado
  const posGrupo = new Map();                                       // grupo -> { off, rel }
  for (const a of internos) {
    if (dentroDe.has(a.i)) continue;
    let nv = feitos.get(a.off);
    if (!nv) {
      let d;
      const G = grupos.get(a.i);
      if (G) {
        const novos = new Map();
        for (const it of G.cg.itens) { const x = p.arquivos[it.arquivo]; const n = x && !x.externo ? novoDe(x) : null; if (n) novos.set(it.arquivo, n); }
        if (novos.size) { const r = montarCgrp(b, a, G.cg, novos); d = r.buf; G.rel = r.rel; }
        else d = b.subarray(a.pos, a.pos + a.tam);
      } else d = novoDe(a) || b.subarray(a.pos, a.pos + a.tam);
      const pad = alinhar(tam) - tam; if (pad) { partes.push(Buffer.alloc(pad)); tam += pad; }
      // o tamanho na tabela do CSAR pode ser menor que o do grupo (mantém a mesma diferença)
      const dif = G && G.rel ? b.readUInt32LE(a.pos + 0xC) - a.tam : 0;
      nv = { off: tam - p.corpoFile, tam: d.length - dif };
      partes.push(d); tam += d.length; feitos.set(a.off, nv);
      if (G) posGrupo.set(a.i, nv.off);
    }
    cab.writeUInt32LE(nv.off, a.q); cab.writeUInt32LE(nv.tam, a.q + 4);
  }
  // arquivos de dentro dos grupos: posição nova = grupo + posição dentro do grupo
  for (const [i, gi] of dentroDe) {
    const a = p.arquivos[i], G = grupos.get(gi), base = posGrupo.get(gi);
    const r = G.rel && G.rel.get(i);
    const rel = r ? r.rel : a.off - G.a.off, t = r ? r.tam : a.tam;
    cab.writeUInt32LE(base + rel, a.q); cab.writeUInt32LE(t, a.q + 4);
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
