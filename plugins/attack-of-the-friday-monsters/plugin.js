// Plugin: Attack of the Friday Monsters! A Tokyo Tale (EUA) — Title ID 00040000000E7600. Jogo da Level-5.
//
// Textos
//   Falas — os roteiros dos mapas: romfs\gkk\map_gz\<mapa>.lz (LZ11 › OFS3) › 01.bin (ou 01.lz, comprimido
//   de novo, nos mapas A211xx). São 7.103 falas em 81 mapas, mas só 2.014 diferentes: cada rótulo
//   (ex.: 0M1000_00) tem sempre o mesmo texto onde aparecer. A aba Textos mostra cada fala uma vez e a
//   tradução vale para todos os mapas (textos.chaveDe = o rótulo).
//   Grupos pelo começo do rótulo: 0M/0E Episódios · 1E Conversas extras · 3E/3S Batalha de cartas.
//   Os 2S (só espaços) ficam escondidos. Quem fala: número da placa com o nome (lib\personagens.js).
//   Dicas e tutorial — roteiros avulsos em sys_data\sys_data.lz › system_event.bin › EV_1s0000/EV_3s0000;
//   as 13 falas também estão nos mapas, com o mesmo texto (a tradução vale para todos).
//   Títulos dos episódios (episode.bin › epsetting.dat), fichas das cartas e comentários dos adversários
//   (carddata.bin › 00.bin e 25.bin): campos de tamanho fixo (lib\tabelas.js).
//   Interface — painéis de texto dos layouts BCLYT (módulo geral); texto e sombra iguais no mesmo layout
//   são traduzidos uma vez. Moldes preenchidos pelo jogo ("aaaa", "zzz", "EpisodeXX", números) ficam de fora.
//   Sistema — textos do exefs\code.bin (lib\codebin.js); o que não cabe vai para uma área nova e o
//   exheader.bin é ajustado.
//   Códigos das falas: {balao} / {balao:N} (próximo balão), {2001} / {2003} (marcas do jogo); Enter = quebra.
//
// Fonte e prévia
//   kk_KN_Font.bcfnt (duas cópias) ganha as letras do português nas células do cirílico (lib\fonte.js);
//   na primeira abertura as folhas viram imagens editadas e o SALVAR aponta os códigos novos.
//   Prévia (previa.js + lib\balao.js): o balão montado como o jogo (peças do layout msgWin_and_cardBattle,
//   placa e rosto de quem fala, texto com a fonte, tamanho e sombra do jogo); na Interface, o texto no tamanho
//   do painel do layout, com a quebra automática do jogo.
//
// Imagens (lib\imagens.js): BCLIM dos layouts, placas de nomes, batalha de cartas, modelos CGFX dos mapas e
//   dos personagens e a fonte. Arquivos idênticos em vários lugares aparecem uma vez (imagens repetidas).
// Áudios (lib\audios.js): BCSTM de sound\stream — narrações (ligadas às falas _N), vozes, músicas e efeitos —
//   e os efeitos curtos do kk.bcsar (módulo geral BCSAR).
'use strict';
const R = require('./lib/roteiro');
const P = require('./lib/personagens');
const CB = require('./lib/codebin');
const T = require('./lib/tabelas');
const FONTE = require('./lib/fonte');
const BALAO = require('./lib/balao');
const IMG = require('./lib/imagens');
const AUD = require('./lib/audios');
const png = require('../../modulos/lib/png');
const { gravarXlsx, lerXlsx } = require('../../modulos/lib/xlsx');

