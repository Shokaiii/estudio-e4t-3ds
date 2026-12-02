// exefs\banner.bnr (CBMD): o banner 3D do menu HOME. É um pacote com um modelo CGFX (comprimido em
// LZ11) por região/idioma e o som do banner (CWAV). Fica no exefs, fora do LayeredFS: só para ver.
// Vindo do Estúdio ACNLWA (ferramentas\formatos.js, BANNER).
'use strict';
const SECOES = ['comum', 'eur-ingles', 'eur-frances', 'eur-alemao', 'eur-italiano', 'eur-espanhol', 'eur-holandes', 'eur-portugues', 'eur-russo', 'jpn-japones', 'eua-ingles', 'eua-frances', 'eua-espanhol', 'eua-portugues'];

function abrir(b) {
  if (b.toString('latin1', 0, 4) !== 'CBMD') throw new Error('Assinatura "CBMD" não encontrada.');
  const offs = SECOES.map((_, k) => b.readUInt32LE(8 + k * 4)), audio = b.readUInt32LE(0x84);
  const ordem = offs.map((o, k) => ({ o, k })).filter(x => x.o).sort((x, y) => x.o - y.o);
  const partes = ordem.map(({ o, k }, j) => ({ nome: SECOES[k] + '.bcres', k, inicio: o, fim: j + 1 < ordem.length ? ordem[j + 1].o : (audio || b.length) }));
  if (audio) partes.push({ nome: 'som.bcwav', k: -1, inicio: audio, fim: b.length });
  return partes;
}

module.exports = {
  id: 'banner-cbmd', nome: 'Banner do menu HOME (CBMD)', tipo: 'conteiner', extensoes: ['.bnr'],
  detectar: (nome, b) => b.length >= 0x88 && b.toString('latin1', 0, 4) === 'CBMD',
  listar: (b) => abrir(b).map(p => ({ nome: p.nome, tamanho: p.fim - p.inicio })),
  extrair(b, nome) { const p = abrir(b).find(x => x.nome === nome); if (!p) throw new Error('Não existe no banner: ' + nome); return b.subarray(p.inicio, p.fim); },
  substituir(b, trocas) {
    const ps = abrir(b), modelos = ps.filter(p => p.k >= 0), som = ps.find(p => p.k < 0);
    const cab = Buffer.from(b.subarray(0, modelos.length ? modelos[0].inicio : 0x88));
    const saida = [cab]; let pos = cab.length;
    for (const p of modelos) { const d = trocas.get(p.nome) || b.subarray(p.inicio, p.fim); cab.writeUInt32LE(pos, 8 + p.k * 4); saida.push(d); pos += d.length; }
    if (som) {
      const pad = (0x20 - (pos % 0x20)) % 0x20; saida.push(Buffer.alloc(pad)); pos += pad;
      cab.writeUInt32LE(pos, 0x84); saida.push(trocas.get(som.nome) || b.subarray(som.inicio, som.fim));
    }
    return Buffer.concat(saida);
  },
};
