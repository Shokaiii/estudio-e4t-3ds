// Módulo BCLYT (texto): layouts do 3DS ("CLYT"). Os textos ficam nos painéis de texto (seção txt1).
//   Cabeçalho: "CLYT", BOM, tamanho do cabeçalho, versão, tamanho do arquivo, quantidade de seções.
//   Seções em sequência (assinatura + tamanho). Num txt1, depois dos dados comuns do painel:
//     0x0C nome do painel (24 bytes) · 0x4C u16 tamanho do espaço reservado (bytes) · 0x4E u16 tamanho do
//     texto (bytes, com o 0 final) · 0x58 u32 início do texto dentro da seção · texto UTF-16 + 0
//   A seção termina no texto, arredondada para múltiplo de 4.
// Cada painel de texto vira uma entrada (id = nome do painel). Na remontagem, o espaço reservado
// aumenta quando a tradução é maior (o jogo usa esse espaço quando troca o texto sozinho); o resto do
// arquivo é copiado como está. Quebra de linha = \n.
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

function validar(texto) {
  for (const ch of String(texto)) if (ch.codePointAt(0) > 0xFFFF) return `o jogo não aceita o caractere ${ch}`;
  if (String(texto).includes('\0')) return 'o texto não pode ter o caractere nulo';
  if ((String(texto).length + 1) * 2 > 0xFFFF) return 'texto longo demais';
  return null;
}

module.exports = {
  id: 'bclyt', nome: 'Layout BCLYT (textos)', tipo: 'texto', extensoes: ['.bclyt'],
  paineis,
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
