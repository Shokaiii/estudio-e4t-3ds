// Módulo BCLYT (texto): layouts do 3DS ("CLYT"). Os textos ficam nos painéis de texto (seção txt1).
//   Cabeçalho: "CLYT", BOM, tamanho do cabeçalho, versão, tamanho do arquivo, quantidade de seções.
//   Seções em sequência (assinatura + tamanho). Num txt1, depois dos dados comuns do painel:
//     0x0C nome do painel (24 bytes) · 0x4C u16 tamanho do espaço reservado (bytes) · 0x4E u16 tamanho do
//     texto (bytes, com o 0 final) · 0x58 u32 início do texto dentro da seção · texto UTF-16 + 0
//   A seção termina no texto, arredondada para múltiplo de 4.
// Cada painel de texto vira uma entrada (id = nome do painel). Na remontagem, o espaço reservado
// aumenta quando a tradução é maior (o jogo usa esse espaço quando troca o texto sozinho); o resto do
// arquivo é copiado como está. Quebra de linha = \n.
//
// Medidas dos painéis (geometria): todo painel (pan1, pic1, txt1, wnd1, bnd1, prt1) começa igual:
//   0x08 u8 opções (bit 0 = visível) · 0x09 u8 ponto de origem (0–8: canto de cima à esquerda … de baixo à
//   direita; 4 = centro) · 0x24 f32 X, 0x28 Y, 0x2C Z (relativos ao painel pai; y para cima) · 0x30 rotação ·
//   0x3C f32 escala X, Y · 0x44 f32 largura, 0x48 altura.
//   Num txt1 ainda: 0x52 u16 fonte (índice na lista fnl1) · 0x54 u8 posição do texto · 0x55 u8 alinhamento das
//   linhas · 0x64 f32 tamanho da fonte X, 0x68 Y · 0x6C f32 espaço entre letras · 0x70 espaço entre linhas.
//   pas1/pae1 abrem e fecham os filhos do último painel. lyt1: 0x0C f32 largura e 0x10 altura da tela.
// A posição na tela soma as posições dos painéis de cima (com a escala deles; a rotação não entra). Uma
// animação (.bclan) ou o código do jogo ainda podem mudar a posição durante o jogo.
// ajustarPaineis troca, nos painéis de texto, a largura e a altura, a posição X/Y, o tamanho da fonte (X e Y), o
// espaço entre letras e entre linhas, a posição do texto no painel e o alinhamento das linhas, sem mudar o
// tamanho do arquivo.
'use strict';

function secoes(b) {
  if (b.length < 0x14 || b.toString('latin1', 0, 4) !== 'CLYT') throw new Error('Assinatura "CLYT" não encontrada.');
  if (b.readUInt16LE(4) !== 0xFEFF) throw new Error('CLYT em big-endian não é suportado.');
  const n = b.readUInt32LE(0x10);
  let p = b.readUInt16LE(6);
  const out = [];
  for (let i = 0; i < n; i++) {
    if (p + 8 > b.length) throw new Error('Seção fora do arquivo.');
    const tam = b.readUInt32LE(p + 4);
    if (tam < 8 || p + tam > b.length) throw new Error('Seção com tamanho inválido.');
    out.push({ sig: b.toString('latin1', p, p + 4), p, tam });
    p += tam;
  }
  return out;
}

const al4 = (n) => (n + 3) & ~3;

function paineis(b) {
  const lista = [], vistos = new Map();
  for (const s of secoes(b)) {
    if (s.sig !== 'txt1' || s.tam < 0x74) continue;
    const reservado = b.readUInt16LE(s.p + 0x4C), bytes = b.readUInt16LE(s.p + 0x4E), ini = b.readUInt32LE(s.p + 0x58);
    let nome = b.toString('latin1', s.p + 0x0C, s.p + 0x24).replace(/\0.*$/s, '');
    const k = (vistos.get(nome) || 0) + 1; vistos.set(nome, k);
    const id = k > 1 ? `${nome}#${k}` : nome;
    const ok = ini >= 0x5C && ini + bytes <= s.tam && al4(ini + bytes) === s.tam && bytes % 2 === 0;
    const texto = ok ? b.toString('utf16le', s.p + ini, s.p + ini + Math.max(0, bytes - 2)) : '';
    lista.push({ id, nome, s, reservado, bytes, ini, ok, texto });
  }
  return lista;
}

