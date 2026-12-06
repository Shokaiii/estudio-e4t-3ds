// Módulo MSBT (texto): arquivo de mensagens da Nintendo ("MsgStdBn").
//   LBL1 rótulos · ATR1 atributos · TXT2 textos em UTF-16 ou UTF-8 (byte 0x0C do cabeçalho: 1 ou 0),
//   com códigos de controle 0x0E/0x0F
// Só a seção TXT2 muda na remontagem; o resto do arquivo é copiado como está.
//
// Códigos de controle aparecem no texto em forma genérica:
//   {grupo.tipo}            código sem parâmetros         ex.: {0.3}
//   {grupo.tipo:PARAMS}     com parâmetros em hexadecimal ex.: {0.3:FF000000}
//   {/grupo.tipo}           fechamento                    ex.: {/0.3}
// Um plugin pode trocar essa forma por nomes legíveis do jogo (ex.: {cor:vermelho}) passando
// "codigos" em ler()/montar() — com { REGEX, paraTexto(g, t, params, fecha), interpretar(texto) }.
// Opcionais do plugin: escaparTexto(texto puro) -> texto (ex.: "{" vira "{{"); interpretar(...) pode devolver
// { literal: 'texto' } (vai para o arquivo como texto); chavesSoltas: true aceita a "}" sozinha no texto.
// Vindo do Estúdio ACNLWA, com os códigos genéricos.
'use strict';

const GENERICO = {
  REGEX: /\{\/?\d+\.\d+(?::[0-9A-Fa-f]*)?\}/g,
  paraTexto(g, t, params, fecha) {
    if (fecha) return `{/${g}.${t}}`;
    return params && params.length ? `{${g}.${t}:${Buffer.from(params).toString('hex').toUpperCase()}}` : `{${g}.${t}}`;
  },
  interpretar(s) {
    const m = /^\{(\/)?(\d+)\.(\d+)(?::([0-9A-Fa-f]*))?\}$/.exec(s);
    if (!m) throw new Error('código inválido');
    const g = +m[2], t = +m[3];
    if (g > 0xFFFF || t > 0xFFFF) throw new Error('número grande demais');
    const hex = m[4] || '';
    if (hex.length % 2) throw new Error('parâmetros em hexadecimal precisam de um número par de dígitos');
    if (m[1] && hex) throw new Error('fechamento não tem parâmetros');
    return { fecha: !!m[1], g, t, params: [...Buffer.from(hex, 'hex')] };
  },
};

function secoes(buf) {
  if (buf.length < 0x20 || buf.toString('latin1', 0, 8) !== 'MsgStdBn') throw new Error('Assinatura MsgStdBn não encontrada.');
  if (buf.readUInt16LE(8) !== 0xFEFF) throw new Error('MSBT em big-endian não é suportado.');
  if (buf[0x0C] !== 1 && buf[0x0C] !== 0) throw new Error('Codificação de texto não suportada (só UTF-16 e UTF-8): ' + buf[0x0C]);
  const nsec = buf.readUInt16LE(0x0E), r = [];
  let p = 0x20;
  for (let s = 0; s < nsec && p + 16 <= buf.length; s++) {
    const nome = buf.toString('latin1', p, p + 4), tam = buf.readUInt32LE(p + 4);
    r.push({ nome, inicio: p + 16, tamanho: tam, extra: buf.subarray(p + 8, p + 16) });
    p = (p + 16 + tam + 15) & ~15;
  }
  return r;
}

