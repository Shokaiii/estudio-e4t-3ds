// Fontes das falas e da interface do New Love Plus+: img.bin 5370 (12×13) e 5371 (14×14), formato FNTB.
//   0x00 u32 início dos desenhos · 0x04 u16 quantidade · 0x06 u16 largura · 0x08 u16 altura · 0x0A u16 pixels
//   0x10 registros de 12 bytes: código (u32), tamanho do desenho (u16), corte à esquerda (u8), avanço (u8),
//        posição do desenho (u32, a partir do início dos desenhos). Os registros ficam em ordem de código.
//   Código: até U+007F o próprio número; acima disso os bytes do UTF-8 juntos (ex.: "あ" = 0xE38182).
//   Desenho: 4 bits por pixel, linha por linha, o pixel da esquerda no nibble de cima.
//
// Na aba Imagens cada fonte aparece em folhas de 32×32 caracteres (1 pixel de separação), branco com transparência.
// Não há letras acentuadas. Na primeira abertura do projeto, o plugin desenha as letras do português (letra da fonte
// + acento desenhado à mão; a maiúscula encolhe na altura quando não há espaço em cima) nas células do cirílico e
// do grego, que o jogo não usa, e deixa
// essas folhas como imagens editadas. No SALVAR, os registros dessas células ganham os códigos novos (com o corte e
// o avanço da letra base) e voltam para a ordem de código. A fonte não muda de tamanho.
'use strict';

const FONTES = ['romfs/img.bin::5370.fntb', 'romfs/img.bin::5371.fntb'];
const FONTE_FALAS = FONTES[1];
const LETRAS = 'áàâãéêíóôõúüçÁÀÂÃÉÊÍÓÔÕÚÇªº«»—';
const COPIAS = { '«': '≪', '»': '≫', '—': '―' };                     // símbolos copiados de outro caractere da fonte
const DOADORES = [...'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюяЁё',
  ...'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρστυφχψω'];
const MARCA = 'fonte-pt-1';
const COLUNAS = 32, LINHAS = 32, POR_FOLHA = COLUNAS * LINHAS;

const codigoDe = (ch) => { const cp = ch.codePointAt(0); if (cp < 0x80) return cp; return parseInt(Buffer.from(ch, 'utf8').toString('hex'), 16) >>> 0; };
function caractereDe(c) {
  if (c < 0x80) return String.fromCodePoint(c);
  const n = c > 0xFFFFFF ? 4 : c > 0xFFFF ? 3 : 2, b = Buffer.alloc(4); b.writeUInt32BE(c >>> 0);
  return b.subarray(4 - n).toString('utf8');
}

function ler(b) {
  if (b.length < 0x10) throw new Error('Fonte FNTB curta demais.');
  const dados = b.readUInt32LE(0), n = b.readUInt16LE(4), w = b.readUInt16LE(6), h = b.readUInt16LE(8);
  if (dados !== 0x10 + n * 12 || w < 4 || w > 32 || h < 4 || h > 32) throw new Error('Cabeçalho FNTB não reconhecido.');
  const tam = Math.ceil(w * h / 2), regs = [];
  for (let i = 0; i < n; i++) {
    const o = 0x10 + i * 12;
    regs.push({ i, o, codigo: b.readUInt32LE(o), tamanho: b.readUInt16LE(o + 4), x: b[o + 6], avanco: b[o + 7], pos: b.readUInt32LE(o + 8) });
  }
  return { dados, n, w, h, tam, regs };
}
const ehFntb = (b) => { try { ler(b); return true; } catch { return false; } };

// alfa (0–255) de um glifo
function alfaGlifo(b, f, r) {
  const a = new Uint8Array(f.w * f.h), o = f.dados + r.pos;
  for (let p = 0; p < f.w * f.h; p++) { const v = b[o + (p >> 1)]; a[p] = ((p & 1) ? v & 15 : v >> 4) * 17; }
  return a;
}
function gravarGlifo(out, f, r, a) {
  const o = f.dados + r.pos;
  for (let k = 0; k < f.tam; k++) out[o + k] = 0;
  for (let p = 0; p < f.w * f.h; p++) { const v = Math.min(15, Math.round(a[p] / 17)); out[o + (p >> 1)] |= (p & 1) ? v : v << 4; }
}

