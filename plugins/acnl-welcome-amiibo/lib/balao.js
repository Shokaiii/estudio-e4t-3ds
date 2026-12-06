// Balão das falas, montado como o jogo monta (para a prévia).
//
// O jogo desenha o balão com o layout romfs\Layout\msgWin\msg_win.arc › blyt\msg_win.bclyt (tela de cima, 400×240,
// origem no centro e y para cima). Aqui o layout é lido inteiro (modulos\lib\clyt.js) e desenhado pixel a pixel, com as
// texturas do próprio arquivo (as editadas na aba Imagens, se houver), os materiais e as animações de cor do jogo:
//   N_win_msg_00 (0, −73): o balão inteiro.
//     N_soft: o balão das falas — P_bg_L_00/P_bg_R_00 (o fundo escuro, 404×128, transparência 180), P_soft_L/R/T/B
//       (a borda listrada) e N_win_nam_00 (a placa do nome: P_nam_00 128×32 com a sombra P_nam_01 e o texto T_nam_00).
//     N_hard: a janela do sistema (máquinas, placas, avisos) — P_bas_00 e a janela W_msg_00 (só os 4 cantos).
//     N_text: o texto. Os painéis "_W" (T_msg_00_W, 320×96, espaço entre linhas 6 → uma linha a cada 30 px, como
//       medido no jogo) e a sombra S_msg_00_W (preta, 2 px para a direita e para baixo, transparência 240).
//     N_pageicn_00: a setinha (P_allow e a sombra P_allow_sh, 75%), que sobe e desce 5 px em 30 quadros.
//   Cores: anim\msg_win_win_color.bclan (7 jogos de cores; o 0 é o do balão normal, creme e marrom; a janela do sistema
//   usa o azul-claro) e anim\msg_win_npc_nam_winColor.bclan (a placa: 0 morador azul, 1 moradora rosa, 2 personagem
//   fixo verde; o nome em azul, vinho ou verde-escuro).
//   Materiais: sem etapas TEV, cor = preta + textura × (branca − preta); com etapas, as do material (fontes 0–3 =
//   texturas, 4 = cor branca, 5 = cor dos vértices, 6 = etapa anterior, 7 = cor preta; modos substituir, multiplicar,
//   somar, interpolar, subtrair), vezes a cor dos vértices e a transparência dos painéis.
'use strict';
const clyt = require('../../../modulos/lib/clyt');
const bclim = require('../../../modulos/bclim');
const darc = require('../../../modulos/darc');
const lz11 = require('../../../modulos/lz11');

const ARC = 'romfs/Layout/msgWin/msg_win.arc';
const W = 400, H = 240;

function abrirArc(ctx) {
  let b = ctx.lerOriginal(ARC);
  if (!darc.detectar(ARC, b) && lz11.detectar(ARC, b)) b = lz11.abrir(b);
  return b;
}
function textura(ctx, arc, nome) {
  const vp = `${ARC}::timg/${nome}`;
  const ed = ctx.texturaEditada ? ctx.texturaEditada(vp, 0) : null;
  if (ed) return { W: ed.W, H: ed.H, rgba: ed.rgba };
  try { const c = bclim.abrir(darc.extrair(arc, 'timg/' + nome)); return bclim.ler(c, c.texturas[0]); } catch { return null; }
}

// ---------------- matrizes 2×3 (x' = a x + c y + e; y' = b x + d y + f) ----------------
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
function inv(m) { const d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; }
const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
function local(p) {
  const r = (p.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return [c * p.sx, s * p.sx, -s * p.sy, c * p.sy, p.x, p.y];
}
// o retângulo do painel no espaço dele (y para cima), pela origem: x %3 (esq., meio, dir.), y /3 (cima, meio, baixo)
function retangulo(p) {
  const ox = p.origem % 3, oy = Math.floor(p.origem / 3) % 3;
  const x0 = ox === 0 ? 0 : ox === 1 ? -p.w / 2 : -p.w, y1 = oy === 0 ? 0 : oy === 1 ? p.h / 2 : p.h;
  return { x0, x1: x0 + p.w, y0: y1 - p.h, y1 };
}
const TELA = [1, 0, 0, -1, W / 2, H / 2];          // layout (centro, y para cima) -> tela (canto, y para baixo)

// ---------------- amostragem ----------------
function amostrar(t, u, v, modoS, modoT) {
  const emb = (x, n, modo) => {
    const w = modo & 3;
    if (w === 1) return ((x % n) + n) % n;
    if (w === 2) { const p = ((x % (2 * n)) + 2 * n) % (2 * n); return p < n ? p : 2 * n - 1 - p; }
    return Math.max(0, Math.min(n - 1, x));
  };
  const lin = (modoS & 4) || (modoT & 4);
  const fx = u * t.W - 0.5, fy = v * t.H - 0.5;
  if (!lin) {
    const i = (emb(Math.floor(fx + 0.5), t.H > 0 ? t.W : 1, modoS) + emb(Math.floor(fy + 0.5), t.H, modoT) * t.W) * 4;
    return [t.rgba[i], t.rgba[i + 1], t.rgba[i + 2], t.rgba[i + 3]];
  }
  const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
  const xs = [emb(x0, t.W, modoS), emb(x0 + 1, t.W, modoS)], ys = [emb(y0, t.H, modoT), emb(y0 + 1, t.H, modoT)];
  const r = [0, 0, 0, 0];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const k = (xs[i] + ys[j] * t.W) * 4, f = (i ? ax : 1 - ax) * (j ? ay : 1 - ay);
    for (let c = 0; c < 4; c++) r[c] += t.rgba[k + c] * f;
  }
  return r;
}
function mtxTex(m, u, v) {
  if (!m) return [u, v];
  const r = m.rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  const x = (u - 0.5) * m.sx, y = (v - 0.5) * m.sy;
  return [c * x - s * y + 0.5 + m.x, s * x + c * y + 0.5 + m.y];
}

