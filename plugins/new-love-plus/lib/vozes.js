// Vozes do New Love Plus+.
//   romfs\Plus\Sound\Siren14voice.bin   índice: 92.654 × (u32 posição, u32 tamanho), little-endian, + uma entrada
//                                       final (fim do arquivo, 0)
//   romfs\Plus\Sound\Siren14Voice.spp   as vozes em sequência, sem cabeçalho: Siren14 (32 kHz, mono), quadros de
//                                       20 ms com 46 bytes (palavras de 16 bits little-endian)
//   romfs\SystemData\Lipsync\lipsync_jpn.lip   "LIPSYNC\0", u32 tamanho do arquivo, u32 quantidade (92.654),
//                                       entradas (u32 posição dos dados da boca, u32 valor = tamanho da voz / 3,
//                                       sem casas), dados da boca (formato ainda não decifrado). Tudo big-endian.
// Cada fala dos roteiros diz quais vozes tocam (lib\script.js: comandos e lista de vozes da fala).
//
// Dublagem: as vozes trocadas vão para o fim do .spp, na ordem do número; o índice aponta para elas e o valor
// do lipsync acompanha o tamanho novo. Os dados da boca continuam os do original (opção A combinada).
// O LayeredFS troca o arquivo inteiro: com uma voz dublada, o patch leva o .spp inteiro (~690 MB).
'use strict';
const SIREN = require('../../../modulos/lib/siren14');

const DIR = 'romfs/Plus/Sound/';
const REL_SPP = DIR + 'Siren14Voice.spp';
const REL_IDX = DIR + 'Siren14voice.bin';
const REL_LIP = 'romfs/SystemData/Lipsync/lipsync_jpn.lip';
const BYTES = 46;
const EXT = '.s14';

const nomeDe = (id) => String(id).padStart(5, '0') + EXT;
const idDe = (nome) => { const m = /^(\d+)\.s14$/.exec(nome); return m ? +m[1] : -1; };
const vpathDe = (id) => REL_SPP + '::' + nomeDe(id);

function lerIndice(b) {
  const n = b.length / 8 - 1, r = [];
  for (let i = 0; i < n; i++) r.push({ pos: b.readUInt32LE(i * 8), tam: b.readUInt32LE(i * 8 + 4) });
  return r;
}

// onde cada voz fica no .spp novo: trocadas (Map id -> tamanho) vão para o fim, em ordem
function layout(indice, tamanhoSpp, trocadas) {
  const novo = indice.map(e => ({ ...e }));
  let pos = tamanhoSpp;
  for (const id of [...trocadas.keys()].sort((a, b) => a - b)) { novo[id] = { pos, tam: trocadas.get(id) }; pos += trocadas.get(id); }
  return { indice: novo, tamanho: pos };
}
function gravarIndice(indice, tamanho) {
  const b = Buffer.alloc((indice.length + 1) * 8);
  indice.forEach((e, i) => { b.writeUInt32LE(e.pos, i * 8); b.writeUInt32LE(e.tam, i * 8 + 4); });
  b.writeUInt32LE(tamanho, indice.length * 8);
  return b;
}
// valor de cada voz no lipsync = tamanho / 3 (sem casas)
function ajustarLip(lip, tamanhos) {
  const o = Buffer.from(lip);
  const n = o.readUInt32BE(12);
  for (const [id, tam] of tamanhos) if (id < n) o.writeUInt32BE(Math.floor(tam / 3), 16 + id * 8 + 4);
  return o;
}

// ---------- pacote .spp (lido aos pedaços; o índice vem do Siren14voice.bin ao lado) ----------
let indiceCache = null;
const indiceDe = (lerOriginal) => indiceCache || (indiceCache = lerIndice(lerOriginal(REL_IDX)));
let lerOriginalGlobal = null;          // definido pelo plugin ao abrir o projeto (para o SALVAR com o arquivo inteiro)
function definirLeitor(f) { lerOriginalGlobal = f; indiceCache = null; }

