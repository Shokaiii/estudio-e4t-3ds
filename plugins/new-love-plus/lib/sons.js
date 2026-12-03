// Músicas, efeitos e as outras vozes do New Love Plus+ (romfs\Plus\Sound) na aba Áudios.
//   stream\*.bcstm (módulo geral bcstm):
//     STRM_BGM*                     Músicas (2º menu: série). "___________.dspadpcm_2" e "..._copy..." entram com aviso
//                                   (não aparecem na tabela de sons do jogo, LP2_CTR.csidbin).
//     STRM_VX_P1/P2_<pessoa>_NN     Vozes do minijogo (11 personagens; P1 e P2 são iguais: uma dublagem vale para os dois)
//     STRM_VX_<namorada>_SYS_NN     junto com as vozes de cada namorada (2º menu "Sistema")
//     STRM_EV_TV*                   Eventos de TV (têm fala)
//   *.bcsar (módulo geral bcsar; cada onda aparece como .bcwav):
//     LP2_CTR.bcsar                 SE_SYS = Efeitos do sistema · BG_ = Ambientes · EV_/SE_EV/DEV/MAP_ = Efeitos de eventos.
//                                   Os pedaços de instrumentos das músicas sequenciadas (BGM*) ficam fora (aba Arquivos).
//     LP2_CTR_MG1/2/3_*.bcsar       Minijogos (Puzzle, TwinBee, Yie Ar Kung-Fu) · LP2_CTR_DLC_SE_001.bcsar = DLC
// Dublagem mais longa que o original: aviso (o jogo carrega cada pacote de sons inteiro na memória).
'use strict';
const bcsar = require('../../../modulos/bcsar');

const DIR = 'romfs/Plus/Sound/';
const STREAM = DIR + 'stream/';
const TABELA = DIR + 'LP2_CTR.csidbin';
const PACOTES = [
  { rel: DIR + 'LP2_CTR.bcsar' },
  { rel: DIR + 'LP2_CTR_MG1_PUZZLE.bcsar', grupo: 'minijogos', filtro: 'Puzzle' },
  { rel: DIR + 'LP2_CTR_MG2_Twinbee.bcsar', grupo: 'minijogos', filtro: 'TwinBee' },
  { rel: DIR + 'LP2_CTR_MG3_YieAr.bcsar', grupo: 'minijogos', filtro: 'Yie Ar Kung-Fu' },
  { rel: DIR + 'LP2_CTR_DLC_SE_001.bcsar', grupo: 'dlc', filtro: null },
];
const GRUPOS = [
  { id: 'musicas', nome: 'Músicas', descricao: 'Músicas de fundo (BCSTM). 2º menu: série.' },
  { id: 'vx-minijogo', nome: 'Vozes do minijogo', descricao: 'Falas dos 11 personagens do minijogo de puzzle. Cada uma existe em duas cópias iguais (P1 e P2): a dublagem vale para as duas. 2º menu: personagem.' },
  { id: 'tv', nome: 'Eventos de TV', descricao: 'Sons da TV nos eventos (têm fala).' },
  { id: 'ef-sistema', nome: 'Efeitos do sistema', descricao: 'Sons dos menus e da interface (LP2_CTR.bcsar).' },
  { id: 'ef-eventos', nome: 'Efeitos de eventos', descricao: 'Sons das cenas: passos, portas, objetos, veículos... (LP2_CTR.bcsar). 2º menu: tipo.' },
  { id: 'ambientes', nome: 'Ambientes', descricao: 'Sons de fundo dos lugares: praia, chuva, cozinha, escola... (LP2_CTR.bcsar). 2º menu: lugar.' },
  { id: 'minijogos', nome: 'Minijogos', descricao: 'Sons dos minijogos. 2º menu: minijogo.' },
  { id: 'dlc', nome: 'DLC', descricao: 'Sons do conteúdo extra (LP2_CTR_DLC_SE_001.bcsar).' },
];
const NAMORADA = { MANAKA: 'v-manaka', RINKO: 'v-rinko', NENE: 'v-nene' };
const AVISO_PACOTE = 'O jogo carrega o pacote de sons inteiro na memória: se muitas dublagens ficarem maiores que os originais, o jogo pode travar.';
const AVISO_STREAM = 'Se muitas dublagens ficarem maiores que os originais, o jogo pode travar.';
// lugares dos ambientes (BG_*): nome em português (o do arquivo entre parênteses)
const LUGARES = { YAMA: 'Montanha', UMI: 'Mar', LAKE: 'Lago', MUSIUM: 'Museu', BOWL: 'Boliche', PARK: 'Parque', CHINEMA: 'Cinema',
  RESTRANT: 'Restaurante', MATSURI: 'Festival', RAIN: 'Chuva', GIM: 'Academia', ICESKATE: 'Patinação no gelo', STATION: 'Estação',
  SHOPING: 'Compras', SCL: 'Escola', POOL: 'Piscina', F_PARK: 'Parque de diversões', LIVEHOUSE: 'Casa de shows', KARAOKE: 'Karaokê',
  GAMECENTER: 'Fliperama', CD_SHOP: 'Loja de CDs', RAMEN: 'Lámen', MORNING: 'Manhã', NATSU: 'Verão', COOKING: 'Cozinha',
  KOKUBAN: 'Lousa', HIGURASHI: 'Cigarras', HEADPHONE: 'Fone de ouvido', BATHROOM: 'Banheiro', FUNE: 'Barco', TRAIN: 'Trem',
  LP2: 'Vários', NLPP: 'Vários' };
