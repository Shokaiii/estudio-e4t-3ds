// Pacotes PACK do img.bin do New Love Plus+ (cada entrada "PAK " do índice é um destes).
//   0x00 "PACK\n0" ou "PACK\n " · 0x06 u16 quantidade · 0x08 posição da tabela de nomes (u32 por arquivo)
//   0x0C início dos nomes · 0x10 início da área descomprimida · 0x14 tamanho da área descomprimida (o jogo reserva
//   esse tanto de memória; o índice do img.bin guarda o mesmo número) · 0x18 tamanho do pacote no img.bin
//   0x20: 32 bytes por arquivo — tipo (4), 0, tamanho aberto, posição aberta, flags, comprimido?, tamanho
//   comprimido, posição comprimida. Arquivo comprimido = zlib; não comprimido = os bytes na posição aberta.
//
// Para a árvore de arquivos o pacote vira uma lista de nomes. As texturas soltas são dois arquivos com o mesmo
// nome: TEXI (descrição: largura, altura, formato, mipmaps) e TEX (os pixels). Aqui elas aparecem juntas como
// um arquivo só (TEX_VIRTUAL: cabeçalho "NLPT" + descrição + pixels). Entradas vazias (tipo "    ") ficam de fora.
//
// Troca: o pacote não muda de tamanho nem de arrumação (as lições do patch em inglês: aumentar o pacote ou mudar
// o tamanho comprimido de um arquivo trava o jogo). Cada arquivo trocado é comprimido de novo num zlib com
// EXATAMENTE o tamanho comprimido original (blocos vazios no fim completam o espaço). Se não couber, dá erro.
'use strict';
const zlib = require('zlib');
const { zlibExato } = require('../../../modulos/lib/zlib-exato');

const MAGICO_TEX = 'NLPT';
const CAB_TEX = 0x20;

function ler(b) {
  if (b.length < 0x20 || b.toString('latin1', 0, 4) !== 'PACK') throw new Error('Assinatura "PACK" não encontrada.');
  const n = b.readUInt16LE(6), ptr = b.readUInt32LE(8), str = b.readUInt32LE(0x0C);
  const els = [];
  for (let i = 0; i < n; i++) {
    const o = 0x20 + i * 0x20, so = b.readUInt32LE(ptr + i * 4);
    let e = str + so; while (e < b.length && b[e]) e++;
    els.push({ i, entrada: o, tipo: b.toString('latin1', o, o + 4), nome: b.toString('utf8', str + so, e),
      dlen: b.readUInt32LE(o + 8), doff: b.readUInt32LE(o + 12), flags: b.readUInt32LE(o + 16), cmp: b.readUInt32LE(o + 20),
      clen: b.readUInt32LE(o + 24), coff: b.readUInt32LE(o + 28) });
  }
  return { tipo: b.toString('latin1', 0, 6), ddo: b.readUInt32LE(0x10), dlen: b.readUInt32LE(0x14), tamanho: b.readUInt32LE(0x18), els };
}

const comprimido = (e) => !!(e.cmp && e.clen);
function dadosDe(b, e) {
  if (comprimido(e)) return zlib.inflateSync(b.subarray(e.coff, e.coff + e.clen));
  if (!e.dlen) return Buffer.alloc(0);
  if (e.doff + e.dlen > b.length) throw new Error(`${e.nome}: dados fora do pacote.`);
  return b.subarray(e.doff, e.doff + e.dlen);
}

// ---------------- SERI (descrições TEXI, YAML...) ----------------
// Só os valores inteiros e textos do primeiro nível (é o que a TEXI usa).
function lerSeri(s, b, pak) {
  if (s.toString('latin1', 0, 4) !== 'SERI') return null;
  const vo = s.readUInt32LE(4) + 4, n = s.readUInt16LE(8), to = vo - n, r = {};
  const nome = (o) => { let e = pak.str + o; while (e < b.length && b[e]) e++; return b.toString('utf8', pak.str + o, e); };
  pak.str = pak.str != null ? pak.str : 0;
  for (let i = 0; i < n; i++) {
    const no = s.readUInt16LE(0x0A + i * 4), vv = s.readUInt16LE(0x0C + i * 4), t = String.fromCharCode(s[to + i]);
    if (t === 'i') r[nome(no)] = s.readInt32LE(vo + vv);
  }
  return r;
}
function seriDe(b, e) {
  const pak = { str: b.readUInt32LE(0x0C) };
  try { return lerSeri(dadosDe(b, e), b, pak); } catch { return null; }
}