// ---------------- TEV ----------------
const n01 = (x) => x / 255;
function tev(mat, texs, vc) {
  const preta = mat.cores[0].map(n01), branca = mat.cores[1].map(n01);
  if (!mat.tev.length) {
    const t = texs[0] || [1, 1, 1, 1];
    return [0, 1, 2, 3].map(i => preta[i] + t[i] * (branca[i] - preta[i])).map((x, i) => x * vc[i]);
  }
  let prev = [1, 1, 1, 1];
  const fonte = (s) => (s <= 3 ? texs[s] || [0, 0, 0, 1] : s === 4 ? branca : s === 5 ? vc : s === 6 ? prev : s === 7 ? preta : [0, 0, 0, 0]);
  const opRgb = (c, o) => (o === 1 ? c.slice(0, 3).map(x => 1 - x) : o === 2 ? [c[3], c[3], c[3]] : o === 3 ? [1 - c[3], 1 - c[3], 1 - c[3]] : c.slice(0, 3));
  const opA = (c, o) => (o === 1 ? 1 - c[3] : o === 2 ? c[0] : o === 3 ? 1 - c[0] : c[3]);
  const comb = (modo, a, b, c) => {
    switch (modo) {
      case 0: return a; case 1: return a * b; case 2: return a + b; case 3: return a + b - 0.5;
      case 4: return a * c + b * (1 - c); case 5: return a - b; case 8: return (a + b) * c; case 9: return a * b + c;
      default: return a;
    }
  };
  for (const st of mat.tev) {
    const sc = [st.cor & 15, (st.cor >> 4) & 15, (st.cor >> 8) & 15], oc = [(st.cor >> 12) & 15, (st.cor >> 16) & 15, (st.cor >> 20) & 15], mc = (st.cor >> 24) & 15;
    const sa = [st.alfa & 15, (st.alfa >> 4) & 15, (st.alfa >> 8) & 15], oa = [(st.alfa >> 12) & 15, (st.alfa >> 16) & 15, (st.alfa >> 20) & 15], ma = (st.alfa >> 24) & 15;
    const [a, b, c] = sc.map((s, i) => opRgb(fonte(s), oc[i]));
    const [x, y, z] = sa.map((s, i) => opA(fonte(s), oa[i]));
    const rgb = [0, 1, 2].map(i => Math.max(0, Math.min(1, comb(mc, a[i], b[i], c[i]))));
    prev = [...rgb, Math.max(0, Math.min(1, comb(ma, x, y, z)))];
  }
  return prev;
}

