// Construtores de arquivos de teste (MSBT, UMSBT, DARC, BCLIM, LZ11, OFS3, BCLYT), usados pelos testes.
// Montam arquivos pequenos no mesmo formato dos jogos, sem precisar de arquivos reais.
'use strict';
const T = require('../modulos/lib/texturas');
const lz11 = require('../modulos/lib/lz11');

const alinhar = (partes, total, n, encher = 0) => { const f = (n - (total % n)) % n; if (f) partes.push(Buffer.alloc(f, encher)); return total + f; };

// textos: [{ rotulo, raw? , texto }] — texto simples (sem códigos) ou raw (Buffer UTF-16 terminado em 0)
function msbt(mensagens) {
  const n = mensagens.length;
  const sec = (nome, dados) => { const h = Buffer.alloc(16); h.write(nome, 0, 'latin1'); h.writeUInt32LE(dados.length, 4); return [h, dados]; };
  // LBL1 com um só grupo
  const rot = mensagens.map((m, i) => { const nm = Buffer.from(m.rotulo, 'latin1'); const b = Buffer.alloc(1 + nm.length + 4); b[0] = nm.length; nm.copy(b, 1); b.writeUInt32LE(i, 1 + nm.length); return b; });
  const lblCab = Buffer.alloc(12); lblCab.writeUInt32LE(1, 0); lblCab.writeUInt32LE(n, 4); lblCab.writeUInt32LE(12, 8);
  const lbl = Buffer.concat([lblCab, ...rot]);
  const atr = Buffer.alloc(8); atr.writeUInt32LE(n, 0); atr.writeUInt32LE(0, 4);
  const textos = mensagens.map(m => m.raw || Buffer.concat([Buffer.from(m.texto, 'utf16le'), Buffer.alloc(2)]));
  const tcab = Buffer.alloc(4 + n * 4); tcab.writeUInt32LE(n, 0);
  let off = tcab.length; textos.forEach((t, i) => { tcab.writeUInt32LE(off, 4 + i * 4); off += t.length; });
  const txt = Buffer.concat([tcab, ...textos]);
  const cab = Buffer.alloc(0x20); cab.write('MsgStdBn', 0, 'latin1'); cab.writeUInt16LE(0xFEFF, 8); cab[0x0C] = 1; cab[0x0D] = 3; cab.writeUInt16LE(3, 0x0E);
  const partes = [cab]; let total = 0x20;
  for (const [h, dd] of [sec('LBL1', lbl), sec('ATR1', atr), sec('TXT2', txt)]) { partes.push(h, dd); total += 16 + dd.length; total = alinhar(partes, total, 16, 0xAB); }
  const out = Buffer.concat(partes); out.writeUInt32LE(out.length, 0x12);
  return out;
}

function umsbt(lista) {
  const tab = Buffer.alloc(lista.length * 8);
  const partes = [tab]; let total = tab.length;
  total = alinhar(partes, total, 16);
  lista.forEach((m, i) => { tab.writeUInt32LE(total, i * 8); tab.writeUInt32LE(m.length, i * 8 + 4); partes.push(m); total += m.length; total = alinhar(partes, total, 16); });
  return Buffer.concat(partes);
}