function lerMsbt(buf) {
  const secs = secoes(buf);
  const t = secs.find(s => s.nome === 'TXT2');
  if (!t) throw new Error('Seção TXT2 não encontrada.');
  const n = buf.readUInt32LE(t.inicio);
  const textos = [];
  for (let i = 0; i < n; i++) {
    const a = buf.readUInt32LE(t.inicio + 4 + i * 4);
    const b = i + 1 < n ? buf.readUInt32LE(t.inicio + 8 + i * 4) : t.tamanho;
    textos.push(buf.subarray(t.inicio + a, t.inicio + b));
  }
  const rotulos = new Array(n).fill(null);
  const l = secs.find(s => s.nome === 'LBL1');
  if (l) {
    const grupos = buf.readUInt32LE(l.inicio);
    for (let g = 0; g < grupos; g++) {
      const qtd = buf.readUInt32LE(l.inicio + 4 + g * 8);
      let q = l.inicio + buf.readUInt32LE(l.inicio + 8 + g * 8);
      for (let k = 0; k < qtd; k++) {
        const len = buf[q], nome = buf.toString('latin1', q + 1, q + 1 + len), idx = buf.readUInt32LE(q + 1 + len);
        if (idx < n) rotulos[idx] = nome;
        q += 1 + len + 4;
      }
    }
  }
  return { secs, textos, rotulos, enc: codificacao(buf, t ? buf.subarray(t.inicio, t.inicio + t.tamanho) : null) };
}

// codificação do texto: 'utf16' (byte 0x0C = 1) ou, com 0x0C = 0, 'utf8' — ou 'latin1' quando os bytes não são
// UTF-8 válido (no Animal Crossing, as partes em espanhol e francês dos arquivos _ASR usam um byte por letra: "alacr\xE1n")
function codificacao(buf, txt2 = null) {
  if (buf[0x0C] !== 0) return 'utf16';
  if (!txt2) return 'utf8';
  try { new TextDecoder('utf-8', { fatal: true }).decode(txt2); return 'utf8'; } catch { return 'latin1'; }
}

// enc: 'utf16' (padrão), 'utf8' ou 'latin1'. Em todos, um código é 0x0E + u16 grupo, tipo e tamanho + parâmetros
// (no UTF-8, o 0x0E e o 0x0F são um byte só).
function decodificar(raw, C = GENERICO, enc = 'utf16') {
  let s = '', puro = [];
  const u8 = enc === 'utf8' || enc === 'latin1', passo = u8 ? 1 : 2;
  const juntar = () => {
    if (!puro.length) return;
    const t = u8 ? Buffer.from(puro).toString(enc) : String.fromCharCode(...puro);
    s += C.escaparTexto ? C.escaparTexto(t) : t; puro = [];
  };
  for (let j = 0; j + passo - 1 < raw.length;) {
    const c = u8 ? raw[j] : raw.readUInt16LE(j); j += passo;
    if (c === 0x0E) {
      juntar();
      const g = raw.readUInt16LE(j), t = raw.readUInt16LE(j + 2), ps = raw.readUInt16LE(j + 4); j += 6;
      s += C.paraTexto(g, t, new Uint8Array(raw.subarray(j, j + ps)), false); j += ps;
    } else if (c === 0x0F) {
      juntar();
      const g = raw.readUInt16LE(j), t = raw.readUInt16LE(j + 2); j += 4;
      s += C.paraTexto(g, t, null, true);
    } else if (c === 0) break;
    else { puro.push(c); if (puro.length > 4096 && !u8) juntar(); }
  }
  juntar();
  return s;
}

// Texto com {códigos} -> UTF-16 do MSBT terminado em 0x0000. Lança erro com a posição do problema.
function codificar(texto, C = GENERICO, enc = 'utf16') {
  const partes = [];
  const u8 = enc === 'utf8' || enc === 'latin1';
  const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); partes.push(b); };
  const marca = (n) => (u8 ? partes.push(Buffer.from([n])) : u16(n));
  const s = String(texto);
  let p = 0;
  const soltas = C.chavesSoltas ? /\{/ : /[{}]/;
  const puro = (x) => {
    if (enc === 'latin1') { const k = [...x].findIndex(ch => ch.codePointAt(0) > 0xFF); if (k >= 0) throw new Error(`este arquivo usa um byte por letra e não aceita "${[...x][k]}"`); }
    partes.push(Buffer.from(x, u8 ? enc : 'utf16le'));
  };
  const literal = (x, ini) => {
    const k = x.search(soltas);
    if (k >= 0) throw new Error(`"${x[k]}" solto na posição ${ini + k + 1}`);
    puro(x);
  };
  const re = new RegExp(C.REGEX.source, 'g');
  for (const m of s.matchAll(re)) {
    literal(s.slice(p, m.index), p);
    let c;
    try { c = C.interpretar(m[0]); } catch (e) { throw new Error(`${m[0]}: ${e.message}`); }
    if (c.literal != null) puro(c.literal);
    else if (c.fecha) { marca(0x0F); u16(c.g); u16(c.t); }
    else { marca(0x0E); u16(c.g); u16(c.t); u16(c.params.length); partes.push(Buffer.from(c.params)); }
    p = m.index + m[0].length;
  }
  literal(s.slice(p), p);
  marca(0);
  return Buffer.concat(partes);
}

