// Construtores de arquivos de teste (MSBT, UMSBT, DARC, BCLIM, LZ11), usados pelos testes.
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

module.exports = { msbt, umsbt, darc, bclim, imagem, lz11: (b) => lz11.comprimir(b) };