// arquivos: [{ nome, dados }] na raiz do pacote
function darc(arquivos) {
  const nomes = [Buffer.from('\0', 'utf16le'), Buffer.from('.\0', 'utf16le'), ...arquivos.map(a => Buffer.from(a.nome + '\0', 'utf16le'))];
  const offs = []; let o = 0; for (const b of nomes) { offs.push(o); o += b.length; }
  const n = 2 + arquivos.length;
  const tabela = Buffer.alloc(n * 12);
  tabela.writeUInt32LE(0x01000000 | offs[0], 0); tabela.writeUInt32LE(0, 4); tabela.writeUInt32LE(n, 8);
  tabela.writeUInt32LE(0x01000000 | offs[1], 12); tabela.writeUInt32LE(0, 16); tabela.writeUInt32LE(n, 20);
  const cab = Buffer.alloc(0x1C);
  const tab = Buffer.concat([tabela, ...nomes]);
  let pos = 0x1C + tab.length; const partes = [cab, tab];
  pos = alinhar(partes, pos, 0x80);
  const inicioDados = pos;
  arquivos.forEach((a, k) => {
    pos = alinhar(partes, pos, 0x80);
    tabela.writeUInt32LE(offs[2 + k], (2 + k) * 12); tabela.writeUInt32LE(pos, (2 + k) * 12 + 4); tabela.writeUInt32LE(a.dados.length, (2 + k) * 12 + 8);
    partes.push(a.dados); pos += a.dados.length;
  });
  const t2 = Buffer.concat([tabela, ...nomes]); t2.copy(tab);
  cab.write('darc', 0, 'latin1'); cab.writeUInt16LE(0xFEFF, 4); cab.writeUInt16LE(0x1C, 6); cab.writeUInt32LE(0x01000000, 8);
  cab.writeUInt32LE(pos, 0x0C); cab.writeUInt32LE(0x1C, 0x10); cab.writeUInt32LE(tab.length, 0x14); cab.writeUInt32LE(inicioDados, 0x18);
  return Buffer.concat(partes);
}

// img: { W, H, rgba }; formato BCLIM (nome, ex.: 'RGBA8')
function bclim(img, formato = 'RGBA8') {
  const w = Math.ceil(img.W / 8) * 8, h = Math.ceil(img.H / 8) * 8;
  const dados = T.codificar(img, formato, w, h);
  const rod = Buffer.alloc(0x28);
  rod.write('CLIM', 0, 'latin1'); rod.writeUInt16LE(0xFEFF, 4); rod.writeUInt16LE(0x14, 6); rod.writeUInt32LE(0x02020000, 8);
  rod.writeUInt32LE(dados.length + 0x28, 0x0C); rod.writeUInt16LE(1, 0x10);
  rod.write('imag', 0x14, 'latin1'); rod.writeUInt32LE(0x10, 0x18); rod.writeUInt16LE(img.W, 0x1C); rod.writeUInt16LE(img.H, 0x1E);
  rod.writeUInt32LE(T.BCLIM.indexOf(formato), 0x20); rod.writeUInt32LE(dados.length, 0x24);
  return Buffer.concat([dados, rod]);
}

// imagem de teste com degradê
function imagem(W, H, semente = 0) {
  const rgba = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4; rgba[o] = (x * 16 + semente) & 255; rgba[o + 1] = (y * 32) & 255; rgba[o + 2] = (semente * 7) & 255; rgba[o + 3] = 255; }
  return { W, H, rgba };
}

// OFS3 (Level-5). arquivos: [{ nome?, dados }]; tipo 0 (sem nomes), 1 (nomes em sequência) ou 2 (com posição do nome)
function ofs3(arquivos, { tipo = 0, alin = 0x80 } = {}) {
  const passo = tipo === 2 ? 12 : 8, n = arquivos.length;
  const cab = Buffer.alloc(20 + n * passo);
  const partes = [cab]; let pos = cab.length;
  arquivos.forEach((a, k) => {
    pos = alinhar(partes, pos, alin);
    cab.writeUInt32LE(pos - 16, 20 + k * passo); cab.writeUInt32LE(a.dados.length, 24 + k * passo);
    partes.push(a.dados); pos += a.dados.length;
  });
  pos = alinhar(partes, pos, alin);
  const fim = pos - 16;
  if (tipo) {
    let o = fim;
    arquivos.forEach((a, k) => {
      const b = Buffer.from(a.nome + '\0', 'utf8');
      if (tipo === 2) cab.writeUInt32LE(o, 28 + k * passo);
      partes.push(b); pos += b.length; o += b.length;
    });
    pos = alinhar(partes, pos, alin);
  }
  cab.write('OFS3', 0, 'latin1'); cab.writeUInt32LE(0x10, 4); cab.writeUInt16LE(tipo, 8); cab[10] = alin; cab[11] = 0;
  cab.writeUInt32LE(fim, 12); cab.writeUInt32LE(n, 16);
  return Buffer.concat(partes);
}

