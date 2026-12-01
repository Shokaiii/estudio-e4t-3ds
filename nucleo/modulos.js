// Registro dos módulos de formato de arquivo.
// Um módulo "manipulador" sabe ler, modificar e recriar um tipo de arquivo do jogo. Ele vem de:
//   modulos\*.js                 formatos gerais (os que exportam "id" e "detectar")
//   plugin.modulos               formatos exclusivos de um jogo (têm prioridade sobre os gerais)
// Arquivos de modulos\ que não exportam "id" e "detectar" (ex.: png.js, smdh.js) são bibliotecas,
// usadas por outros módulos, e não entram no registro.
//
// Contrato de um manipulador (as abas usam mais funções, definidas nas próximas etapas):
//   id: 'msbt'                       identificador único
//   nome: 'Textos MSBT'
//   detectar(rel, original) -> bool    reconhece o arquivo (rel = caminho no jogo, original = bytes)
//   importarDoPatch({ rel, original, patch, projeto }) -> bool
//        lê um arquivo que já estava na pasta de patch e guarda no projeto o que ele tem de diferente
//        do original (ex.: textos traduzidos). Devolve true se o arquivo passou a ser do projeto.
//   gerar({ rel, original, projeto }) -> Buffer | null
//        recria o arquivo com as alterações do projeto. null = sem alterações (sai do patch).
//   verificar?({ rel, original }) -> string | null
//        ida e volta: ler e remontar sem alterar deve devolver os mesmos bytes. Devolve o problema ou null.
'use strict';
const fs = require('fs');
const path = require('path');

const ehManipulador = (m) => m && typeof m === 'object' && typeof m.id === 'string' && typeof m.detectar === 'function';

function carregarPasta(pasta) {
  const lista = [], erros = [];
  if (!fs.existsSync(pasta)) return { lista, erros };
  for (const nome of fs.readdirSync(pasta).filter(n => /\.js$/i.test(n)).sort()) {
    try {
      const m = require(path.join(pasta, nome));
      if (ehManipulador(m)) lista.push({ ...m, origem: 'modulos/' + nome });
    } catch (e) { erros.push({ arquivo: 'modulos/' + nome, erro: e.message }); }
  }
  return { lista, erros };
}

function criar({ pasta, plugin }) {
  const gerais = carregarPasta(pasta);
  const doPlugin = (plugin && Array.isArray(plugin.modulos) ? plugin.modulos : []).filter(ehManipulador).map(m => ({ ...m, origem: 'plugin' }));
  const ids = new Set(doPlugin.map(m => m.id));
  const lista = [...doPlugin, ...gerais.lista.filter(m => !ids.has(m.id))];
  return {
    lista,
    erros: gerais.erros,
    porId: (id) => lista.find(m => m.id === id) || null,
    // primeiro módulo que reconhece o arquivo (os do plugin vêm antes)
    paraArquivo(rel, original) {
      for (const m of lista) { try { if (m.detectar(rel, original)) return m; } catch {} }
      return null;
    },
  };
}

module.exports = { criar, ehManipulador };
