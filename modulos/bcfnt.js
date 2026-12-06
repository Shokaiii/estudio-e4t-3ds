// Módulo BCFNT (imagem): fontes do 3DS. Cada "folha" é uma imagem com vários caracteres.
// Aqui as folhas podem ser vistas, exportadas e trocadas. Vindo do Estúdio ACNLWA.
// Caracteres novos (para os plugins): comporAcentos() desenha letras acentuadas a partir da letra base e
// do acento que a fonte já tem, nas células de caracteres que o jogo não usa (doadores), e remapear()
// aponta os códigos novos para essas células e copia as larguras da letra base. A fonte não cresce.
'use strict';
const T = require('./lib/texturas');

function lerFonte(b) {
  if (b.toString('latin1', 0, 4) !== 'CFNT') throw new Error('Assinatura "CFNT" não encontrada.');
  const fi = b.readUInt16LE(6);
  if (b.toString('latin1', fi, fi + 4) !== 'FINF') throw new Error('Bloco FINF não encontrado.');
  const tg = b.readUInt32LE(fi + 0x10) - 8, cm = b.readUInt32LE(fi + 0x18);
  if (b.toString('latin1', tg, tg + 4) !== 'TGLP') throw new Error('Bloco TGLP não encontrado.');
  const f = {
    celula: [b[tg + 8], b[tg + 9]], base: b[tg + 10], tamFolha: b.readUInt32LE(tg + 12), folhas: b.readUInt16LE(tg + 16),
    formato: T.PICA[b.readUInt16LE(tg + 18) & 0x7FFF], colunas: b.readUInt16LE(tg + 20), linhas: b.readUInt16LE(tg + 22),
    W: b.readUInt16LE(tg + 24), H: b.readUInt16LE(tg + 26), dados: b.readUInt32LE(tg + 28),
  };
  // Como o console: o primeiro bloco CMAP cuja faixa contém o código decide, mesmo se o código não estiver
  // nele (um bloco 0000–FFFF esconde os blocos que vêm depois).
  const mapa = new Map(), faixas = [];
  const coberto = (k) => faixas.some(([a, z]) => k >= a && k <= z);
  const pôr = (k, v) => { if (!coberto(k)) mapa.set(k, v); };
  for (let p = cm, voltas = 0; p && voltas < 4096; voltas++) {
    const c = p - 8;
    if (b.toString('latin1', c, c + 4) !== 'CMAP') break;
    const a = b.readUInt16LE(c + 8), z = b.readUInt16LE(c + 10), m = b.readUInt16LE(c + 12), prox = b.readUInt32LE(c + 16);
    if (m === 0) { const off = b.readUInt16LE(c + 20); for (let k = a; k <= z; k++) pôr(k, k - a + off); }
    else if (m === 1) { for (let k = a; k <= z; k++) { const v = b.readUInt16LE(c + 20 + (k - a) * 2); if (v !== 0xFFFF) pôr(k, v); } }
    else { const n = b.readUInt16LE(c + 20); for (let i = 0; i < n; i++) pôr(b.readUInt16LE(c + 22 + i * 4), b.readUInt16LE(c + 24 + i * 4)); }
    faixas.push([a, z]);
    p = prox;
  }
  f.mapa = mapa;
  f.porFolha = f.colunas * f.linhas;
  return f;
}