// mapas com falas; "*" = o roteiro está comprimido de novo dentro do mapa (01.lz)
const MAPAS = ('A01000 A01100 A03000 A03001 A03100 A03101 A04000 A04100 A05000 A05100 A06000 A07000 A08000 A08001 ' +
  'A09000 A09100 A11000 A11001 A12000 A13000 A13100 A14000 A14100 A15000 A16000 A18000 A19000 A19100 A20000 A21000 ' +
  'A21100* A21101* A21102* A21103* A21104* A21105* A21106* A21107* A21108* A22000 A22100 A22101 A22102 A22103 A22104 ' +
  'A22105 A22106 A23000 A25000 A25001 A27000 A27001 A27100 A27101 A28000 A29000 A31000 A32000 A33000 A33100 A34000 ' +
  'A34100 A35000 A35100 A36100 A37000 A99000 B02000 B02001 B02100 B03001 B03002 B04000 B05000 B06000 B06100 B07001 ' +
  'B07100 B07101 B08000 B08100').split(' ');
const DIR_MAPAS = 'romfs/gkk/map_gz';
const vpathRoteiro = (m) => `${DIR_MAPAS}/${m.replace('*', '')}.lz::01.${m.endsWith('*') ? 'lz' : 'bin'}`;
const mapaDe = (vpath) => (/map_gz\/([^/.]+)\.lz::/.exec(vpath) || [])[1] || '';

const REL_CODE = 'exefs/code.bin';
const REL_EXH = 'exheader.bin';
const EV = 'romfs/gkk/sys_data/sys_data.lz::system_event.bin::';
const OUTRAS = {
  [EV + 'EV_1s0000.bin']: 'dicas', [EV + 'EV_3s0000.bin']: 'dicas',
  'romfs/gkk/episode/episode.bin::epsetting.dat': 'titulos',
  'romfs/gkk/cardgame/carddata.bin::00.bin': 'fichas',
  'romfs/gkk/cardgame/carddata.bin::25.bin': 'comentarios',
};
// layouts com textos (o quest_Win, em japonês, e os de teste ficam de fora)
const SUB = 'romfs/gkk/lyt/sub_screen.bin::00.arc::blyt/';
const LAYOUTS = [
  'romfs/gkk/lyt/title.arc::blyt/sta_menu.bclyt', 'romfs/gkk/lyt/title.arc::blyt/save_load.bclyt',
  ...['sub_tool', 'tool_save', 'auto_save', 'sub_epi', 'epi_titile', 'piece_get', 'sub_piece', 'sub_card_ue', 'sub_card_sita',
    'msgWin_and_cardBattle'].map(n => SUB + n + '.bclyt'),
  'romfs/gkk/lyt/notebook.arc::blyt/techo_ue.bclyt', 'romfs/gkk/lyt/notebook.arc::blyt/techo_sita.bclyt',
  'romfs/gkk/lyt/selwin.arc::blyt/quest_ue.bclyt', 'romfs/gkk/cardgame/cardlyt_d.arc::blyt/kbattle_sita.bclyt',
];
// falas que também estão no sys_data.lz (dicas "A word to the wise!" e tutorial das cartas): mesmo texto
// dos mapas; aparecem no grupo Dicas e tutorial
const DICAS = new Set(['0M0100_N3', '0M0200_N0', '0M0300_N0', '0M0400_N0', '0M0500_N0', '0M0600_N0', '0M0700_N0',
  '1E1500_00', '1E1500_01', '1E1500_02', '3S0000_00', '3S0000_01', '3S0000_02']);
const ehLayout = (vpath) => vpath.endsWith('.bclyt');
const nomeLayout = (vpath) => vpath.split('/').pop().replace('.bclyt', '');

