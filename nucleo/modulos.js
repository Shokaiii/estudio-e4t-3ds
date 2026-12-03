// Registro dos módulos.
//
// Há dois tipos:
//  - FORMATOS: sabem ler e recriar um tipo de arquivo. Cada um declara "tipo":
//      'texto'      ler(b) -> { entradas: [{ id, rotulo, texto }] } · montar(b, Map(id -> texto)) -> { buf, erros } · validar(texto, { id, vpath, ... })
//      'imagem'     abrir(b) -> { texturas: [{ i, nome, W, H, formato, problema? }] } · ler(ctx, t) -> { W, H, rgba } · montar(ctx, Map(i -> img))
//      'audio'      info(b) -> { codec, taxa, canais, amostras, duracao, laco, problema? } · decodificar(b) -> { canais: [Float32Array], taxa }
//                   codificar(original, canais) -> Buffer   (canais já na taxa e no número de canais do original)
//      'conteiner'  listar(b) -> [{ nome, tamanho }] · extrair(b, nome) · substituir(b, Map(nome -> Buffer))
//                   parcial? { detectar(nome), listar(io), extrair(io, nome) }: pacote grande lido aos pedaços (nucleo\arvore.js)
//      'envelope'   abrir(b) -> Buffer · fechar(Buffer) -> Buffer   (ex.: compressão; não vira pasta na árvore)
//    e sempre: id, nome, detectar(nome, bytes), extensoes? (para a árvore saber o que pode ser aberto)
//  - MANIPULADORES: cuidam de um arquivo do jogo inteiro na hora do SALVAR (detectar, gerar,
//    importarDoPatch, verificar). O manipulador geral "arvore" (nucleo\arvore.js) usa os formatos;
//    um plugin pode trazer manipuladores próprios para casos especiais (ex.: textos dentro do code.bin).
//
// De onde vêm: modulos\*.js (gerais) e plugin.modulos (exclusivos do jogo, com prioridade).
// Arquivos de modulos\lib\ são bibliotecas usadas pelos módulos e não entram no registro.
'use strict';
const fs = require('fs');
const path = require('path');

const TIPOS_FORMATO = ['texto', 'imagem', 'audio', 'conteiner', 'envelope'];
const valido = (m) => m && typeof m === 'object' && typeof m.id === 'string' && typeof m.detectar === 'function';
const ehFormato = (m) => valido(m) && TIPOS_FORMATO.includes(m.tipo);
const ehManipulador = (m) => valido(m) && typeof m.gerar === 'function';

function carregarPasta(pasta) {
  const lista = [], erros = [];
  if (!fs.existsSync(pasta)) return { lista, erros };
  for (const nome of fs.readdirSync(pasta).filter(n => /\.js$/i.test(n)).sort()) {
    try {
      const m = require(path.join(pasta, nome));
      // arquivos que não são módulos (ex.: uma biblioteca esquecida fora de lib\) são ignorados
      if (ehFormato(m) || ehManipulador(m)) lista.push({ ...m, origem: 'modulos/' + nome });
    } catch (e) { erros.push({ arquivo: 'modulos/' + nome, erro: e.message }); }
  }
  return { lista, erros };
}

function criar({ pasta, plugin }) {
  const gerais = carregarPasta(pasta);
  const doPlugin = (plugin && Array.isArray(plugin.modulos) ? plugin.modulos : []).filter(m => ehFormato(m) || ehManipulador(m)).map(m => ({ ...m, origem: 'plugin' }));
  const ids = new Set(doPlugin.map(m => m.id));
  const todos = [...doPlugin, ...gerais.lista.filter(m => !ids.has(m.id))];
  const manipuladores = todos.filter(ehManipulador);
  const formatos = todos.filter(m => !ehManipulador(m) && ehFormato(m));
  const tenta = (m, ...a) => { try { return !!m.detectar(...a); } catch { return false; } };
  return {
    manipuladores, formatos, erros: gerais.erros,
    get lista() { return [...manipuladores, ...formatos]; },
    // o manipulador geral (arvore) entra por último: os do plugin têm prioridade
    // (o mesmo objeto é guardado: substitui um anterior com o mesmo id)
    adicionarManipulador(m) { const i = manipuladores.findIndex(x => x.id === m.id); if (i >= 0) manipuladores.splice(i, 1); manipuladores.push(m); },
    porId: (id) => manipuladores.find(m => m.id === id) || formatos.find(m => m.id === id) || null,
    // manipulador de um arquivo do jogo (SALVAR, incorporação)
    paraArquivo: (rel, original) => manipuladores.find(m => tenta(m, rel, original)) || null,
    // formato de um arquivo (nome = nome do arquivo, bytes = conteúdo)
    envelopePara: (nome, b) => formatos.find(m => m.tipo === 'envelope' && tenta(m, nome, b)) || null,
    formatoPara: (nome, b) => formatos.find(m => m.tipo !== 'envelope' && tenta(m, nome, b)) || null,
    // extensões que costumam ser pacotes (a árvore mostra a setinha para abrir)
    extensoesConteiner: () => [...new Set(formatos.filter(m => m.tipo === 'conteiner').flatMap(m => m.extensoes || []))],
  };
}

module.exports = { criar, ehFormato, ehManipulador, TIPOS_FORMATO };
