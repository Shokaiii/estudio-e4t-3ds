// Regra das pastas — a ÚNICA rota de gravação de arquivos do jogo.
//  - A pasta do jogo extraído é SOMENTE LEITURA: nada é criado, alterado ou apagado lá.
//  - Todo arquivo gerado vai para <pasta de patch>\<TitleID>\, no formato que o Luma3DS e o Azahar
//    leem direto (LayeredFS):
//        exefs/code.bin  ->  <TitleID>\code.bin
//        exheader.bin    ->  <TitleID>\exheader.bin
//        romfs/...       ->  <TitleID>\romfs\...
//    Outros arquivos (ícone, banner, logo) não são aplicados pelo LayeredFS e não podem ir para o patch.
//  - Os caminhos "rel" são sempre relativos à pasta do jogo extraído, com "/".
'use strict';
const fs = require('fs');
const path = require('path');
const { ehTitleId } = require('./jogo');

const dentro = (base, alvo) => {
  const rel = path.relative(path.resolve(base), path.resolve(alvo));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
};
const mesma = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

// Normaliza um caminho relativo e impede saídas como "..\..". Devolve com "/".
function relativo(rel) {
  if (typeof rel !== 'string' || !rel.trim()) throw new Error('Caminho vazio.');
  if (path.isAbsolute(rel) || /^[a-zA-Z]:/.test(rel) || /^[\\/]/.test(rel)) throw new Error(`Caminho inválido (use caminho relativo ao jogo extraído): ${rel}`);
  const partes = rel.split(/[\\/]+/).filter(p => p && p !== '.');
  if (!partes.length || partes.includes('..')) throw new Error(`Caminho inválido: ${rel}`);
  return partes.join('/');
}

// Caminho dentro da pasta do Title ID para um arquivo do jogo (null se o LayeredFS não aplica).
function noLayeredFs(rel) {
  const r = relativo(rel);
  const min = r.toLowerCase();
  if (min === 'exefs/code.bin') return 'code.bin';
  if (min === 'exheader.bin') return 'exheader.bin';
  if (min.startsWith('romfs/')) return r;
  return null;
}

// Confere se as três pastas do projeto não se misturam.
function validarSeparacao({ jogo, patch, arquivoProjeto }) {
  const erros = [];
  if (jogo && patch) {
    if (mesma(jogo, patch)) erros.push('A pasta de patch não pode ser a mesma pasta do jogo extraído.');
    else if (dentro(jogo, patch)) erros.push('A pasta de patch não pode ficar dentro da pasta do jogo extraído (ela é somente leitura).');
    else if (dentro(patch, jogo)) erros.push('A pasta do jogo extraído não pode ficar dentro da pasta de patch.');
  }
  if (arquivoProjeto && jogo && dentro(jogo, arquivoProjeto)) erros.push('O arquivo do projeto não pode ficar dentro da pasta do jogo extraído (ela é somente leitura).');
  return erros;
}

function criar({ jogo, patch, titleId }) {
  if (!ehTitleId(titleId)) throw new Error('Title ID inválido: ' + titleId);
  const raizJogo = path.resolve(jogo);
  const raizPatch = path.resolve(patch);
  const pastaTitulo = path.join(raizPatch, titleId);
  const erros = validarSeparacao({ jogo: raizJogo, patch: raizPatch });
  if (erros.length) throw new Error(erros[0]);

  const original = (rel) => path.join(raizJogo, ...relativo(rel).split('/'));
  function destino(rel) {
    const r = noLayeredFs(rel);
    if (!r) throw new Error(`Este arquivo não é aplicado pelo LayeredFS e não pode ir para o patch: ${relativo(rel)}`);
    const alvo = path.join(pastaTitulo, ...r.split('/'));
    if (!dentro(pastaTitulo, alvo) || dentro(raizJogo, alvo)) throw new Error(`Gravação bloqueada fora da pasta de patch: ${alvo}`);
    return alvo;
  }

  const existeOriginal = (rel) => fs.existsSync(original(rel));
  const lerOriginal = (rel) => fs.readFileSync(original(rel));
  const temNoPatch = (rel) => fs.existsSync(destino(rel));
  const lerPatch = (rel) => { const p = destino(rel); return fs.existsSync(p) ? fs.readFileSync(p) : null; };

  // Única função que grava arquivos do jogo. Só escreve dentro de <patch>\<TitleID>.
  function gravar(rel, dados) {
    const alvo = destino(rel);
    if (!existeOriginal(rel)) throw new Error(`Este arquivo não existe no jogo extraído, então não pode ir para o patch: ${relativo(rel)}`);
    fs.mkdirSync(path.dirname(alvo), { recursive: true });
    const tmp = alvo + '.tmp';
    fs.writeFileSync(tmp, dados);
    fs.renameSync(tmp, alvo);
    return alvo;
  }

  // Apaga do patch um arquivo cuja alteração foi desfeita (e as pastas que ficarem vazias).
  function apagar(rel) {
    const alvo = destino(rel);
    if (!fs.existsSync(alvo)) return false;
    fs.rmSync(alvo);
    let dir = path.dirname(alvo);
    // pastas que ficaram vazias saem também (inclusive a do Title ID; a pasta de patch fica)
    while (dentro(pastaTitulo, dir) && fs.existsSync(dir) && fs.readdirSync(dir).length === 0) { fs.rmdirSync(dir); if (mesma(dir, pastaTitulo)) break; dir = path.dirname(dir); }
    return true;
  }

  // Arquivos que já estão em <patch>\<TitleID>, como caminhos do jogo extraído ("romfs/...", "exefs/code.bin").
  // "outros": arquivos que o LayeredFS não reconhece (ficam intocados).
  function listarPatch() {
    const arquivos = [], outros = [];
    if (!fs.existsSync(pastaTitulo)) return { arquivos, outros };
    const andar = (dir) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) andar(p);
        else if (ent.isFile()) {
          const r = path.relative(pastaTitulo, p).split(path.sep).join('/');
          const min = r.toLowerCase();
          if (min.endsWith('.tmp')) continue;
          if (min === 'code.bin') arquivos.push('exefs/code.bin');
          else if (min === 'exheader.bin') arquivos.push('exheader.bin');
          else if (min.startsWith('romfs/')) arquivos.push(r);
          else outros.push(r);
        }
      }
    };
    andar(pastaTitulo);
    return { arquivos, outros };
  }

  return { jogo: raizJogo, patch: raizPatch, pastaTitulo, titleId, original, destino, existeOriginal, lerOriginal, temNoPatch, lerPatch, gravar, apagar, listarPatch };
}

module.exports = { criar, relativo, noLayeredFs, validarSeparacao, dentro, mesma };
