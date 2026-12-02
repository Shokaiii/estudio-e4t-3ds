// Quem fala nos roteiros do AotFM. O número guardado em cada fala escolhe a placa com o nome
// (romfs\gkk\lyt\sub_screen.bin › timg\name_NN_A.bclim ou name_NN_B.bclim):
//   NN       → placa A (como o Sohta chama a pessoa antes de saber o nome)
//   256 + NN → placa B (o nome de verdade, depois que a pessoa se apresenta)
//   65535    → sem placa (narração, avisos e mensagens do sistema)
// Os nomes abaixo são os que estão escritos nas placas (imagens) da versão americana.
'use strict';

const PLACAS = {
  0: ['Sohta', 'Cleaner Man Junior'],
  1: ['Dad', 'Cleaner Man'],
  2: ['Mom', null],
  3: ['S-chan', 'Lady Silvia'],
  4: ['Odd Man', 'Frank'],
  5: ['Strange Lady', 'Megami-chan'],
  6: ['Police Officer', 'Officer Kobayashi'],
  7: ['Bakery Lady', 'Emily'],
  8: ['Owner', "Ramen's Dad"],
  9: ['Energetic Boy', 'Ramen'],
  10: ['Black Shirt Man', null],
  11: ['Cute Girl', 'Akebi'],
  12: ['Bad Kid', 'Nanafushi'],
  13: ["Bad Kid's Servant", 'Billboard'],
  14: ['Boy with Glasses', 'A Plus'],
  20: ['Probably an Alien', null],
};
const SEM_NOME = 'Sem nome (narração e sistema)';

// nome escrito na placa desta fala (ou null)
function placa(n) {
  if (n == null || n === 0xFFFF) return null;
  const p = PLACAS[n & 0xFF];
  if (!p) return null;
  return (n & 0x100 ? p[1] : p[0]) || p[0];
}
// personagem (para o filtro): os dois nomes juntos, ex.: "Bakery Lady / Emily"
function personagem(n) {
  if (n == null || n === 0xFFFF) return SEM_NOME;
  const p = PLACAS[n & 0xFF];
  if (!p) return `Personagem ${n & 0xFF}`;
  return p[1] ? `${p[0]} / ${p[1]}` : p[0];
}
// arquivo da placa (para mostrar/editar na aba Imagens)
const arquivoPlaca = (n) => (n == null || n === 0xFFFF || !PLACAS[n & 0xFF] ? null : `timg/name_${String(n & 0xFF).padStart(2, '0')}_${n & 0x100 ? 'B' : 'A'}.bclim`);

module.exports = { PLACAS, SEM_NOME, placa, personagem, arquivoPlaca };
