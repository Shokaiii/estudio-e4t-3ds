// Geração da pasta de patch (botão SALVAR), incorporação do patch que já existia e verificação ao abrir.
// Toda gravação passa pela regra das pastas (nucleo\pastas.js).
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const sha1 = (buf) => crypto.createHash('sha1').update(buf).digest('hex');
const iguais = (a, b) => !!a && !!b && a.length === b.length && a.equals(b);
const pausa = () => new Promise(r => setImmediate(r));

// ---------------------------------------------------------------------------------------------
// Incorporação: arquivos que estão na pasta de patch e o projeto ainda não gerencia.
//  - Se algum módulo entende o arquivo, ele traz para o projeto o que estiver diferente do original
//    (ex.: textos traduzidos) e o arquivo passa a ser do projeto.
//  - Se nenhum módulo entende, o arquivo fica na pasta intocado e nunca é apagado (patch.externos).
// Roda ao criar o projeto e a cada abertura (assim, quando surgir um módulo novo, o que ele entende
// é incorporado na próxima vez que o projeto for aberto).
function incorporar({ projeto, pastas, modulos }) {
  const d = projeto.dados;
  const { arquivos, outros } = pastas.listarPatch();
  const importados = [], externos = [], erros = [];
  for (const rel of arquivos) {
    if (d.arquivos[rel] || d.patch.gerados[rel]) continue;
    let m = null;
    try {
      if (pastas.existeOriginal(rel)) {
        const original = pastas.lerOriginal(rel);
        m = modulos.paraArquivo(rel, original);
        if (m && typeof m.importarDoPatch === 'function') {
          const patch = pastas.lerPatch(rel);
          if (m.importarDoPatch({ rel, original, patch, projeto })) {
            importados.push(rel);
            projeto.alterar(dd => { dd.arquivos[rel] = { modulo: m.id }; dd.patch.gerados[rel] = sha1(patch); });
            continue;
          }
        }
      }
    } catch (e) { erros.push({ rel, erro: `${m ? m.nome || m.id : 'módulo'}: ${e.message}` }); }
    externos.push(rel);
  }
  const todosExternos = [...externos, ...outros.map(r => '(fora do LayeredFS) ' + r)].sort();
  if (JSON.stringify(todosExternos) !== JSON.stringify(d.patch.externos)) projeto.alterar(dd => { dd.patch.externos = todosExternos; });
  return { importados, externos: todosExternos, erros };
}

// ---------------------------------------------------------------------------------------------
// SALVAR: grava o .e4t e gera no patch todos os arquivos alterados, sempre a partir do ORIGINAL.
// Arquivo sem alterações (ou com a alteração desfeita) é apagado do patch — só os que o projeto gerencia.
function salvar({ projeto, pastas, modulos }) {
  const d = projeto.dados;
  const r = { gravados: [], apagados: [], iguais: 0, erros: [], avisos: [] };
  // manipuladores que cuidam sempre de certos arquivos (ex.: o exheader.bin que acompanha o code.bin);
  // com "prioridade: true" eles passam na frente da árvore para aquele arquivo
  const fixos = new Map();
  for (const m of modulos.manipuladores || []) for (const rel of (Array.isArray(m.rels) ? m.rels : [])) if (pastas.existeOriginal(rel)) fixos.set(rel, m);
  const lista = [...new Set([...Object.keys(d.arquivos), ...Object.keys(d.patch.gerados), ...fixos.keys()])].sort();
  const gerados = { ...d.patch.gerados };
  for (const rel of lista) {
    // manipulador fixo com "prioridade": cuida do arquivo mesmo quando ele também foi editado pela árvore
    // (ex.: o code.bin do New Love Plus+, que junta os textos e uma correção na rotina de quebra de linha)
    const fixo = fixos.get(rel);
    const info = (fixo && fixo.prioridade ? { modulo: fixo.id } : null) || d.arquivos[rel] || (fixo ? { modulo: fixo.id } : null);
    const m = info ? modulos.porId(info.modulo) : null;
    try {
      if (info && !m) throw new Error(`o módulo "${info.modulo}" não está disponível (o plugin foi removido?). O arquivo do patch não foi mexido.`);
      let novo = null;
      if (m) {
        const original = pastas.lerOriginal(rel);
        m.ultimosErros = null;
        novo = m.gerar({ rel, original, projeto, lerOriginal: (r) => pastas.lerOriginal(r) });
        if (Array.isArray(m.ultimosErros)) r.avisos.push(...m.ultimosErros);
        if (novo && iguais(novo, original)) novo = null;
      }
      if (!novo) {
        if (pastas.apagar(rel)) r.apagados.push(rel);
        delete gerados[rel];
      } else {
        if (iguais(pastas.lerPatch(rel), novo)) r.iguais++;
        else { pastas.gravar(rel, novo); r.gravados.push(rel); }
        gerados[rel] = sha1(novo);
      }
    } catch (e) { r.erros.push({ rel, erro: e.message }); }
  }
  projeto.alterar(dd => {
    dd.patch.gerados = gerados;
    dd.patch.salvo = new Date().toISOString();
    dd.patch.pendente = r.erros.length > 0;
  });
  projeto.salvarAgora();
  return r;
}