const pacote = {
  id: 'vozes-nlp', nome: 'Vozes (Siren14Voice.spp)', tipo: 'conteiner', extensoes: ['.spp'],
  detectar: (nome) => nome === 'Siren14Voice.spp',
  parcial: {
    detectar: (nome) => nome === 'Siren14Voice.spp',
    listar: (io) => indiceDe(io.lerOriginal).map((e, i) => ({ nome: nomeDe(i), tamanho: e.tam })),
    extrair(io, nome) {
      const id = idDe(nome), e = indiceDe(io.lerOriginal)[id];
      if (!e) throw new Error('Voz inexistente: ' + nome);
      return io.ler(e.pos, e.tam);
    },
  },
  listar: () => indiceDe(lerOriginalGlobal).map((e, i) => ({ nome: nomeDe(i), tamanho: e.tam })),
  extrair(b, nome) {
    const e = indiceDe(lerOriginalGlobal)[idDe(nome)];
    if (!e) throw new Error('Voz inexistente: ' + nome);
    return b.subarray(e.pos, e.pos + e.tam);
  },
  substituir(b, trocas) {
    if (!trocas.size) return Buffer.from(b);
    const porId = new Map();
    for (const [nome, d] of trocas) { const id = idDe(nome); if (id < 0 || !indiceDe(lerOriginalGlobal)[id]) throw new Error('Voz inexistente: ' + nome); porId.set(id, d); }
    const ids = [...porId.keys()].sort((x, y) => x - y);
    return Buffer.concat([b, ...ids.map(id => porId.get(id))]);
  },
};

// ---------- formato de uma voz ----------
const voz = {
  id: 'voz-siren14-nlp', nome: 'Voz Siren14 (New Love Plus)', tipo: 'audio', extensoes: [EXT],
  detectar: (nome) => nome.endsWith(EXT),
  info(b) {
    const q = Math.floor(b.length / BYTES);
    const problema = b.length % BYTES ? 'tamanho fora do padrão (quadros de 46 bytes)' : null;
    return { codec: 'Siren14 (18,4 kbit/s)', taxa: SIREN.TAXA, canais: 1, amostras: q * SIREN.AMOSTRAS, duracao: q * SIREN.AMOSTRAS / SIREN.TAXA, laco: null, ...(problema ? { problema } : {}) };
  },
  decodificar(b) {
    const s = SIREN.decodificar(b, BYTES);
    const f = new Float32Array(s.length);
    for (let i = 0; i < s.length; i++) f[i] = s[i] / 32768;
    return { canais: [f], taxa: SIREN.TAXA };
  },
  codificar(original, canais) {
    const c = canais[0], s = new Int16Array(c.length);
    for (let i = 0; i < c.length; i++) s[i] = Math.max(-32768, Math.min(32767, Math.round(c[i] * 32767)));
    return SIREN.codificar(s, BYTES);
  },
};

// ---------- índice e lipsync no SALVAR (acompanham o .spp) ----------
function dubladas(projeto) {
  const r = new Map();
  for (const [k, e] of Object.entries(projeto.dados.edicoes || {})) {
    if (!k.startsWith(REL_SPP + '::') || !e || e.tipo !== 'audio') continue;
    const b = projeto.ler(`audios/${k}.jogo`);
    if (!b) throw new Error(`A voz ${k.split('::').pop()} ainda não foi convertida: clique em SALVAR de novo.`);
    r.set(idDe(k.split('::').pop()), b.length);
  }
  return r;
}
const acompanhantes = {
  id: 'vozes-indice-nlp', nome: 'Índice das vozes e lipsync (New Love Plus)', origem: 'plugin', rels: [REL_IDX, REL_LIP],
  detectar: (rel) => rel === REL_IDX || rel === REL_LIP,
  gerar({ rel, original, projeto, lerOriginal }) {
    const tams = dubladas(projeto);
    if (!tams.size) return null;
    if (rel === REL_LIP) return ajustarLip(original, tams);
    const indice = lerIndice(original);
    const tamSpp = original.readUInt32LE(indice.length * 8);       // a entrada final = tamanho do .spp original
    const l = layout(indice, tamSpp, tams);
    return gravarIndice(l.indice, l.tamanho);
  },
  importarDoPatch: () => true,
  verificar: () => null,
};

module.exports = { REL_SPP, REL_IDX, REL_LIP, BYTES, EXT, nomeDe, idDe, vpathDe, lerIndice, layout, gravarIndice, ajustarLip, definirLeitor, pacote, voz, acompanhantes };
