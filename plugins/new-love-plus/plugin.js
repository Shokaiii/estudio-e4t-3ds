// Plugin: New Love Plus+ (Japão) — Title ID 00040000000F4E00. Jogo da Konami.
//
// Textos (parte 2 do plano)
//   Falas — roteiros romfs\script\bin\<pasta>\<arquivo>.dbin2 (lib\script.js): contêiner cifrado DBN2 com uma
//   parte SDL2 por cena. Arquivos t = Manaka Takane, k = Rinko Kobayakawa, a = Nene Anegasaki, p = cenas comuns.
//   Há três pastas (script, NLP_01, NLP_02) com quase o mesmo texto e muitas cenas repetem falas (variações
//   por estação do ano): a mesma fala no mesmo arquivo aparece uma vez e a tradução vale para todas as cópias
//   (textos.chaveDe = arquivo + original). Os nomes de quem fala (高嶺, 店員...) ficam no grupo "Nomes" e valem
//   para o jogo todo. O texto 0 de cada cena ("○○○○○○○○", o nome do jogador) não aparece.
//   Referência: o patch em inglês de 2026 (zaccken e Cetaceaqua), lido de uma pasta com a ROM já com o patch
//   (Configurações do Plugin); a mesma cena e o mesmo índice do texto.
//
// Interface (parte 3)
//   romfs\SystemData\TextResource\textresource_jpn.trb (lib\textresource.js): 25.346 textos, separados em seções pela
//   posição (2º menu). A lista de caracteres da digitação do nome (15559–18724) e a de palavras bloqueadas
//   (22514–23355) ficam escondidas; as leituras dos nomes que as namoradas falam (18725–22513) têm grupo próprio.
//   Traduções entram como UTF-8 direto no fim do arquivo; o textresource_config.trb acompanha com o tamanho novo.
//   textresource_resident_jpn.trb: textos em espaços fixos (o editor avisa quando não cabe); os códigos ▲...▲
//   ficam escondidos (os roteiros dependem deles).
//   exefs\code.bin (lib\codebin.js): só os 13 textos que aparecem para o jogador, no mesmo lugar.
//
// Vozes (parte 4, lib\vozes.js): as 92.654 vozes do Siren14Voice.spp (Siren14, codec em modulos\lib\siren14.js)
//   aparecem como romfs\Plus\Sound\Siren14Voice.spp::NNNNN.s14, lidas aos pedaços (o arquivo tem 687 MB).
//   Cada fala dos roteiros diz quais vozes tocam: aba Textos com Original/Dublada/Juntas; aba Áudios com as vozes
//   das três namoradas, de outros personagens e as que não aparecem nos roteiros. No SALVAR, as dublagens vão para
//   o fim do .spp; o Siren14voice.bin e o lipsync_jpn.lip acompanham (a boca continua a do original).
//
// Imagens e fonte (parte 5): romfs\img.bin (680 MB, lib\imgbin.js) lido aos pedaços; cada entrada é um pacote PACK
//   (lib\pak.js) com .arc (BCLIM, módulo geral), texturas TEX/TEXI, .l2mgtex dos minijogos e fotos JPG
//   (lib\formatos-img.js), ou uma das duas fontes FNTB (lib\fonte.js). No SALVAR, cada arquivo trocado é comprimido
//   num zlib com o mesmo tamanho do original (modulos\lib\zlib-exato.js, com zopfli quando o zlib não alcança) e
//   o pacote volta para o mesmo lugar: o img.bin inteiro vai para o patch.
//   Fonte: as letras do português entram nas células do cirílico e do grego (primeira abertura do projeto).
//   code.bin: a rotina de quebra de linha passa a contar as letras acentuadas como meia largura (lib\codebin.js).
//   Aba Imagens (lib\imagens.js): grupos por tipo e um grupo com o que o patch em inglês mudou; referência em inglês.
//   Prévia do balão (previa.js): a fonte das falas, 30 colunas por linha (26 nas escolhas).
//
// Sons (parte 6, lib\sons.js): músicas (BCSTM), vozes do minijogo (P1/P2 juntos), vozes curtas das namoradas, TV e
//   os efeitos e ambientes dos BCSAR (sem os instrumentos das músicas sequenciadas), com aviso de duração.
//
// Próximas partes: os extras do patch em inglês (conteúdo que vinha da internet, itens
// extras, rotinas do code.bin para o texto latino e a data) e a boca pela dublagem.
'use strict';
const fs = require('fs');
const path = require('path');
const S = require('./lib/script');
const TR = require('./lib/textresource');
const CB = require('./lib/codebin');
const VZ = require('./lib/vozes');
const IB = require('./lib/imgbin');
const PAK = require('./lib/pak');
const FI = require('./lib/formatos-img');
const FONTE = require('./lib/fonte');
const IMG = require('./lib/imagens');
const SONS = require('./lib/sons');
const png = require('../../modulos/lib/png');
const { gravarXlsx, lerXlsx } = require('../../modulos/lib/xlsx');

const PASTAS = ['script', 'NLP_01', 'NLP_02'];
const DIR = 'romfs/script/bin/';
const RX = /^romfs\/script\/bin\/([^/]+)\/(([a-z])(\d+))\.dbin2$/;
const partes = (vpath) => { const m = RX.exec(String(vpath).split('::')[0]); return m ? { pasta: m[1], arquivo: m[2], letra: m[3] } : null; };

