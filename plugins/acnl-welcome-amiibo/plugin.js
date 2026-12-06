// Plugin: Animal Crossing: New Leaf – Welcome amiibo (EUA) — Title ID 0004000000198E00.
// Vindo do Estúdio ACNLWA.
//
// Textos (romfs\Script): .umsbt = o mesmo MSBT em inglês, espanhol e francês. A tradução entra no lugar
//   do idioma escolhido em Configurações do Plugin (inglês, espanhol ou francês); os outros ficam. Grupos: Conversas (Talk), Interface
//   (Str e o teclado da tela de toque), Mural (Bbs), Cartas (MailN/MailR) e Outros.
//   - Códigos de controle legíveis ({cor:importante}, {pausa:8}, {genero:o|a}...): lib\codigos.js.
//   - Quem fala: pelo nome do arquivo (lib\personagens.js) — personalidade dos moradores ou o personagem.
//   - Artigos dos itens: o {palavra:…} do começo dos nomes de itens vira a escolha "Artigo" no editor
//     (masculino/feminino, singular/plural); a tabela Str\STR_Article recebe os artigos em português
//     na primeira vez que o projeto é aberto.
// Prévia: o balão montado pelo layout do jogo (lib\balao.js: msgWin\msg_win.arc) e o texto com a fonte Garden_msg_size16
//   (as editadas, se houver), como o jogo escreve: 320 px por linha com a quebra sozinha, 3 linhas por balão.
// Troca com o Nimbus (Nuvem Tempesta): pelos .umsbt traduzidos (Ferramentas › Importar arquivos do jogo traduzidos),
//   na parte em inglês; os códigos escritos do mesmo jeito ({U+E008}, {{, os 23 formatos de 2026-12).
// Imagens: Layout (.arc com BCLIM), minijogos, placas e modelos (.bcres), fontes e ícones.
// Áudios: músicas, jingles e efeitos em stream (romfs\Sound\stream\*.bcstm).
'use strict';
const P = require('./lib/personagens');
const Codigos = require('./lib/codigos');
const U = require('./lib/umsbt-acnl');
const fonte = require('./lib/fonte');
const balao = require('./lib/balao');
const icone = require('./lib/icone');
const banner = require('./lib/banner');
const msbt = require('../../modulos/msbt');
const darc = require('../../modulos/darc');
const lz11 = require('../../modulos/lz11');
const { gravarXlsx, lerXlsx } = require('../../modulos/lib/xlsx');

const SCRIPT = 'romfs/Script/';
// teclado da tela de toque: um .msbt por idioma
const SWKBD_DE = { en: 'romfs/Layout/Swkbd/message/US_English/swkbd.msbt', es: 'romfs/Layout/Swkbd/message/US_Spanish/swkbd.msbt', fr: 'romfs/Layout/Swkbd/message/US_French/swkbd.msbt' };
const ehSwkbd = (rel) => Object.values(SWKBD_DE).includes(rel);
// idioma substituído no projeto aberto (atualizado ao abrir e ao mudar a configuração)
let idioma = 'en', avisouIdioma = false;
const ARTIGOS = 'romfs/Script/Str/STR_Article.umsbt';
const LIMITE_PADRAO = 'senso de humor é uma característic';

