// Formatos de imagem do img.bin do New Love Plus+ (fora os BCLIM dos .arc, que usam o módulo geral).
//   texi-nlp     texturas soltas dos pacotes: TEXI (descrição) + TEX (pixels), juntas por lib\pak.js num arquivo
//                virtual "NLPT". Formatos do TEXI (os mesmos números do .l2mgtex):
//                0 L4 · 1 L8 · 2 LA4 · 3 LA8 · 4 A4 · 5 A8 · 6 HILO8 · 7 RGB565 · 8 RGBA5551 · 9 RGBA4 · 10 RGBA8 · 11 RGB8 · 12 ETC1 · 13 ETC1A4
//                (3, 4 e 5 conferidos pelo tamanho dos dados e pela imagem: cabelo, fumaça, chuva). O campo "mipmap" = nº de níveis.
//   l2mgtex-nlp  texturas dos minijogos: cabeçalho de 0x80 bytes (largura, altura, formato, tamanho) + pixels
//   jpg-nlp      cenários (bs_*.jpg) e outras fotos: o JPG fica deitado no jogo (o alto da cena à direita); aqui
//                ele aparece em pé e volta a deitar no SALVAR. A qualidade é a maior que cabe no espaço do original.
// As texturas editadas mantêm os blocos de 8×8 que não mudaram (modulos\lib\texturas.js, opção "original").
'use strict';
const T = require('../../../modulos/lib/texturas');
const P = require('./pak');
const jpegDec = require('../../../modulos/lib/jpeg/decoder');
const jpegEnc = require('../../../modulos/lib/jpeg/encoder');

const FMT = { 0: 'L4', 1: 'L8', 2: 'LA4', 3: 'LA8', 4: 'A4', 5: 'A8', 6: 'HILO8', 7: 'RGB565', 8: 'RGBA5551', 9: 'RGBA4', 10: 'RGBA8', 11: 'RGB8', 12: 'ETC1', 13: 'ETC1A4' };

// níveis de mipmap: o campo "mipmap" do TEXI; confere pelo tamanho dos dados
function niveisPara(fmt, w, h, campo, bytes) {
  for (const n of [campo, campo + 1, 1]) if (n >= 1 && T.tamanhoComMipmaps(fmt, w, h, n) === bytes) return n;
  return null;
}

// ---------------- TEX + TEXI ----------------
const texi = {
  id: 'texi-nlp', nome: 'Textura TEX/TEXI (New Love Plus)', tipo: 'imagem', extensoes: ['.texi'],
  detectar: (nome, b) => P.ehTexVirtual(b),
  abrir(b, nome = 'textura') {
    const v = P.lerTexVirtual(b), fmt = FMT[v.formato], nm = String(nome).replace(/\.texi$/i, '');
    const t = { i: 0, nome: nm, W: v.ow > 0 ? v.ow : v.w, H: v.oh > 0 ? v.oh : v.h, w: v.w, h: v.h, formato: fmt || 'formato ' + v.formato, inicio: P.CAB_TEX };
    if (v.w <= 0 || v.h <= 0) t.problema = 'textura sem descrição (TEXI)';
    else if (!fmt) t.problema = 'formato de pixel desconhecido (' + v.formato + ')';
    else {
      const n = niveisPara(fmt, v.w, v.h, v.mipmap, v.dados.length);
      if (!n) t.problema = `tamanho dos dados (${v.dados.length} bytes) não confere com ${v.w}×${v.h} ${fmt}`;
      else { t.niveis = n; if (n > 1) t.detalhe = `${n} níveis de mipmap (refeitos no SALVAR)`; }
    }
    return { buf: b, texturas: [t] };
  },
  ler: (ctx, t) => T.decodificar(ctx.buf.subarray(t.inicio), t.formato, t.w, t.h, t.W, t.H),
  montar(ctx, trocas) {
    const t = ctx.texturas[0], img = trocas.get(0);
    if (!img) return Buffer.from(ctx.buf);
    const orig = ctx.buf.subarray(t.inicio);
    let px;
    if (t.niveis > 1) {
      // nível 0 preservando blocos; os outros refeitos a partir dele
      const base = T.codificar(img, t.formato, t.w, t.h, { original: orig });
      const cheia = T.decodificar(base, t.formato, t.w, t.h);
      const resto = T.codificarComMipmaps(cheia, t.formato, t.w, t.h, t.niveis).subarray(base.length);
      px = Buffer.concat([base, resto]);
    } else px = T.codificar(img, t.formato, t.w, t.h, { original: orig });
    return Buffer.concat([ctx.buf.subarray(0, t.inicio), px]);
  },
};

