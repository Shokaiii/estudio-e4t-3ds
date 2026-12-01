// Módulo DARC (pacote): os .arc de interface, com texturas BCLIM, layouts e animações.
//   0x00 "darc", BOM, tamanho do cabeçalho, versão, tamanho do arquivo, início/tamanho da tabela, início dos dados
//   Tabela: entradas de 12 bytes (nome, início, tamanho) — pastas marcam a última entrada que contêm.
// A remontagem mantém a tabela e os nomes; se algum arquivo mudou de tamanho, os dados são reorganizados
// mantendo o mesmo alinhamento de cada arquivo.
'use strict';

function abrir(buf) {
  if (buf.length < 0x1C || buf.toString('latin1', 0, 4) !== 'darc') throw new Error('Assinatura "darc" não encontrada.');
  if (buf.readUInt16LE(4) !== 0xFEFF) throw new Error('darc em big-endian não é suportado.');
  const inicioTabela = buf.readUInt32LE(0x10);
  const n = buf.readUInt32LE(inicioTabela + 8);           // a raiz guarda o total de entradas
  const nomes = inicioTabela + n * 12;
  const nome = (o) => { let e = nomes + o; while (e + 1 < buf.length && (buf[e] || buf[e + 1])) e += 2; return buf.toString('utf16le', nomes + o, e); };
  const arquivos = [], pilha = [];
  for (let i = 0; i < n; i++) {
    const q = inicioTabela + i * 12;
    const no = buf.readUInt32LE(q), a = buf.readUInt32LE(q + 4), b = buf.readUInt32LE(q + 8);
    while (pilha.length && pilha[pilha.length - 1].fim <= i) pilha.pop();
    const nm = nome(no & 0xFFFFFF);
    if (no >>> 24) { pilha.push({ nome: nm, fim: b }); continue; }
    const pasta = pilha.map(x => x.nome).filter(x => x && x !== '.');
    arquivos.push({ caminho: [...pasta, nm].join('/'), inicio: a, tamanho: b, entrada: q });
  }
  return { arquivos };
}

// maior potência de 2 (até 0x80) que divide o início original
const alinhamento = (o) => { let a = 0x80; while (a > 1 && o % a) a >>= 1; return a; };

module.exports = {
  id: 'darc', nome: 'Pacote DARC', tipo: 'conteiner', extensoes: ['.arc', '.darc'],
  detectar: (nome, b) => b.length >= 0x1C && b.toString('latin1', 0, 4) === 'darc',
  listar: (b) => abrir(b).arquivos.map(a => ({ nome: a.caminho, tamanho: a.tamanho })),
  extrair(b, nome) {
    const a = abrir(b).arquivos.find(x => x.caminho === nome);
    if (!a) throw new Error('Não existe no pacote: ' + nome);
    return b.subarray(a.inicio, a.inicio + a.tamanho);
  },
  // trocas: Map(nome -> Buffer)
  substituir(b, trocas) {
    const { arquivos } = abrir(b);
    for (const k of trocas.keys()) if (!arquivos.some(a => a.caminho === k)) throw new Error('Não existe no pacote: ' + k);
    if (!trocas.size) return Buffer.from(b);
    // mesmos tamanhos: troca no lugar
    if (arquivos.every(a => !trocas.has(a.caminho) || trocas.get(a.caminho).length === a.tamanho)) {
      const out = Buffer.from(b);
      for (const a of arquivos) if (trocas.has(a.caminho)) trocas.get(a.caminho).copy(out, a.inicio);
      return out;
    }
    // tamanhos diferentes: reorganiza os dados na ordem original
    const ordem = arquivos.slice().sort((x, y) => x.inicio - y.inicio);
    const inicioDados = b.readUInt32LE(0x18) || ordem[0]?.inicio || b.length;
    const partes = [Buffer.from(b.subarray(0, inicioDados))];
    let pos = inicioDados;
    const novos = new Map();
    for (const a of ordem) {
      const al = alinhamento(a.inicio);
      const pad = (al - (pos % al)) % al;
      if (pad) { partes.push(Buffer.alloc(pad)); pos += pad; }
      const d = trocas.has(a.caminho) ? trocas.get(a.caminho) : b.subarray(a.inicio, a.inicio + a.tamanho);
      novos.set(a, { inicio: pos, tamanho: d.length });
      partes.push(d); pos += d.length;
    }
    const out = Buffer.concat(partes);
    for (const [a, n] of novos) { out.writeUInt32LE(n.inicio, a.entrada + 4); out.writeUInt32LE(n.tamanho, a.entrada + 8); }
    out.writeUInt32LE(out.length, 0x0C);
    return out;
  },
};