// ---------------- formato ----------------
const roteiro = {
  id: 'roteiro-nlp', nome: 'Roteiro (New Love Plus)', tipo: 'texto', extensoes: ['.dbin2'],
  detectar: (nome, b) => /\.dbin2$/i.test(nome) && b.length >= 16 && b.toString('latin1', 0, 4) === 'DBN2',
  ler: (b) => ({ entradas: S.lerTextos(b).map(e => ({ id: e.id, rotulo: null, texto: e.texto,
    info: { cena: e.cena, tipo: e.tipo, ...(e.falante != null ? { falante: e.falante } : {}), ...(e.vozes.length ? { vozes: e.vozes } : {}) } })) }),
  montar: (b, traducoes) => S.montarTextos(b, traducoes),
  validar(texto) {
    if (Buffer.byteLength(String(texto), 'utf8') > 0xffff) return 'Texto grande demais.';
    return null;
  },
};

const DIR_TR = 'romfs/SystemData/TextResource/';
const REL_TR = DIR_TR + 'textresource_jpn.trb';
const REL_RES = DIR_TR + 'textresource_resident_jpn.trb';
const REL_CFG = DIR_TR + 'textresource_config.trb';
const REL_CODE = 'exefs/code.bin';

// seções do textresource_jpn.trb (pela posição do texto; null = escondido)
const SECOES = [
  [0, 'Datas, províncias e apelidos'], [540, 'Cidade, passeios e eventos'], [1000, 'Itens, roupas e presentes'],
  [2780, 'Metas e conquistas'], [3130, 'Menus, avisos e tutoriais'], [4880, 'Créditos'], [5841, 'Eventos, viagens e músicas'],
  [6660, 'Menus, avisos e tutoriais'], [6720, 'Mensagens das namoradas'], [13326, 'Missões e estudos'],
  [14743, 'Perguntas e cardápios'], [15559, null], [18725, 'leituras'], [22514, null], [23356, 'Diversos'],
];
function secaoDe(i) { let r = SECOES[0][1]; for (const [ini, nome] of SECOES) if (i >= ini) r = nome; return r; }

const interfaceFmt = {
  id: 'textresource-nlp', nome: 'Textos da interface (New Love Plus)', tipo: 'texto', extensoes: ['.trb'],
  detectar: (nome, b) => nome === 'textresource_jpn.trb' && TR.ehTextresource(b),
  ler: (b) => ({ entradas: TR.ler(b).map((t, i) => ({ id: String(i), rotulo: null, texto: t.texto, info: { secao: secaoDe(i) } })) }),
  montar: (b, traducoes) => TR.montar(b, traducoes),
  validar: (texto) => (Buffer.byteLength(String(texto), 'utf8') > 0xffff ? 'Texto grande demais.' : null),
};
// textresource_config.trb: tamanho do textresource_jpn.trb (gerado junto no SALVAR)
const configFmt = {
  id: 'textresource-config-nlp', nome: 'Tamanho do textresource (New Love Plus)', origem: 'plugin', rels: [REL_CFG],
  detectar: (rel) => rel === REL_CFG,
  gerar({ original, projeto, lerOriginal }) {
    const j = projeto.ler(`textos/${REL_TR}.json`);
    if (!j) return null;
    const ent = JSON.parse(j.toString('utf8')).entradas || {};
    const trad = new Map();
    for (const [id, v] of Object.entries(ent)) if (v && typeof v.texto === 'string') trad.set(id, v.texto);
    if (!trad.size) return null;
    return TR.ajustarConfig(original, TR.montar(lerOriginal(REL_TR), trad).buf.length);
  },
  importarDoPatch: () => true,
  verificar: () => null,
};
// textos de tamanho fixo: o limite de cada um (pelo id) vem da última leitura
const limites = new Map();
const fixosFmt = {
  id: 'textresource-fixos-nlp', nome: 'Textos fixos da interface (New Love Plus)', tipo: 'texto',
  detectar: (nome, b) => nome === 'textresource_resident_jpn.trb' && TR.ehResident(b),
  ler(b) {
    const L = TR.lerResident(b);
    for (const e of L) limites.set('fixo|' + e.id, e.max);
    return { entradas: L.map(e => ({ id: e.id, rotulo: null, texto: e.texto, info: { lista: e.lista, max: e.max } })) };
  },
  montar: (b, traducoes) => TR.montarResident(b, traducoes),
  validar(texto, o = {}) {
    const max = limites.get('fixo|' + o.id), n = Buffer.byteLength(String(texto), 'utf8');
    return max != null && n > max ? `Não cabe: até ${max} bytes (este tem ${n}; letras com acento ocupam 2).` : null;
  },
};
const codebinFmt = {
  id: 'codebin-nlp', nome: 'Textos do code.bin (New Love Plus)', tipo: 'texto',
  detectar(nome, b) { if (nome !== 'code.bin' || b.length !== CB.TAMANHO) return false; try { return CB.conferir(b); } catch { return false; } },
  ler(b) {
    const L = CB.extrair(b);
    for (const e of L) limites.set('code|' + e.id, e.max);
    return { entradas: L.map(e => ({ id: e.id, rotulo: null, texto: e.texto, info: { nome: e.nome, nota: e.nota, max: e.max } })) };
  },
  montar: (b, traducoes) => CB.montar(b, traducoes),
  validar(texto, o = {}) {
    const max = limites.get('code|' + o.id), n = Buffer.byteLength(String(texto), 'utf8');
    if (max != null && n > max) return `Não cabe: até ${max} bytes (este tem ${n}; letras com acento ocupam 2).`;
    return null;
  },
};
// code.bin no SALVAR: os textos traduzidos e, quando o projeto tem qualquer texto traduzido, a rotina de quebra de
// linha que conta as letras acentuadas como meia largura. Passa na frente da árvore (prioridade).
const codebinSalvar = {
  id: 'codebin-salvar-nlp', nome: 'code.bin (textos e largura das letras acentuadas)', origem: 'plugin', rels: [REL_CODE], prioridade: true,
  detectar: (rel) => rel === REL_CODE,
  gerar({ original, projeto }) {
    codebinSalvar.ultimosErros = [];
    let b = original;
    const j = projeto.ler(`textos/${REL_CODE}.json`);
    if (j) {
      const ent = JSON.parse(j.toString('utf8')).entradas || {};
      const trad = new Map();
      for (const [id, v] of Object.entries(ent)) if (v && typeof v.texto === 'string') trad.set(id, v.texto);
      if (trad.size) { const r = CB.montar(b, trad); b = r.buf; codebinSalvar.ultimosErros = r.erros.map(e => `${REL_CODE} (${e.id}): ${e.erro}`); }
    }
    const temTexto = Object.values(projeto.dados.edicoes || {}).some(e => e && e.tipo === 'texto');
    if (temTexto) b = CB.aplicarColunas(b);
    return b === original || b.equals(original) ? null : b;
  },
  importarDoPatch: () => false,
  verificar: () => null,
};

