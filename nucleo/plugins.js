// Plugins: particularidades de cada jogo (veja plugins\LEIA-ME.md).
//   plugins\<nome>.js            plugin de um arquivo só
//   plugins\<nome>\plugin.js     plugin com mais arquivos (módulos próprios, prévia, códigos...)
// Cada plugin declara os Title IDs que atende; ao abrir um projeto, o programa escolhe o plugin por eles.
// Sem plugin, o projeto abre no modo genérico (só a aba Arquivos).
'use strict';
const fs = require('fs');
const path = require('path');
const { ehTitleId } = require('./jogo');

function carregarUm(caminho) {
  delete require.cache[require.resolve(caminho)];
  const p = require(caminho);
  if (!p || typeof p !== 'object') throw new Error('o arquivo não exporta um plugin');
  if (!p.id || typeof p.id !== 'string') throw new Error('falta o campo "id"');
  if (!p.nome || typeof p.nome !== 'string') throw new Error('falta o campo "nome"');
  const ids = (Array.isArray(p.titleIds) ? p.titleIds : []).map(t => String(t).toUpperCase());
  if (!ids.length) throw new Error('falta a lista "titleIds"');
  const invalido = ids.find(t => !ehTitleId(t));
  if (invalido) throw new Error('Title ID inválido: ' + invalido);
  return { modulo: p, info: { id: p.id, nome: p.nome, versao: String(p.versao || '1.0.0'), titleIds: ids, recursos: Array.isArray(p.recursos) ? p.recursos.map(String) : [], descricao: p.descricao ? String(p.descricao) : '' } };
}

function criar(pasta) {
  let lista = [];      // [{ info, modulo, arquivo }]
  let erros = [];      // [{ arquivo, erro }]

  function recarregar() {
    lista = []; erros = [];
    if (!fs.existsSync(pasta)) return listar();
    for (const ent of fs.readdirSync(pasta, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      let arquivo = null;
      if (ent.isFile() && /\.js$/i.test(ent.name)) arquivo = path.join(pasta, ent.name);
      else if (ent.isDirectory() && fs.existsSync(path.join(pasta, ent.name, 'plugin.js'))) arquivo = path.join(pasta, ent.name, 'plugin.js');
      if (!arquivo) continue;
      const rel = path.relative(pasta, arquivo);
      try {
        const { modulo, info } = carregarUm(arquivo);
        const repetido = lista.find(x => x.info.id === info.id);
        if (repetido) throw new Error(`id "${info.id}" repetido (já usado por ${repetido.arquivo})`);
        const conflito = lista.find(x => x.info.titleIds.some(t => info.titleIds.includes(t)));
        if (conflito) throw new Error(`Title ID já atendido pelo plugin "${conflito.info.nome}"`);
        info.pasta = path.dirname(rel).split(path.sep).join('/');      // '.' para plugin de um arquivo só
        lista.push({ info, modulo, arquivo: rel });
      } catch (e) { erros.push({ arquivo: rel, erro: e.message }); }
    }
    return listar();
  }

  const listar = () => ({ plugins: lista.map(x => ({ ...x.info, arquivo: x.arquivo })), erros: erros.slice() });
  const paraTitleId = (tid) => { const x = lista.find(p => p.info.titleIds.includes(String(tid).toUpperCase())); return x ? { info: x.info, modulo: x.modulo } : null; };

  recarregar();
  return { recarregar, listar, paraTitleId };
}

module.exports = { criar };
