// Imagens do AotFM para a aba Imagens. Os arquivos ficam dentro de pacotes: LZ11 › OFS3 › DARC (BCLIM) ou
// CGFX (modelos). Arquivos idênticos em lugares diferentes (a fonte nas duas cópias, o mesmo modelo em
// vários mapas) aparecem uma vez só e a edição vale para todos (campo "copias").
// A pasta lv5 (imagens .xi/.xa da Level-5) não é usada pela versão americana e fica de fora.
'use strict';
const crypto = require('crypto');
const lz = require('../../../modulos/lz11');
const ofs3 = require('../../../modulos/ofs3');
const darc = require('../../../modulos/darc');
const cgfx = require('../../../modulos/cgfx');
const bclim = require('../../../modulos/bclim');
const bcfnt = require('../../../modulos/bcfnt');
const P = require('./personagens');

const GRUPOS = [
  { id: 'interface', nome: 'Interface', descricao: 'Telas, menus, caderno do SDD e tela de baixo (romfs\\gkk\\lyt)' },
  { id: 'placas', nome: 'Placas de nomes', descricao: 'Nome de quem fala, mostrado no balão (sub_screen.bin › timg\\name_NN_A/B)' },
  { id: 'cartas', nome: 'Batalha de cartas', descricao: 'Telas, cartas e efeitos do jogo de cartas (romfs\\gkk\\cardgame)' },
  { id: 'mapas', nome: 'Mapas (modelos 3D)', descricao: 'Cenários: placas, cartazes e letreiros desenhados nas texturas (romfs\\gkk\\map_gz)' },
  { id: 'personagens', nome: 'Personagens (modelos 3D)', descricao: 'Modelos dos personagens (romfs\\gkk\\model\\chara_final)' },
  { id: 'fonte', nome: 'Fonte', descricao: 'kk_KN_Font: as folhas 30 a 35 têm as letras do português' },
];
const FORA = /^romfs\/gkk\/(test\/|lyt\/card3d_test\.arc|sys_data\/)/;

function grupoDe(vpath) {
  if (/\.bcfnt$/i.test(vpath)) return 'fonte';
  if (/timg\/name_\d+_[AB]\.bclim$/.test(vpath)) return 'placas';
  if (vpath.startsWith('romfs/gkk/lyt/')) return 'interface';
  if (vpath.startsWith('romfs/gkk/cardgame/')) return 'cartas';
  if (vpath.startsWith('romfs/gkk/map_gz/')) return 'mapas';
  if (vpath.startsWith('romfs/gkk/model/')) return 'personagens';
  return 'interface';
}
function filtroDe(vpath) {
  const rel = vpath.split('::')[0], nome = rel.split('/').pop();
  const placa = /timg\/name_(\d+)_([AB])\.bclim$/.exec(vpath);
  if (placa) return P.personagem(+placa[1]);
  if (vpath.startsWith('romfs/gkk/map_gz/')) return nome.replace(/\.lz$/, '');
  if (vpath.startsWith('romfs/gkk/model/')) return nome.replace(/\.lz$/, '').replace(/_\d+$/, '');
  if (/\.bcfnt$/i.test(vpath)) return null;
  const pasta = (vpath.split('::').pop().match(/^([^/]+)\//) || [])[1];
  return pasta ? `${nome} › ${pasta}` : nome;
}

// percorre um arquivo (tirando a compressão) e devolve as imagens de dentro: [{ vpath, bytes }]
function andar(vpath, nome, b, r, nivel = 0) {
  for (let n = 0; n < 3 && lz.detectar(nome, b); n++) { try { b = lz.abrir(b); } catch { return; } }
  if (nivel > 5) return;
  if (bcfnt.detectar(nome, b)) { r.push({ vpath, bytes: b }); return; }
  if (cgfx.detectar(nome, b)) { r.push({ vpath, bytes: b }); return; }
  if (/\.bclim$/i.test(nome) && bclim.detectar(nome, b)) { r.push({ vpath, bytes: b }); return; }
  let mod = null;
  if (ofs3.detectar(nome, b)) mod = ofs3; else if (darc.detectar(nome, b)) mod = darc;
  if (!mod) return;
  let lista; try { lista = mod.listar(b); } catch { return; }
  for (const x of lista) { let d; try { d = mod.extrair(b, x.nome); } catch { continue; } andar(vpath + '::' + x.nome, x.nome.split('/').pop(), d, r, nivel + 1); }
}

function arquivos(ctx) {
  const achados = [];
  for (const rel of ctx.arquivos()) {
    if (!rel.startsWith('romfs/gkk/') || FORA.test(rel) || !/\.(arc|bin|lz|pak|mdl)$/i.test(rel)) continue;
    let b; try { b = ctx.lerOriginal(rel); } catch { continue; }
    andar(rel, rel.split('/').pop(), b, achados);
  }
  // iguais byte a byte: o primeiro (em ordem de caminho) aparece; os outros são cópias
  const porHash = new Map();
  achados.sort((a, b) => a.vpath.localeCompare(b.vpath, 'pt', { numeric: true }));
  for (const a of achados) {
    const h = crypto.createHash('sha1').update(a.bytes).digest('hex');
    if (!porHash.has(h)) porHash.set(h, []);
    porHash.get(h).push(a.vpath);
  }
  // a fonte: a cópia do title.arc é a que aparece
  const r = [];
  for (const vps of porHash.values()) {
    const ordem = vps.slice().sort((a, b) => (/title\.arc/.test(b) && /\.bcfnt$/.test(b)) - (/title\.arc/.test(a) && /\.bcfnt$/.test(a)));
    const [v, ...copias] = ordem;
    r.push({ vpath: v, grupo: grupoDe(v), filtro: filtroDe(v), ...(copias.length ? { copias } : {}) });
  }
  return r;
}

module.exports = { GRUPOS, arquivos, grupoDe, filtroDe };