// ================= textos =================
const GRUPOS = [
  { id: 'conversas', nome: 'Conversas' }, { id: 'interface', nome: 'Interface' }, { id: 'mural', nome: 'Mural' },
  { id: 'cartas', nome: 'Cartas' }, { id: 'outros', nome: 'Outros' },
];
function grupoDoArquivo(rel) {
  if (ehSwkbd(rel)) return 'interface';
  const sub = (rel.split('/')[2] || '').toLowerCase();
  if (sub === 'talk') return 'conversas';
  if (sub === 'str') return 'interface';
  if (sub === 'bbs') return 'mural';
  if (sub.startsWith('mail')) return 'cartas';
  return 'outros';
}
// "banco de texto": o caminho do arquivo a partir de romfs\Script, sem a extensão
const bancoDe = (rel) => (rel.startsWith(SCRIPT) ? rel.slice(SCRIPT.length) : rel.replace(/^romfs\//, '')).replace(/\.u?msbt$/i, '');
const quemCache = new Map();
function quem(rel) {
  if (!quemCache.has(rel)) {
    const q = P.de(rel), pe = P.PERSONALIDADES[q.cat];
    quemCache.set(rel, { personagem: q.falante || null, personalidade: pe ? pe.nome : null, cat: q.cat, q });
  }
  return quemCache.get(rel);
}
// quem fala NESTA mensagem: nos arquivos de dois personagens e nas conversas a três, a marca de cena decide
function falanteDe(e) {
  const q = quem(e.vpath);
  if (grupoDoArquivo(e.vpath) !== 'conversas') return null;
  let f = null; try { f = P.falanteDaMensagem(q.q, e.id, e.original); } catch {}
  return f || q.personagem;
}
// a placa do nome no balão: 0 morador (azul), 1 moradora (rosa), 2 personagem fixo (verde)
const placaDe = (nome) => (/^Moradora /.test(nome || '') ? 1 : /^Morador /.test(nome || '') ? 0 : 2);
// onde a fala aparece no jogo: 'fala' (o balão com a placa do nome), 'sistema' (o balão azul-claro, sem placa e com o
// texto no meio: objetos, máquinas, o sistema e os minijogos) ou null (interface, mural, cartas: não é balão)
function caixaDe(e) {
  if (grupoDoArquivo(e.vpath) !== 'conversas') return null;
  return quem(e.vpath).cat === 'sistema' ? 'sistema' : 'fala';
}
// mensagens sem nada para traduzir: só códigos (escolhas, condições). As letras que só existem dentro de
// {genero}, {plural}, {elisao} e {ilha:4} contam como texto; os ícones da fonte ({U+E008}) não.
const soCodigo = (s) => !Codigos.textoVisivel(s).replace(/[\uE000-\uF8FF\u0000-\u001F]/g, '').trim();
// "pode ficar como está": texto provisório em japonês que ficou no jogo, as palavras da busca de itens e as
// listas dos arquivos _ASR (variações de nomes e palavras em minúsculas; não se sabe se o jogo americano as mostra)
function notaDe(e) {
  const b = bancoDe(e.vpath);
  if (/_ASR$/.test(b)) return 'Pode ficar como está: lista de variações de nomes e palavras (arquivo _ASR). Não se sabe se o jogo mostra este texto.';
  if (b === 'Str/STR_Item_name_search') return 'Pode ficar como está: palavras da busca de itens. Não se sabe se o jogo americano usa este arquivo.';
  if (/翻訳不要/.test(e.original)) return 'Pode ficar como está: texto provisório em japonês ("não precisa traduzir") que ficou no jogo.';
  return null;
}
const temChaveSolta = (s) => /[{}]/.test(String(s).replace(msbt.GENERICO.REGEX, ''));

// Artigos (português) na tabela STR_Article e as escolhas do editor para o {palavra:…} dos itens
const TABELA_ARTIGOS = { '001': 'um ', '002': 'uma ', '003': 'o ', '004': 'a ', '005': 'uns ', '006': 'umas ', '007': 'os ', '008': 'as ' };
const ARTIGO = {
  id: 'artigo', nome: 'Artigo', regex: '^\\{palavra:[nmf]:\\d+:\\d+\\}', padrao: '{palavra:m:1:3}',
  descricao: 'Gênero e número do item: o jogo escolhe "um/uma/o/a…" sozinho quando a frase usa {artigo:indefinido} ou {artigo:definido}.',
  opcoes: [
    { valor: '{palavra:m:1:3}', nome: 'Masculino (um / o)' },
    { valor: '{palavra:f:2:4}', nome: 'Feminino (uma / a)' },
    { valor: '{palavra:m:5:7}', nome: 'Masculino plural (uns / os)' },
    { valor: '{palavra:f:6:8}', nome: 'Feminino plural (umas / as)' },
    { valor: '{palavra:n:0:0}', nome: 'Sem artigo' },
  ],
};

// ---- exportação (Ferramentas › Extrair/Importar todos os textos) ----
// ID de cada mensagem: o rótulo do banco; nos bancos sem rótulos, "#" + a posição da fala (contando do 0),
// o mesmo ID que aparece na aba Textos
const idExport = (e) => e.id;
function mapaImport(entradas) {
  const m = new Map();
  for (const e of entradas) m.set(bancoDe(e.vpath) + '|' + idExport(e), e.k);
  return m;
}
const STATUS_NOME = { pendente: 'Pendente', traduzido: 'Traduzido', revisado: 'Revisado' };
const statusDoTexto = (s) => { const v = String(s || '').trim().toLowerCase(); return v.startsWith('revis') ? 'revisado' : v.startsWith('tradu') ? 'traduzido' : v.startsWith('pend') ? 'pendente' : null; };
const porBanco = (entradas) => { const m = new Map(); for (const e of entradas) { const b = bancoDe(e.vpath); if (!m.has(b)) m.set(b, []); m.get(b).push(e); } return m; };

// TXT: um arquivo só; um bloco por banco ("#### Talk/AN_3P_An") com as falas do banco, uma por linha
// (quebra de linha dentro da fala = \n; barra invertida = \\). Troque cada linha pela tradução.
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n');
const desesc = (s) => String(s).replace(/\\(\\|n)/g, (m, c) => (c === 'n' ? '\n' : '\\'));
const exportacaoTxt = {
  nome: 'TXT', extensao: 'txt',
  exportar(entradas) {
    const l = ['# Estúdio E4T 3DS — Animal Crossing: New Leaf – Welcome amiibo', '# Cada bloco "####" é um banco de texto; cada linha embaixo dele é uma fala, na ordem do banco.',
      '# Troque o texto de cada linha pela tradução. Não apague nem junte linhas. Quebra de linha dentro da fala: \\n', ''];
    for (const [b, es] of porBanco(entradas)) { l.push('#### ' + b); for (const e of es) l.push(esc(e.original)); l.push(''); }
    return l.join('\r\n');
  },
  importar(conteudo, entradas) {
    const txt = String(conteudo).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    const blocos = txt.split(/^#### /m).slice(1);
    if (!blocos.length) throw new Error('Não encontrei nenhum bloco "#### banco" no TXT.');
    const bancos = porBanco(entradas), r = [], erros = [];
    for (const bl of blocos) {
      const q = bl.indexOf('\n'), nome = (q < 0 ? bl : bl.slice(0, q)).trim();
      const es = bancos.get(nome);
      if (!es) { erros.push(`"${nome}" não é um banco deste escopo`); continue; }
      const linhas = (q < 0 ? '' : bl.slice(q + 1)).split('\n');
      while (linhas.length > es.length && linhas[linhas.length - 1] === '') linhas.pop();
      if (linhas.length !== es.length) { erros.push(`${nome}: ${linhas.length} linha(s), mas o banco tem ${es.length} fala(s)`); continue; }
      es.forEach((e, i) => r.push({ k: e.k, texto: desesc(linhas[i]) }));
    }
    if (erros.length && !r.length) throw new Error(erros.slice(0, 5).join(' · '));
    if (erros.length) r.avisos = erros;
    return r;
  },
};
// JSON: personalidade · banco · id · original · tradução · status
const exportacaoJson = {
  nome: 'JSON', extensao: 'json',
  exportar(entradas, ctx) {
    return JSON.stringify({
      formato: 'E4T3DS-textos-acnl', versao: 1, jogo: ctx.jogo, escopo: ctx.escopo || 'todos',
      entradas: entradas.map(e => ({ personalidade: quem(e.vpath).personalidade || quem(e.vpath).personagem || '', banco: bancoDe(e.vpath), id: idExport(e),
        original: e.original, traducao: e.traducao || '', status: e.status })),
    }, null, 2);
  },
  importar(conteudo, entradas) {
    let j; try { j = JSON.parse(String(conteudo).replace(/^﻿/, '')); } catch (e) { throw new Error('O JSON não pôde ser lido: ' + e.message); }
    const lista = Array.isArray(j) ? j : j && Array.isArray(j.entradas) ? j.entradas : null;
    if (!lista) throw new Error('O JSON não tem a lista "entradas".');
    const m = mapaImport(entradas);
    return lista.map(x => ({ k: m.get(String(x.banco) + '|' + String(x.id)) || `${x.banco}|${x.id}`, texto: x.traducao == null ? '' : String(x.traducao), status: statusDoTexto(x.status) }));
  },
};
// Planilha: uma aba por personalidade (e por personagem especial; os textos que não são de ninguém
// ficam na aba do grupo). Colunas: Banco · ID · Original · Tradução · Status
const nomeAba = (e) => { const q = quem(e.vpath); return q.personalidade || (grupoDoArquivo(e.vpath) === 'conversas' && q.personagem) || (GRUPOS.find(g => g.id === e.grupo) || {}).nome || 'Outros'; };
const exportacaoPlanilha = {
  nome: 'Planilha (.xlsx)', extensao: 'xlsx',
  exportar(entradas, ctx) {
    const colunas = [{ titulo: 'Banco', largura: 30 }, { titulo: 'ID', largura: 12 }, { titulo: 'Original', largura: 60 }, { titulo: 'Tradução', largura: 60 }, { titulo: 'Status', largura: 12 }];
    const abas = new Map();
    for (const e of entradas) {
      const n = nomeAba(e).replace(/[\[\]:*?/\\]/g, '').slice(0, 31) || 'Outros';
      if (!abas.has(n)) abas.set(n, []);
      abas.get(n).push([bancoDe(e.vpath), idExport(e), e.original, e.traducao || '', STATUS_NOME[e.status] || e.status]);
    }
    // personalidades na ordem do jogo, depois os personagens e os grupos (em ordem alfabética)
    const ordem = P.ORDEM.map(k => P.PERSONALIDADES[k].nome);
    const nomes = [...abas.keys()].sort((a, b) => ((ordem.indexOf(a) + 1) || 99) - ((ordem.indexOf(b) + 1) || 99) || a.localeCompare(b, 'pt'));
    return gravarXlsx(nomes.map(n => ({ nome: n, colunas, linhas: abas.get(n) })), ctx.jogo + ' — textos');
  },
  importar(conteudo, entradas) {
    const m = mapaImport(entradas), r = [];
    for (const a of lerXlsx(conteudo)) {
      const cab = (a.linhas[0] || []).map(x => String(x).trim().toLowerCase());
      const col = (re) => cab.findIndex(x => re.test(x));
      const cB = col(/^banco/), cId = col(/^id$/), cTr = col(/^tradu/), cSt = col(/^status$/);
      if (cB < 0 || cId < 0 || cTr < 0) continue;
      for (const l of a.linhas.slice(1)) {
        const b = String(l[cB] || '').trim(), id = String(l[cId] || '').trim(); if (!b || !id) continue;
        r.push({ k: m.get(b + '|' + id) || `${b}|${id}`, texto: String(l[cTr] || ''), status: cSt >= 0 ? statusDoTexto(l[cSt]) : null });
      }
    }
    if (!r.length) throw new Error('Não encontrei nenhuma aba com as colunas "Banco", "ID" e "Tradução".');
    return r;
  },
};

// ---- prévia ----
const previa = {
  script: 'previa.js',
  recurso(nome, args, ctx) {
    switch (nome) {
      case 'fonte': {
        if (!ctx.existeOriginal(fonte.ARQ_FONTE)) return null;
        return fonte.carregar(ctx.lerOriginal(fonte.ARQ_FONTE), (i) => ctx.texturaEditada(fonte.ARQ_FONTE, i));
      }
      // o balão montado pelo layout do jogo (lib\balao.js): args[0] = { caixa, cor, placa }
      case 'balao': {
        if (!ctx.existeOriginal(balao.ARC)) return null;
        return balao.montar(ctx, args[0] || {});
      }
      default: throw new Error('Recurso de prévia desconhecido: ' + nome);
    }
  },
};

// ================= imagens =================
const IMG_GRUPOS = [
  { id: 'interface', nome: 'Interface', descricao: 'Telas, menus e janelas (romfs\\Layout\\*.arc) — onde fica a maior parte do texto desenhado' },
  { id: 'minijogo', nome: 'Minijogos', descricao: 'Desert Island Escape, Puzzle League e outros (romfs\\MiniGame*)' },
  { id: 'outros', nome: 'Outros .arc', descricao: 'Demais pacotes .arc do jogo' },
  { id: 'placas', nome: 'Placas', descricao: 'Modelos com texto em inglês (*_US_ENG.bcres): placas, cartazes, livros' },
  { id: 'modelos', nome: 'Modelos 3D', descricao: 'Texturas dos modelos (.bcres)' },
  { id: 'fonte', nome: 'Fontes', descricao: 'Fontes do jogo (romfs\\Font\\*.bcfnt)' },
  { id: 'icone', nome: 'Ícone e banner', descricao: 'Ícones de romfs\\GameIcon (vão no patch) e o ícone/banner do menu HOME (exefs: só para ver)' },
];
function grupoImagem(rel) {
  const r = rel.toLowerCase();
  if (r.startsWith('exefs/') || r.startsWith('romfs/gameicon/')) return 'icone';
  if (r.endsWith('.bcfnt')) return 'fonte';
  if (r.endsWith('.bcres')) return /_us_eng\.bcres$/.test(r) ? 'placas' : 'modelos';
  if (r.startsWith('romfs/layout/')) return 'interface';
  if (r.startsWith('romfs/minigame')) return 'minijogo';
  return 'outros';
}
const pastaDe = (rel) => rel.split('/').slice(0, -1).join('/');
function arquivosDeImagem(ctx) {
  const r = [];
  for (const rel of ctx.arquivos()) {
    const low = rel.toLowerCase();
    if (low.endsWith('.arc')) {
      // as texturas BCLIM de dentro do pacote (que pode estar comprimido em LZ11)
      let b; try { b = ctx.lerOriginal(rel); if (!darc.detectar(rel, b) && lz11.detectar(rel, b)) b = lz11.abrir(b); } catch { continue; }
      if (!darc.detectar(rel, b)) continue;
      let lista; try { lista = darc.listar(b); } catch { continue; }
      for (const a of lista) if (/\.bclim$/i.test(a.nome)) r.push({ vpath: rel + '::' + a.nome, grupo: grupoImagem(rel), filtro: pastaDe(rel) });
    } else if (/\.(bcres|bcfnt)$/.test(low) || (low.startsWith('romfs/gameicon/') && /\.(ctpk|icn)$/.test(low)) || low === 'exefs/icon.icn') {
      r.push({ vpath: rel, grupo: grupoImagem(rel), filtro: pastaDe(rel) });
    } else if (low === 'exefs/banner.bnr') {
      let b; try { b = ctx.lerOriginal(rel); } catch { continue; }
      if (banner.detectar(rel, b)) for (const p of banner.listar(b)) if (/\.bcres$/.test(p.nome)) r.push({ vpath: rel + '::' + p.nome, grupo: 'icone', filtro: 'exefs' });
    }
  }
  return r;
}

// ================= áudios =================
const AUD_GRUPOS = [
  { id: 'musica', nome: 'Músicas', descricao: 'Músicas em stream (romfs\\Sound\\stream\\STRM_BGM_*)' },
  { id: 'jingle', nome: 'Jingles', descricao: 'Vinhetas curtas (STRM_JIN_*)' },
  { id: 'efeito', nome: 'Efeitos', descricao: 'Efeitos sonoros em stream (STRM_SE_*)' },
];
const DIR_STREAM = 'romfs/Sound/stream';
function catalogoAudios(ctx) {
  return ctx.listar(DIR_STREAM).filter(n => /\.bcstm$/i.test(n)).map((n, i) => {
    const base = n.replace(/\.bcstm$/i, ''), p = base.split('_');
    const grupo = p[1] === 'JIN' ? 'jingle' : p[1] === 'SE' ? 'efeito' : 'musica';
    return { id: 'strm:' + base, nome: base.replace(/^STRM_(BGM|JIN|SE)_/, ''), grupo, filtro: p[2] || null, ordem: i, vpaths: [DIR_STREAM + '/' + n] };
  });
}

// ================= o plugin =================
module.exports = {
  id: 'acnl-welcome-amiibo', nome: 'Animal Crossing: New Leaf – Welcome amiibo', versao: '0.2.0', descricao: 'EUA',
  titleIds: ['0004000000198E00'],
  recursos: ['Textos (inglês, espanhol e francês)', 'Prévia com o balão do jogo', 'Artigos dos itens', 'Troca de .umsbt com o Nimbus', 'Imagens', 'Músicas (BCSTM)'],

  textos: {
    fontes: (arquivos) => arquivos.filter(r => (r.startsWith(SCRIPT) && /\.umsbt$/i.test(r)) || r === SWKBD_DE[idioma]),
    grupos: GRUPOS,
    // escondidas: mensagens só com códigos (escolhas, condições: nada para traduzir) e as teclas com { }
    grupoDe: (e) => (ehSwkbd(e.vpath) && temChaveSolta(e.original)) || (e.vpath !== ARTIGOS && soCodigo(e.original)) ? null : grupoDoArquivo(e.vpath),
    infoDe: (e) => {
      const q = quem(e.vpath), f = falanteDe(e), nota = notaDe(e);
      return { personagem: f, personalidade: q.personalidade, banco: bancoDe(e.vpath), caixa: caixaDe(e), ...(f ? { placa: placaDe(f) } : {}), ...(nota ? { nota } : {}) };
    },
    // 2º menu: nas Conversas, quem fala; nos outros grupos, o banco de texto
    filtro: {
      nome: 'Quem fala / banco', todos: 'Todos',
      valorDe: (e) => (grupoDoArquivo(e.vpath) === 'conversas' ? (falanteDe(e) || 'Outros') : bancoDe(e.vpath)),
    },
    // Ferramentas › Importar arquivos do jogo traduzidos: a tabela de artigos fica de fora (o projeto grava a dele)
    ignorarNaImportacao: (vpath) => (vpath === ARTIGOS ? 'a tabela de artigos fica com a do projeto (um, uma, o, a, uns, umas, os, as)' : null),
    notaArquivos: () => `Os textos são lidos da parte em ${U.NOME_IDIOMA[idioma].toLowerCase()} dos .umsbt (o idioma substituído, em Configurações do Plugin). `
      + 'Para trocar traduções com o Nimbus (Nuvem Tempesta), use o inglês: ele só lê e grava essa parte. A Str\\STR_Article fica de fora.',
    codigos: [
      { codigo: '{pagina}', nome: 'Novo balão', descricao: 'O texto continua num balão novo (o jogo espera o botão).' },
      { codigo: '{cor:importante}', nome: 'Cor', descricao: 'Começa um trecho colorido (azul: termos importantes). Feche com {/cor}. Outras cores: cidade, jogador, personagem, tweet, ilha.' },
      { codigo: '{/cor}', nome: 'Fim da cor', descricao: 'Volta à cor normal.' },
      { codigo: '{genero:o|a}', nome: 'Gênero', descricao: 'Masculino|feminino conforme o jogador. Ex.: Prefeit{genero:o|a}' },
      { codigo: '{jogador}', nome: 'Jogador', descricao: 'Nome do jogador.' },
      { codigo: '{cidade}', nome: 'Cidade', descricao: 'Nome da cidade.' },
      { codigo: '{pausa:8}', nome: 'Pausa', descricao: 'Pausa na escrita, em quadros (60 = 1 segundo).' },
    ],
    prefixos: [ARTIGO],
    referencias: (e, ctx) => U.referencias(ctx.bytes(), e.id, idioma),
    exportacao: { txt: exportacaoTxt, json: exportacaoJson, planilha: exportacaoPlanilha },
    previa,
  },

  imagens: { grupos: IMG_GRUPOS, filtro: { nome: 'Pasta', todos: 'Todas as pastas' }, arquivos: arquivosDeImagem },

  audios: { grupos: AUD_GRUPOS, filtro: { nome: 'Lugar', todos: 'Todos', grupos: ['musica'] }, catalogo: catalogoAudios },

  configuracoes: [
    { id: 'idioma', nome: 'Idioma substituído pela tradução', tipo: 'opcoes', padrao: 'en',
      opcoes: [{ valor: 'en', nome: 'Inglês' }, { valor: 'es', nome: 'Espanhol' }, { valor: 'fr', nome: 'Francês' }],
      descricao: 'Só este idioma recebe a tradução (é o texto "Original" da aba Textos); os outros dois ficam como estão e aparecem como referência. O 3DS precisa estar configurado nesse idioma. Para trocar traduções com o Nimbus (Nuvem Tempesta), use o inglês.' },
    { id: 'limiteFrase', nome: 'Frase da largura máxima do balão', tipo: 'texto', padrao: LIMITE_PADRAO,
      descricao: 'Na prévia dos textos que não são balão (interface, mural, cartas), o limite de cada linha é a largura desta frase ou a da linha mais longa do original (a maior). Nos balões vale a largura do jogo: 320 px.' },
  ],

  aoMudarConfiguracao(id, valor, { projeto }) { if (id === 'idioma') { idioma = U.idiomaDe(projeto.dados.configPlugin); avisouIdioma = false; } },

  // aviso no SALVAR (uma vez por sessão): com a tradução fora do inglês, o Nimbus não lê o patch
  avisosDoPatch({ projeto }) {
    const r = [];
    // teclado traduzido em outro idioma (antes da troca do idioma substituído): continua indo para o patch
    const ed = (projeto && projeto.dados && projeto.dados.edicoes) || {};
    for (const [lg, rel] of Object.entries(SWKBD_DE)) if (lg !== idioma && ed[rel]) r.push(`O teclado em ${U.NOME_IDIOMA[lg].toLowerCase()} (${rel.split('/').slice(-2).join('\\')}) tem tradução no projeto e continua indo para o patch, mas o idioma substituído agora é o ${U.NOME_IDIOMA[idioma].toLowerCase()}. Se não quiser, abra o arquivo na aba Arquivos e use "Desfazer alterações".`);
    if (idioma === 'en' || avisouIdioma) return r;
    avisouIdioma = true;
    return [...r, `A tradução está na parte em ${U.NOME_IDIOMA[idioma].toLowerCase()} dos .umsbt. O Nimbus (Nuvem Tempesta) só lê a parte em inglês: para trocar traduções com ele, mude o idioma substituído para inglês em Configurações do Plugin.`];
  },

  // na primeira abertura: a tabela de artigos em português (pode ser mudada depois na aba Textos)
  aoAbrir(api) {
    idioma = U.idiomaDe(api.projeto.dados.configPlugin);
    if (api.marca('artigos') || !api.existeOriginal(ARTIGOS)) return;
    if (!Object.keys(api.textos.edicoes(ARTIGOS)).length) api.textos.salvar(ARTIGOS, TABELA_ARTIGOS);
    api.marca('artigos', true);
  },

  ajuda: [
    { titulo: 'Textos do Animal Crossing', texto: 'Os textos ficam em romfs\\Script, em arquivos .umsbt com inglês, espanhol e francês. A tradução substitui um idioma só — inglês (padrão), espanhol ou francês, em Configurações do Plugin; o 3DS precisa estar nesse idioma. Os outros dois ficam como estão e aparecem em "Referência".\nGrupos: Conversas (Talk), Interface (Str e o teclado da tela de toque), Mural (Bbs), Cartas (MailN e MailR) e Outros. Nas Conversas, o 2º menu mostra quem fala (a personalidade dos moradores ou o personagem; nos arquivos de dois personagens, como Sable e Mabel, e nas conversas a três, quem fala em cada mensagem, pela marca de cena); nos outros grupos, o banco de texto (o arquivo).\nQuebre as linhas com Enter: o balão tem 320 px de largura e 3 linhas. Quando passa da largura, o jogo quebra a linha sozinho, no meio da palavra; a 4ª linha e o {pagina} abrem um balão novo.\nMensagens marcadas com "pode ficar como está": as listas dos arquivos _ASR, as palavras da busca de itens (STR_Item_name_search) e o texto provisório 翻訳不要.' },
    { titulo: 'Códigos de controle', texto: Codigos.GUIA.map(g => `${g.forma} — ${g.desc}${g.ex ? ' Ex.: ' + g.ex : ''}`).join('\n') + '\nGênero e plural podem ser usados mesmo onde o inglês não tem. Os códigos do funcionamento da cena ({cena:5}, {condicao:…}, {opcoes:…}) devem ficar como estão.' },
    { titulo: 'Artigos dos itens', texto: 'Em inglês, o jogo põe "a/an/the" antes do nome do item sozinho. Em português, cada nome de item (Str\\STR_Item_name e outros) tem a escolha "Artigo": Masculino (um/o), Feminino (uma/a), os plurais ou Sem artigo. Nas frases, {artigo:indefinido} e {artigo:definido} são trocados pelo artigo certo do item.\nA tabela Str\\STR_Article já vem com os artigos em português (um, uma, o, a, uns, umas, os, as).' },
    { titulo: 'Trabalhar junto com o Nimbus (Nuvem Tempesta)', texto: 'A troca de traduções é pelos próprios .umsbt, com a tradução na parte em INGLÊS (deixe o idioma substituído em inglês, o padrão).\nDo Estúdio para o Nimbus: faça o SALVAR e envie ao Nimbus a pasta <pasta de patch>\\0004000000198E00\\romfs\\Script (Arquivos › Importar traduções).\nDo Nimbus para o Estúdio: gere o patch no Nimbus, descompacte e use Ferramentas › Importar arquivos do jogo traduzidos (a pasta Script ou os arquivos). Cada mensagem casa pelo ID; se ela já tiver outra tradução no projeto, você escolhe uma vez para todas: manter a do projeto ou usar a do arquivo. A Str\\STR_Article fica de fora (vale a tabela do projeto).\nOs dois escrevem os códigos do mesmo jeito: ícones como {U+E008}, a chave do texto como {{ e os mesmos nomes de códigos.' },
    { titulo: 'Exportar e importar textos', texto: 'TXT: um arquivo só, com um bloco "#### banco" para cada banco de texto e as falas do banco embaixo, uma por linha (\\n = quebra de linha). Troque cada linha pela tradução, sem apagar nem juntar linhas.\nJSON: personalidade, banco, id, original, tradução e status de cada fala.\nPlanilha: uma aba por personalidade (e por personagem); colunas Banco, ID, Original, Tradução e Status.\nO ID é o rótulo da fala no banco; nos bancos sem rótulos, "#" e a posição da fala (contando do 0) — o mesmo ID da aba Textos.\nMensagens só com códigos (escolhas e condições das cenas) não aparecem: não há o que traduzir nelas.' },
    { titulo: 'Prévia', texto: 'O balão é montado pelo próprio layout do jogo (romfs\\Layout\\msgWin\\msg_win.arc), com as texturas e as cores dele (as editadas na aba Imagens valem), e o texto com a fonte Garden_msg_size16: branco com sombra, uma linha a cada 30 px, 320 px de largura, 3 linhas por balão.\nFala: o balão creme e marrom com a placa do nome (azul: morador, rosa: moradora, verde: personagem fixo). Sistema (objetos, máquinas, avisos): o balão azul-claro, sem placa, com o texto no meio. O menu "Balão" troca a caixa e mostra as outras cores do jogo.\nA linha que passa da largura é quebrada pelo jogo no meio da palavra: a prévia mostra onde e avisa. Nomes e números que o jogo preenche aparecem como exemplo (sublinhados). "Masc./sing." e "Fem./plural" mostram as formas de {genero}/{plural} e dos artigos.\nInterface, mural e cartas: uma faixa com a fonte e o limite da linha mais longa do original (ou da frase de Configurações do Plugin, se for maior).' },
    { titulo: 'Imagens e áudios', texto: 'Imagens: Interface (romfs\\Layout), Minijogos, Outros .arc, Placas (*_US_ENG.bcres), Modelos 3D, Fontes e Ícone e banner. O ícone e o banner do menu HOME ficam no exefs, fora do LayeredFS: só para ver.\nÁudios: as músicas, jingles e efeitos em stream (romfs\\Sound\\stream, BCSTM). Os sons do GardenSound.bcsar (efeitos e as vozes "animalês") ainda não são suportados.' },
  ],

  modulos: [U.formato, icone, banner],
};