// ---------------- formatos ----------------
const roteiro = {
  id: 'roteiro-aotfm', nome: 'Roteiro do mapa (AotFM)', tipo: 'texto',
  detectar: (nome, b) => /^01\.(bin|lz)$/.test(nome) && R.ehRoteiro(b),
  // uma entrada por rótulo (roteiros repetidos no mesmo mapa têm as mesmas falas)
  ler: (b) => ({ entradas: entradasDe(R.ler(b)) }),
  montar: (b, traducoes) => R.montar(b, traducoes),
  validar: (texto) => R.validar(texto),
};
const roteiroAvulso = {
  id: 'roteiro-avulso-aotfm', nome: 'Roteiro avulso (AotFM)', tipo: 'texto',
  detectar: (nome, b) => /^EV_\w+\.bin$/.test(nome) && R.ehAvulso(b),
  ler: (b) => ({ entradas: entradasDe(R.lerAvulso(b)) }),
  montar: (b, traducoes) => R.montar(b, traducoes, { avulso: true }),
  validar: (texto) => R.validar(texto),
};
function entradasDe(secs) {
  const vistos = new Set(), entradas = [];
  for (const s of secs) for (const f of s.falas) {
    if (vistos.has(f.rotulo)) continue;
    vistos.add(f.rotulo);
    entradas.push({ id: f.rotulo, rotulo: f.rotulo, texto: R.decodificar(f.raw),
      info: { falante: f.falante, placa: P.placa(f.falante), personagem: P.personagem(f.falante), roteiro: s.id, narracao: f.ext } });
  }
  return entradas;
}

// code.bin: a inserção é feita duas vezes por SALVAR (code.bin e exheader.bin): guarda o último resultado
let ultima = null;
function inserirCode(code, trad, exh) {
  const chave = JSON.stringify(trad) + '|' + (exh ? exh.toString('hex') : '');
  if (ultima && ultima.chave === chave && ultima.code === code) return ultima.r;
  const r = CB.inserir(code, trad, exh);
  ultima = { chave, code, r };
  return r;
}
const NOME_GRUPO_CODE = { sistema: 'Sistema', monstros: 'Monstros e Glims', cartas: 'Batalha de cartas' };
const codebin = {
  id: 'codebin-aotfm', nome: 'Textos do code.bin (AotFM)', tipo: 'texto',
  detectar(nome, b) {
    if (nome !== 'code.bin' || b.length !== CB.TAMANHO) return false;
    try { CB.conferir(b); return true; } catch { return false; }
  },
  ler: (b) => ({ entradas: CB.extrair(b).map(e => ({ id: e.id, rotulo: null, texto: e.texto, info: { parte: NOME_GRUPO_CODE[e.grupo] } })) }),
  montar(b, traducoes, opcoes = {}) {
    const trad = Object.fromEntries(traducoes);
    const exh = opcoes.existeOriginal && opcoes.existeOriginal(REL_EXH) ? opcoes.lerOriginal(REL_EXH) : null;
    const r = inserirCode(b, trad, exh);
    if (!r.ok) throw new Error(r.erro);
    return { buf: r.buf, erros: r.erros };
  },
  validar(texto) {
    try { CB.codificar(texto); return null; } catch (e) { return e.message; }
  },
};
// exheader.bin: acompanha o code.bin quando os textos não cabem no lugar
const exheader = {
  id: 'exheader-aotfm', nome: 'exheader.bin (espaço extra para os textos)', origem: 'plugin',
  rels: [REL_EXH],
  detectar: (rel) => rel === REL_EXH,
  gerar({ original, projeto, lerOriginal }) {
    const b = projeto.ler(`textos/${REL_CODE}.json`);
    if (!b) return null;
    const ent = JSON.parse(b.toString('utf8')).entradas || {};
    const trad = {};
    for (const [id, v] of Object.entries(ent)) if (v && typeof v.texto === 'string') trad[id] = v.texto;
    if (!Object.keys(trad).length) return null;
    const r = inserirCode(lerOriginal(REL_CODE), trad, original);
    if (!r.ok) throw new Error(r.erro);
    return r.exheader || null;
  },
  importarDoPatch: () => true,
  verificar: () => null,
};