// -> { tela: { largura, altura }, paineis: { <id>: { tipo, nome, pai, largura, altura, x, y, telaX, telaY, escalaX,
//      escalaY, origem, visivel, [txt1:] fonte, fonteX, fonteY, espacoLetras, espacoLinhas, posicao, alinhamento,
//      [pic1:] textura } } }
//    Painéis de texto (os lidos por paineis()): id = o mesmo das entradas. Os outros (imagens pic1, grupos pan1,
//    janelas wnd1, limites bnd1, partes prt1): id = '@' + nome (com #2, #3… se o nome se repetir).
function geometria(b) {
  const lista = secoes(b), tela = { largura: 0, altura: 0 }, fontes = [], texturas = [], materiais = [];
  const ids = new Map(paineis(b).filter(x => x.ok).map(x => [x.s.p, x.id]));
  const vistosOutros = new Map();
  const pilha = [{ x: 0, y: 0, ex: 1, ey: 1 }];   // posição na tela e escala acumulada de cada nível
  let ultimo = null;
  const out = {};
  for (const s of lista) {
    const P = s.p;
    if (s.sig === 'lyt1' && s.tam >= 0x14) { tela.largura = b.readFloatLE(P + 0x0C); tela.altura = b.readFloatLE(P + 0x10); continue; }
    if (s.sig === 'fnl1') {
      const n = b.readUInt32LE(P + 8);
      for (let i = 0; i < n; i++) { const o = P + 0x0C + b.readUInt32LE(P + 0x0C + i * 4); fontes.push(b.toString('latin1', o, b.indexOf(0, o) < 0 ? o : b.indexOf(0, o))); }
      continue;
    }
    if (s.sig === 'txl1') {
      const n = b.readUInt32LE(P + 8);
      for (let i = 0; i < n; i++) { const o = P + 0x0C + b.readUInt32LE(P + 0x0C + i * 4); texturas.push(b.toString('latin1', o, b.indexOf(0, o) < 0 ? o : b.indexOf(0, o))); }
      continue;
    }
    if (s.sig === 'mat1') {
      // material: nome (0x14) · cores (0x1C) · 0x30 u32 opções (bits 0–1 = quantas texturas) · 0x34 u16 textura
      const n = b.readUInt32LE(P + 8);
      for (let i = 0; i < n; i++) {
        const m = P + b.readUInt32LE(P + 0x0C + i * 4);
        let tex = null;
        try { if ((b.readUInt32LE(m + 0x30) & 3) > 0) tex = texturas[b.readUInt16LE(m + 0x34)] || null; } catch {}
        materiais.push(tex);
      }
      continue;
    }
    if (s.sig === 'pas1') { if (ultimo) pilha.push(ultimo); continue; }
    if (s.sig === 'pae1') { if (pilha.length > 1) pilha.pop(); continue; }
    if (!['pan1', 'pic1', 'txt1', 'wnd1', 'bnd1', 'prt1'].includes(s.sig) || s.tam < 0x4C) continue;
    const pai = pilha[pilha.length - 1];
    const x = b.readFloatLE(P + 0x24), y = b.readFloatLE(P + 0x28), ex = b.readFloatLE(P + 0x3C), ey = b.readFloatLE(P + 0x40);
    const tx = pai.x + x * pai.ex, ty = pai.y + y * pai.ey;
    const nome = b.toString('latin1', P + 0x0C, P + 0x24).replace(/\0.*$/s, '');
    ultimo = { x: tx, y: ty, ex: pai.ex * ex, ey: pai.ey * ey, nome };
    const base = {
      tipo: s.sig, nome, pai: pai.nome || null,
      largura: b.readFloatLE(P + 0x44), altura: b.readFloatLE(P + 0x48), x, y, telaX: tx, telaY: ty,
      escalaX: ultimo.ex, escalaY: ultimo.ey, origem: b[P + 9], visivel: !!(b[P + 8] & 1),
    };
    if (s.sig === 'txt1' && ids.has(P)) {
      const fi = b.readUInt16LE(P + 0x52);
      out[ids.get(P)] = {
        ...base,
        fonte: fontes[fi] || null, fonteX: b.readFloatLE(P + 0x64), fonteY: b.readFloatLE(P + 0x68),
        espacoLetras: b.readFloatLE(P + 0x6C), espacoLinhas: b.readFloatLE(P + 0x70), posicao: b[P + 0x54], alinhamento: b[P + 0x55],
      };
    } else if (s.sig !== 'txt1') {
      const k = (vistosOutros.get(nome) || 0) + 1; vistosOutros.set(nome, k);
      const id = '@' + (k > 1 ? `${nome}#${k}` : nome);
      if (s.sig === 'pic1' && s.tam >= 0x60) base.textura = materiais[b.readUInt16LE(P + 0x5C)] || null;
      out[id] = { ...base, _p: P };
    }
  }
  // posições internas não saem daqui
  for (const v of Object.values(out)) { if ('_p' in v) { Object.defineProperty(v, '_p', { enumerable: false, value: v._p }); } }
  return { tela, paineis: out };
}

