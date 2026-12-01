// Gravação do .e4t numa thread separada (salvamento automático).
// Com dublagens o projeto pode passar de centenas de MB: regravar o pacote inteiro na thread
// principal travaria o programa a cada alteração. Aqui só o arquivo temporário é escrito e
// conferido; a troca (.e4t -> .e4t.bak, .tmp -> .e4t) é feita pela thread principal.
'use strict';
const { parentPort, workerData } = require('worker_threads');
const fs = require('fs');
const zip = require('./zip');

function gravar({ arquivo, tmp, json, pendentes, removidos }) {
  const fora = new Set(['projeto.json', ...pendentes.map(p => p[0]), ...removidos]);
  const itens = [{ nome: 'projeto.json', dados: Buffer.from(json, 'utf8') }];
  let antigo = null;
  try {
    if (fs.existsSync(arquivo)) {
      antigo = zip.abrir(arquivo);
      for (const nome of antigo.nomes()) if (!fora.has(nome)) itens.push({ nome, bruto: antigo.bruto(nome) });
    }
    for (const [nome, dados] of pendentes) itens.push({ nome, dados: Buffer.from(dados.buffer, dados.byteOffset, dados.byteLength), comprimir: !/\.(png|mp3|ogg|m4a|flac)$/i.test(nome) });
    zip.gravar(tmp, itens);
  } finally { if (antigo) antigo.fechar(); }
  const z = zip.abrir(tmp);
  try { JSON.parse(z.ler('projeto.json').toString('utf8')); } finally { z.fechar(); }
}

if (parentPort) {
  try { gravar(workerData); parentPort.postMessage({ ok: true }); }
  catch (e) { try { fs.rmSync(workerData.tmp, { force: true }); } catch {} parentPort.postMessage({ ok: false, erro: e.message }); }
}
module.exports = { gravar };
