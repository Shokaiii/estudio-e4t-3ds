// Leitura completa de layouts do 3DS (BCLYT, "CLYT") e das animações (BCLAN, "CLAN"), para desenhar uma tela como
// o jogo desenha (as prévias dos plugins). Só leitura: a gravação dos textos dos layouts fica em modulos\bclyt.js.
//
// BCLYT: cabeçalho de 0x14 bytes e as seções em sequência (assinatura + tamanho):
//   lyt1  origem no centro?, largura e altura da tela
//   txl1  nomes das texturas (.bclim) · fnl1  nomes das fontes (.bcfnt)
//   mat1  materiais: nome (0x14), 7 cores RGBA (0 = cor "preta", 1 = cor "branca", 2–6 = constantes das etapas TEV),
//         flags (u32: mapas de textura bits 0–1, matrizes 2–3, geradores de coordenada 4–5, etapas TEV 6–8,
//         comparação de alfa bit 9, mistura bit 10…) e, nessa ordem: mapas (u16 textura, u8 S, u8 T), matrizes
//         (x, y, rotação, escala x, escala y), geradores (4 bytes), etapas TEV (12 bytes), alfa (8), mistura (4)
//   pan1 (painel vazio) · pic1 (imagem) · txt1 (texto) · wnd1 (janela: 4 margens float, nº de quadros em 0x5C, conteúdo
//   em 0x60 e tabela dos quadros em 0x64 — cada quadro: material + giro) · bnd1 (limite)
//   pas1/pae1 abrem e fecham os filhos do painel anterior · grp1 grupos (ignorados)
//   Painel: 0x08 flags (bit 0 visível, bit 1 alfa passa aos filhos), 0x09 origem (x = %3, y = /3 → 0 esq./cima,
//   1 meio, 2 dir./baixo), 0x0A alfa, 0x0C nome (0x18), 0x24 posição x, y, z, 0x30 rotação x, y, z, 0x3C escala x, y,
//   0x44 largura, 0x48 altura (tudo float).
// BCLAN: pat1 (quadros) e pai1 (o que muda): cada painel ou material tem etiquetas (FLPA posição/escala/rotação,
//   FLVC cores dos vértices e alfa, FLVI visível, FLMC cor do material, FLTS coordenadas de textura, FLTP textura)
//   e cada etiqueta, listas de quadros-chave (hermite: quadro, valor, inclinação; ou degraus).
'use strict';

const nomeZ = (b, p, n) => b.toString('latin1', p, p + n).replace(/\0.*$/s, '');
const cor = (b, p) => [b[p], b[p + 1], b[p + 2], b[p + 3]];

function secoes(b, assinatura) {
  if (b.toString('latin1', 0, 4) !== assinatura) throw new Error(`Assinatura "${assinatura}" não encontrada.`);
  const n = b.readUInt32LE(0x10);
  let p = b.readUInt16LE(6);
  const r = [];
  for (let i = 0; i < n && p + 8 <= b.length; i++) {
    const tam = b.readUInt32LE(p + 4);
    r.push({ sig: b.toString('latin1', p, p + 4), p, tam });
    p += tam;
  }
  return r;
}

function lerMaterial(b, p) {
  const m = { nome: nomeZ(b, p, 0x14), cores: [] };
  for (let i = 0; i < 7; i++) m.cores.push(cor(b, p + 0x14 + i * 4));
  const f = b.readUInt32LE(p + 0x30);
  m.flags = f;
  let q = p + 0x34;
  const nMap = f & 3, nMtx = (f >> 2) & 3, nGen = (f >> 4) & 3, nTev = (f >> 6) & 7;
  m.mapas = []; m.matrizes = []; m.tev = [];
  for (let i = 0; i < nMap; i++, q += 4) m.mapas.push({ textura: b.readUInt16LE(q), s: b[q + 2], t: b[q + 3] });
  for (let i = 0; i < nMtx; i++, q += 20) m.matrizes.push({ x: b.readFloatLE(q), y: b.readFloatLE(q + 4), rot: b.readFloatLE(q + 8), sx: b.readFloatLE(q + 12), sy: b.readFloatLE(q + 16) });
  q += nGen * 4;
  for (let i = 0; i < nTev; i++, q += 12) m.tev.push({ cor: b.readUInt32LE(q), alfa: b.readUInt32LE(q + 4), extra: b.readUInt32LE(q + 8) });
  if ((f >> 9) & 1) { m.alfaComp = { func: b.readUInt32LE(q), ref: b.readFloatLE(q + 4) }; q += 8; }
  if ((f >> 10) & 1) { m.mistura = [b[q], b[q + 1], b[q + 2], b[q + 3]]; q += 4; }
  return m;
}