// mudancas: { <id>: { largura?, altura?, x?, y?, fonteX?, fonteY?, espacoLetras?, espacoLinhas?, posicao?,
//   alinhamento? } } -> { buf, erros }
//   posicao (u8, 0–8): onde o texto fica no painel — 0 1 2 em cima (esquerda, meio, direita), 3 4 5 no meio,
//   6 7 8 embaixo · alinhamento (u8, 0–3): das linhas entre si — 0 segue a posição, 1 esquerda, 2 centro, 3 direita
const CAMPOS = {
  largura: 0x44, altura: 0x48, x: 0x24, y: 0x28, fonteX: 0x64, fonteY: 0x68, espacoLetras: 0x6C, espacoLinhas: 0x70,
  posicao: 0x54, alinhamento: 0x55,
};
const INTEIROS = { posicao: 8, alinhamento: 3 };      // campo de 1 byte -> maior valor
// campos que valem para todo tipo de painel (os outros só existem nos painéis de texto)
const CAMPOS_GERAIS = ['largura', 'altura', 'x', 'y'];
const camposDoPainel = (id) => (String(id).startsWith('@') ? CAMPOS_GERAIS : Object.keys(CAMPOS));
const POSITIVOS = new Set(['largura', 'altura', 'fonteX', 'fonteY']);
// -> mensagem de erro ou null
function validarCampo(campo, n) {
  if (!(campo in CAMPOS)) return `campo desconhecido: ${campo}`;
  if (campo in INTEIROS) return Number.isInteger(n) && n >= 0 && n <= INTEIROS[campo] ? null : `valor inválido para ${campo}: ${n} (de 0 a ${INTEIROS[campo]})`;
  if (!Number.isFinite(n) || Math.abs(n) > 10000) return `valor inválido para ${campo}: ${n}`;
  if (POSITIVOS.has(campo) && n <= 0) return `valor inválido para ${campo}: ${n} (precisa ser maior que zero)`;
  return null;
}
function ajustarPaineis(b, mudancas) {
  const porId = new Map(paineis(b).filter(x => x.ok).map(x => [x.id, x.s.p]));
  if (Object.keys(mudancas || {}).some(id => id.startsWith('@'))) {
    for (const [id, v] of Object.entries(geometria(b).paineis)) if (id.startsWith('@')) porId.set(id, v._p);
  }
  const out = Buffer.from(b), erros = [];
  for (const [id, v] of Object.entries(mudancas || {})) {
    const P = porId.get(id);
    if (P == null) { erros.push({ id, erro: 'o painel não existe neste layout' }); continue; }
    const pode = new Set(camposDoPainel(id));
    for (const campo of Object.keys(v)) if (v[campo] != null && !pode.has(campo)) erros.push({ id, erro: `campo que não existe neste painel: ${campo}` });
    for (const [campo, off] of Object.entries(CAMPOS)) {
      if (v[campo] == null || !pode.has(campo)) continue;
      const n = Number(v[campo]), pr = validarCampo(campo, n);
      if (pr) { erros.push({ id, erro: pr }); continue; }
      if (campo in INTEIROS) out[P + off] = n; else out.writeFloatLE(n, P + off);
    }
  }
  return { buf: out, erros };
}

