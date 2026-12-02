// Áudios do AotFM para a aba Áudios: romfs\gkk\sound\stream\*.dspadpcm.bcstm (módulo geral BCSTM).
//   Narrações: <rótulo>.dspadpcm.bcstm (ex.: 0m0100_N3) — a voz da fala de mesmo rótulo (0M0100_N3); o número
//     do {balao:N} dessas falas deve ser o tempo de cada balão junto com a voz.
//   Vozes: STRM_SUBGAME_VOICE* e SE_EVENT_IDO_VOICE · Músicas: BGM*, GUILD02_KK, L5LOGO · Efeitos: o resto.
// kk.bcsar (pacote de som, módulo geral BCSAR): os efeitos curtos, um .bcwav por onda, com o nome do jogo
//   (SE_SYS_CURSOR...). O anúncio da rua de comércio (SE_ENV_SHOUTENGAI_ANNOUNCE) tem fala e vai para Vozes,
//   com a SE_SUBGAME_VOICE14; o resto fica em "Efeitos curtos".
'use strict';
const lz = require('../../../modulos/lz11');
const bcsar = require('../../../modulos/bcsar');
const ofs3 = require('../../../modulos/ofs3');
const R = require('./roteiro');

const DIR = 'romfs/gkk/sound/stream';
const GRUPOS = [
  { id: 'narracoes', nome: 'Narrações', descricao: 'A voz das narrações (falas _N), ligadas à aba Textos' },
  { id: 'vozes', nome: 'Vozes', descricao: 'Vozes da batalha de cartas e de eventos' },
  { id: 'musicas', nome: 'Músicas', descricao: 'Músicas em stream (BGM)' },
  { id: 'efeitos', nome: 'Efeitos', descricao: 'Efeitos e vinhetas em stream' },
  { id: 'curtos', nome: 'Efeitos curtos', descricao: 'Sons curtos do pacote kk.bcsar (menu, passos, ambiente, batalha)' },
];
const SAR = 'romfs/gkk/sound/kk.bcsar';
const NOTAS = {
  SE_ENV_SHOUTENGAI_ANNOUNCE: 'Tem fala: o anúncio do alto-falante da rua de comércio (kk.bcsar).',
  SE_SUBGAME_VOICE14: 'Voz da batalha de cartas que fica no kk.bcsar (as outras estão em sound\\stream).',
};
const ehNarracao = (base) => /^\dm\d{4}_N\d+$/i.test(base);
const rotuloDe = (base) => base.toUpperCase();
function grupoDe(base) {
  if (ehNarracao(base)) return 'narracoes';
  if (/VOICE/i.test(base)) return 'vozes';
  if (/^BGM|^GUILD|^L5LOGO/i.test(base)) return 'musicas';
  return 'efeitos';
}

// rótulo -> um caminho da aba Textos onde a fala está (o primeiro mapa, na ordem dos mapas do plugin)
let ondeEsta = null;
function localizar(ctx, vpathsRoteiros) {
  if (ondeEsta) return ondeEsta;
  ondeEsta = new Map();
  for (const vp of vpathsRoteiros) {
    const [rel, dentro] = vp.split('::');
    let b; try { b = ctx.lerOriginal(rel); if (lz.detectar(rel, b)) b = lz.abrir(b); b = ofs3.extrair(b, dentro); if (lz.detectar(dentro, b)) b = lz.abrir(b); } catch { continue; }
    let secs; try { secs = R.ler(b); } catch { continue; }
    for (const s of secs) for (const f of s.falas) if (!ondeEsta.has(f.rotulo)) ondeEsta.set(f.rotulo, vp);
  }
  return ondeEsta;
}

// sons do kk.bcsar
function doPacote(ctx, ordem0) {
  let b; try { b = ctx.lerOriginal(SAR); } catch { return []; }
  let lista; try { lista = bcsar.listar(b); } catch { return []; }
  return lista.filter(x => !/^SE_DUMMY/.test(x.nome)).map((x, i) => {
    const base = x.nome.replace(/\.bcwav$/i, ''), raiz = base.replace(/_\d+$/, '');
    const voz = NOTAS[raiz] != null;
    const item = { id: 'sar:' + base, nome: base, grupo: voz ? 'vozes' : 'curtos', ordem: ordem0 + i, vpaths: [SAR + '::' + x.nome] };
    item.nota = NOTAS[raiz] || 'Pacote kk.bcsar. Prefira manter a duração do original: o jogo carrega todos esses sons juntos na memória.';
    if (!voz) item.filtro = /^SE_BATTLE/.test(base) ? 'Batalha' : /^SE_SYS/.test(base) ? 'Menu' : /^SE_FOOT/.test(base) ? 'Passos' : /^SE_ENV/.test(base) ? 'Ambiente' : 'Jogo de cartas';
    return item;
  });
}

function catalogo(ctx, vpathsRoteiros) {
  const nomes = ctx.listar(DIR).filter(n => /\.bcstm$/i.test(n));
  const onde = nomes.some(n => ehNarracao(n.split('.')[0])) ? localizar(ctx, vpathsRoteiros) : new Map();
  return nomes.map((n, i) => {
    const base = n.split('.')[0], grupo = grupoDe(base), item = { id: 'strm:' + base, nome: base, grupo, ordem: i, vpaths: [DIR + '/' + n] };
    if (grupo === 'narracoes') {
      const rot = rotuloDe(base), vp = onde.get(rot);
      item.nome = rot;
      item.filtro = 'Episódio ' + rot.slice(2, 6);
      if (vp) item.falas = [{ vpath: vp, id: rot }];
    }
    return item;
  }).concat(doPacote(ctx, nomes.length));
}

// aba Textos: a voz de uma fala (botões Original / Dublada / Juntas)
function vozesDoTexto(e, existe) {
  if (!e || !/_N\d+$/.test(e.id || '')) return [];
  const vp = `${DIR}/${e.id.slice(0, 1)}m${e.id.slice(2)}.dspadpcm.bcstm`;
  return existe(vp) ? [vp] : [];
}

module.exports = { GRUPOS, DIR, SAR, catalogo, vozesDoTexto, grupoDe };