function lugarDe(nome) {
  let f = nome.replace(/^BG_/, '').replace(/(_\d+)+$/, '');
  if (f !== 'LP2') f = f.replace(/\d+$/, '');
  return LUGARES[f] ? `${LUGARES[f]} (${f})` : f;
}
const nomeBonito = (s) => s.charAt(0) + s.slice(1).toLowerCase();

function serieMusica(n) {
  if (/^STRM_BGM_LP2_/.test(n)) return 'LP2';
  if (/^STRM_BGM_NLPP_/.test(n)) return 'NLPP';
  if (/^STRM_BGM_MG/.test(n)) return 'Minijogos';
  if (/^STRM_BGM2_/.test(n)) return 'BGM2';
  if (/^STRM_BGM_\d/.test(n)) return 'BGM';
  return 'Outros';
}
function tipoEfeito(n) {
  if (/^EV_(CONC|SCHL|GRND|SAND|SNOW|ZORI)_/.test(n)) return 'Passos';
  if (/^MAP_/.test(n)) return 'Mapa (veículos)';
  if (/^DEV_/.test(n)) return 'DEV';
  if (/^SE_EV/.test(n)) return 'Eventos (Plus)';
  if (/^EV_LP2/.test(n)) return 'Eventos (LP2)';
  if (/^EV_NLPP/.test(n)) return 'Eventos (NLPP)';
  return 'Eventos';
}

function catalogo(ctx) {
  const itens = [];
  // nomes que o jogo conhece (para avisar dos que parecem sem uso)
  let conhecidos = null;
  if (ctx.existeOriginal(TABELA)) conhecidos = ctx.lerOriginal(TABELA).toString('latin1');
  const usado = (base) => !conhecidos || conhecidos.includes(base + '\0') || conhecidos.includes(base);
  // streams
  const vx = new Map();
  for (const a of ctx.listar(STREAM)) {
    if (!/\.bcstm$/i.test(a)) continue;
    const base = a.replace(/\.bcstm$/i, ''), vp = STREAM + a;
    let m;
    if ((m = /^STRM_VX_P([12])_([A-Z]+)_(\d+)$/.exec(base))) {
      const k = m[2] + '_' + m[3];
      if (!vx.has(k)) vx.set(k, { pessoa: m[2], n: m[3], vpaths: [] });
      vx.get(k).vpaths[+m[1] - 1] = vp;
    } else if ((m = /^STRM_VX_([A-Z]+)_SYS_(\d+)$/.exec(base))) {
      itens.push({ id: 'snd:' + base, nome: base, grupo: NAMORADA[m[1]] || 'vx-minijogo', filtro: NAMORADA[m[1]] ? 'Sistema' : nomeBonito(m[1]),
        vpaths: [vp], avisoDuracao: AVISO_STREAM, nota: 'Voz curta do sistema (stream\\' + a + ').' });
    } else if (/^STRM_EV_TV/.test(base)) {
      itens.push({ id: 'snd:' + base, nome: base, grupo: 'tv', vpaths: [vp], avisoDuracao: AVISO_STREAM });
    } else {
      const sem = !usado(base) || /_copy/i.test(base) || /^_+\./.test(base);
      itens.push({ id: 'snd:' + base, nome: base, grupo: 'musicas', filtro: sem ? 'Outros' : serieMusica(base), vpaths: [vp], avisoDuracao: AVISO_STREAM,
        ...(sem ? { nota: 'Este arquivo não aparece na tabela de sons do jogo (LP2_CTR.csidbin): talvez o jogo não use.' } : {}) });
    }
  }
  for (const [k, x] of [...vx].sort()) {
    const vpaths = x.vpaths.filter(Boolean);
    itens.push({ id: 'snd:VX_' + k, nome: `STRM_VX_${x.pessoa}_${x.n}`, grupo: 'vx-minijogo', filtro: nomeBonito(x.pessoa), vpaths, avisoDuracao: AVISO_STREAM,
      ...(vpaths.length > 1 ? { nota: 'Duas cópias iguais (P1 e P2): a dublagem vale para as duas.' } : {}) });
  }
  // pacotes BCSAR
  for (const p of PACOTES) {
    if (!ctx.existeOriginal(p.rel)) continue;
    let lista; try { lista = bcsar.listar(ctx.lerOriginal(p.rel)); } catch { continue; }
    for (const o of lista) {
      const nome = o.nome.replace(/\.bcwav$/i, ''), vp = p.rel + '::' + o.nome;
      let grupo = p.grupo, filtro = p.filtro;
      if (!grupo) {
        if (/^BGM/.test(nome)) continue;                                   // instrumentos das músicas sequenciadas
        if (/^SE_SYS/.test(nome)) { grupo = 'ef-sistema'; filtro = null; }
        else if (/^BG_/.test(nome)) { grupo = 'ambientes'; filtro = lugarDe(nome); }
        else { grupo = 'ef-eventos'; filtro = tipoEfeito(nome); }
      }
      itens.push({ id: 'snd:' + p.rel.slice(DIR.length) + ':' + nome, nome, grupo, ...(filtro ? { filtro } : {}), vpaths: [vp], avisoDuracao: AVISO_PACOTE });
    }
  }
  return itens;
}

module.exports = { GRUPOS, catalogo, DIR };