function validar(texto) {
  for (const ch of String(texto)) if (ch.codePointAt(0) > 0xFFFF) return `o jogo não aceita o caractere ${ch}`;
  if (String(texto).includes('\0')) return 'o texto não pode ter o caractere nulo';
  if ((String(texto).length + 1) * 2 > 0xFFFF) return 'texto longo demais';
  return null;
}

module.exports = {
  id: 'bclyt', nome: 'Layout BCLYT (textos)', tipo: 'texto', extensoes: ['.bclyt'],
  paineis, geometria, ajustarPaineis, validarCampo, camposDoPainel, camposPainel: Object.keys(CAMPOS), camposGerais: CAMPOS_GERAIS,
  detectar: (nome, b) => b.length >= 0x14 && b.toString('latin1', 0, 4) === 'CLYT' && b.readUInt16LE(4) === 0xFEFF,
  ler(b) {
    return { entradas: paineis(b).filter(x => x.ok).map(x => ({ id: x.id, rotulo: x.nome, texto: x.texto, info: { reservado: x.reservado / 2 - 1 } })) };
  },
  // traducoes: Map(id -> texto) -> { buf, erros }
  montar(b, traducoes) {
    const lista = paineis(b), erros = [];
    const porId = new Map(lista.map(x => [x.id, x]));
    const trocar = new Map();
    for (const [id, t] of traducoes) {
      const x = porId.get(id);
      if (!x) { erros.push({ id, erro: 'o painel não existe neste layout' }); continue; }
      if (!x.ok) { erros.push({ id, erro: 'painel de texto em formato desconhecido' }); continue; }
      const pr = validar(t);
      if (pr) { erros.push({ id, erro: pr }); continue; }
      if (t === x.texto) continue;
      trocar.set(x.s.p, { x, t });
    }
    if (!trocar.size) return { buf: Buffer.from(b), erros };
    const partes = [];
    let pos = 0;
    for (const s of secoes(b)) {
      if (!trocar.has(s.p)) continue;
      const { x, t } = trocar.get(s.p);
      partes.push(b.subarray(pos, s.p));
      const txt = Buffer.from(t + '\0', 'utf16le');
      const sec = Buffer.alloc(al4(x.ini + txt.length));
      b.copy(sec, 0, s.p, s.p + x.ini);
      txt.copy(sec, x.ini);
      sec.writeUInt32LE(sec.length, 4);
      sec.writeUInt16LE(Math.max(x.reservado, txt.length), 0x4C);
      sec.writeUInt16LE(txt.length, 0x4E);
      partes.push(sec);
      pos = s.p + s.tam;
    }
    partes.push(b.subarray(pos));
    const out = Buffer.concat(partes);
    out.writeUInt32LE(out.length, 0x0C);
    return { buf: out, erros };
  },
  validar,
};