// ---------------------------------------------------------------------------------------------
// Verificação ao abrir (pode ser desligada nas Configurações do Projeto).
//   1. pasta do jogo: Title ID confere e os arquivos podem ser lidos
//   2. arquivos que o projeto gerencia: existem no jogo e passam na ida e volta do módulo
//   3. pasta de patch: o que o último SALVAR gerou continua lá, sem alterações feitas fora do programa
// progresso({ etapa, texto, atual, total }); cancelado() -> true interrompe.
async function verificar({ projeto, pastas, modulos, lerInfo, progresso = () => {}, cancelado = () => false }) {
  const d = projeto.dados;
  const problemas = [];
  let interrompida = false;
  const parar = () => { if (cancelado()) { interrompida = true; return true; } return false; };

  // 1. jogo
  progresso({ etapa: 1, texto: 'Conferindo a pasta do jogo extraído…', atual: 0, total: 0 });
  try {
    const info = lerInfo(pastas.jogo);
    if (info.titleId !== d.jogo.titleId) problemas.push({ tipo: 'erro', texto: `A pasta do jogo agora é de outro jogo (Title ID ${info.titleId}).` });
  } catch (e) { problemas.push({ tipo: 'erro', texto: e.message }); }
  const todos = [];
  const andar = async (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (parar()) return;
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) await andar(p);
      else if (ent.isFile()) { todos.push(p); if (todos.length % 200 === 0) { progresso({ etapa: 1, texto: 'Lendo a lista de arquivos do jogo…', atual: todos.length, total: 0 }); await pausa(); } }
    }
  };
  try { if (fs.existsSync(pastas.jogo)) await andar(pastas.jogo); } catch (e) { problemas.push({ tipo: 'erro', texto: 'Não consegui ler a pasta do jogo: ' + e.message }); }
  if (interrompida) return { problemas, interrompida, arquivosJogo: todos.length };

  // 2. arquivos gerenciados
  const gerenciados = Object.keys(d.arquivos).sort();
  for (let i = 0; i < gerenciados.length; i++) {
    if (parar()) return { problemas, interrompida, arquivosJogo: todos.length };
    const rel = gerenciados[i];
    progresso({ etapa: 2, texto: 'Conferindo os arquivos do projeto…', atual: i + 1, total: gerenciados.length, arquivo: rel });
    const m = modulos.porId(d.arquivos[rel].modulo);
    if (!m) { problemas.push({ tipo: 'erro', rel, texto: `O módulo "${d.arquivos[rel].modulo}" não está disponível (o plugin deste jogo foi removido?).` }); continue; }
    if (!pastas.existeOriginal(rel)) { problemas.push({ tipo: 'erro', rel, texto: 'O arquivo não existe mais na pasta do jogo.' }); continue; }
    if (typeof m.verificar === 'function') {
      try { const p = m.verificar({ rel, original: pastas.lerOriginal(rel) }); if (p) problemas.push({ tipo: 'erro', rel, texto: p }); }
      catch (e) { problemas.push({ tipo: 'erro', rel, texto: e.message }); }
    }
    await pausa();
  }

  // 3. pasta de patch
  const gerados = Object.entries(d.patch.gerados);
  let mexidos = 0;
  for (let i = 0; i < gerados.length; i++) {
    if (parar()) return { problemas, interrompida, arquivosJogo: todos.length };
    const [rel, hash] = gerados[i];
    progresso({ etapa: 3, texto: 'Conferindo a pasta de patch…', atual: i + 1, total: gerados.length, arquivo: rel });
    const atual = pastas.lerPatch(rel);
    if (!atual) { problemas.push({ tipo: 'aviso', rel, texto: 'Foi apagado da pasta de patch fora do programa.' }); mexidos++; }
    else if (sha1(atual) !== hash) { problemas.push({ tipo: 'aviso', rel, texto: 'Foi alterado na pasta de patch fora do programa.' }); mexidos++; }
    if (i % 20 === 0) await pausa();
  }
  // o próximo SALVAR gera de novo o que foi mexido
  if (mexidos && !d.patch.pendente) projeto.alterar(dd => { dd.patch.pendente = true; });

  progresso({ etapa: 3, texto: 'Verificação concluída.', atual: 1, total: 1 });
  return { problemas, interrompida, arquivosJogo: todos.length };
}

module.exports = { incorporar, salvar, verificar, sha1 };
