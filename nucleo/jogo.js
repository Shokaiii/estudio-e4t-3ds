// Informações do jogo a partir da pasta extraída (somente leitura).
//   exheader.bin     (CTRtool)  -> Title ID (ID do programa, em 0x200)
//   exefs\code.bin   (CTRtool)
//   exefs\icon.bin   (CTRtool)  -> nome e ícone do menu HOME (SMDH), quando existir
//   romfs\           (Azahar)
'use strict';
const fs = require('fs');
const path = require('path');
const smdh = require('../modulos/lib/smdh');
const png = require('../modulos/lib/png');

const REL_EXHEADER = 'exheader.bin';
const REL_CODE = 'exefs/code.bin';
const REL_ICONE = 'exefs/icon.bin';
const REL_ROMFS = 'romfs';

// Title ID em texto: 16 dígitos hexadecimais maiúsculos (ex.: 00040000000A2C00)
const ehTitleId = (s) => typeof s === 'string' && /^[0-9A-F]{16}$/.test(s);

function titleIdDoExheader(buf) {
  if (!buf || buf.length < 0x208) throw new Error('O exheader.bin é pequeno demais para ser um ExHeader do 3DS.');
  const id = buf.readBigUInt64LE(0x200).toString(16).toUpperCase().padStart(16, '0');
  // Jogos e atualizações/DLC começam com 0004; se não for isso, provavelmente o arquivo não é o ExHeader decifrado.
  if (!id.startsWith('0004')) throw new Error(`O exheader.bin não parece decifrado (Title ID lido: ${id}). Extraia de novo com o CTRtool.`);
  return id;
}

// Lê e confere a pasta do jogo extraído. Nunca escreve nada.
function lerInfo(pasta) {
  if (!pasta || !fs.existsSync(pasta) || !fs.statSync(pasta).isDirectory()) throw new Error('A pasta do jogo extraído não foi encontrada.');
  const caminho = (rel) => path.join(pasta, ...rel.split('/'));
  const existe = (rel) => fs.existsSync(caminho(rel));
  const avisos = [];
  if (!existe(REL_EXHEADER)) throw new Error('Não encontrei o exheader.bin nesta pasta. Ele é extraído pelo CTRtool e é de onde vem o Title ID do jogo.');
  const titleId = titleIdDoExheader(fs.readFileSync(caminho(REL_EXHEADER)));
  if (!existe(REL_ROMFS)) avisos.push('Não encontrei a pasta romfs (extraída pelo Azahar).');
  if (!existe(REL_CODE)) avisos.push('Não encontrei exefs\\code.bin (extraído pelo CTRtool).');

  let nome = '', nomeLongo = '', editora = '', icone = null;
  // o CTRtool chama de icon.bin; outras ferramentas (ex.: a que extraiu o ACNL) gravam icon.icn
  const relIcone = [REL_ICONE, 'exefs/icon.icn'].find(existe);
  if (relIcone) {
    try {
      const buf = fs.readFileSync(caminho(relIcone));
      if (smdh.ehSmdh(buf)) {
        const t = smdh.tituloPrincipal(buf);
        nome = t.curto || t.longo; nomeLongo = t.longo.replace(/\s*\n\s*/g, ' '); editora = t.editora;
        icone = png.gravarPng(smdh.icone(buf, true));
      } else avisos.push('exefs\\icon.bin não é um SMDH válido: nome e ícone do jogo indisponíveis.');
    } catch (e) { avisos.push('Não consegui ler o ícone do jogo: ' + e.message); }
  } else avisos.push('Não encontrei exefs\\icon.bin: o nome e o ícone do jogo não aparecem (o resto funciona normalmente).');
  if (!nome) nome = 'Jogo ' + titleId;

  return { pasta: path.resolve(pasta), titleId, nome, nomeLongo, editora, icone, avisos };
}

module.exports = { lerInfo, titleIdDoExheader, ehTitleId, REL_EXHEADER, REL_CODE, REL_ICONE, REL_ROMFS };
