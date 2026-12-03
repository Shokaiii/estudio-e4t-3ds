// romfs\img.bin do New Love Plus+ (680 MB): quase todas as imagens, modelos e fontes do jogo.
//   0x00 cabeçalho (10 u32): 0x04 bloco onde começam os dados, 0x10 quantidade de entradas,
//        0x14 distância do índice (0x800) até a tabela de posições
//   0x800 índice: 20 bytes por entrada — tipo (4 letras), 0, a, b, c. Nos pacotes ("PAK "), a = tamanho da área
//        descomprimida (o jogo reserva essa memória; tem de bater com o cabeçalho do pacote), b = início dela.
//   tabela de posições: 12 bytes (0, quantidade, ?) + pares (entrada, bloco). O bloco N começa em (N + 1) × 0x800.
// Cada entrada aparece na árvore como "NNNN" (pacotes PACK, lib\pak.js) ou "NNNN.tipo" (FNTB = fonte, TRB...).
// O arquivo é lido aos pedaços (leitura parcial). No SALVAR, cada entrada trocada volta para o mesmo lugar, com o
// mesmo tamanho (o pacote não pode crescer: o patch em inglês registrou travamentos quando isso acontece).
'use strict';

const REL = 'romfs/img.bin';
const BLOCO = 0x800;

// índice a partir de uma função de leitura ler(pos, n)
function lerIndice(lerTrecho) {
  const h = lerTrecho(0, 0x28);
  const n = h.readUInt32LE(0x10), posTab = BLOCO + h.readUInt32LE(0x14);
  const idx = lerTrecho(BLOCO, n * 20);
  const nTab = lerTrecho(posTab, 12).readUInt32LE(4);
  const tab = lerTrecho(posTab + 12, nTab * 8);
  const ents = [];
  for (let i = 0; i < n; i++) {
    const o = i * 20;
    ents.push({ i, tipo: idx.toString('latin1', o, o + 4), a: idx.readUInt32LE(o + 8), b: idx.readUInt32LE(o + 12), c: idx.readUInt32LE(o + 16), inicio: null, espaco: 0 });
  }
  const pos = [];
  for (let k = 0; k < nTab; k++) pos.push({ i: tab.readUInt32LE(k * 8), bloco: tab.readUInt32LE(k * 8 + 4) });
  pos.sort((x, y) => x.bloco - y.bloco);
  pos.forEach((p, k) => {
    const e = ents[p.i]; if (!e) return;
    e.inicio = (p.bloco + 1) * BLOCO;
    e.espaco = k + 1 < pos.length ? (pos[k + 1].bloco - p.bloco) * BLOCO : null;     // até a próxima entrada
  });
  return ents;
}

const nomeDe = (e) => String(e.i).padStart(4, '0') + (e.tipo === 'PAK ' ? '' : '.' + e.tipo.trim().toLowerCase());
const idDe = (nome) => { const m = /^(\d{4})(?:\.[a-z0-9]+)?$/.exec(nome); return m ? +m[1] : -1; };

// tamanho de cada entrada (pacote: o campo 0x18 do cabeçalho PACK; outros: o "a" do índice)
function tamanhoDe(e, lerTrecho) {
  if (e.tipo === 'PAK ') {
    const c = lerTrecho(e.inicio, 0x20);
    if (c.toString('latin1', 0, 4) !== 'PACK') throw new Error(`Entrada ${nomeDe(e)}: cabeçalho PACK não encontrado.`);
    return c.readUInt32LE(0x18);
  }
  return e.a;
}

// cache do índice por arquivo (o img.bin não muda enquanto o programa está aberto)
const cache = new Map();
function indice(chave, lerTrecho) {
  if (!cache.has(chave)) cache.set(chave, lerIndice(lerTrecho));
  return cache.get(chave);
}
const comDados = (ents) => ents.filter(e => e.inicio != null && e.tipo !== '\0\0\0\0');

function entrada(ents, nome) {
  const id = idDe(nome), e = ents[id];
  if (!e || e.inicio == null || nomeDe(e) !== nome) throw new Error('Entrada inexistente no img.bin: ' + nome);
  return e;
}

// ---------------- contêiner (leitura parcial) ----------------
const conteiner = {
  id: 'imgbin-nlp', nome: 'img.bin (New Love Plus)', tipo: 'conteiner', extensoes: [],
  detectar: (nome, b) => nome === 'img.bin' && b.length >= 0x28 && b.readUInt32LE(0) === 0x0A,
  parcial: {
    detectar: (nome) => nome === 'img.bin',
    listar(io) {
      const ents = indice(io.rel + '|' + io.tamanho, io.ler);
      return comDados(ents).map(e => ({ nome: nomeDe(e), tamanho: e.tipo === 'PAK ' ? e.espaco || 0 : e.a }));
    },
    extrair(io, nome) {
      const e = entrada(indice(io.rel + '|' + io.tamanho, io.ler), nome);
      return io.ler(e.inicio, tamanhoDe(e, io.ler));
    },
  },
  // versões com o arquivo inteiro na memória (SALVAR)
  listar(b) {
    const ents = indice('buf|' + b.length, (p, n) => b.subarray(p, p + n));
    return comDados(ents).map(e => ({ nome: nomeDe(e), tamanho: e.tipo === 'PAK ' ? e.espaco || 0 : e.a }));
  },
  extrair(b, nome) {
    const ler = (p, n) => b.subarray(p, p + n);
    const e = entrada(indice('buf|' + b.length, ler), nome);
    return ler(e.inicio, tamanhoDe(e, ler));
  },
  substituir(b, trocas) {
    const ler = (p, n) => b.subarray(p, p + n);
    const ents = indice('buf|' + b.length, ler);
    const out = Buffer.from(b);
    for (const [nome, novo] of trocas) {
      const e = entrada(ents, nome), tam = tamanhoDe(e, ler);
      if (novo.length !== tam) throw new Error(`img.bin ${nome}: o tamanho mudou (${tam} → ${novo.length} bytes); o jogo não aceita.`);
      if (e.tipo === 'PAK ' && novo.readUInt32LE(0x14) !== e.a) throw new Error(`img.bin ${nome}: a área descomprimida do pacote mudou; o jogo não aceita.`);
      novo.copy(out, e.inicio);
    }
    return out;
  },
};

module.exports = { REL, BLOCO, lerIndice, indice, nomeDe, idDe, tamanhoDe, conteiner, comDados };