// ---------------- desenho de um painel ----------------
// camada: Float32Array W*H*4 (0..1, alfa "reto"); desenha "por cima"
function desenharQuad(camada, m, ret, mat, texturas, vcores, uvs, alfa) {
  const im = inv(m);
  const cantos = [[ret.x0, ret.y1], [ret.x1, ret.y1], [ret.x0, ret.y0], [ret.x1, ret.y0]].map(([x, y]) => ap(m, x, y));
  const xmin = Math.max(0, Math.floor(Math.min(...cantos.map(c => c[0])))), xmax = Math.min(W - 1, Math.ceil(Math.max(...cantos.map(c => c[0]))));
  const ymin = Math.max(0, Math.floor(Math.min(...cantos.map(c => c[1])))), ymax = Math.min(H - 1, Math.ceil(Math.max(...cantos.map(c => c[1]))));
  const vc = (s, t) => [0, 1, 2, 3].map(i => n01((vcores[0][i] * (1 - s) + vcores[1][i] * s) * (1 - t) + (vcores[2][i] * (1 - s) + vcores[3][i] * s) * t));
  for (let py = ymin; py <= ymax; py++) {
    for (let px = xmin; px <= xmax; px++) {
      const [lx, ly] = ap(im, px + 0.5, py + 0.5);
      if (lx < ret.x0 || lx >= ret.x1 || ly < ret.y0 || ly > ret.y1) continue;
      const s = (lx - ret.x0) / (ret.x1 - ret.x0), t = (ret.y1 - ly) / (ret.y1 - ret.y0);
      const texs = mat.mapas.map((mp, k) => {
        const tx = texturas[mp.textura]; if (!tx) return [1, 1, 1, 1];
        const uv = uvs[Math.min(k, uvs.length - 1)] || [0, 0, 1, 0, 0, 1, 1, 1];
        let u = (uv[0] * (1 - s) + uv[2] * s) * (1 - t) + (uv[4] * (1 - s) + uv[6] * s) * t;
        let v = (uv[1] * (1 - s) + uv[3] * s) * (1 - t) + (uv[5] * (1 - s) + uv[7] * s) * t;
        [u, v] = mtxTex(mat.matrizes[k], u, v);
        return amostrar(tx, u, v, mp.s, mp.t).map(n01);
      });
      const c = tev(mat, texs, vc(s, t));
      const a = Math.max(0, Math.min(1, c[3] * alfa));
      if (a <= 0) continue;
      const k = (py * W + px) * 4, da = camada[k + 3], oa = a + da * (1 - a);
      for (let i = 0; i < 3; i++) camada[k + i] = (Math.max(0, Math.min(1, c[i])) * a + camada[k + i] * da * (1 - a)) / oa;
      camada[k + 3] = oa;
    }
  }
}

// janela com 4 quadros (cantos): cada um do tamanho da sua textura, esticado até o próximo canto (a textura "presa"
// na borda estende a última linha); giro 0 nada, 1 espelha na horizontal, 2 na vertical, 4 gira 180°
function desenharJanela(camada, m, p, L, texturas, alfa) {
  const r = retangulo(p);
  const tam = (q) => { const mat = L.materiais[q.material]; const t = mat && mat.mapas[0] && texturas[mat.mapas[0].textura]; return t ? [t.W, t.H] : [0, 0]; };
  const [lt, rt, lb, rb] = p.quadros;
  if (!lt) return;
  const [ltw, lth] = tam(lt), [rtw] = rt ? tam(rt) : [ltw], [, rbh] = rb ? tam(rb) : [0, lth], [lbw] = lb ? tam(lb) : [ltw];
  const Wp = r.x1 - r.x0, Hp = r.y1 - r.y0;
  const partes = [
    [lt, r.x0, r.y1, Wp - rtw, lth],                    // canto de cima à esquerda + borda de cima
    [rt, r.x1 - rtw, r.y1, rtw, Hp - rbh],              // canto de cima à direita + borda da direita
    [rb, r.x0 + lbw, r.y0 + rbh, Wp - lbw, rbh],        // canto de baixo à direita + borda de baixo
    [lb, r.x0, r.y1 - lth, lbw, Hp - lth],              // canto de baixo à esquerda + borda da esquerda
  ];
  for (const [q, x, yTopo, w, h] of partes) {
    if (!q || w <= 0 || h <= 0) continue;
    const mat = L.materiais[q.material]; if (!mat) continue;
    const [tw, th] = tam(q); if (!tw) continue;
    const su = w / tw, sv = h / th;
    // coordenadas de textura: 0 no canto, passando de 1 na direção da borda (a textura fica presa na última linha)
    let uv;
    switch (q.giro) {
      case 1: uv = [su, 0, 0, 0, su, sv, 0, sv]; break;        // espelhado na horizontal (o canto fica à direita)
      case 2: uv = [0, sv, su, sv, 0, 0, su, 0]; break;        // espelhado na vertical (o canto fica embaixo)
      case 4: uv = [su, sv, 0, sv, su, 0, 0, 0]; break;        // girado 180°
      default: uv = [0, 0, su, 0, 0, sv, su, sv];
    }
    desenharQuad(camada, m, { x0: x, x1: x + w, y0: yTopo - h, y1: yTopo }, mat, texturas, p.vcores, [uv], alfa);
  }
}