// ---------------- folhas ----------------
const tamFolha = (f) => ({ W: COLUNAS * (f.w + 1) + 1, H: LINHAS * (f.h + 1) + 1 });
const lugar = (f, g) => { const r = g % POR_FOLHA; return { folha: Math.floor(g / POR_FOLHA), x: (r % COLUNAS) * (f.w + 1) + 1, y: Math.floor(r / COLUNAS) * (f.h + 1) + 1 }; };
function folhaImagem(b, f, k) {
  const { W, H } = tamFolha(f), rgba = Buffer.alloc(W * H * 4);
  for (let g = k * POR_FOLHA; g < Math.min(f.n, (k + 1) * POR_FOLHA); g++) {
    const a = alfaGlifo(b, f, f.regs[g]), l = lugar(f, g);
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      const o = ((l.y + y) * W + l.x + x) * 4;
      rgba[o] = rgba[o + 1] = rgba[o + 2] = 255; rgba[o + 3] = a[y * f.w + x];
    }
  }
  return { W, H, rgba };
}
function alfaDaFolha(img, f, g) {
  const l = lugar(f, g), a = new Uint8Array(f.w * f.h);
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) a[y * f.w + x] = img.rgba[((l.y + y) * img.W + l.x + x) * 4 + 3];
  return a;
}
function gravarNaFolha(img, f, g, a) {
  const l = lugar(f, g);
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
    const o = ((l.y + y) * img.W + l.x + x) * 4;
    img.rgba[o] = img.rgba[o + 1] = img.rgba[o + 2] = 255; img.rgba[o + 3] = a[y * f.w + x];
  }
}

// ---------------- letras novas ----------------
// Acentos desenhados à mão (2 linhas; a fonte tem acentos só do tamanho de um kanji). "#" = tinta, "+" = meia tinta.
const ACENTOS = {
  '´': ['.+#', '#+.'], '`': ['#+.', '.+#'], '^': ['.#.', '#.#'], '~': ['.##.#', '#.##.'], '¨': ['#.#'], '¸': ['.#.', '##.'],
};
const DECOMP = {
  'á': 'a´', 'à': 'a`', 'â': 'a^', 'ã': 'a~', 'é': 'e´', 'ê': 'e^', 'í': 'ı´', 'ó': 'o´', 'ô': 'o^', 'õ': 'o~', 'ú': 'u´', 'ü': 'u¨', 'ç': 'c¸',
  'Á': 'A´', 'À': 'A`', 'Â': 'A^', 'Ã': 'A~', 'É': 'E´', 'Ê': 'E^', 'Í': 'I´', 'Ó': 'O´', 'Ô': 'O^', 'Õ': 'O~', 'Ú': 'U´', 'Ç': 'C¸',
};
const LIMIAR = 40;
function caixa(a, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x] > LIMIAR) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}
// "ı": o "i" sem o pingo (apaga o que fica acima da primeira linha vazia)
function semPingo(a, w, h) {
  const r = Uint8Array.from(a), c = caixa(r, w, h); if (!c) return r;
  let y = c.y0; while (y <= c.y1 && r.subarray(y * w, y * w + w).some(v => v > LIMIAR)) y++;
  if (y <= c.y1) r.fill(0, 0, y * w);
  return r;
}
function desenharAcento(out, padrao, xc, y0, w, h) {
  const largura = padrao[0].length, x0 = Math.round(xc - (largura - 1) / 2);
  padrao.forEach((linha, dy) => [...linha].forEach((c, dx) => {
    const x = x0 + dx, y = y0 + dy; if (c === '.' || x < 0 || y < 0 || x >= w || y >= h) return;
    out[y * w + x] = Math.max(out[y * w + x], c === '#' ? 255 : 136);
  }));
}
// letra acentuada: base + acento; se não houver espaço em cima, a letra encolhe na altura (as maiúsculas)
function comporLetra(letra, alfaDe, w, h) {
  const d = DECOMP[letra]; if (!d) return null;
  const [b, ac] = [...d];
  const base = b === 'ı' ? (alfaDe('ı') || (alfaDe('i') && semPingo(alfaDe('i'), w, h))) : alfaDe(b);
  if (!base) return null;
  const c = caixa(base, w, h); if (!c) return null;
  const padrao = ACENTOS[ac], xc = (c.x0 + c.x1) / 2;
  if (ac === '¸') {                                               // embaixo, encostada na letra
    const out = Uint8Array.from(base);
    const yb = Math.min(c.y1 + 1, h - padrao.length);
    if (yb <= c.y1) {                                              // sem espaço embaixo: sobe a letra
      const sobe = c.y1 + 1 - yb;
      out.fill(0);
      for (let y = c.y0; y <= c.y1; y++) for (let x = 0; x < w; x++) if (y - sobe >= 0) out[(y - sobe) * w + x] = base[y * w + x];
      desenharAcento(out, padrao, xc, c.y1 + 1 - sobe, w, h);
    } else desenharAcento(out, padrao, xc, yb, w, h);
    return out;
  }
  const alt = padrao.length, folga = 1;
  let topo = c.y0;                                                  // onde a letra começa depois de encolher
  if (topo < alt + folga) topo = Math.min(c.y1 - 3, alt + folga);
  const out = new Uint8Array(w * h);
  const H0 = c.y1 - c.y0 + 1, H1 = c.y1 - topo + 1;
  for (let y = topo; y <= c.y1; y++) {
    const oy = H1 === H0 ? y : c.y0 + Math.round((y - topo) * (H0 - 1) / Math.max(1, H1 - 1));
    for (let x = 0; x < w; x++) out[y * w + x] = base[oy * w + x];
  }
  desenharAcento(out, padrao, xc, Math.max(0, topo - folga - alt), w, h);
  return out;
}
// ª º: letra pequena no alto, sublinhada
function ordinal(letra, alfaDe, w, h) {
  const base = alfaDe(letra === 'ª' ? 'a' : 'o'); if (!base) return null;
  const c = caixa(base, w, h); if (!c) return null;
  const out = new Uint8Array(w * h), f = 0.6, W = Math.max(1, Math.round((c.x1 - c.x0 + 1) * f)), H = Math.max(1, Math.round((c.y1 - c.y0 + 1) * f));
  const x0 = Math.round((c.x0 + c.x1) / 2 - (W - 1) / 2), y0 = 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[(y0 + y) * w + x0 + x] = base[(c.y0 + Math.floor(y / f)) * w + c.x0 + Math.floor(x / f)];
  for (let x = x0; x < x0 + W; x++) out[(y0 + H + 1) * w + x] = 255;
  return out;
}