// Monta o MSBT trocando só o TXT2 (os textos crus de cada mensagem).
function montarMsbt(buf, textos, secs) {
  const partes = [buf.subarray(0, 0x20)];
  let total = 0x20;
  for (const sec of secs) {
    let dados = buf.subarray(sec.inicio, sec.inicio + sec.tamanho);
    if (sec.nome === 'TXT2') {
      const n = textos.length, cab = Buffer.alloc(4 + n * 4);
      cab.writeUInt32LE(n, 0);
      let off = cab.length;
      textos.forEach((t, i) => { cab.writeUInt32LE(off, 4 + i * 4); off += t.length; });
      dados = Buffer.concat([cab, ...textos]);
    }
    const h = Buffer.alloc(16); h.write(sec.nome, 0, 'latin1'); h.writeUInt32LE(dados.length, 4); sec.extra.copy(h, 8);
    partes.push(h, dados); total += 16 + dados.length;
    const f = (16 - (total % 16)) % 16;
    if (f) { partes.push(Buffer.alloc(f, 0xAB)); total += f; }
  }
  const out = Buffer.concat(partes);
  out.writeUInt32LE(out.length, 0x12);
  return out;
}

const idDe = (rotulos, i) => rotulos[i] != null ? rotulos[i] : '#' + i;

module.exports = {
  id: 'msbt', nome: 'Textos MSBT', tipo: 'texto', extensoes: ['.msbt'],
  GENERICO, decodificar, codificar, codificacao,
  detectar: (nome, b) => b.length >= 0x20 && b.toString('latin1', 0, 8) === 'MsgStdBn',
  // -> { entradas: [{ id, rotulo, indice, texto }] }   id = rótulo ou "#índice"
  ler(b, { codigos } = {}) {
    const { textos, rotulos, enc } = lerMsbt(b);
    return { entradas: textos.map((raw, i) => ({ id: idDe(rotulos, i), rotulo: rotulos[i], indice: i, texto: decodificar(raw, codigos, enc) })), enc };
  },
  // traducoes: Map(id -> texto). Mensagem com erro fica como no original. -> { buf, erros: [{ id, erro }] }
  montar(b, traducoes, { codigos } = {}) {
    const { secs, textos, rotulos, enc } = lerMsbt(b);
    const erros = [];
    const ids = new Set(textos.map((_, i) => idDe(rotulos, i)));
    for (const id of traducoes.keys()) if (!ids.has(id)) erros.push({ id, erro: 'a mensagem não existe neste arquivo' });
    if (![...traducoes.keys()].some(id => ids.has(id))) return { buf: Buffer.from(b), erros };
    const novos = textos.map((raw, i) => {
      const id = idDe(rotulos, i);
      if (!traducoes.has(id)) return raw;
      try { return codificar(traducoes.get(id), codigos, enc); } catch (e) { erros.push({ id, erro: e.message }); return raw; }
    });
    return { buf: montarMsbt(b, novos, secs), erros };
  },
  // problema do texto (código inválido, chave solta) ou null
  validar(texto, { codigos, enc } = {}) { try { codificar(texto, codigos, enc); return null; } catch (e) { return e.message; } },
};