// ---------------- grupos, filtro, ordem ----------------
const GRUPOS = [
  { id: 'manaka', nome: 'Manaka Takane' },
  { id: 'rinko', nome: 'Rinko Kobayakawa' },
  { id: 'nene', nome: 'Nene Anegasaki' },
  { id: 'comuns', nome: 'Cenas comuns' },
  { id: 'nomes', nome: 'Nomes de quem fala' },
  { id: 'interface', nome: 'Interface' },
  { id: 'leituras', nome: 'Nomes que as namoradas falam' },
  { id: 'fixos', nome: 'Textos fixos (tamanho limitado)' },
  { id: 'sistema', nome: 'Sistema (code.bin)' },
];
const POR_LETRA = { t: 'manaka', k: 'rinko', a: 'nene', p: 'comuns' };
const ORDEM_GRUPO = new Map(GRUPOS.map((g, i) => [g.id, i]));
const soMarca = (t) => !String(t).replace(/[○\s]/g, '');           // "○○○○○○○○" = nome do jogador

function grupoDe(e) {
  if (e.vpath === REL_TR) {
    const sec = e.info && e.info.secao;
    if (!sec || !String(e.original).trim() || soMarca(e.original)) return null;
    return sec === 'leituras' ? 'leituras' : 'interface';
  }
  if (e.vpath === REL_RES) {
    const t = String(e.original);
    if (!/[^\x00-\x7f]/.test(t) || t.includes('▲') || soMarca(t)) return null;   // números, AM/PM, códigos ▲...▲
    return 'fixos';
  }
  if (e.vpath === REL_CODE) return 'sistema';
  const p = partes(e.vpath);
  if (!p || !e.info) return null;
  if (soMarca(e.original)) return null;
  if (e.info.tipo === 'nome') return 'nomes';
  return POR_LETRA[p.letra] || 'comuns';
}
const TIPO = { fala: 'Fala', escolha: 'Escolha', solto: 'Texto' };
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });

// ---------------- referência em inglês ----------------
let pastaIngles = '';
function definirPastaIngles(projeto) {
  const cfg = (projeto && projeto.dados && projeto.dados.configPlugin) || {};
  let p = String(cfg.pastaIngles || '').trim();
  // sem configuração: tenta a pasta irmã "<pasta do jogo>-EN" (ex.: EXTRAIDA e EXTRAIDA-EN)
  if (!p && projeto && projeto.dados && projeto.dados.pastas && projeto.dados.pastas.jogo) {
    const irma = projeto.dados.pastas.jogo.replace(/[\\/]+$/, '') + '-EN';
    if (fs.existsSync(path.join(irma, 'romfs'))) p = irma;
  }
  pastaIngles = p;
  cacheIngles.clear();
  IMG.definirPastaIngles(p);
}
const cacheIngles = new Map();
// texto num lugar fixo (resident e code.bin do patch em inglês): até o primeiro 0
const naPosicao = (b, pos) => { let z = pos; while (z < b.length && b[z]) z++; return b.toString('utf8', pos, z); };
function textosIngles(rel) {
  if (!pastaIngles) return null;
  if (cacheIngles.has(rel)) return cacheIngles.get(rel);
  let r = null;
  try {
    const arq = path.join(pastaIngles, ...rel.split('/'));
    if (fs.existsSync(arq)) {
      const b = fs.readFileSync(arq);
      if (rel === REL_TR) r = new Map(TR.ler(b).map((t, i) => [String(i), t.texto]));
      else if (rel === REL_RES || rel === REL_CODE) r = { get: (id) => naPosicao(b, parseInt(id, 16)), has: (id) => /^[0-9a-f]+$/.test(id) && parseInt(id, 16) < b.length };
      else r = new Map(S.lerTextos(b).map(e => [e.id, e.texto]));
    }
  } catch { r = null; }
  if (cacheIngles.size > 200) cacheIngles.delete(cacheIngles.keys().next().value);
  cacheIngles.set(rel, r);
  return r;
}
function referencias(e) {
  const rel = String(e.vpath).split('::')[0];
  if (!partes(rel) && rel !== REL_TR && rel !== REL_RES && rel !== REL_CODE) return [];
  const m = textosIngles(rel);
  if (!m || !m.has(e.id)) return [];
  const t = m.get(e.id);
  if (t == null || t === e.original) return [];          // o inglês deixou igual: sem referência
  return [{ nome: 'Inglês (patch de 2026)', texto: t }];
}

