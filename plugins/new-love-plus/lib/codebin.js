// Textos do exefs\code.bin do New Love Plus+ que aparecem para o jogador.
// O code.bin tem uns 550 trechos em japonês, mas quase todos são mensagens de depuração, ferramentas de
// teste da câmera ou palavras do reconhecimento de voz (ハイ, ヨロシク, マナカアイシテルヨ...), que não
// podem mudar. Ficam só os da lista abaixo. A tradução fica no mesmo lugar e cabe até o fim do espaço do
// original (os zeros depois dele); "max" = bytes disponíveis sem o 0 final.
'use strict';

const TAMANHO = 8126464;
// pos = onde começa o texto; max = bytes disponíveis (conferidos no code.bin original)
const LISTA = [
  { pos: 0x068be8, original: '持っていくプレゼントを選んでください', nome: 'Escolha do presente' },
  { pos: 0x2e9eac, original: 'カノジョ紹介', nome: 'Menu: apresentar a namorada' },
  { pos: 0x2f16dc, original: '苗字無し', nome: 'Sem sobrenome' },
  { pos: 0x2f16ec, original: '名無し', nome: 'Sem nome' },
  { pos: 0x378948, original: 'デートコース', nome: 'Roteiro do encontro' },
  { pos: 0x450354, original: '相川', nome: 'Sobrenome padrão do jogador' },
  { pos: 0x45035c, original: 'わたる', nome: 'Nome padrão do jogador' },
  { pos: 0x5ce208, original: '%d月 %d 日', nome: 'Data (mês e dia)', nota: 'O primeiro %d é o mês e o segundo, o dia; a ordem não pode mudar.' },
  { pos: 0x5ce218, original: '%d月 %d日', nome: 'Data (mês e dia)', nota: 'O primeiro %d é o mês e o segundo, o dia; a ordem não pode mudar.' },
  { pos: 0x5d1928, original: 'メッセージ速度テストです。', nome: 'Teste da velocidade da mensagem' },
  { pos: 0x69ec4c, original: 'スポット', nome: 'Lugar (spot)' },
  { pos: 0x7382ad, original: '未設定', nome: 'Não definido' },
  { pos: 0x7391c3, original: '着ボイス', nome: 'Voz de toque' },
];

const proxNaoZero = (b, p) => { while (p < b.length && b[p] === 0) p++; return p; };

// textos encontrados (com o espaço disponível); lança erro se o code.bin não for o esperado
function extrair(b) {
  if (b.length !== TAMANHO) throw new Error('code.bin de outra versão do jogo.');
  return LISTA.map(x => {
    const u = Buffer.from(x.original, 'utf8');
    if (!b.subarray(x.pos, x.pos + u.length).equals(u) || b[x.pos + u.length] !== 0) throw new Error('code.bin de outra versão do jogo.');
    const max = proxNaoZero(b, x.pos + u.length) - x.pos - 1;
    return { id: x.pos.toString(16).padStart(6, '0'), texto: x.original, max, nome: x.nome, nota: x.nota || null };
  });
}
function conferir(b) { extrair(b); return true; }

function montar(b, traducoes) {
  const L = new Map(extrair(b).map(e => [e.id, e]));
  const o = Buffer.from(b), erros = [];
  for (const [id, texto] of traducoes) {
    const e = L.get(String(id));
    if (!e) { erros.push({ id, erro: 'Texto inexistente.' }); continue; }
    const u = Buffer.from(String(texto), 'utf8');
    if (u.length > e.max) { erros.push({ id, erro: `Não cabe: até ${e.max} bytes (este tem ${u.length}).` }); continue; }
    if (/%d/.test(e.texto) && (String(texto).match(/%d/g) || []).length !== (e.texto.match(/%d/g) || []).length) { erros.push({ id, erro: 'Mantenha os dois %d.' }); continue; }
    const pos = parseInt(e.id, 16);
    o.fill(0, pos, pos + e.max + 1);
    u.copy(o, pos);
  }
  return { buf: o, erros };
}

// ---------------- largura das letras acentuadas na quebra de linha ----------------
// A rotina que quebra as linhas das falas e das escolhas (0x5BF750) conta cada caractere: abaixo de U+0080 uma
// coluna, qualquer outro duas (largura de kanji). As letras do português que o plugin põe na fonte têm meia
// largura, como as ASCII. A troca: no lugar de "cmp r0, #0x80 · movlo r1, #1 · movhs r1, #2" (0x5BF924) entra
// "bl" para uma rotina nova no espaço livre do fim do .text (0x68F800, dentro da última página do código):
//   1 coluna: abaixo de U+0080, ª e º, e as letras U+00C0–U+024F (menos × e ÷); 2 colunas: o resto.
const COL_POS = 0x5BF924, CAVE = 0x68F800;
const COL_ORIGINAL = Buffer.from('800050E3' + '04009DE5' + '0110A033' + '0210A023', 'hex');
const CAVE_CODIGO = Buffer.from([
  0xE3500080, // cmp   r0, #0x80
  0x33A01001, // movlo r1, #1
  0x312FFF1E, // bxlo  lr
  0xE35000AA, // cmp   r0, #0xAA   (ª)
  0x135000BA, // cmpne r0, #0xBA   (º)
  0x03A01001, // moveq r1, #1
  0x012FFF1E, // bxeq  lr
  0xE35000D7, // cmp   r0, #0xD7   (×)
  0x135000F7, // cmpne r0, #0xF7   (÷)
  0x03A01002, // moveq r1, #2
  0x012FFF1E, // bxeq  lr
  0xE24010C0, // sub   r1, r0, #0xC0
  0xE3510E19, // cmp   r1, #0x190  (U+00C0–U+024F)
  0x33A01001, // movlo r1, #1
  0x23A01002, // movhs r1, #2
  0xE12FFF1E, // bx    lr
].flatMap(w => [w & 0xFF, (w >>> 8) & 0xFF, (w >>> 16) & 0xFF, w >>> 24]));
const NOP = Buffer.from('00F020E3', 'hex');
function bl(de, para) { const b = Buffer.alloc(4); b.writeUInt32LE((0xEB000000 | (((para - (de + 8)) >> 2) & 0xFFFFFF)) >>> 0); return b; }
const colunasAplicadas = (b) => b.subarray(CAVE, CAVE + CAVE_CODIGO.length).equals(CAVE_CODIGO);
function aplicarColunas(b) {
  if (colunasAplicadas(b)) return b;
  if (b.length !== TAMANHO || !b.subarray(COL_POS, COL_POS + 16).equals(COL_ORIGINAL)) throw new Error('code.bin de outra versão do jogo (rotina de quebra de linha).');
  if (b.subarray(CAVE, CAVE + CAVE_CODIGO.length).some(x => x)) throw new Error('code.bin: o espaço livre do fim do código já está ocupado.');
  const out = Buffer.from(b);
  bl(COL_POS, CAVE).copy(out, COL_POS);          // cmp -> bl
  NOP.copy(out, COL_POS + 8); NOP.copy(out, COL_POS + 12);   // movlo/movhs -> nada (o ldr do meio fica)
  CAVE_CODIGO.copy(out, CAVE);
  return out;
}

module.exports = { TAMANHO, LISTA, extrair, conferir, montar, aplicarColunas, colunasAplicadas, COL_POS, CAVE };
