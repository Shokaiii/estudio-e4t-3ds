// Configurações do Programa e lista de projetos recentes.
// Ficam dentro da pasta do programa, em dados\ (fora do GitHub):
//   dados\config.json     cor principal, tema, porcentagem na aba Textos, últimas pastas usadas
//   dados\recentes.json   até 10 projetos abertos recentemente
'use strict';
const fs = require('fs');
const path = require('path');

const COR_PADRAO = '#C93A33';
const MAX_RECENTES = 10;
const PADRAO = { cor: COR_PADRAO, tema: 'auto', porcentagemNaAba: true, pastas: {} };

function criar(pastaDados) {
  const arq = (n) => path.join(pastaDados, n);
  function ler(n, padrao) {
    try { return JSON.parse(fs.readFileSync(arq(n), 'utf8')); } catch { return padrao; }
  }
  function gravar(n, obj) {
    fs.mkdirSync(pastaDados, { recursive: true });
    const tmp = arq(n) + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 1), 'utf8');
    fs.renameSync(tmp, arq(n));
  }

  const corValida = (c) => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);

  function config() {
    const c = { ...PADRAO, ...ler('config.json', {}) };
    if (!corValida(c.cor)) c.cor = COR_PADRAO;
    if (!['auto', 'claro', 'escuro'].includes(c.tema)) c.tema = 'auto';
    if (!c.pastas || typeof c.pastas !== 'object') c.pastas = {};
    return c;
  }
  function mudarConfig(parcial) {
    const c = config();
    if ('cor' in parcial) { if (!corValida(parcial.cor)) throw new Error('Cor inválida.'); c.cor = parcial.cor.toUpperCase(); }
    if ('tema' in parcial) c.tema = ['auto', 'claro', 'escuro'].includes(parcial.tema) ? parcial.tema : 'auto';
    if ('porcentagemNaAba' in parcial) c.porcentagemNaAba = !!parcial.porcentagemNaAba;
    if (parcial.pastas) c.pastas = { ...c.pastas, ...parcial.pastas };
    gravar('config.json', c);
    return c;
  }

  const recentes = () => { const r = ler('recentes.json', []); return Array.isArray(r) ? r.filter(x => x && x.caminho).slice(0, MAX_RECENTES) : []; };
  const igual = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
  // item: { caminho (ou arquivo), nome, titleId, salvo }
  function lembrar(item) {
    const caminho = item.caminho || item.arquivo;
    if (!caminho) throw new Error('Projeto sem caminho.');
    const r = recentes().filter(x => !igual(x.caminho, caminho));
    r.unshift({ caminho: path.resolve(caminho), nome: item.nome, titleId: item.titleId, salvo: item.salvo || null });
    gravar('recentes.json', r.slice(0, MAX_RECENTES));
  }
  function esquecer(caminho) { gravar('recentes.json', recentes().filter(x => !igual(x.caminho, caminho))); }

  return { config, mudarConfig, recentes, lembrar, esquecer };
}

module.exports = { criar, COR_PADRAO, MAX_RECENTES };
