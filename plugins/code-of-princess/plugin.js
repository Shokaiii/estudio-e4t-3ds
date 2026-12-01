// Plugin: Code of Princess (EUA, v1.0) — Title ID 00040000000A2C00.
// Vindo do Estúdio Code of Princess (v0.7.0).
//
// Textos: todos ficam no exefs\code.bin (bloco de strings UTF-16 + ponteiros dos scripts das cenas).
//   - Falas (1.142), Interface (970) e Nomes (37); 2.310 textos internos (arquivos, vozes...) ficam escondidos.
//   - Quando a tradução não cabe, o code.bin aumenta e o exheader.bin é ajustado (os dois vão para o patch).
//   - Códigos: {opcao} marca cada opção de uma escolha (é o {0B} do jogo). O fim de fala ({08}) fica
//     escondido e é mantido sozinho.
// Prévia: balão e placa do nome (common_all_ui.rtx), retrato (romfs\bu\BUP_*.rani) e fonte script12.fnt.
'use strict';
const cb = require('./lib/codebin');
const { lerFonte } = require('./lib/fonte');
const { comporRetrato, pecasDoBalao } = require('./lib/balao');

const REL_CODE = 'exefs/code.bin';
const REL_EXH = 'exheader.bin';
const REL_FONTE = 'romfs/_spec_en/font/script12.fnt';
const REL_UI = 'romfs/_spec_en/rtex/ui/common_all_ui.rtx';
const DIR_BU = 'romfs/bu';
const GRUPO = { fala: 'falas', interface: 'interface', nome: 'nomes' };

// {0B} do jogo <-> {opcao} na tela
const paraTela = (t) => t.replace(/\{0B\}/g, '{opcao}');
const paraJogo = (t) => t.replace(/\{opcao\}/g, '{0B}');

// a inserção é feita duas vezes por SALVAR (code.bin e exheader.bin): guarda o último resultado
let ultimaInsercao = null;
function inserir(code, trad, exh) {
  const chave = JSON.stringify(trad) + '|' + code.length + '|' + (exh ? exh.length : 0);
  if (ultimaInsercao && ultimaInsercao.chave === chave && ultimaInsercao.code === code) return ultimaInsercao.r;
  const r = cb.inserir(code, trad, exh);
  ultimaInsercao = { chave, code, r };
  return r;
}

// ---------------- formato: textos do code.bin ----------------
const codebin = {
  id: 'codebin-cop', nome: 'Textos do code.bin (Code of Princess)', tipo: 'texto',
  detectar(nome, b) {
    if (nome !== 'code.bin' || b.length !== 4304896) return false;
    try { cb.conferir(b); return true; } catch { return false; }
  },
  ler(b) {
    const r = cb.extrair(b);
    return { entradas: r.entradas.filter(e => GRUPO[e.tipo]).map(e => ({
      id: e.id, rotulo: null, texto: paraTela(e.texto),
      info: { tipo: e.tipo, personagem: e.personagem || '', deduzido: !!e.deduzido, outros: e.outros || [], vozes: e.vozes || [],
        ordem: e.ordem ?? null, cena: e.cena ?? null, retrato: e.retrato || null, fim: e.fim || '', bytes: e.bytes, refs: e.refs },
    })) };
  },
  montar(b, traducoes, opcoes = {}) {
    const trad = {};
    for (const [id, t] of traducoes) trad[id] = paraJogo(t);
    const exh = opcoes.existeOriginal && opcoes.existeOriginal(REL_EXH) ? opcoes.lerOriginal(REL_EXH) : null;
    const r = inserir(b, trad, exh);
    if (!r.ok) throw new Error(r.erro);
    return { buf: r.buf, erros: r.avisos.map(a => ({ id: '*', erro: a })) };
  },
  validar(texto) {
    for (const m of texto.matchAll(/\{[^{}]*\}/g)) if (!/^\{(opcao|[0-9A-Fa-f]{2})\}$/.test(m[0])) return `código desconhecido ${m[0]} (use {opcao})`;
    const solto = texto.replace(/\{[^{}]*\}/g, '').search(/[{}]/);
    if (solto >= 0) return `"${texto.replace(/\{[^{}]*\}/g, '')[solto]}" solto`;
    for (const ch of texto) if (ch.codePointAt(0) > 0xFFFF) return `o jogo não aceita o caractere ${ch}`;
    return null;
  },
};

// ---------------- manipulador: exheader.bin (acompanha o code.bin) ----------------
const exheader = {
  id: 'exheader-cop', nome: 'exheader.bin (espaço extra para os textos)', origem: 'plugin',
  rels: [REL_EXH],                     // o SALVAR sempre confere este arquivo
  detectar: (rel) => rel === REL_EXH,
  gerar({ original, projeto, lerOriginal }) {
    const b = projeto.ler(`textos/${REL_CODE}.json`);
    if (!b) return null;
    const ent = JSON.parse(b.toString('utf8')).entradas || {};
    const trad = {};
    for (const [id, v] of Object.entries(ent)) trad[id] = paraJogo(v.texto);
    if (!Object.keys(trad).length) return null;
    const r = inserir(lerOriginal(REL_CODE), trad, original);
    if (!r.ok) throw new Error(r.erro);
    return r.exheader || null;       // só muda quando os textos não cabem no espaço original
  },
  importarDoPatch: () => true,       // é sempre recalculado a partir dos textos
  verificar: () => null,
};