// ---------------- o balão ----------------
// op: { caixa: 'fala' | 'sistema', cor: 0..6 (jogo de cores), placa: 0 | 1 | 2 | null (sem placa) }
// -> { W, H, rgba (o balão sem o texto), seta: { rgba, x, y } (a setinha, numa camada à parte),
//      texto: { x, y, largura, linha, sombra: [dx, dy], alfaSombra }, nome: { x, y, w, h, cor: [r,g,b], corBaixo } | null }
function montar(ctx, op = {}) {
  const arc = abrirArc(ctx);
  const L = clyt.lerLayout(darc.extrair(arc, 'blyt/msg_win.bclyt'));
  const texturas = L.texturas.map(n => textura(ctx, arc, n));
  const cores = (nome, quadro) => {
    const a = clyt.lerAnimacao(darc.extrair(arc, 'anim/' + nome));
    for (const al of a.alvos) {
      const mat = L.materiais.find(x => x.nome === al.nome); if (!mat || al.tipo !== 1) continue;
      for (const t of al.etiquetas) for (const c of t.curvas) {
        if (t.tag !== 'CLMC' || c.alvo > 27) continue;
        const cor = mat.cores[c.alvo >> 2];
        cor[c.alvo & 3] = Math.max(0, Math.min(255, Math.round(clyt.valorNoQuadro(c.chaves, quadro))));
      }
    }
  };
  const sistema = op.caixa === 'sistema';
  cores('msg_win_win_color.bclan', Math.max(0, Math.min(6, op.cor | 0)));
  if (op.placa != null) cores('msg_win_npc_nam_winColor.bclan', Math.max(0, Math.min(2, op.placa | 0)));

  const camada = new Float32Array(W * H * 4), seta = new Float32Array(W * H * 4);
  const pular = new Set(['N_text', 'N_wait_pos_00', sistema ? 'N_soft' : 'N_hard']);
  if (sistema || op.placa == null) pular.add('N_win_nam_00');
  const info = { texto: null, nome: null, setaPos: null };
  const andar = (p, mPai, alfaPai, alvo) => {
    if (!p.visivel || pular.has(p.nome)) return;
    const m = mul(mPai, local(p));
    const alfa = alfaPai * p.alfa / 255;
    const destino = p.nome === 'N_pageicn_00' ? seta : alvo;
    if (p.nome === 'N_pageicn_00') { const [x, y] = ap(m, 0, 0); info.setaPos = [x, y]; }
    if (p.tipo === 'pic1') { const mat = L.materiais[p.material]; if (mat) desenharQuad(destino, m, retangulo(p), mat, texturas, p.vcores, p.uvs, alfa); }
    else if (p.tipo === 'wnd1') desenharJanela(destino, m, p, L, texturas, alfa);
    else if (p.tipo === 'txt1' && p.nome === 'T_nam_00') {
      const r = retangulo(p), a = ap(m, r.x0, r.y1), b = ap(m, r.x1, r.y0), mat = L.materiais[p.material];
      info.nome = { x: a[0], y: a[1], w: b[0] - a[0], h: b[1] - a[1], cor: mat.cores[1].slice(0, 3), corCima: p.corCima.slice(0, 3), corBaixo: p.corBaixo.slice(0, 3), fx: p.fx, fy: p.fy };
    }
    const passa = p.alfaFilhos ? alfa : alfaPai;
    for (const f of p.filhos) andar(f, m, passa, destino);
  };
  andar(L.raiz, TELA, 1, camada);
  // a caixa do texto (T_msg_00_W) e a sombra (S_msg_00_W)
  const t = L.paineis.get('T_msg_00_W'), s = L.paineis.get('S_msg_00_W');
  const caminho = (p) => { const r = []; for (let q = p; q; q = q.pai) r.unshift(q); return r; };
  const mDe = (p) => caminho(p).reduce((m, q) => mul(m, local(q)), TELA);
  const rt = retangulo(t), mt = mDe(t), canto = ap(mt, rt.x0, rt.y1), cs = ap(mDe(s), retangulo(s).x0, retangulo(s).y1);
  info.texto = { x: canto[0], y: canto[1], largura: rt.x1 - rt.x0, altura: rt.y1 - rt.y0, linha: t.fy + t.espLinhas, fx: t.fx, fy: t.fy,
    espLetras: t.espLetras, sombra: [cs[0] - canto[0], cs[1] - canto[1]], alfaSombra: s.alfa / 255 };
  const rgba = (f) => { const o = new Uint8Array(W * H * 4); for (let i = 0; i < f.length; i++) o[i] = Math.round(f[i] * 255); return o; };
  return { W, H, rgba: rgba(camada), seta: { rgba: rgba(seta), pos: info.setaPos }, texto: info.texto, nome: info.nome };
}

module.exports = { montar, ARC };