// -> { folhas: Map(k -> imagem), itens: [{ letra, codigo, glifo (índice do registro), x, avanco }], faltou }
function compor(b, folhas) {
  const f = ler(b);
  const porCodigo = new Map(f.regs.map(r => [r.codigo, r]));
  const cache = new Map(), folha = (k) => { if (!cache.has(k)) cache.set(k, folhas ? folhas(k) : folhaImagem(b, f, k)); return cache.get(k); };
  const alfaDe = (ch) => { const r = porCodigo.get(codigoDe(ch)); return r ? alfaDaFolha(folha(Math.floor(r.i / POR_FOLHA)), f, r.i) : null; };
  const livres = DOADORES.map(c => porCodigo.get(codigoDe(c))).filter(Boolean);
  const itens = [], faltou = [], mexidas = new Map();
  for (const letra of [...LETRAS]) {
    if (porCodigo.has(codigoDe(letra))) continue;                               // a fonte já tem
    const fonteCopia = COPIAS[letra];
    const alfa = fonteCopia ? alfaDe(fonteCopia) : 'ªº'.includes(letra) ? ordinal(letra, alfaDe, f.w, f.h) : comporLetra(letra, alfaDe, f.w, f.h);
    const baseCh = fonteCopia || ('ªº'.includes(letra) ? 'a' : (DECOMP[letra] || ' ')[0].replace('ı', 'i'));
    const base = porCodigo.get(codigoDe(baseCh));
    if (!alfa || !base || !livres.length) { faltou.push(letra); continue; }
    const doador = livres.shift(), k = Math.floor(doador.i / POR_FOLHA);
    if (!mexidas.has(k)) { const im = folha(k); mexidas.set(k, { W: im.W, H: im.H, rgba: Buffer.from(im.rgba) }); }
    gravarNaFolha(mexidas.get(k), f, doador.i, alfa);
    itens.push({ letra, codigo: codigoDe(letra), glifo: doador.i, x: base.x, avanco: base.avanco });
  }
  return { folhas: mexidas, itens, faltou };
}