// ---------------- .l2mgtex (minijogos) ----------------
const CAB_L2 = 0x80;
const l2mg = {
  id: 'l2mgtex-nlp', nome: 'Textura dos minijogos (New Love Plus)', tipo: 'imagem', extensoes: ['.l2mgtex'],
  detectar: (nome, b) => /\.l2mgtex$/i.test(nome) && b.length >= CAB_L2 && b.readUInt32LE(12) === b.length - CAB_L2,
  abrir(b, nome = 'textura') {
    const w = b.readUInt32LE(0), h = b.readUInt32LE(4), f = b.readUInt32LE(8), n = b.readUInt32LE(12), fmt = FMT[f];
    const t = { i: 0, nome: String(nome).replace(/\.l2mgtex$/i, ''), W: w, H: h, w, h, formato: fmt || 'formato ' + f, inicio: CAB_L2 };
    if (!fmt) t.problema = 'formato de pixel desconhecido (' + f + ')';
    else if (T.tamanhoDados(fmt, w, h) !== n) t.problema = `tamanho dos dados (${n} bytes) não confere com ${w}×${h} ${fmt}`;
    return { buf: b, texturas: [t] };
  },
  ler: (ctx, t) => T.decodificar(ctx.buf.subarray(t.inicio), t.formato, t.w, t.h),
  montar(ctx, trocas) {
    const t = ctx.texturas[0], img = trocas.get(0);
    if (!img) return Buffer.from(ctx.buf);
    return Buffer.concat([ctx.buf.subarray(0, t.inicio), T.codificar(img, t.formato, t.w, t.h, { original: ctx.buf.subarray(t.inicio) })]);
  },
};

// ---------------- JPG ----------------
// girar: em pé (sentido anti-horário) / de volta
function emPe(img) {
  const { W, H } = img, src = Buffer.from(img.rgba.buffer, img.rgba.byteOffset, img.rgba.length), out = Buffer.alloc(W * H * 4);
  for (let ny = 0; ny < W; ny++) for (let nx = 0; nx < H; nx++) {
    const ox = W - 1 - ny, oy = nx;
    src.copy(out, (ny * H + nx) * 4, (oy * W + ox) * 4, (oy * W + ox) * 4 + 4);
  }
  return { W: H, H: W, rgba: out };
}
function deitar(img) {
  const { W, H, rgba } = img, out = Buffer.alloc(W * H * 4);       // W×H em pé -> H×W deitado
  const src = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.length);
  for (let oy = 0; oy < W; oy++) for (let ox = 0; ox < H; ox++) {
    const nx = oy, ny = H - 1 - ox;
    src.copy(out, (oy * H + ox) * 4, (ny * W + nx) * 4, (ny * W + nx) * 4 + 4);
  }
  return { W: H, H: W, rgba: out };
}
const deitado = (nome) => /^bs_|^bg_/i.test(String(nome));
const jpg = {
  id: 'jpg-nlp', nome: 'Foto JPG (New Love Plus)', tipo: 'imagem', extensoes: ['.jpg'],
  detectar: (nome, b) => /\.jpe?g$/i.test(nome) && b.length > 4 && b[0] === 0xFF && b[1] === 0xD8,
  abrir(b, nome = 'foto') {
    let W = 0, H = 0, problema = null;
    try { const d = jpegDec(b, { useTArray: true, formatAsRGBA: true }); W = d.width; H = d.height; }
    catch (e) { problema = 'JPG que o programa não consegue ler: ' + e.message; }
    const deit = deitado(nome);
    const t = { i: 0, nome: String(nome).replace(/\.jpe?g$/i, ''), W: deit ? H : W, H: deit ? W : H, formato: 'JPG', deitado: deit,
      detalhe: (deit ? 'guardado deitado no jogo · ' : '') + 'a qualidade se ajusta ao espaço do original' };
    if (problema) t.problema = problema;
    return { buf: b, nome, texturas: [t] };
  },
  ler(ctx, t) {
    const d = jpegDec(ctx.buf, { useTArray: true, formatAsRGBA: true });
    const img = { W: d.width, H: d.height, rgba: Buffer.from(d.data.buffer, d.data.byteOffset, d.data.length) };
    return t.deitado ? emPe(img) : img;
  },
  montar(ctx, trocas) {
    const t = ctx.texturas[0], img0 = trocas.get(0);
    if (!img0) return Buffer.from(ctx.buf);
    const img = t.deitado ? deitar(img0) : img0;
    const lim = ctx.buf.length;          // o espaço no pacote é o tamanho do original
    const cod = (q) => Buffer.from(jpegEnc({ width: img.W, height: img.H, data: img.rgba }, q).data);
    let lo = 20, hi = 95, melhor = null;
    while (lo <= hi) {
      const q = (lo + hi) >> 1, b = cod(q);
      if (b.length <= lim - 8) { melhor = b; lo = q + 1; } else hi = q - 1;
    }
    if (!melhor) throw new Error(`${t.nome}: nem com qualidade baixa o JPG coube no espaço do original (${lim} bytes).`);
    return melhor;
  },
  simular(ctx, t, img) { return jpg.ler({ buf: jpg.montar(ctx, new Map([[0, img]])) }, t); },
};

module.exports = { texi, l2mg, jpg, FMT, emPe, deitar };