// ---------------- larguras (CWDH) ----------------
// -> { larg: [glifo] = [esquerda, largura do desenho, avanço], alter, padrao, ascendente, altura }
function lerLarguras(b) {
  const fi = b.readUInt16LE(6), larg = [];
  for (let p = b.readUInt32LE(fi + 0x14), voltas = 0; p && voltas < 1024; voltas++) {
    const c = p - 8;
    if (b.toString('latin1', c, c + 4) !== 'CWDH') break;
    const a = b.readUInt16LE(c + 8), z = b.readUInt16LE(c + 10);
    for (let g = a; g <= z; g++) larg[g] = [b.readInt8(c + 16 + (g - a) * 3), b[c + 17 + (g - a) * 3], b[c + 18 + (g - a) * 3]];
    p = b.readUInt32LE(c + 12);
  }
  return { larg, alter: b.readUInt16LE(fi + 0x0A), padrao: [b.readInt8(fi + 0x0C), b[fi + 0x0D], b[fi + 0x0E]], altura: b[fi + 0x1C], ascendente: b[fi + 0x1E] };
}
// posição de um glifo: folha e canto da célula (há 1 pixel de borda entre as células)
function celula(f, g) {
  const k = Math.floor(g / f.porFolha), r = g % f.porFolha;
  return { folha: k, x: (r % f.colunas) * (f.celula[0] + 1) + 1, y: Math.floor(r / f.colunas) * (f.celula[1] + 1) + 1 };
}
// alfa (0–255) da célula de um glifo; folha(k) -> { W, rgba }
function lerCelula(f, folha, g) {
  const c = celula(f, g), [cw, ch] = f.celula, im = folha(c.folha), a = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) a[y * cw + x] = im.rgba[((c.y + y) * im.W + c.x + x) * 4 + 3];
  return a;
}
function gravarCelula(f, im, g, a) {
  const c = celula(f, g), [cw, ch] = f.celula;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const o = ((c.y + y) * im.W + c.x + x) * 4;
    im.rgba[o] = im.rgba[o + 1] = im.rgba[o + 2] = 255; im.rgba[o + 3] = a[y * cw + x];
  }
}

// ---------------- letras acentuadas ----------------
// Decomposição: letra -> [base, acento]. "¸" = cedilha (feita com a vírgula da fonte).
const DECOMPOSICAO = {
  'á': 'a´', 'à': 'a`', 'â': 'a^', 'ã': 'a~', 'ä': 'a¨', 'é': 'e´', 'è': 'e`', 'ê': 'e^', 'ë': 'e¨',
  'í': 'ı´', 'ì': 'ı`', 'î': 'ı^', 'ï': 'ı¨', 'ó': 'o´', 'ò': 'o`', 'ô': 'o^', 'õ': 'o~', 'ö': 'o¨',
  'ú': 'u´', 'ù': 'u`', 'û': 'u^', 'ü': 'u¨', 'ñ': 'n~', 'ç': 'c¸',
  'Á': 'A´', 'À': 'A`', 'Â': 'A^', 'Ã': 'A~', 'Ä': 'A¨', 'É': 'E´', 'È': 'E`', 'Ê': 'E^', 'Ë': 'E¨',
  'Í': 'I´', 'Ì': 'I`', 'Î': 'I^', 'Ï': 'I¨', 'Ó': 'O´', 'Ò': 'O`', 'Ô': 'O^', 'Õ': 'O~', 'Ö': 'O¨',
  'Ú': 'U´', 'Ù': 'U`', 'Û': 'U^', 'Ü': 'U¨', 'Ñ': 'N~', 'Ç': 'C¸',
  'ª': 'a_', 'º': 'o_',
};
const LIMIAR = 40;
function caixa(a, cw, ch) {
  let x0 = cw, y0 = ch, x1 = -1, y1 = -1;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (a[y * cw + x] > LIMIAR) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}