// ---------------- grupos, filtro e ordem ----------------
const GRUPOS = [
  { id: 'episodios', nome: 'Episódios' },
  { id: 'extras', nome: 'Conversas extras' },
  { id: 'cartas', nome: 'Batalha de cartas' },
  { id: 'dicas', nome: 'Dicas e tutorial' },
  { id: 'titulos', nome: 'Títulos dos episódios' },
  { id: 'fichas', nome: 'Fichas das cartas' },
  { id: 'comentarios', nome: 'Comentários na batalha' },
  { id: 'interface', nome: 'Interface' },
  { id: 'sistema', nome: 'Sistema (code.bin)' },
];
const ORDEM_GRUPO = new Map(GRUPOS.map((g, i) => [g.id, i]));
// moldes que o jogo troca pelo texto certo (ficam de fora)
const ehMolde = (t) => !/[A-Za-z]{2}/.test(t) || /aaaa|zzz|xxx|EpisodeXX|０|STR：/.test(t);

function grupoDe(e) {
  if (e.vpath === REL_CODE) return 'sistema';
  if (ehLayout(e.vpath)) return ehMolde(e.original) ? null : 'interface';
  if (OUTRAS[e.vpath] && OUTRAS[e.vpath] !== 'dicas') return e.id === 'EP00' ? null : OUTRAS[e.vpath];
  if (!e.info || e.info.falante === undefined) return null;
  if (!String(e.original).replace(/\{[^{}]*\}/g, '').trim()) return null;      // só espaços (2S0000_xx)
  if (OUTRAS[e.vpath] === 'dicas' || DICAS.has(e.id)) return 'dicas';
  const p = e.id.slice(0, 2);
  if (p === '1E') return 'extras';
  if (p[0] === '3') return 'cartas';
  return 'episodios';
}
function filtroDe(e) {
  const i = e.info || {};
  if (e.vpath === REL_CODE) return i.parte || null;
  if (ehLayout(e.vpath)) return 'Layout ' + nomeLayout(e.vpath);
  if (i.tabela === 'cartas') return i.nomeCarta || null;
  if (i.tabela === 'comentarios') return `Comentários ${String(Math.floor((i.grupoComentario - 1) / 10) * 10 + 1).padStart(2, '0')}–${String(Math.min(65, Math.floor((i.grupoComentario - 1) / 10) * 10 + 10)).padStart(2, '0')}`;
  if (i.tabela) return null;
  return i.personagem || P.SEM_NOME;
}
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });

// ---------------- exportar / importar textos ----------------
// As falas são identificadas só pelo rótulo (ex.: 0M1000_00); os outros textos por "onde:id"
// (ex.: code.bin:179450, layout sub_tool:font_1, cartas:C01.nome).
const STATUS = { pendente: 'Pendente', traduzido: 'Traduzido', revisado: 'Revisado' };
const statusDe = (s) => { const v = String(s || '').trim().toLowerCase(); return v.startsWith('revis') ? 'revisado' : v.startsWith('tradu') ? 'traduzido' : v.startsWith('pend') ? 'pendente' : null; };
function chaveExport(e) {
  if (e.info && e.info.falante !== undefined) return e.id;
  if (e.vpath === REL_CODE) return 'code.bin:' + e.id;
  if (ehLayout(e.vpath)) return `layout ${nomeLayout(e.vpath)}:${e.id}`;
  return `${(e.info && e.info.tabela) || 'arquivo'}:${e.id}`;
}
const quem = (e) => (e.info && e.info.falante !== undefined ? (e.info.placa || 'sem nome') : (filtroDe(e) || ''));
function localizador(ctx, entradas) {
  const m = new Map();
  for (const e of (ctx && ctx.todas) || entradas) m.set(chaveExport(e), e.k);
  return (id) => m.get(String(id).trim()) || `?|${String(id).trim()}`;
}
const exportacao = {
  // um bloco por texto: "#### id | quem fala" e, embaixo, o texto
  txt: {
    nome: 'TXT', extensao: 'txt',
    exportar(entradas) {
      const l = ['# Estúdio E4T 3DS — Attack of the Friday Monsters!: textos para tradução.',
        '# Troque o texto de cada bloco pela tradução. Não mexa nas linhas que começam com ####.',
        '# Códigos das falas: {balao} = próximo balão; {balao:N} = próximo balão com número; {2001}/{2003} = marcas do jogo.', ''];
      for (const e of entradas) l.push(`#### ${chaveExport(e)} | ${quem(e)}`, String(e.original).replace(/\r?\n/g, '\r\n'), '');
      return l.join('\r\n') + '\r\n';                 // todo bloco termina com o texto + uma linha em branco
    },
    importar(conteudo, entradas, ctx) {
      const k = localizador(ctx, entradas);
      const blocos = String(conteudo).replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/^#### /m).slice(1);
      if (!blocos.length) throw new Error('Não encontrei nenhum bloco "#### id" no TXT.');
      return blocos.map(b => {
        const q = b.indexOf('\n'), cab = q < 0 ? b : b.slice(0, q), corpo = q < 0 ? '' : b.slice(q + 1);
        // tira só a linha em branco que separa os blocos (o texto pode terminar com quebra de linha)
        return { k: k(cab.split(' | ')[0]), texto: /\n\n$/.test(corpo) ? corpo.slice(0, -2) : corpo.replace(/\n$/, '') };
      });
    },
  },
  json: {
    nome: 'JSON', extensao: 'json',
    exportar(entradas, ctx) {
      return JSON.stringify({ formato: 'E4T3DS-textos-aotfm', versao: 1, jogo: ctx.jogo, grupo: ctx.escopo || 'todos',
        entradas: entradas.map(e => ({ id: chaveExport(e), grupo: e.grupo, quemFala: quem(e), original: e.original, traducao: e.traducao || '', status: e.status })) }, null, 2);
    },
    importar(conteudo, entradas, ctx) {
      const k = localizador(ctx, entradas);
      let j; try { j = JSON.parse(String(conteudo).replace(/^﻿/, '')); } catch (e) { throw new Error('O JSON não pôde ser lido: ' + e.message); }
      const lista = Array.isArray(j) ? j : j && Array.isArray(j.entradas) ? j.entradas : null;
      if (!lista) throw new Error('O JSON não tem a lista "entradas".');
      return lista.map(x => ({ k: k(x.id), texto: x.traducao == null ? '' : String(x.traducao), status: statusDe(x.status) }));
    },
  },
  // uma aba por grupo: ID · Quem fala / onde · Original · Tradução · Status
  planilha: {
    nome: 'Planilha (.xlsx)', extensao: 'xlsx',
    exportar(entradas, ctx) {
      const colunas = [{ titulo: 'ID', largura: 16 }, { titulo: 'Quem fala / onde', largura: 22 }, { titulo: 'Original', largura: 55 }, { titulo: 'Tradução', largura: 55 }, { titulo: 'Status', largura: 12 }];
      const abas = [];
      for (const g of ctx.grupos) {
        const es = entradas.filter(e => e.grupo === g.id); if (!es.length) continue;
        abas.push({ nome: g.nome, colunas, linhas: es.map(e => [chaveExport(e), quem(e), e.original, e.traducao || '', STATUS[e.status] || e.status]) });
      }
      return gravarXlsx(abas, ctx.jogo + ' — textos');
    },
    importar(conteudo, entradas, ctx) {
      const k = localizador(ctx, entradas), r = [];
      for (const a of lerXlsx(conteudo)) {
        const cab = (a.linhas[0] || []).map(x => String(x).trim().toLowerCase());
        const cId = cab.findIndex(x => x === 'id'), cTr = cab.findIndex(x => x.startsWith('tradu')), cSt = cab.findIndex(x => x === 'status');
        if (cId < 0 || cTr < 0) continue;
        for (const l of a.linhas.slice(1)) {
          const id = String(l[cId] || '').trim(); if (!id) continue;
          r.push({ k: k(id), texto: String(l[cTr] || ''), status: cSt >= 0 ? statusDe(l[cSt]) : null });
        }
      }
      if (!r.length) throw new Error('Não encontrei nenhuma aba com as colunas "ID" e "Tradução".');
      return r;
    },
  },
};