// ---------------- lista de nomes ----------------
// -> [{ nome, el, texi? }]   (nome único dentro do pacote)
function itens(b, p = ler(b)) {
  const out = [], vistos = new Map();
  const texis = new Map(p.els.filter(e => e.tipo === 'TEXI').map(e => [e.nome, e]));
  for (const e of p.els) {
    if (e.tipo === 'TEXI' || e.tipo === '    ') continue;
    let nome = e.nome || `${String(e.i).padStart(3, '0')}.${e.tipo.trim().toLowerCase() || 'bin'}`;
    const k = nome.toLowerCase(), q = vistos.get(k) || 0; vistos.set(k, q + 1);
    if (q) nome = nome.replace(/(\.[^.]*)?$/, (x) => `~${q + 1}${x}`);
    out.push({ nome, el: e, texi: e.tipo === 'TEX ' ? texis.get(e.nome) || null : null });
  }
  return out;
}

// TEX + TEXI -> arquivo virtual
function texVirtual(b, it) {
  const d = it.texi ? seriDe(b, it.texi) : null;
  const px = dadosDe(b, it.el), cab = Buffer.alloc(CAB_TEX);
  cab.write(MAGICO_TEX, 0, 'latin1');
  const v = d || {};
  [v.w, v.h, v.format, v.mipmap, v.ow, v.oh].forEach((x, k) => cab.writeInt32LE(x == null ? -1 : x, 4 + k * 4));
  cab.writeUInt32LE(px.length, 0x1C);
  return Buffer.concat([cab, px]);
}
const ehTexVirtual = (x) => x.length >= CAB_TEX && x.toString('latin1', 0, 4) === MAGICO_TEX;
function lerTexVirtual(x) {
  const g = (k) => x.readInt32LE(4 + k * 4);
  return { w: g(0), h: g(1), formato: g(2), mipmap: g(3), ow: g(4), oh: g(5), dados: x.subarray(CAB_TEX) };
}

function listar(b) {
  return itens(b).map(it => ({ nome: it.nome, tamanho: it.el.dlen }));
}
function extrair(b, nome) {
  const it = itens(b).find(x => x.nome === nome);
  if (!it) throw new Error('Não existe no pacote: ' + nome);
  return it.el.tipo === 'TEX ' ? texVirtual(b, it) : dadosDe(b, it.el);
}

// ---------------- zlib com tamanho exato (modulos\lib\zlib-exato.js: zlib do Node e, se precisar, zopfli) ----------------
// Arquivos que podem mudar de tamanho (ex.: JPG) ganham até 4 zeros no fim quando isso ajuda a acertar o tamanho.
function comprimirNoEspaco(novo, e) {
  const extras = e.tipo === 'TEX ' ? [0] : [0, 1, 2, 3, 4].filter(k => novo.length + k <= e.dlen);
  let falta = Infinity;
  for (const lento of [false, true]) for (const k of extras) {
    const d = k ? Buffer.concat([novo, Buffer.alloc(k)]) : novo;
    const z = zlibExato(d, e.clen, { lento });
    if (Buffer.isBuffer(z)) return { z, dados: d };
    falta = Math.min(falta, z.falta);
    if (lento) break;                       // o zopfli é demorado: uma tentativa só
  }
  return { falta };
}

// trocas: Map(nome -> Buffer)  -> pacote novo, do mesmo tamanho
function substituir(b, trocas) {
  const p = ler(b), lista = itens(b, p), out = Buffer.from(b);
  for (const [nome, novo0] of trocas) {
    const it = lista.find(x => x.nome === nome);
    if (!it) throw new Error('Não existe no pacote: ' + nome);
    const e = it.el;
    let novo = novo0;
    if (e.tipo === 'TEX ') {
      if (!ehTexVirtual(novo)) throw new Error(`${nome}: textura em formato inesperado.`);
      novo = lerTexVirtual(novo).dados;
    }
    if (novo.equals(dadosDe(b, e))) continue;           // igual ao original: fica como está
    if (novo.length !== e.dlen) {
      // só arquivos que não são texturas podem mudar de tamanho, e só para menos (ex.: um JPG)
      if (e.tipo === 'TEX ' || novo.length > e.dlen) throw new Error(`${nome}: ficou com ${novo.length} bytes; o espaço no pacote é de ${e.dlen}.`);
    }
    if (comprimido(e)) {
      const r = comprimirNoEspaco(novo, e);
      if (!r.z) throw new Error(`${nome}: comprimido não cabe no espaço do pacote (passou ${r.falta} bytes de ${e.clen}). Use menos detalhes, cores ou degradês.`);
      novo = r.dados;
      r.z.copy(out, e.coff);
    } else {
      if (novo.length !== e.dlen) throw new Error(`${nome}: este arquivo não pode mudar de tamanho.`);
      novo.copy(out, e.doff);
    }
    if (novo.length !== e.dlen) out.writeUInt32LE(novo.length, e.entrada + 8);
  }
  return out;
}

module.exports = {
  ler, itens, listar, extrair, substituir, dadosDe, seriDe, ehTexVirtual, lerTexVirtual, MAGICO_TEX, CAB_TEX,
  id: 'pak-nlp', nome: 'Pacote PACK (New Love Plus)', tipo: 'conteiner', extensoes: ['.pak'],
  detectar: (nome, b) => b.length >= 0x20 && b.toString('latin1', 0, 4) === 'PACK',
};