// ---------------- prévia ----------------
const cache = new Map();
function guardado(chave, fn) { if (!cache.has(chave)) cache.set(chave, fn()); return cache.get(chave); }
let fonteAtual = null;

const previa = {
  script: 'previa.js',
  recurso(nome, args, ctx) {
    switch (nome) {
      case 'fonte':
        return guardado('fonte', () => ctx.existeOriginal(REL_FONTE) ? (fonteAtual = lerFonte(ctx.lerOriginal(REL_FONTE))) : null);
      case 'balao':
        return guardado('balao', () => ctx.existeOriginal(REL_UI) ? pecasDoBalao(ctx.lerOriginal(REL_UI)) : null);
      case 'limites':
        // largura e linhas máximas das falas originais (medidas com a fonte do jogo)
        return guardado('limites', () => {
          const f = fonteAtual || (ctx.existeOriginal(REL_FONTE) ? lerFonte(ctx.lerOriginal(REL_FONTE)) : null);
          if (!f) return { largura: 300, linhas: 3 };
          const larg = (l) => { let w = 0; for (const ch of l.replace(/\{[^{}]*\}/g, '')) { const g = f.glifos[ch] || f.glifos['?']; w += g ? g.w : 0; } return w; };
          let w = 0, n = 0;
          for (const e of cb.extrair(ctx.lerOriginal(REL_CODE)).entradas) {
            if (e.tipo !== 'fala') continue;
            const ls = e.texto.split('\n'); n = Math.max(n, ls.length); for (const l of ls) w = Math.max(w, larg(l));
          }
          return { largura: w || 300, linhas: n || 3 };
        });
      case 'retrato': {
        const bup = Number(args[0]), expr = args[1] == null ? null : Number(args[1]);
        if (!Number.isInteger(bup) || bup < 1 || bup > 99) return null;
        const k = 'retrato:' + bup + ':' + expr;
        if (cache.has(k)) return cache.get(k);
        const pref = `BUP_${String(bup).padStart(2, '0')}_`;
        const arq = ctx.listar(DIR_BU).find(f => f.toUpperCase().startsWith(pref) && f.toLowerCase().endsWith('.rani'));
        let r = null;
        if (arq) { r = comporRetrato(ctx.lerOriginal(`${DIR_BU}/${arq}`), expr); if (r) r.arquivo = arq; }
        cache.set(k, r);
        return r;
      }
      default: throw new Error('Recurso de prévia desconhecido: ' + nome);
    }
  },
};

module.exports = {
  id: 'code-of-princess', nome: 'Code of Princess', versao: '0.1.0', descricao: 'EUA, v1.0',
  titleIds: ['00040000000A2C00'],
  recursos: ['Textos (code.bin)', 'Prévia do balão'],

  textos: {
    fontes: [REL_CODE],
    grupos: [{ id: 'falas', nome: 'Falas' }, { id: 'interface', nome: 'Interface' }, { id: 'nomes', nome: 'Nomes' }],
    grupoDe: (e) => (e.info && GRUPO[e.info.tipo]) || null,
    filtro: {
      nome: 'Personagem', todos: 'Todos os personagens', grupos: ['falas'],
      valorDe: (e) => { const p = e.info && e.info.personagem; return p ? p : 'Sem nome'; },
    },
    // falas na ordem do jogo; interface e nomes na ordem em que estão no code.bin
    ordem: (a, b) => (a.info.ordem ?? 1e9) - (b.info.ordem ?? 1e9) || a.id.localeCompare(b.id),
    codigos: [{ codigo: '{opcao}', nome: 'Opção de escolha', descricao: 'Marca o começo de cada opção numa escolha (o jogo mostra o cursor ali). Use uma vez por opção.' }],
    previa,
  },

  ferramentas: { planilhaXlsx: true },

  ajuda: [
    { titulo: 'Textos do Code of Princess', texto: 'Todos os textos ficam no exefs\\code.bin: Falas (as conversas das cenas, na ordem do jogo), Interface (menus, missões, itens) e Nomes (personagens).\nQuebre as linhas com Enter, como no original: o jogo não quebra sozinho. A prévia mostra a largura limite (a da fala original mais larga) e avisa se passar.' },
    { titulo: 'Códigos', texto: '{opcao} marca o começo de cada opção de uma escolha (só aparece na escolha final do jogo).\nO fim de cada fala (o jogo espera o botão) é mantido sozinho e não aparece no texto.' },
    { titulo: 'Espaço no code.bin', texto: 'O bloco de textos do code.bin não tem folga. Quando a tradução não cabe, o programa aumenta o code.bin e ajusta o exheader.bin — os dois vão juntos para o patch. Copie a pasta do Title ID inteira para o cartão SD.' },
    { titulo: 'Prévia', texto: 'A prévia usa os arquivos do próprio jogo: o balão e a placa do nome, o retrato de quem fala (na expressão do roteiro; ‹ › mostra as outras) e a fonte script12.fnt, que já tem todos os acentos do português.' },
  ],

  modulos: [codebin, exheader],
};