// ---------------- exportar / importar ----------------
// id curto: "t001:04:12" (arquivo:cena:texto); outra pasta que não "script" vem antes: "NLP_01/t001:04:12"
const chaveExport = (e) => {
  if (e.vpath === REL_TR) return 'ui:' + e.id;
  if (e.vpath === REL_RES) return 'fixo:' + e.id;
  if (e.vpath === REL_CODE) return 'code:' + e.id;
  const p = partes(e.vpath); return p ? `${p.pasta === 'script' ? '' : p.pasta + '/'}${p.arquivo}:${e.id}` : `${e.vpath}|${e.id}`;
};
const quem = (e) => {
  const i = e.info || {};
  if (e.vpath === REL_TR) return i.secao === 'leituras' ? 'leitura' : i.secao || '';
  if (e.vpath === REL_RES) return `lista ${i.lista} (até ${i.max} bytes)`;
  if (e.vpath === REL_CODE) return `${i.nome} (até ${i.max} bytes)`;
  return i.falante ? i.falante : i.tipo === 'escolha' ? '(escolha)' : '';
};
const STATUS = { pendente: 'Pendente', traduzido: 'Traduzido', revisado: 'Revisado' };
const statusDe = (s) => { const v = String(s || '').trim().toLowerCase(); return v.startsWith('revis') ? 'revisado' : v.startsWith('tradu') ? 'traduzido' : v.startsWith('pend') ? 'pendente' : null; };
function localizador(ctx, entradas) {
  const m = new Map();
  for (const e of (ctx && ctx.todas) || entradas) m.set(chaveExport(e), e.k);
  return (id) => m.get(String(id).trim()) || `?|${String(id).trim()}`;
}
const exportacao = {
  txt: {
    nome: 'TXT', extensao: 'txt',
    exportar(entradas) {
      const l = ['# Estúdio E4T 3DS — New Love Plus+: textos para tradução.',
        '# Troque o texto de cada bloco pela tradução. Não mexa nas linhas que começam com ####.',
        '# ID = arquivo:cena:texto. Mantenha os códigos ▲...▲ como no original.', ''];
      for (const e of entradas) l.push(`#### ${chaveExport(e)} | ${quem(e)}`, String(e.original).replace(/\r?\n/g, '\r\n'), '');
      return l.join('\r\n') + '\r\n';
    },
    importar(conteudo, entradas, ctx) {
      const k = localizador(ctx, entradas);
      const blocos = String(conteudo).replace(/^﻿/, '').replace(/\r\n?/g, '\n').split(/^#### /m).slice(1);
      if (!blocos.length) throw new Error('Não encontrei nenhum bloco "#### id" no TXT.');
      return blocos.map(b => {
        const q = b.indexOf('\n'), cab = q < 0 ? b : b.slice(0, q), corpo = q < 0 ? '' : b.slice(q + 1);
        return { k: k(cab.split(' | ')[0]), texto: /\n\n$/.test(corpo) ? corpo.slice(0, -2) : corpo.replace(/\n$/, '') };
      });
    },
  },
  json: {
    nome: 'JSON', extensao: 'json',
    exportar(entradas, ctx) {
      return JSON.stringify({ formato: 'E4T3DS-textos-nlp', versao: 1, jogo: ctx.jogo, grupo: ctx.escopo || 'todos',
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
  planilha: {
    nome: 'Planilha (.xlsx)', extensao: 'xlsx',
    exportar(entradas, ctx) {
      const colunas = [{ titulo: 'ID', largura: 16 }, { titulo: 'Quem fala', largura: 14 }, { titulo: 'Original', largura: 55 },
        { titulo: 'Inglês', largura: 55 }, { titulo: 'Tradução', largura: 55 }, { titulo: 'Status', largura: 12 }];
      const abas = [];
      for (const g of ctx.grupos) {
        const es = entradas.filter(e => e.grupo === g.id); if (!es.length) continue;
        abas.push({ nome: g.nome, colunas, linhas: es.map(e => {
          const ref = referencias(e)[0];
          return [chaveExport(e), quem(e), e.original, ref ? ref.texto : '', e.traducao || '', STATUS[e.status] || e.status];
        }) });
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

// ---------------- vozes ----------------
const GRUPOS_AUDIO = [
  { id: 'v-manaka', nome: 'Vozes: Manaka', descricao: 'Falas da Manaka nos roteiros (2º menu: arquivo) e as vozes curtas do sistema (2º menu: Sistema).' },
  { id: 'v-rinko', nome: 'Vozes: Rinko', descricao: 'Falas da Rinko nos roteiros (2º menu: arquivo) e as vozes curtas do sistema (2º menu: Sistema).' },
  { id: 'v-nene', nome: 'Vozes: Nene', descricao: 'Falas da Nene nos roteiros (2º menu: arquivo) e as vozes curtas do sistema (2º menu: Sistema).' },
  { id: 'v-outros', nome: 'Vozes: outros personagens', descricao: 'Outras pessoas que falam nos roteiros (2º menu: arquivo).' },
  { id: 'v-nomes', nome: 'Nomes e apelidos', descricao: 'Vozes das namoradas chamando o jogador pelo nome ou apelido (faixas antes das falas de cada uma). 2º menu: namorada.' },
  { id: 'v-outras', nome: 'Outras vozes', descricao: 'Vozes que não aparecem nos roteiros (nomes, reações, mensagens, sistema...). 2º menu: faixa de números.' },
  ...SONS.GRUPOS,
];
const GRUPO_FALANTE = { 高嶺: 'v-manaka', 小早川: 'v-rinko', 姉ヶ崎: 'v-nene' };
// vozes curtas (até 2 s) fora dos roteiros logo antes das falas de cada namorada: os nomes e apelidos que elas
// falam, na ordem das leituras (00000 = "Aizawa-kun"). 28268–28271 e 56411–56414 ("New Love Plus", "KONAMI", "Love Plus"...)
// ficam em Outras vozes.
const FAIXAS_NOMES = [[0, 5196, 'Manaka'], [28272, 33459, 'Rinko'], [56415, 61630, 'Nene']];
let mapaVozes = null;          // voz -> { falante, arquivo, falas: [{ vpath, id }] }
function montarMapaVozes(arquivos, lerOriginal) {
  if (mapaVozes) return mapaVozes;
  const m = new Map();
  const lista = [];
  for (const pasta of PASTAS) for (const a of arquivos) if (a.startsWith(DIR + pasta + '/') && a.endsWith('.dbin2')) lista.push(a);
  for (const rel of lista) {
    let L; try { L = S.lerTextos(lerOriginal(rel)); } catch { continue; }
    const p = partes(rel);
    for (const e of L) for (const v of e.vozes || []) {
      if (v >= 0xffff0000) continue;
      if (!m.has(v)) m.set(v, { falante: e.falante, arquivo: p.arquivo, falas: [] });
      const x = m.get(v);
      if (x.falas.length < 3 && !x.falas.some(f => f.id === e.id && partes(f.vpath).arquivo === p.arquivo)) x.falas.push({ vpath: rel, id: e.id });
    }
  }
  return (mapaVozes = m);
}
function catalogoVozes(ctx) {
  if (!ctx.existeOriginal(VZ.REL_IDX) || !ctx.existeOriginal(VZ.REL_SPP)) return [];
  const I = VZ.lerIndice(ctx.lerOriginal(VZ.REL_IDX)), n = I.length;
  const mapa = montarMapaVozes(ctx.arquivos(), ctx.lerOriginal);
  const itens = [];
  for (let id = 0; id < n; id++) {
    const x = mapa.get(id);
    const base = { id: 'voz:' + id, nome: VZ.nomeDe(id).replace(VZ.EXT, ''), vpaths: [VZ.vpathDe(id)], ordem: id,
      info: { codec: 'Siren14 (18,4 kbit/s)', taxa: 32000, canais: 1, duracao: Math.floor(I[id].tam / VZ.BYTES) * 0.02 } };
    if (x) itens.push({ ...base, grupo: GRUPO_FALANTE[x.falante] || 'v-outros', filtro: x.arquivo, falas: x.falas,
      ...(GRUPO_FALANTE[x.falante] ? {} : { nota: 'Quem fala: ' + (x.falante || '?') }) });
    else {
      const fn = FAIXAS_NOMES.find(([a, b]) => id >= a && id <= b);
      if (fn) { itens.push({ ...base, grupo: 'v-nomes', filtro: fn[2] }); continue; }
      const k = Math.floor(id / 1000) * 1000;
      itens.push({ ...base, grupo: 'v-outras', filtro: `${String(k).padStart(5, '0')}–${String(k + 999).padStart(5, '0')}` });
    }
  }
  return itens;
}

module.exports = {
  id: 'new-love-plus', nome: 'New Love Plus+', versao: '0.1.0', descricao: 'Japão',
  titleIds: ['00040000000F4E00'],
  recursos: ['Textos (falas das três namoradas, cenas comuns, nomes, interface e code.bin)', 'Referência em inglês (patch de 2026)',
    'Vozes (Siren14, dublagem ligada às falas)', 'Imagens do img.bin (interface, cartões, minijogos, texturas, modelos 3D, cenários)',
    'Letras do português na fonte', 'Prévia do balão', 'Músicas, efeitos, ambientes e as vozes do minijogo e da TV'],

  imagens: { grupos: IMG.GRUPOS, filtro: { nome: 'Arquivo / pacote', todos: 'Todos' }, arquivos: IMG.arquivos, referencias: IMG.referencias },

  audios: {
    grupos: GRUPOS_AUDIO,
    filtro: { nome: 'Arquivo / tipo', todos: 'Todos' },
    catalogo: (ctx) => [...catalogoVozes(ctx), ...SONS.catalogo(ctx)],
    vozesDoTexto: (e) => ((e.info && e.info.vozes) || []).filter(v => v < 0xffff0000).map(VZ.vpathDe),
  },

  configuracoes: [
    { id: 'pastaIngles', nome: 'Pasta da ROM com o patch em inglês', tipo: 'texto', padrao: '',
      descricao: 'Pasta extraída (com romfs) do jogo já com o patch em inglês de 2026. O texto em inglês aparece como referência na aba Textos e na planilha. Vazio = procura a pasta "<pasta do jogo>-EN" ao lado da pasta do jogo.' },
  ],
  aoAbrir(api) {
    definirPastaIngles(api.projeto);
    mapaVozes = null;
    VZ.definirLeitor((rel) => api.ler(rel));
    // primeira abertura: as letras do português entram nas duas fontes (como imagens editadas das folhas)
    FONTE.preparar(api, png);
  },
  aoMudarConfiguracao(id, valor, { projeto }) { if (id === 'pastaIngles') definirPastaIngles(projeto); },

  textos: {
    fontes: (arquivos) => {
      const r = [];
      for (const pasta of PASTAS) for (const a of arquivos) if (a.startsWith(DIR + pasta + '/') && a.endsWith('.dbin2')) r.push(a);
      const tem = new Set(arquivos);
      for (const x of [REL_TR, REL_RES, REL_CODE]) if (tem.has(x)) r.push(x);
      return r;
    },
    exportacao,
    grupos: GRUPOS,
    grupoDe,
    // nomes valem para o jogo todo; falas, pelo arquivo (t001 de qualquer pasta, qualquer cena)
    chaveDe: (e) => {
      const p = partes(e.vpath);
      if (!p || !e.info) return null;
      return e.info.tipo === 'nome' ? 'nome|' + e.original : `${p.arquivo}|${e.original}`;
    },
    filtro: { nome: 'Arquivo / seção', todos: 'Todos', grupos: ['manaka', 'rinko', 'nene', 'comuns', 'interface', 'fixos'],
      valorDe: (e) => (e.vpath === REL_TR ? (e.info && e.info.secao) || null : e.vpath === REL_RES ? `Lista ${String((e.info && e.info.lista) || 0).padStart(3, '0')}` : (partes(e.vpath) || {}).arquivo || null) },
    infoDe: (e) => { const p = partes(e.vpath); return p ? { arquivo: p.arquivo, pasta: p.pasta, papel: TIPO[e.info && e.info.tipo] || '' } : {}; },
    ordem: (a, b) => (ORDEM_GRUPO.get(a.grupo) - ORDEM_GRUPO.get(b.grupo)) || (a.grupo === 'nomes' ? natural(a.original, b.original) : 0) ||
      (a.vpath === b.vpath ? 0 : natural((partes(a.vpath) || {}).arquivo, (partes(b.vpath) || {}).arquivo)) ||
      (/^[0-9a-f]+$/.test(a.id) && a.vpath !== REL_TR ? parseInt(a.id, 16) - parseInt(b.id, 16) : natural(a.id, b.id)),
    referencias,
    previa: {
      script: 'previa.js',
      recurso(nome, args, ctx) {
        if (nome !== 'fonte') throw new Error('Recurso de prévia desconhecido: ' + nome);
        let buf; try { buf = ctx.ler(FONTE.FONTE_FALAS); } catch { return null; }
        return FONTE.paraPrevia(buf, (k) => ctx.texturaEditada(FONTE.FONTE_FALAS, k));
      },
    },
    codigos: [
      { codigo: '▲苗字▲', nome: 'Sobrenome do jogador', descricao: 'Trocado pelo sobrenome que o jogador escolheu.' },
      { codigo: '▲名前▲', nome: 'Nome do jogador', descricao: 'Trocado pelo nome que o jogador escolheu.' },
      { codigo: '▲主人公＊▲', nome: 'Como a namorada chama o jogador', descricao: 'Trocado pelo apelido do jogador.' },
      { codigo: '▲高嶺＊＊▲', nome: 'Como o jogador chama a Manaka', descricao: 'Trocado pelo apelido da Manaka.' },
      { codigo: '▲小早川＊▲', nome: 'Como o jogador chama a Rinko', descricao: 'Trocado pelo apelido da Rinko.' },
      { codigo: '▲姉ヶ崎＊▲', nome: 'Como o jogador chama a Nene', descricao: 'Trocado pelo apelido da Nene.' },
      { codigo: '▲彼女＊＊▲', nome: 'Apelido da namorada atual', descricao: 'Trocado pelo apelido da namorada com quem o jogador está.' },
      { codigo: '▲デート場所▲', nome: 'Local do encontro', descricao: 'Trocado pelo nome do lugar do encontro.' },
      { codigo: '▲時刻▲', nome: 'Horário', descricao: 'Trocado por um horário.' },
      { codigo: '▼', nome: 'Coração', descricao: 'Símbolo de coração no fim da fala (o jogo desenha ▼ como coração).' },
      { codigo: '♪', nome: 'Nota musical', descricao: 'Nota musical.' },
    ],
  },

  ajuda: [
    { titulo: 'Grupos da aba Textos', texto: 'Manaka Takane (arquivos t), Rinko Kobayakawa (k), Nene Anegasaki (a) e Cenas comuns (p) trazem as falas e as opções de escolha dos roteiros (romfs\\script\\bin). O 2º menu filtra pelo arquivo (ex.: t001).\nNomes de quem fala: as placas com o nome de quem está falando (高嶺, 店員...). A tradução de um nome vale para o jogo todo.\nNomes em ordem ocidental: Manaka Takane, Rinko Kobayakawa, Nene Anegasaki.' },
    { titulo: 'Falas repetidas', texto: 'Os roteiros existem em três pastas (script, NLP_01 e NLP_02) e muitas cenas têm uma versão para cada estação do ano com as mesmas falas. A mesma fala no mesmo arquivo aparece uma vez e a tradução vale para todas as cópias, nas três pastas.\nO ID das exportações é arquivo:cena:texto (ex.: t001:04:12).' },
    { titulo: 'Códigos', texto: '▲...▲ são trocados pelo jogo (nome e sobrenome do jogador, apelidos, lugar do encontro, horário): mantenha-os como no original, inclusive o que está entre os ▲. Os botões ao lado do editor inserem os mais usados.\n● marca o pronome do jogador em japonês (僕/俺); na tradução pode ser escrito direto.\n▼ aparece como coração no jogo. Enter = quebra de linha.\nO patch em inglês quebra as linhas à mão com cerca de 28 a 30 caracteres.' },
    { titulo: 'Interface', texto: 'Grupo Interface: os textos de romfs\\SystemData\\TextResource\\textresource_jpn.trb (menus, avisos, tutoriais, itens e roupas, mensagens das namoradas, perguntas, estudos, créditos...). O 2º menu separa por seção.\nFicam de fora a lista de caracteres usada para digitar o nome e a lista de palavras bloqueadas.\nNomes que as namoradas falam: as leituras dos nomes (いわき, たけかわ...) que aparecem na lista para escolher como ser chamado; cada uma deve estar ligada a uma gravação de voz pela posição. A sugestão é escrever em letras latinas (Iwaki, Takekawa). Confira no jogo se a voz continua certa.' },
    { titulo: 'Textos fixos e code.bin', texto: 'Textos fixos (textresource_resident_jpn.trb) e Sistema (code.bin): a tradução fica no lugar do original e não pode passar do espaço dele — o editor avisa quando não cabe. Letras com acento ocupam 2 bytes; um caractere japonês ocupa 3.\nOs códigos ▲...▲ dos textos fixos não aparecem: os roteiros dependem deles.\nNo code.bin só entram os 13 textos que aparecem para o jogador; o resto é depuração ou reconhecimento de voz. Nas datas (%d月 %d日), o primeiro %d é o mês e o segundo o dia: a ordem não pode mudar por enquanto.' },
    { titulo: 'Vozes', texto: 'As 92.654 vozes ficam todas no romfs\\Plus\\Sound\\Siren14Voice.spp (687 MB), no formato Siren14 (32 kHz, mono). Cada fala dos roteiros diz qual voz toca: na aba Textos aparecem os botões Original, Dublada e Juntas.\nAba Áudios: vozes da Manaka, da Rinko, da Nene e de outros personagens (2º menu: arquivo do roteiro); Nomes e apelidos (as vozes 00000–05196, 28272–33459 e 56415–61630, curtas, que ficam antes das falas de cada namorada e não aparecem nos roteiros); e Outras vozes (reações, mensagens, sistema...), separadas por faixas de 1.000.\nAlgumas falas tocam mais de uma voz em sequência, e o jogo encaixa a voz com o apelido do jogador entre elas: mantenha cada pedaço dublado com o mesmo trecho do original.\nIMPORTANTE: com pelo menos uma voz dublada, o patch leva o Siren14Voice.spp inteiro (cerca de 690 MB), além do Siren14voice.bin e do lipsync_jpn.lip. O SALVAR fica mais demorado.\nA boca das namoradas continua com o movimento do original (só a duração acompanha a dublagem).' },
    { titulo: 'Referência em inglês', texto: 'Com a pasta da ROM com o patch em inglês de 2026 (Configurações do Plugin, ou a pasta "<pasta do jogo>-EN"), o texto em inglês aparece como referência ao abrir cada mensagem e numa coluna da planilha exportada. A comparação é pela mesma cena e o mesmo índice do texto.' },
    { titulo: 'Músicas, efeitos e outras vozes', texto: 'Ficam em romfs\\Plus\\Sound. Grupos na aba Áudios:\nMúsicas: as músicas de fundo (stream\\STRM_BGM_*.bcstm). 2º menu: série. Em "Outros" ficam dois arquivos que não aparecem na tabela de sons do jogo (talvez não sejam usados).\nVozes do minijogo: as falas dos 11 personagens do minijogo de puzzle (Manaka, Rinko, Nene, Hikari, Shiori, Pastel, Rukia, Dexy, Mimi, Nyami e Shalon). Cada fala existe em duas cópias iguais (P1 e P2): a dublagem vale para as duas.\nVozes curtas do sistema das namoradas (STRM_VX_*_SYS): nos grupos de vozes de cada uma, 2º menu "Sistema".\nEventos de TV: os sons da TV nos eventos (têm fala).\nEfeitos do sistema, Efeitos de eventos, Ambientes, Minijogos e DLC: os sons curtos dos pacotes BCSAR.\nOs pedaços de instrumentos das músicas tocadas por sequência (BGM_* dentro do LP2_CTR.bcsar) ficam de fora: trocar um muda o timbre de várias músicas. Eles continuam na aba Arquivos.' },
    { titulo: 'Dublagem mais longa que o original', texto: 'O jogo carrega cada pacote de sons (BCSAR) inteiro na memória. Uma dublagem um pouco maior costuma funcionar, mas, se muitas dublagens ficarem maiores que os originais, o jogo pode travar.\nNos efeitos, ambientes, músicas e nas vozes do minijogo e da TV, a aba Áudios avisa quando a dublagem (com o deslocamento) passa da duração original. Quando possível, corte o silêncio ou acelere um pouco a fala para caber no tempo do original.' },
    { titulo: 'Letras do português na fonte', texto: 'As duas fontes do jogo (img.bin 5370, da interface, 12×13; e 5371, das falas, 14×14) não tinham acentos. Na primeira abertura do projeto, o programa desenha estas letras com a letra da própria fonte e um acento pequeno (as maiúsculas encolhem um pouco na altura para o acento caber): ' + FONTE.LETRAS.split('').join(' ') + '.\nElas ocupam as células do cirílico e do grego, que o jogo não usa (a fonte não cresce). A folha 1 de cada fonte aparece como editada na aba Imagens (grupo Fonte): dá para exportar, redesenhar e importar. Desenhe em branco; o jogo usa só a transparência, em 16 tons. Se a edição da folha 1 for desfeita, as letras novas saem do patch.\n« e » são cópias de ≪ e ≫, e — é cópia de ―: ocupam a largura de um kanji.' },
    { titulo: 'Quebra de linha', texto: 'O jogo quebra as linhas sozinho: cada letra (inclusive as acentuadas) conta 1 coluna e cada caractere japonês, 2. A linha quebra antes do caractere que passa de 30 colunas (26 nos botões de escolha).\nO jogo NÃO procura o espaço entre as palavras: quebra no meio da palavra. Use Enter para quebrar as linhas no lugar certo; a prévia mostra onde o jogo quebraria.\nPara as letras acentuadas contarem como 1 coluna, o patch leva o code.bin com uma pequena mudança na rotina de quebra de linha (vai junto sempre que o projeto tem algum texto traduzido).' },
    { titulo: 'Prévia do balão', texto: 'A prévia mostra a janela de fala (ou o botão de escolha) na tela superior, com a fonte das falas do jogo em tamanho real, já com as letras do português e as folhas editadas na aba Imagens.\nAvisos: linha que passa de 30 colunas (26 nas escolhas), fala com mais de 5 linhas (o japonês nunca passa disso), escolha com mais de 2 linhas e caracteres que a fonte não tem.\nOs códigos ▲...▲ aparecem como caixas cor-de-rosa com uma largura estimada (nome e apelido: 10 colunas).' },
    { titulo: 'Imagens do New Love Plus+', texto: 'Quase todas as imagens ficam no romfs\\img.bin (680 MB), em pacotes numerados (ex.: img.bin › 5208 › MainMenu.arc › timg/....bclim).\nGrupos: Traduzidas no patch em inglês (tudo o que o patch em inglês mudou; com a pasta da ROM em inglês configurada), Interface (texturas BCLIM dos .arc), Cartões de visita, Minijogos (.l2mgtex), Texturas soltas (TEX: abertura, avisos, loja...), Modelos 3D, Cenários (fotos JPG) e Fonte.\nInglês: nas imagens que o patch em inglês mudou, o botão "Inglês" acima da original mostra a versão inglesa (dá para exportar).\nAs fotos dos cenários ficam deitadas no jogo; aqui aparecem em pé e voltam a deitar no SALVAR. A qualidade do JPG é a maior que cabe no espaço do original.\nA lista leva alguns segundos para aparecer na primeira vez.' },
    { titulo: 'Espaço das imagens no img.bin', texto: 'O jogo não aceita que os pacotes do img.bin mudem de tamanho. Cada arquivo editado é comprimido de novo para ocupar EXATAMENTE o espaço do original (primeiro com o zlib e, se não couber, com o zopfli, que é mais lento: um .arc grande pode levar alguns segundos no SALVAR).\nAs partes da imagem que não mudaram ficam com os bytes do original, então trocar só o texto de uma imagem costuma caber. Se não couber, o SALVAR avisa quantos bytes passaram: use menos degradês, sombras ou detalhes na parte editada.\nIMPORTANTE: com qualquer imagem ou com a fonte editada, o patch leva o img.bin inteiro (cerca de 680 MB). Como as letras do português entram na fonte, isso vale para todo projeto.' },
  ],

  modulos: [roteiro, interfaceFmt, fixosFmt, codebinFmt, configFmt, codebinSalvar, VZ.pacote, VZ.voz, VZ.acompanhantes,
    IB.conteiner, PAK, FI.texi, FI.l2mg, FI.jpg, FONTE.formato],
};