function lerPainel(b, s) {
  const p = s.p;
  const pn = {
    tipo: s.sig, flags: b[p + 8], visivel: !!(b[p + 8] & 1), alfaFilhos: !!(b[p + 8] & 2), origem: b[p + 9], alfa: b[p + 0x0A],
    nome: nomeZ(b, p + 0x0C, 0x18),
    x: b.readFloatLE(p + 0x24), y: b.readFloatLE(p + 0x28), rot: b.readFloatLE(p + 0x38),
    sx: b.readFloatLE(p + 0x3C), sy: b.readFloatLE(p + 0x40), w: b.readFloatLE(p + 0x44), h: b.readFloatLE(p + 0x48), filhos: [],
  };
  const uvs = (q, n) => { const r = []; for (let i = 0; i < n; i++, q += 32) { const v = []; for (let k = 0; k < 8; k++) v.push(b.readFloatLE(q + k * 4)); r.push(v); } return r; };
  if (s.sig === 'pic1') {
    pn.vcores = [0, 1, 2, 3].map(i => cor(b, p + 0x4C + i * 4));
    pn.material = b.readUInt16LE(p + 0x5C);
    pn.uvs = uvs(p + 0x60, b.readUInt16LE(p + 0x5E));
  } else if (s.sig === 'txt1') {
    pn.material = b.readUInt16LE(p + 0x50); pn.fonte = b.readUInt16LE(p + 0x52);
    pn.posTexto = b[p + 0x54]; pn.alinhamento = b[p + 0x55];
    const ini = b.readUInt32LE(p + 0x58), bytes = b.readUInt16LE(p + 0x4E);
    pn.corCima = cor(b, p + 0x5C); pn.corBaixo = cor(b, p + 0x60);
    pn.fx = b.readFloatLE(p + 0x64); pn.fy = b.readFloatLE(p + 0x68); pn.espLetras = b.readFloatLE(p + 0x6C); pn.espLinhas = b.readFloatLE(p + 0x70);
    pn.texto = bytes >= 2 ? b.toString('utf16le', p + ini, p + ini + bytes - 2) : '';
  } else if (s.sig === 'wnd1') {
    pn.margens = [0, 1, 2, 3].map(i => b.readFloatLE(p + 0x4C + i * 4));      // esquerda, direita, cima, baixo
    const nq = b[p + 0x5C], c = p + b.readUInt32LE(p + 0x60), t = p + b.readUInt32LE(p + 0x64);
    pn.vcores = [0, 1, 2, 3].map(i => cor(b, c + i * 4));
    pn.material = b.readUInt16LE(c + 0x10);
    pn.uvs = uvs(c + 0x14, b.readUInt16LE(c + 0x12));
    pn.quadros = [];
    for (let i = 0; i < nq; i++) { const o = p + b.readUInt32LE(t + i * 4); pn.quadros.push({ material: b.readUInt16LE(o), giro: b[o + 2] }); }
  }
  return pn;
}

// -> { largura, altura, texturas: [nome], fontes: [nome], materiais, raiz, paineis: Map(nome -> painel) }
function lerLayout(b) {
  const r = { texturas: [], fontes: [], materiais: [], paineis: new Map(), raiz: null };
  let ultimo = null; const pilha = [];
  for (const s of secoes(b, 'CLYT')) {
    if (s.sig === 'lyt1') { r.centro = b[s.p + 8]; r.largura = b.readFloatLE(s.p + 0x0C); r.altura = b.readFloatLE(s.p + 0x10); }
    else if (s.sig === 'txl1' || s.sig === 'fnl1') {
      const n = b.readUInt32LE(s.p + 8), base = s.p + 0x0C, lista = s.sig === 'txl1' ? r.texturas : r.fontes;
      for (let i = 0; i < n; i++) lista.push(nomeZ(b, base + b.readUInt32LE(base + i * 4), 64));
    } else if (s.sig === 'mat1') {
      const n = b.readUInt32LE(s.p + 8);
      for (let i = 0; i < n; i++) r.materiais.push(lerMaterial(b, s.p + b.readUInt32LE(s.p + 0x0C + i * 4)));
    } else if (['pan1', 'pic1', 'txt1', 'wnd1', 'bnd1'].includes(s.sig)) {
      const pn = lerPainel(b, s);
      if (pilha.length) pilha[pilha.length - 1].filhos.push(pn); else r.raiz = pn;
      pn.pai = pilha.length ? pilha[pilha.length - 1] : null;
      if (!r.paineis.has(pn.nome)) r.paineis.set(pn.nome, pn);
      ultimo = pn;
    } else if (s.sig === 'pas1') pilha.push(ultimo);
    else if (s.sig === 'pae1') ultimo = pilha.pop();
  }
  return r;
}