module.exports = {
  id: 'attack-of-the-friday-monsters', nome: 'Attack of the Friday Monsters! A Tokyo Tale', versao: '1.0.0', descricao: 'EUA',
  titleIds: ['00040000000E7600'],
  recursos: ['Textos (falas, dicas, episódios, cartas, interface e code.bin)', 'Letras do português na fonte', 'Prévia do balão',
    'Imagens (layouts, placas, cartas, modelos 3D, fonte)', 'Áudios (narrações, vozes, músicas e efeitos)'],

  imagens: { grupos: IMG.GRUPOS, filtro: { nome: 'Onde', todos: 'Todos' }, arquivos: IMG.arquivos },

  audios: {
    grupos: AUD.GRUPOS, filtro: { nome: 'Episódio', todos: 'Todos', grupos: ['narracoes'] },
    catalogo: (ctx) => AUD.catalogo(ctx, MAPAS.map(vpathRoteiro)),
    vozesDoTexto: (e, ctx) => AUD.vozesDoTexto(e, (vp) => !!(ctx && ctx.existeOriginal(vp))),
  },

  // primeira abertura: as letras do português entram na fonte (como imagens editadas das folhas)
  aoAbrir(api) { FONTE.preparar(api, png); },
  // os layouts de notebook.arc e cardlyt_d.arc usam a kk_KN_Font, que fica no title.arc (medidas dos painéis na aba Arquivos)
  fonteLayout: (vpath, nome) => (/^kk_KN_Font\.bcfnt$/i.test(nome) ? FONTE.FONTES[0] : null),

  textos: {
    fontes: (arquivos) => {
      const tem = new Set(arquivos);
      const existe = (vp) => tem.has(vp.split('::')[0]);
      return [...MAPAS.map(vpathRoteiro), ...Object.keys(OUTRAS), ...LAYOUTS, REL_CODE].filter(existe);
    },
    exportacao,
    grupos: GRUPOS,
    grupoDe,
    // falas: o rótulo (a mesma fala em vários mapas); layouts: texto e sombra iguais no mesmo layout
    chaveDe: (e) => (e.info && e.info.falante !== undefined ? e.id : ehLayout(e.vpath) ? `${e.vpath}|${e.original}` : null),
    filtro: { nome: 'Quem fala / onde', todos: 'Todos', valorDe: filtroDe },
    infoDe: (e) => (mapaDe(e.vpath) ? { mapa: mapaDe(e.vpath) } : {}),
    ordem: (a, b) => (ORDEM_GRUPO.get(a.grupo) - ORDEM_GRUPO.get(b.grupo)) || (a.vpath === b.vpath ? 0 : (ehLayout(a.vpath) ? natural(a.vpath, b.vpath) : 0)) || natural(a.id, b.id),
    codigos: [
      { codigo: '{balao}', nome: 'Próximo balão', descricao: 'Fecha o balão atual e continua num balão novo (é o {1E} do jogo, com o valor 120 usado nas conversas).' },
      { codigo: '{balao:120}', nome: 'Próximo balão (com número)', descricao: 'Igual ao {balao}, com o número que vem junto. Nas narrações o número varia (deve ser o tempo do balão): mantenha o do original.' },
      { codigo: '{2001}', nome: 'Marca 2001', descricao: 'Caractere especial que o jogo usa no começo de alguns balões. Mantenha onde estava no original.' },
    ],
    previa: {
      script: 'previa.js',
      recurso(nome, args, ctx) {
        if (nome === 'fonte') return FONTE.carregarParaPrevia(ctx);
        if (nome === 'balao') return BALAO.pecas(ctx);
        if (nome === 'falante') return BALAO.falante(ctx, args[0]);
        if (nome === 'painel') return BALAO.painel(ctx, String(args[0]), String(args[1]));
        throw new Error('Recurso de prévia desconhecido: ' + nome);
      },
    },
  },

  ajuda: [
    { titulo: 'Grupos da aba Textos', texto: 'Limite "livre": a tradução pode ser maior que o original.',
      tabela: { colunas: ['Grupo', 'Quantos', 'De onde vêm', 'Limite'], linhas: [
        ['Episódios', '1.356', 'falas dos mapas', 'livre'],
        ['Conversas extras', '282', 'falas dos mapas', 'livre'],
        ['Batalha de cartas', '333', 'falas dos mapas', 'livre'],
        ['Dicas e tutorial', '13', '"A word to the wise!" e o tutorial das cartas', 'livre'],
        ['Títulos dos episódios', '28', 'episode.bin', '39 caracteres'],
        ['Fichas das cartas', '75', 'carddata.bin: tipo, nome, altura, peso e descrição', '159'],
        ['Comentários na batalha', '390', 'carddata.bin: falas dos adversários', '319'],
        ['Interface', '122', '14 layouts: menus, salvar, caderno do SDD, batalha de cartas', 'livre'],
        ['Sistema (code.bin)', '139', 'mensagens de salvar, nomes dos monstros e Glims, avisos da batalha', 'livre'],
      ] } },
    { titulo: 'Falas dos mapas', texto: 'As falas ficam nos roteiros dos mapas (romfs\\gkk\\map_gz). A mesma fala aparece em vários mapas: aqui ela é mostrada uma vez e a tradução vale para todos.\nGrupos: Episódios (rótulos 0M e 0E), Conversas extras (1E) e Batalha de cartas (3E e 3S).\nO 2º menu mostra quem fala. O nome vem da placa (imagem) que o jogo mostra; as placas A e B são o mesmo personagem antes e depois de dizer o nome.' },
    { titulo: 'Códigos de controle', texto: '\\n (Enter) — quebra de linha.\n{balao} — próximo balão (valor 120).\n{balao:N} — próximo balão com outro número (nas narrações o número muda; mantenha o do original).\n{2001} e {2003} — marcas especiais do jogo no começo de alguns balões; mantenha onde estavam.\nAs falas podem ficar maiores que o original.' },
    { titulo: 'Outros textos', texto: 'Dicas e tutorial: "A word to the wise!" e o tutorial das cartas (sys_data.lz), no mesmo formato das falas.\nTítulos dos episódios (até 39 caracteres), fichas das cartas (até 159) e comentários dos adversários na batalha (até 319; o jogo usa ▼ para quebrar a linha): espaços de tamanho fixo.\nInterface: os textos dos layouts (menus, caderno do SDD, batalha de cartas). Texto e sombra iguais no mesmo layout são traduzidos uma vez. Moldes que o jogo preenche sozinho ("aaaa", "zzz", "EpisodeXX", "STR：00", placares com ０) não aparecem. Alguns painéis (nome da carta, título do episódio) também são trocados pelo jogo durante a partida: o texto que vale é o das Fichas, dos Títulos ou do code.bin.\nSistema (code.bin): mensagens de salvar, nomes dos monstros e Glims, avisos da batalha. Mantenha os %d e %02d na mesma ordem.' },
    { titulo: 'Letras do português na fonte', texto: 'A fonte do jogo (kk_KN_Font) não tinha acentos. Na primeira abertura do projeto, o programa desenha estas letras com o acento da própria fonte sobre a letra base: ' + FONTE.LETRAS.split('').join(' ') + '.\nElas ocupam as células do alfabeto cirílico, que o jogo não usa (a fonte não cresce). As folhas mudadas aparecem como editadas na aba Imagens (Fonte), nas duas cópias da fonte (title.arc e sub_screen.bin) — dá para exportar, redesenhar e importar. Se a edição de uma folha for desfeita, as letras dela saem do patch.\nA prévia da aba Textos usa essa fonte e avisa quando falta algum caractere.' },
    { titulo: 'Prévia do balão', texto: 'Falas (Episódios, Conversas extras, Batalha de cartas, Dicas): o balão é montado como o jogo monta — as peças do layout do balão, a placa e o rosto de quem fala (com as imagens editadas na aba Imagens) e o texto na fonte do jogo, no mesmo tamanho, espaçamento e sombra. Como no jogo, o bloco de linhas fica centralizado pela linha mais longa e as linhas começam todas no mesmo ponto (alinhadas à esquerda).\nO jogo não quebra a linha das falas sozinho: cada Enter é uma linha. Até 4 linhas por balão (com mais de 3, o jogo aperta o espaço entre elas). A maior linha do jogo tem 273 px; passando de uns 300 px o texto encosta na borda. Use {balao} para continuar num balão novo.\n{2001} no começo da fala troca para o balão de grito; {2003} mostra a marca do episódio. A seta aparece quando há outro balão depois. A prévia mostra só o balão (no jogo, ele aparece em cima, no meio ou embaixo da tela, conforme a fala) e cresce quando o texto passa dele.\nInterface: o texto aparece no tamanho do painel do layout. Se passar da largura do painel, o jogo quebra a linha sozinho — a prévia mostra onde (linhas em vermelho).\nNos outros grupos, o limite é a linha mais longa do próprio original.' },
    { titulo: 'Imagens do AotFM', texto: 'Formatos: BCLIM (texturas dos layouts, dentro dos .arc e do sub_screen.bin) e CGFX (modelos 3D dos mapas, dos personagens e das cartas), além da fonte.\nGrupos: Interface, Placas de nomes (o nome de quem fala no balão: A antes de a pessoa se apresentar, B depois), Batalha de cartas, Mapas, Personagens e Fonte.\nO mesmo arquivo aparece em vários lugares (a fonte nas duas cópias, o mesmo modelo em vários mapas): ele é mostrado uma vez e a edição vale para todos.\nAs imagens da pasta lv5 (.xi) não são usadas pela versão americana e ficam de fora.' },
    { titulo: 'Áudios do AotFM', texto: 'Quase todos em romfs\\gkk\\sound\\stream (BCSTM, DSP-ADPCM).\nNarrações: a voz das falas _N (ex.: 0m0100_N3 = 0M0100_N3), ligadas à aba Textos — lá aparecem os botões Original, Dublada e Juntas. O número do {balao:N} dessas falas deve ser o tempo de cada balão junto com a voz: se a dublagem tiver outro ritmo, ajuste esses números.\nVozes (batalha de cartas e eventos), Músicas e Efeitos também podem ser trocados.\nEfeitos curtos: os 62 sons do pacote romfs\\gkk\\sound\\kk.bcsar (menu, passos, ambiente, batalha, jogo de cartas), com o nome do jogo (ex.: SE_SYS_CURSOR). Sons com mais de uma parte aparecem como _1, _2...\nO anúncio do alto-falante da rua de comércio (SE_ENV_SHOUTENGAI_ANNOUNCE) tem fala e fica no grupo Vozes, com a SE_SUBGAME_VOICE14.\nO jogo carrega todos os sons do kk.bcsar juntos na memória: prefira manter a duração do original, principalmente no anúncio (16,7 s). Uma dublagem bem mais longa pode deixar o pacote grande demais para o jogo.\nOs vídeos (.moflex) não são suportados.' },
    { titulo: 'Espaço no code.bin', texto: 'O texto traduzido do code.bin fica no lugar do original quando cabe. O que não cabe vai para uma área nova no fim do code.bin, e o exheader.bin é ajustado — os dois vão juntos para o patch. Copie a pasta do Title ID inteira para o cartão SD.' },
  ],

  modulos: [roteiro, roteiroAvulso, codebin, exheader, FONTE.formato, ...T.formatos],
};
