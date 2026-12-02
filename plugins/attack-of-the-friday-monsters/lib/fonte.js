// Fonte do AotFM (kk_KN_Font.bcfnt, usada por todos os layouts e pelo balão das falas). Há duas cópias
// iguais: lyt\title.arc e lyt\sub_screen.bin › 00.arc.
// Ela não tem letras acentuadas. Na primeira abertura do projeto, o plugin desenha as letras do
// português (acento da própria fonte sobre a letra base) nas células do cirílico, que o jogo não usa,
// e guarda essas folhas como imagens editadas da fonte (dá para redesenhar na aba Imagens).
// No SALVAR, o formato "fonte-aotfm" grava as folhas e aponta os códigos novos para essas células,
// com a largura da letra base (bcfnt.remapear). A fonte não cresce (só um bloco CMAP a mais).
'use strict';
const bcfnt = require('../../../modulos/bcfnt');

const NOME = 'kk_KN_Font.bcfnt';
const FONTES = ['romfs/gkk/lyt/title.arc::font/kk_KN_Font.bcfnt', 'romfs/gkk/lyt/sub_screen.bin::00.arc::font/kk_KN_Font.bcfnt'];
const LETRAS = 'áàâãéêíóôõúüçÁÀÂÃÉÊÍÓÔÕÚÜÇªº';
const DOADORES = [...'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюяЁё'];
const MARCA = 'fonte-pt-1';

// letras compostas sobre a fonte original (folhas: k -> imagem; por padrão as originais)
function compor(buf, folhas) {
  const ctx = bcfnt.abrir(buf);
  return bcfnt.comporAcentos(buf, folhas || ((k) => bcfnt.ler(ctx, ctx.texturas[k])), LETRAS, DOADORES);
}
const cacheItens = new WeakMap();
function itensDe(buf) { if (!cacheItens.has(buf)) cacheItens.set(buf, compor(buf).itens); return cacheItens.get(buf); }
// folhas que recebem as letras novas
const folhasDasLetras = (buf) => { const f = bcfnt.lerFonte(buf); return new Set(itensDe(buf).map(it => bcfnt.celula(f, it.glifo).folha)); };

// formato da fonte: igual ao bcfnt geral, mas o SALVAR também aponta os códigos das letras novas
// (só as que estão em folhas editadas: se a folha voltar à original, a letra sai junto)
const formato = {
  id: 'fonte-aotfm', nome: 'Fonte BCFNT (com as letras do português)', tipo: 'imagem', extensoes: ['.bcfnt'],
  detectar: (nome, b) => nome === NOME && bcfnt.detectar(nome, b),
  abrir: (b) => bcfnt.abrir(b),
  ler: (ctx, t) => bcfnt.ler(ctx, t),
  montar(ctx, trocas) {
    const buf = bcfnt.montar(ctx, trocas), f = ctx.fonte;
    const itens = itensDe(ctx.buf).filter(it => trocas.has(bcfnt.celula(f, it.glifo).folha));
    return bcfnt.remapear(buf, itens);
  },
};

// aoAbrir: na primeira vez, deixa as folhas com as letras novas como edição das duas cópias
function preparar(api, png) {
  if (api.marca(MARCA)) return 0;
  let n = 0;
  for (const vp of FONTES) {
    let buf; try { buf = api.ler(vp); } catch { continue; }
    const ctx = bcfnt.abrir(buf);
    const r = compor(buf, (k) => { const e = api.imagens.editada(vp, k); return e ? png.lerPng(e) : bcfnt.ler(ctx, ctx.texturas[k]); });
    for (const [k, img] of r.folhas) { api.imagens.importar(vp, k, png.gravarPng(img)); n++; }
  }
  api.marca(MARCA, true);
  return n;
}

// para a prévia: a fonte como vai ficar (folhas editadas + códigos novos), com o atlas só do alfa
function carregarParaPrevia(ctxPrevia) {
  const vp = FONTES[0];
  let buf; try { buf = ctxPrevia.ler(vp); } catch { return null; }
  const ctx = bcfnt.abrir(buf), trocas = new Map();
  for (const t of ctx.texturas) { const e = ctxPrevia.texturaEditada(vp, t.i); if (e) trocas.set(t.i, e); }
  const final = trocas.size ? formato.montar(ctx, trocas) : buf;
  const c2 = bcfnt.abrir(final), f = c2.fonte, L = bcfnt.lerLarguras(final);
  const W = f.W, H = f.H * f.folhas, alfa = new Uint8Array(W * H);
  for (const t of c2.texturas) {
    const img = bcfnt.ler(c2, t);
    for (let y = 0; y < f.H; y++) for (let x = 0; x < f.W; x++) alfa[(t.i * f.H + y) * W + x] = img.rgba[(y * img.W + x) * 4 + 3];
  }
  return {
    info: { celula: f.celula, colunas: f.colunas, linhas: f.linhas, porFolha: f.porFolha, folhas: f.folhas, W: f.W, H: f.H,
      ascendente: L.ascendente || f.base, altura: L.altura || f.celula[1], alter: L.alter, padrao: L.padrao },
    mapa: [...f.mapa], larg: L.larg, alfa,
  };
}

module.exports = { NOME, FONTES, LETRAS, DOADORES, MARCA, formato, preparar, carregarParaPrevia, folhasDasLetras, compor };