// BCLYT com painéis de texto. paineis: [{ nome, texto, reservado? (bytes), x?, y?, largura?, altura?, fonteX?,
//   fonteY?, espacoLetras? }]; opcoes.pai = { x, y, escala? }: os painéis ficam dentro de um painel "pai"
//   (pan1 + pas1/pae1); opcoes.fonte = nome da fonte (seção fnl1)
function bclyt(paineis, opcoes = {}) {
  const al4 = (x) => (x + 3) & ~3;
  const secs = [];
  const lyt = Buffer.alloc(0x14); lyt.write('lyt1', 0, 'latin1'); lyt.writeUInt32LE(0x14, 4);
  lyt.writeFloatLE(400, 0x0C); lyt.writeFloatLE(240, 0x10); secs.push(lyt);
  if (opcoes.fonte) {
    const nome = Buffer.from(opcoes.fonte + '\0', 'latin1');
    const f = Buffer.alloc(al4(0x10 + nome.length)); f.write('fnl1', 0, 'latin1'); f.writeUInt32LE(f.length, 4);
    f.writeUInt32LE(1, 8); f.writeUInt32LE(4, 0x0C); nome.copy(f, 0x10); secs.push(f);
  }
  const painel = (sig, nome, v) => {
    const s = Buffer.alloc(0x4C); s.write(sig, 0, 'latin1'); s.writeUInt32LE(0x4C, 4); s[8] = 1; s[9] = 4; s.write(nome, 0x0C, 'latin1');
    s.writeFloatLE(v.x || 0, 0x24); s.writeFloatLE(v.y || 0, 0x28);
    s.writeFloatLE(v.escala || 1, 0x3C); s.writeFloatLE(v.escala || 1, 0x40);
    s.writeFloatLE(v.largura || 100, 0x44); s.writeFloatLE(v.altura || 20, 0x48);
    return s;
  };
  const marca = (sig) => { const m = Buffer.alloc(8); m.write(sig, 0, 'latin1'); m.writeUInt32LE(8, 4); return m; };
  if (opcoes.pai) { secs.push(painel('pan1', 'pai', opcoes.pai)); secs.push(marca('pas1')); }
  for (const p of paineis) {
    const txt = Buffer.from(p.texto + '\0', 'utf16le');
    const s = Buffer.alloc(al4(0x74 + txt.length));
    painel('txt1', p.nome, p).copy(s);
    s.writeUInt32LE(s.length, 4);
    s.writeUInt16LE(p.reservado || txt.length, 0x4C); s.writeUInt16LE(txt.length, 0x4E); s.writeUInt32LE(0x74, 0x58);
    s[0x54] = 4; s[0x55] = 1;
    s.writeFloatLE(p.fonteX || 20, 0x64); s.writeFloatLE(p.fonteY || 20, 0x68); s.writeFloatLE(p.espacoLetras || 0, 0x6C);
    txt.copy(s, 0x74); secs.push(s);
  }
  if (opcoes.pai) secs.push(marca('pae1'));
  secs.push(marca('pae1'));
  const cab = Buffer.alloc(0x14);
  cab.write('CLYT', 0, 'latin1'); cab.writeUInt16LE(0xFEFF, 4); cab.writeUInt16LE(0x14, 6); cab.writeUInt32LE(0x02020000, 8);
  cab.writeUInt32LE(secs.length, 0x10);
  const out = Buffer.concat([cab, ...secs]); out.writeUInt32LE(out.length, 0x0C);
  return out;
}

module.exports = { msbt, umsbt, darc, bclim, imagem, ofs3, bclyt, lz11: (b) => lz11.comprimir(b) };