// "ı": o "i" sem o pingo (apaga o que fica acima da primeira linha vazia)
function semPingo(a, cw, ch) {
  const r = Uint8Array.from(a), cx = caixa(r, cw, ch);
  if (!cx) return r;
  let y = cx.y0;
  while (y <= cx.y1 && r.subarray(y * cw, y * cw + cw).some(v => v > LIMIAR)) y++;
  if (y > cx.y1) return r;
  for (let k = 0; k < y * cw; k++) r[k] = 0;
  return r;
}
// cola "marca" (só a parte desenhada) com o canto em (dx, dy); fica o mais forte de cada pixel
function colar(dest, marca, cx, dx, dy, cw, ch) {
  for (let y = cx.y0; y <= cx.y1; y++) for (let x = cx.x0; x <= cx.x1; x++) {
    const X = dx + x - cx.x0, Y = dy + y - cx.y0;
    if (X < 0 || Y < 0 || X >= cw || Y >= ch) continue;
    const v = marca[y * cw + x]; if (v > dest[Y * cw + X]) dest[Y * cw + X] = v;
  }
}
function reduzir(a, cx, cw, ch, fator) {      // cópia reduzida (vizinho mais próximo) da parte desenhada
  const w = cx.x1 - cx.x0 + 1, h = cx.y1 - cx.y0 + 1, W = Math.max(1, Math.round(w * fator)), H = Math.max(1, Math.round(h * fator));
  const r = new Uint8Array(cw * ch);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) r[y * cw + x] = a[(cx.y0 + Math.floor(y / fator)) * cw + cx.x0 + Math.floor(x / fator)];
  return { a: r, cx: { x0: 0, y0: 0, x1: W - 1, y1: H - 1 } };
}
// desenha uma letra composta; alfaDe(ch) -> alfa da célula do caractere (ou null)
function comporLetra(letra, alfaDe, cw, ch) {
  const d = DECOMPOSICAO[letra]; if (!d) return null;
  const [b, ac] = [...d];
  let base = b === 'ı' ? (alfaDe('ı') || (alfaDe('i') && semPingo(alfaDe('i'), cw, ch))) : alfaDe(b);
  if (!base) return null;
  const out = Uint8Array.from(base), cb = caixa(base, cw, ch);
  if (!cb) return null;
  const meio = (cb.x0 + cb.x1) / 2;
  if (ac === '_') {                            // ª º: letra pequena no alto, sublinhada
    const p = reduzir(base, cb, cw, ch, 0.6); out.fill(0);
    const topo = Math.max(0, cb.y0 - 2), x = Math.round(meio - p.cx.x1 / 2);
    colar(out, p.a, p.cx, x, topo, cw, ch);
    const yl = topo + p.cx.y1 + 2;
    for (let xx = x; xx <= x + p.cx.x1 && yl < ch; xx++) if (xx >= 0 && xx < cw) out[yl * cw + xx] = 255;
    return out;
  }
  const marca = alfaDe(ac === '¸' ? ',' : ac); if (!marca) return null;
  const cm = caixa(marca, cw, ch); if (!cm) return null;
  const w = cm.x1 - cm.x0, h = cm.y1 - cm.y0;
  if (ac === '¸') colar(out, marca, cm, Math.round(meio - w / 2), cb.y1 + 1, cw, ch);              // embaixo da letra
  else colar(out, marca, cm, Math.round(meio - w / 2), Math.max(0, cb.y0 - 2 - h), cw, ch);        // em cima, com 1 pixel de folga
  return out;
}
// Desenha as letras pedidas nas células dos doadores.
//   b: a fonte original · folhas: [k] -> { W, H, rgba } (as que já estão editadas valem) · letras: texto
//   doadores: códigos que o jogo não usa (as células vão ser trocadas), na ordem
// -> { folhas: Map(k -> imagem nova), itens: [{ codigo, glifo, largura, doador }], faltou: [letras] }
function comporAcentos(b, folhas, letras, doadores) {
  const f = lerFonte(b), { larg } = lerLarguras(b), [cw, ch] = f.celula;
  const cache = new Map(), folha = (k) => { if (!cache.has(k)) cache.set(k, folhas(k)); return cache.get(k); };
  const alfaDe = (c) => { const g = f.mapa.get(c.codePointAt(0)); return g == null ? null : lerCelula(f, folha, g); };
  const livres = doadores.map(c => c.codePointAt(0)).filter(c => f.mapa.has(c));
  const itens = [], faltou = [], mexidas = new Map();
  for (const letra of [...letras]) {
    const cod = letra.codePointAt(0);
    if (f.mapa.has(cod)) continue;                                    // a fonte já tem
    const alfa = comporLetra(letra, alfaDe, cw, ch);
    if (!alfa || !livres.length) { faltou.push(letra); continue; }
    const doador = livres.shift(), g = f.mapa.get(doador), c = celula(f, g);
    if (!mexidas.has(c.folha)) { const im = folha(c.folha); mexidas.set(c.folha, { W: im.W, H: im.H, rgba: Buffer.from(im.rgba) }); }
    gravarCelula(f, mexidas.get(c.folha), g, alfa);
    const base = [...DECOMPOSICAO[letra]][0], gb = f.mapa.get((base === 'ı' ? 'i' : base).codePointAt(0));
    itens.push({ codigo: cod, glifo: g, largura: larg[gb] || larg[g], doador });
  }
  return { folhas: mexidas, itens, faltou };
}