// ---------------- formato ----------------
const formato = {
  id: 'fonte-nlp', nome: 'Fonte FNTB (New Love Plus, com as letras do português)', tipo: 'imagem', extensoes: ['.fntb'],
  detectar: (nome, b) => /\.fntb$/i.test(nome) && ehFntb(b),
  abrir(b) {
    const f = ler(b), { W, H } = tamFolha(f), texturas = [];
    for (let k = 0; k * POR_FOLHA < f.n; k++) {
      const a = k * POR_FOLHA, z = Math.min(f.n, a + POR_FOLHA) - 1;
      texturas.push({ i: k, nome: `folha ${k + 1}`, W, H, formato: 'A4', detalhe: `caracteres ${a + 1}–${z + 1} · ${f.w}×${f.h} cada, 16 tons de transparência` });
    }
    return { buf: b, fonte: f, texturas };
  },
  ler: (ctx, t) => folhaImagem(ctx.buf, ctx.fonte, t.i),
  avisos: () => ['Desenhe em branco: o jogo usa só a transparência (16 tons). Cada caractere ocupa a sua célula; a linha de 1 pixel entre as células é ignorada.'],
  simular(ctx, t, img) {                           // 16 tons de transparência, em branco
    const out = { W: img.W, H: img.H, rgba: Buffer.alloc(img.rgba.length) };
    for (let p = 0; p < img.rgba.length; p += 4) { out.rgba[p] = out.rgba[p + 1] = out.rgba[p + 2] = 255; out.rgba[p + 3] = Math.min(15, Math.round(img.rgba[p + 3] / 17)) * 17; }
    return out;
  },
  montar(ctx, trocas) {
    const b = ctx.buf, f = ctx.fonte, out = Buffer.from(b);
    for (const [k, img] of trocas) for (let g = k * POR_FOLHA; g < Math.min(f.n, (k + 1) * POR_FOLHA); g++) gravarGlifo(out, f, f.regs[g], alfaDaFolha(img, f, g));
    // letras novas: só as que estão em folhas editadas (se a folha voltar à original, a letra sai junto)
    const itens = compor(b).itens.filter(it => trocas.has(Math.floor(it.glifo / POR_FOLHA)));
    if (itens.length) {
      const regs = f.regs.map(r => ({ ...r }));
      for (const it of itens) Object.assign(regs[it.glifo], { codigo: it.codigo, x: it.x, avanco: it.avanco });
      regs.sort((x, y) => (x.codigo - y.codigo) || (x.i - y.i));
      regs.forEach((r, k) => {
        const o = 0x10 + k * 12;
        out.writeUInt32LE(r.codigo >>> 0, o); out.writeUInt16LE(r.tamanho, o + 4); out[o + 6] = r.x; out[o + 7] = r.avanco; out.writeUInt32LE(r.pos, o + 8);
      });
    }
    return out;
  },
};

// aoAbrir: na primeira vez, deixa as folhas com as letras novas como edição das duas fontes
function preparar(api, png) {
  if (api.marca(MARCA)) return 0;
  let n = 0;
  for (const vp of FONTES) {
    let buf; try { buf = api.ler(vp); } catch { continue; }
    const f = ler(buf);
    const r = compor(buf, (k) => { const e = api.imagens.editada(vp, k); return e ? png.lerPng(e) : folhaImagem(buf, f, k); });
    for (const [k, img] of r.folhas) { api.imagens.importar(vp, k, png.gravarPng(img)); n++; }
  }
  api.marca(MARCA, true);
  return n;
}

// Para a prévia: a fonte das falas como vai ficar. -> { w, h, mapa: [[codepoint, glifo]], larg: [[x, avanço]], alfa }
function paraPrevia(buf, editada) {
  const ctx = formato.abrir(buf), trocas = new Map();
  for (const t of ctx.texturas) { const e = editada(t.i); if (e) trocas.set(t.i, e); }
  const final = trocas.size ? formato.montar(ctx, trocas) : buf;
  const f = ler(final), alfa = new Uint8Array(f.n * f.w * f.h);
  f.regs.forEach((r, g) => alfa.set(alfaGlifo(final, f, r), g * f.w * f.h));
  return { w: f.w, h: f.h, mapa: f.regs.map((r, g) => [caractereDe(r.codigo).codePointAt(0), g]), larg: f.regs.map(r => [r.x, r.avanco]), alfa };
}

module.exports = { FONTES, FONTE_FALAS, LETRAS, DOADORES, MARCA, ler, compor, formato, preparar, paraPrevia, codigoDe, caractereDe, POR_FOLHA };
