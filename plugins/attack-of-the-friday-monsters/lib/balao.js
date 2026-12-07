// Balão das falas, como o jogo monta (para a prévia).
//
// O balão é o layout msgWin_and_cardBattle.bclyt (lyt\sub_screen.bin › 00.arc). Medidas do layout, em pixels da
// tela superior (400×240, origem no centro, y para cima), já na escala final (a animação abre o painel
// win_scale de 0,5 → 1,2 → 1,0 em 8 quadros):
//   win_base (posição do balão): um dos painéis win_10..win_18; o padrão é win_10 = (0, −64), embaixo no meio.
//   pontas msg_win_A0_01 / A1_01 (56×96) em x = ∓132 · bordas msg_win_y_02 / _03 (208×16) em y = ±36 ·
//   miolo Window_01 (208×56) · placa name_00_A_02 (144×24) em (−56, 42) · rosto kao_00 (32×32) em (−139, 38) ·
//   seta page_mk_06 (24×24) em (116, −28), subindo e descendo 2 px num ciclo de 30 quadros.
//   Texto: TextBox_3 (sombra, cor 080808) em (2, 0) e TextBox_3_0 (branco) 1 px acima e à esquerda; fonte
//   20,64 × 22,04 (sobre a célula 24 × 29 da kk_KN_Font), espaço entre letras −0,4, centralizado na vertical;
//   na horizontal o bloco (da largura da linha mais longa) fica no meio e as linhas são alinhadas à esquerda
//   (TextBox_3: posição 4, alinhamento 1). O jogo troca a largura da caixa para 400 ao abrir o balão (não quebra linha sozinho) e o
//   espaço entre linhas para −5,5 quando o balão tem mais de 3 linhas (−3,5 até 3).
// Código do jogo (code.bin): 0x241b4c abre o layout e carrega as placas name_NN_A/B (NN = 0..20), os rostos
// kao_NN (kao_01_A/B para o 01) e as pontas msg_win_A0/A1 (balão normal) e msg_win_B0/B1 (balão de grito);
// 0x2416d0 troca a placa e o rosto de quem fala (65535 = sem placa); 0x242110 põe o texto (até o {balao}) e
// ajusta o espaço entre linhas; 0x1a0b34 começa a fala: {2001} no começo usa o balão de grito (B) e {2003}
// mostra a marca do episódio (epi_mk).
'use strict';
const bclim = require('../../../modulos/bclim');

const ARC = 'romfs/gkk/lyt/sub_screen.bin::00.arc';
const vpathTextura = (nome) => `${ARC}::timg/${nome}.bclim`;

// textura (a editada na aba Imagens, se houver) -> { W, H, rgba } | null
function textura(ctx, nome) {
  const vp = vpathTextura(nome);
  const ed = ctx.texturaEditada(vp, 0);
  if (ed) return { W: ed.W, H: ed.H, rgba: ed.rgba };
  let b; try { b = ctx.ler(vp); } catch { return null; }
  try {
    const c = bclim.abrir(b), t = c.texturas[0];
    if (t.problema) return null;
    const img = bclim.ler(c, t);
    return { W: img.W, H: img.H, rgba: img.rgba };
  } catch { return null; }
}

// peças fixas do balão
function pecas(ctx) {
  const r = {};
  for (const n of ['msg_win_A0', 'msg_win_A1', 'msg_win_B0', 'msg_win_B1', 'msg_win_y', 'page_mk', 'epi_mk_00', 'epi_mk_07']) r[n] = textura(ctx, n);
  return r;
}

// placa e rosto de quem fala (n = número guardado na fala)
function falante(ctx, n) {
  n = Number(n);
  if (!Number.isFinite(n) || n === 0xFFFF) return { placa: null, rosto: null };
  const nn = String(n & 0xFF).padStart(2, '0'), b = n & 0x100 ? 'B' : 'A';
  if ((n & 0xFF) > 20) return { placa: null, rosto: null };
  const placa = textura(ctx, `name_${nn}_${b}`) || textura(ctx, `name_${nn}_A`);
  const rosto = textura(ctx, `kao_${nn}`) || textura(ctx, `kao_${nn}_${b}`);
  return { placa, rosto };
}

// painel de texto de um layout (para a prévia da aba Interface): medidas que decidem a quebra de linha
function painel(ctx, vpath, id) {
  let b; try { b = ctx.ler(vpath); } catch { return null; }
  if (b.toString('latin1', 0, 4) !== 'CLYT') return null;
  let p = b.readUInt16LE(6);
  const n = b.readUInt32LE(0x10), vistos = new Map();
  for (let i = 0; i < n && p + 8 <= b.length; i++) {
    const sig = b.toString('latin1', p, p + 4), tam = b.readUInt32LE(p + 4);
    if (sig === 'txt1') {
      const nome = b.toString('latin1', p + 0x0C, p + 0x24).replace(/\0.*$/s, '');
      const k = (vistos.get(nome) || 0) + 1; vistos.set(nome, k);
      if ((k > 1 ? `${nome}#${k}` : nome) === id) {
        // medidas mudadas à mão no projeto (aba Arquivos) valem no lugar das originais
        let ed = null; try { ed = ctx.paineisEditados ? (ctx.paineisEditados(vpath) || {})[id] : null; } catch {}
        const orig = {
          largura: b.readFloatLE(p + 0x44), altura: b.readFloatLE(p + 0x48),
          fonteX: b.readFloatLE(p + 0x64), fonteY: b.readFloatLE(p + 0x68),
          espacoLetras: b.readFloatLE(p + 0x6C), espacoLinhas: b.readFloatLE(p + 0x70),
        };
        orig.posicao = b[p + 0x54]; orig.alinhamento = b[p + 0x55];
        const r = { ...orig, larguraOriginal: orig.largura, mudado: false };
        for (const k of Object.keys(orig)) if (ed && ed[k] != null) { r[k] = ed[k]; r.mudado = true; }
        return r;
      }
    }
    if (tam < 8) break;
    p += tam;
  }
  return null;
}

module.exports = { ARC, vpathTextura, textura, pecas, falante, painel };