// ---------------- animações ----------------
// -> { quadros, alvos: [{ nome, tipo: 0 painel | 1 material, etiquetas: [{ tag, curvas: [{ alvo, tipo, chaves }] }] }] }
//    chaves: [[quadro, valor, inclinação]] (hermite) ou [[quadro, valor]] (degraus)
function lerAnimacao(b) {
  const r = { quadros: 0, alvos: [] };
  for (const s of secoes(b, 'CLAN')) {
    if (s.sig === 'pat1') r.quadros = b.readInt16LE(s.p + 0x14) - b.readInt16LE(s.p + 0x12);
    if (s.sig !== 'pai1') continue;
    r.quadros = b.readUInt16LE(s.p + 8) || r.quadros;
    const nAlvos = b.readUInt16LE(s.p + 0x0E), tab = s.p + b.readUInt32LE(s.p + 0x10);
    for (let i = 0; i < nAlvos; i++) {
      const a = s.p + b.readUInt32LE(tab + i * 4);
      const alvo = { nome: nomeZ(b, a, 0x14), tipo: b[a + 0x15], etiquetas: [] };
      const nTags = b[a + 0x14];
      for (let k = 0; k < nTags; k++) {
        const t = a + b.readUInt32LE(a + 0x18 + k * 4);           // etiqueta: 4 letras, u8 nº de curvas, 3 bytes, início das curvas
        const tag = { tag: b.toString('latin1', t, t + 4), curvas: [] };
        const nCurvas = b[t + 4];
        for (let c = 0; c < nCurvas; c++) {
          // curva: u8 índice, u8 o que muda, u8 tipo (1 degraus, 2 hermite), u16 nº de chaves (0x04), u32 início (0x08)
          const cv = t + b.readUInt32LE(t + 8 + c * 4);
          const indice = b[cv], alvoC = b[cv + 1], tipo = b[cv + 2], n = b.readUInt16LE(cv + 4), ini = cv + b.readUInt32LE(cv + 8);
          const chaves = [];
          for (let j = 0; j < n; j++) {
            if (tipo === 2) { const q = ini + j * 12; chaves.push([b.readFloatLE(q), b.readFloatLE(q + 4), b.readFloatLE(q + 8)]); }
            else { const q = ini + j * 8; chaves.push([b.readFloatLE(q), b.readUInt16LE(q + 4)]); }
          }
          tag.curvas.push({ indice, alvo: alvoC, tipo, chaves });
        }
        alvo.etiquetas.push(tag);
      }
      r.alvos.push(alvo);
    }
  }
  return r;
}

// valor de uma curva no quadro f (hermite entre as chaves; degraus quando não há inclinação)
// (duas chaves no mesmo quadro = um salto: vale a última delas)
function valorNoQuadro(chaves, f) {
  if (!chaves.length) return 0;
  if (f < chaves[0][0]) return chaves[0][1];
  let i = 0;
  while (i + 1 < chaves.length && chaves[i + 1][0] <= f) i++;
  const a = chaves[i], c = chaves[i + 1];
  if (!c) return a[1];
  {
    if (a.length < 3) return a[1];
    const d = c[0] - a[0]; if (!d) return c[1];
    const t = (f - a[0]) / d, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * d * a[2] + (-2 * t3 + 3 * t2) * c[1] + (t3 - t2) * d * c[2];
  }
}

module.exports = { lerLayout, lerAnimacao, valorNoQuadro, secoes };
