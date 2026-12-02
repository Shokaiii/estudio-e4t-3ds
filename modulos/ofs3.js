// Módulo OFS3 (pacote): formato de pacote da Level-5 (Attack of the Friday Monsters!, Fantasy Life...).
//   0x00 "OFS3" · u32 tamanho do cabeçalho (0x10) · u16 tipo · u8 alinhamento · u8 subtipo · u32 "fim dos dados"
//   0x10 u32 quantidade de arquivos e a tabela (posições contadas a partir de 0x10):
//     tipo 0: (posição, tamanho)                 sem nomes
//     tipo 1: (posição, tamanho)                 nomes em sequência, guardados depois dos dados
//     tipo 2: (posição, tamanho, posição do nome) nomes depois dos dados
//   Subtipo 1: o segundo número não é o tamanho, e sim um número de identificação; o tamanho vai até
//   o próximo arquivo (ou até o "fim dos dados").
//   O "fim dos dados" aponta para os nomes (tipos 1 e 2) ou para o fim do arquivo (tipo 0).
// A remontagem recoloca os dados na ordem original, cada um no alinhamento do pacote, e copia os nomes
// como estão. Sem alterações, o resultado é idêntico ao original (conferido nas 605 ocorrências do AotFM).
'use strict';

function abrir(b) {
  if (b.length < 0x14 || b.toString('latin1', 0, 4) !== 'OFS3' || b.readUInt32LE(4) !== 0x10) throw new Error('Assinatura "OFS3" não encontrada.');
  const tipo = b.readUInt16LE(8), alin = b[10] || 1, sub = b[11], fim = b.readUInt32LE(12);
  if (tipo > 2) throw new Error('Tipo de OFS3 desconhecido: ' + tipo);
  const n = b.readUInt32LE(16), passo = tipo === 2 ? 12 : 8, fimTabela = 20 + n * passo;
  if (fimTabela > b.length || fim + 16 > b.length) throw new Error('Tabela do OFS3 fora do arquivo.');
  const ents = [];
  for (let i = 0; i < n; i++) {
    const q = 20 + i * passo;
    ents.push({ i, q, pos: b.readUInt32LE(q), num: b.readUInt32LE(q + 4), nomePos: tipo === 2 ? b.readUInt32LE(q + 8) : null });
  }
  if (sub === 1) {
    const poss = [...new Set(ents.map(e => e.pos))].sort((x, y) => x - y);
    for (const e of ents) { const k = poss.indexOf(e.pos); e.tamanho = (k + 1 < poss.length ? poss[k + 1] : fim) - e.pos; }
  } else for (const e of ents) e.tamanho = e.num;
  for (const e of ents) if (e.tamanho && 16 + e.pos + e.tamanho > b.length) throw new Error(`Arquivo ${e.i} do OFS3 fora do pacote.`);
  // nomes
  const cstr = (o) => { let z = o; while (z < b.length && b[z]) z++; return b.toString('utf8', o, z); };
  if (tipo === 2) for (const e of ents) e.nome = cstr(16 + e.nomePos);
  else if (tipo === 1) { let o = 16 + fim; for (const e of ents) { e.nome = cstr(o); o += Buffer.byteLength(e.nome) + 1; } }
  // sem nome: número + extensão pelo conteúdo
  const larg = Math.max(2, String(n - 1).length);
  const usados = new Set();
  for (const e of ents) {
    let nome = e.nome && !/[\\/:*?"<>|\x00-\x1f]/.test(e.nome) ? e.nome : String(e.i).padStart(larg, '0') + extensao(b, e);
    if (usados.has(nome)) nome = String(e.i).padStart(larg, '0') + '_' + nome;
    usados.add(nome); e.caminho = nome;
  }
  return { tipo, alin, sub, fim, fimTabela, ents };
}

function extensao(b, e) {
  if (!e.tamanho) return '.bin';
  const d = b.subarray(16 + e.pos, 16 + e.pos + e.tamanho), m = d.toString('latin1', 0, 4);
  if (m === 'OFS3') return '.ofs3';
  if (m === 'darc') return '.arc';
  if (m === 'CGFX') return '.bcres';
  if (m === 'CFNT') return '.bcfnt';
  if (m === 'CLIM' || d.toString('latin1', d.length - 0x28, d.length - 0x24) === 'CLIM') return '.bclim';
  if (m === 'CLYT') return '.bclyt';
  if (m === 'XPCK') return '.xpck';
  if (d[0] === 0x11 && d.length >= 8) return '.lz';
  return '.bin';
}

// só os arquivos com conteúdo aparecem na lista (os vazios ficam como estão)
const visiveis = (p) => p.ents.filter(e => e.tamanho > 0);

function montar(b, trocas) {
  const p = abrir(b);
  const porPos = new Map();
  for (const e of p.ents) if (e.tamanho > 0 && !porPos.has(e.pos)) porPos.set(e.pos, e);
  const partes = [b.subarray(0, p.fimTabela)];
  let tam = p.fimTabela;
  const alinhar = () => { const r = (p.alin - (tam % p.alin)) % p.alin; if (r) { partes.push(Buffer.alloc(r)); tam += r; } };
  const novas = new Map();
  for (const pos of [...porPos.keys()].sort((x, y) => x - y)) {
    const e = porPos.get(pos);
    const d = trocas.has(e.caminho) ? trocas.get(e.caminho) : b.subarray(16 + pos, 16 + pos + e.tamanho);
    alinhar();
    novas.set(pos, { pos: tam - 16, tamanho: d.length });
    partes.push(d); tam += d.length;
  }
  alinhar();
  const fim = tam - 16;
  if (p.tipo !== 0) { const resto = b.subarray(16 + p.fim); partes.push(resto); tam += resto.length; }
  const out = Buffer.concat(partes, tam);
  out.writeUInt32LE(fim, 12);
  const delta = fim - p.fim;
  for (const e of p.ents) {
    const nv = e.tamanho > 0 ? novas.get(e.pos) : null;
    if (nv) { out.writeUInt32LE(nv.pos, e.q); if (p.sub !== 1) out.writeUInt32LE(nv.tamanho, e.q + 4); }
    if (p.tipo === 2) out.writeUInt32LE(e.nomePos + delta, e.q + 8);
  }
  return out;
}

module.exports = {
  id: 'ofs3', nome: 'Pacote OFS3 (Level-5)', tipo: 'conteiner', extensoes: ['.ofs3', '.pak'],
  abrir, montar,
  detectar: (nome, b) => b.length >= 0x14 && b.toString('latin1', 0, 4) === 'OFS3' && b.readUInt32LE(4) === 0x10 && b.readUInt16LE(8) <= 2,
  listar: (b) => visiveis(abrir(b)).map(e => ({ nome: e.caminho, tamanho: e.tamanho })),
  extrair(b, nome) {
    const e = visiveis(abrir(b)).find(x => x.caminho === nome);
    if (!e) throw new Error('Não existe no pacote: ' + nome);
    return b.subarray(16 + e.pos, 16 + e.pos + e.tamanho);
  },
  // trocas: Map(nome -> Buffer)
  substituir(b, trocas) {
    const nomes = new Set(visiveis(abrir(b)).map(e => e.caminho));
    for (const k of trocas.keys()) if (!nomes.has(k)) throw new Error('Não existe no pacote: ' + k);
    if (!trocas.size) return Buffer.from(b);
    return montar(b, trocas);
  },
};