// Aponta códigos novos para glifos existentes e troca a largura deles.
//   itens: [{ codigo, glifo, largura: [esquerda, desenho, avanço], doador? }]
// O código do doador deixa de apontar para a célula quando a tabela permite (CMAP por tabela);
// os códigos novos entram num bloco CMAP novo no fim do arquivo.
function remapear(b, itens) {
  if (!itens.length) return Buffer.from(b);
  const fi = b.readUInt16LE(6), out = Buffer.from(b);
  // larguras
  for (let p = out.readUInt32LE(fi + 0x14), voltas = 0; p && voltas < 1024; voltas++) {
    const c = p - 8; if (out.toString('latin1', c, c + 4) !== 'CWDH') break;
    const a = out.readUInt16LE(c + 8), z = out.readUInt16LE(c + 10);
    for (const it of itens) if (it.glifo >= a && it.glifo <= z) {
      const o = c + 16 + (it.glifo - a) * 3; out.writeInt8(it.largura[0], o); out[o + 1] = it.largura[1]; out[o + 2] = it.largura[2];
    }
    p = out.readUInt32LE(c + 12);
  }
  // CMAP: tira os doadores das tabelas. O console usa o primeiro bloco cuja faixa contém o código (e para ali,
  // mesmo sem achar), então os códigos novos entram no bloco de busca (método 2) que já cobre a faixa deles —
  // nesta fonte, o 0000–FFFF do fim. O bloco refeito vai para o fim do arquivo e toma o lugar do antigo na lista.
  const blocos = [];                                                // { c, ptr: posição de quem aponta para ele }
  for (let ptr = fi + 0x18, p = out.readUInt32LE(ptr), voltas = 0; p && voltas < 4096; voltas++) {
    const c = p - 8; if (out.toString('latin1', c, c + 4) !== 'CMAP') break;
    const a = out.readUInt16LE(c + 8), z = out.readUInt16LE(c + 10), m = out.readUInt16LE(c + 12);
    if (m === 1) for (const it of itens) if (it.doador != null && it.doador >= a && it.doador <= z) out.writeUInt16LE(0xFFFF, c + 20 + (it.doador - a) * 2);
    blocos.push({ c, ptr, a, z, m });
    ptr = c + 16; p = out.readUInt32LE(ptr);
  }
  if (!blocos.length) throw new Error('Bloco CMAP não encontrado.');
  const novos = new Map(itens.map(it => [it.codigo, it.glifo]));
  const cobre = (bl, k) => k >= bl.a && k <= bl.z;
  const primeiro = (k) => blocos.find(bl => cobre(bl, k));
  // códigos que já são decididos por um bloco de tabela fixa (método 0/1) não podem entrar
  for (const k of novos.keys()) { const bl = primeiro(k); if (bl && bl.m !== 2) throw new Error(`O código U+${k.toString(16).toUpperCase().padStart(4, '0')} já pertence a outro bloco da fonte.`); }
  const alvo = blocos.find(bl => bl.m === 2 && [...novos.keys()].some(k => primeiro(k) === bl));
  let pares, a, z, prox, ptr;
  if (alvo) {                                                       // junta ao bloco de busca existente
    const m = new Map(), n = out.readUInt16LE(alvo.c + 20);
    for (let i = 0; i < n; i++) m.set(out.readUInt16LE(alvo.c + 22 + i * 4), out.readUInt16LE(alvo.c + 24 + i * 4));
    for (const [k, g] of novos) if (primeiro(k) === alvo) m.set(k, g);
    pares = [...m].sort((x, y) => x[0] - y[0]); a = alvo.a; z = alvo.z; prox = out.readUInt32LE(alvo.c + 16); ptr = alvo.ptr;
  }
  const soltos = [...novos].filter(([k]) => !primeiro(k));          // fora de todas as faixas: bloco novo no fim
  const montarBloco = (lista, a, z, prox) => {
    const tam = (20 + 2 + lista.length * 4 + 3) & ~3, bl = Buffer.alloc(tam);
    bl.write('CMAP', 0, 'latin1'); bl.writeUInt32LE(tam, 4);
    bl.writeUInt16LE(a, 8); bl.writeUInt16LE(z, 10); bl.writeUInt16LE(2, 12); bl.writeUInt32LE(prox, 16);
    bl.writeUInt16LE(lista.length, 20);
    lista.forEach(([c, g], k) => { bl.writeUInt16LE(c, 22 + k * 4); bl.writeUInt16LE(g, 24 + k * 4); });
    return bl;
  };
  let novo = out, extra = 0;
  const anexar = (bl) => { const fim = (novo.length + 3) & ~3; novo = Buffer.concat([novo, Buffer.alloc(fim - novo.length), bl]); extra++; return fim + 8; };
  if (alvo) { const dados = anexar(montarBloco(pares, a, z, prox)); novo.writeUInt32LE(dados, ptr); }   // o antigo fica sem uso
  if (soltos.length) {
    soltos.sort((x, y) => x[0] - y[0]);
    const dados = anexar(montarBloco(soltos, soltos[0][0], soltos[soltos.length - 1][0], 0));
    // o último da lista (que pode ser o bloco refeito) aponta para o novo
    let p = novo.readUInt32LE(fi + 0x18), ultimo = null;
    for (let v = 0; p && v < 4096; v++) { ultimo = p - 8; p = novo.readUInt32LE(ultimo + 16); }
    novo.writeUInt32LE(dados, ultimo + 16);
  }
  novo.writeUInt32LE(novo.length, 0x0C);
  novo.writeUInt32LE(novo.readUInt32LE(0x10) + extra, 0x10);
  return novo;
}

module.exports = {
  lerLarguras, celula, lerCelula, comporAcentos, comporLetra, remapear, DECOMPOSICAO,
  id: 'bcfnt', nome: 'Fonte BCFNT', tipo: 'imagem', extensoes: ['.bcfnt'],
  lerFonte,
  detectar: (nome, b) => b.length >= 0x20 && b.toString('latin1', 0, 4) === 'CFNT',
  abrir(b) {
    const f = lerFonte(b);
    if (!f.formato) throw new Error('Formato das folhas da fonte desconhecido.');
    const porGlifo = new Map();
    for (const [c, g] of f.mapa) porGlifo.set(g, c);
    const texturas = [];
    for (let k = 0; k < f.folhas; k++) {
      let chars = '';
      for (let g = k * f.porFolha; g < (k + 1) * f.porFolha; g++) { const c = porGlifo.get(g); if (c != null) chars += String.fromCharCode(c); }
      texturas.push({ i: k, nome: 'folha_' + String(k).padStart(3, '0'), W: f.W, H: f.H, w: f.W, h: f.H, formato: f.formato,
        inicio: f.dados + k * f.tamFolha, detalhe: chars ? `${[...chars].length} caracteres: ${chars.slice(0, 60)}${chars.length > 60 ? '…' : ''}` : '' });
    }
    return { buf: b, fonte: f, texturas };
  },
  ler: (ctx, t) => T.decodificar(ctx.buf.subarray(t.inicio), t.formato, t.w, t.h),
  montar(ctx, trocas) {
    const buf = Buffer.from(ctx.buf);
    for (const [i, img] of trocas) { const t = ctx.texturas[i]; T.codificar(img, t.formato, t.w, t.h).copy(buf, t.inicio); }
    return buf;
  },
};
