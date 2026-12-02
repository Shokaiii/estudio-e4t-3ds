// Textos do Attack of the Friday Monsters! (EUA) dentro de exefs\code.bin.
//
// Os textos são strings UTF-16LE terminadas em 0, em dois trechos: 0x179400–0x17A920 (somente leitura) e
// 0x196550–0x196980 (dados). O código chega a elas por ponteiros de 32 bits (endereço = posição no
// arquivo + 0x100000). Alguns ponteiros apontam para o meio de outra string (ex.: " started!" e
// "started!"): cada ponto apontado vira um texto.
//
// Inserção
//  - Cada texto fica no lugar se couber (até o começo do próximo texto) e se nenhum outro ponteiro
//    apontar para dentro dele (nem ele para dentro de outro).
//  - Os outros vão para uma área nova no fim do code.bin (depois do bss, que vira zeros), e o
//    exheader.bin é ajustado para carregar essa área; só os ponteiros exatos do texto mudam e o
//    original fica onde estava.
//  - Os códigos de formatação (%d, %02d) precisam continuar os mesmos, na mesma ordem.
'use strict';

const BASE = 0x100000;
const TAMANHO = 0x198000;
const TRECHOS = [[0x179400, 0x17A920], [0x196550, 0x196980]];
const ASSINATURA = { off: 0x179742, texto: '/shaders/nwlyt_PaneShader.shbin' };   // não é traduzível
const LIMITE_EXTENSAO = 256 * 1024;

// pontos que não são texto para traduzir (caminhos, números, moldes)
const IGNORAR = new Set([0x179738, 0x179742, 0x179782, 0x1797D0, 0x17981E, 0x179AD0, 0x179AD6, 0x179ADC, 0x179AE2,
  0x179D1A, 0x179D6C, 0x179D78, 0x179D7C, 0x179D80, 0x179D84, 0x179D88, 0x179D8C, 0x17A038, 0x17A086, 0x17A08A,
  0x196550, 0x19655C, 0x196702, 0x19671E, 0x19673C]);

// grupos por posição
function grupoDe(off) {
  if (off < 0x17986A || (off >= 0x179D26 && off < 0x179D6C) || (off >= 0x17A03E && off < 0x17A0FE)) return 'sistema';
  if ((off >= 0x17986A && off < 0x17997A) || (off >= 0x179D90 && off < 0x17A01E) || (off >= 0x17A0FE && off < 0x17A434) ||
    off === 0x196880 || off === 0x19689A) return 'monstros';
  return 'cartas';
}

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const idDe = (off) => off.toString(16).toUpperCase().padStart(6, '0');
const fimDe = (b, o) => { let e = o; while (e + 1 < b.length && u16(b, e)) e += 2; return e; };

function conferir(b) {
  if (b.length !== TAMANHO) throw new Error(`code.bin com tamanho inesperado (${b.length} bytes; esperado ${TAMANHO}). Este plugin é para a versão americana, com o code.bin já descomprimido.`);
  if (b.toString('utf16le', ASSINATURA.off, ASSINATURA.off + ASSINATURA.texto.length * 2) !== ASSINATURA.texto) throw new Error('Este code.bin não parece ser do Attack of the Friday Monsters! (EUA).');
}

function decodificar(b, ini, fim) {
  let s = '';
  for (let o = ini; o < fim; o += 2) {
    const c = u16(b, o);
    if (c === 10) s += '\n';
    else if (c < 0x20 || c === 0x7B || c === 0x7D) s += '{' + c.toString(16).toUpperCase().padStart(2, '0') + '}';
    else s += String.fromCharCode(c);
  }
  return s;
}
function codificar(texto) {
  const s = String(texto).replace(/\r\n?/g, '\n'), u = [];
  let i = 0;
  for (const m of s.matchAll(/\{([^{}]*)\}/g)) {
    literal(s.slice(i, m.index), u);
    if (!/^[0-9A-Fa-f]{2}$/.test(m[1])) throw new Error(`código desconhecido {${m[1]}}`);
    u.push(parseInt(m[1], 16)); i = m.index + m[0].length;
  }
  literal(s.slice(i), u);
  u.push(0);
  const b = Buffer.alloc(u.length * 2);
  u.forEach((c, k) => b.writeUInt16LE(c, k * 2));
  return b;
}
function literal(t, u) {
  for (const ch of t) {
    const c = ch.codePointAt(0);
    if (ch === '{' || ch === '}') throw new Error(`"${ch}" solto`);
    if (c > 0xFFFF) throw new Error(`o jogo não aceita o caractere ${ch}`);
    u.push(ch === '\n' ? 10 : c);
  }
}
const formatos = (t) => (String(t).match(/%[-+ #0]*\d*(?:\.\d+)?[a-zA-Z]/g) || []).join(' ');

// ---- textos e ponteiros ----
function analisar(b) {
  conferir(b);
  const n = b.length >> 2, refs = new Map();
  const dentro = (v) => TRECHOS.some(([a, z]) => v >= a + BASE && v < z + BASE);
  for (let i = 0; i < n; i++) {
    const v = b.readUInt32LE(i * 4);
    if ((v & 1) || !dentro(v)) continue;
    const off = v - BASE;
    if (TRECHOS.some(([a, z]) => i * 4 >= a && i * 4 < z)) continue;      // dentro dos próprios textos: são letras
    if (!refs.has(off)) refs.set(off, []);
    refs.get(off).push(i * 4);
  }
  const alvos = [...refs.keys()].sort((x, y) => x - y);
  const textos = [];
  for (const off of alvos) {
    if (!u16(b, off)) continue;
    const fim = fimDe(b, off);
    textos.push({ off, fim, refs: refs.get(off), texto: decodificar(b, off, fim) });
  }
  // espaço até o próximo texto (ou até o próximo dado não zero) e sobreposições
  const inicios = textos.map(t => t.off);
  for (let k = 0; k < textos.length; k++) {
    const t = textos[k];
    let lim = t.fim + 2;
    const prox = k + 1 < textos.length ? textos[k + 1].off : Infinity;
    const fimTrecho = TRECHOS.find(([a, z]) => t.off >= a && t.off < z)[1];
    while (lim + 1 < Math.min(prox, fimTrecho) && !u16(b, lim)) lim += 2;
    t.espaco = Math.min(lim, prox, fimTrecho) - t.off;
    t.sobreposto = inicios.some(o => o !== t.off && ((o > t.off && o <= t.fim) || textos.some(x => x.off < t.off && t.off <= x.fim)));
  }
  return textos;
}

function extrair(b) {
  return analisar(b).filter(t => !IGNORAR.has(t.off)).map(t => ({ id: idDe(t.off), texto: t.texto, grupo: grupoDe(t.off), refs: t.refs.length }));
}

// ---- exheader ----
function lerExheader(exh, tamCode) {
  if (!exh || exh.length < 0x400) throw new Error('exheader.bin inválido (menos de 1 KB).');
  const seg = (o) => ({ addr: exh.readUInt32LE(o), paginas: exh.readUInt32LE(o + 4), tam: exh.readUInt32LE(o + 8) });
  const x = { text: seg(0x10), ro: seg(0x20), data: seg(0x30), bss: exh.readUInt32LE(0x3C) };
  x.dataArq = (x.text.paginas + x.ro.paginas) * 0x1000;
  const ok = x.text.addr === BASE && x.ro.addr === BASE + x.text.paginas * 0x1000 && x.data.addr === BASE + x.dataArq &&
    x.dataArq + x.data.tam <= tamCode && tamCode <= x.dataArq + x.data.paginas * 0x1000 + 0x1000;
  if (!ok) throw new Error('O exheader.bin não corresponde a este code.bin (ou está criptografado).');
  return x;
}
function gravarExheader(exh, dataTam) {
  const n = Buffer.from(exh);
  n.writeUInt32LE(Math.ceil(dataTam / 0x1000), 0x34);
  n.writeUInt32LE(dataTam, 0x38);
  n.writeUInt32LE(0, 0x3C);
  return n;
}

// ---- inserção ----
// traducoes: { id: texto }. exheader: Buffer do exheader.bin original (necessário se algo não couber).
// -> { ok, buf, exheader (null se não mudou), erros: [{ id, erro }], extensao, erro? }
function inserir(original, traducoes, exheader) {
  const textos = analisar(original), porId = new Map(textos.filter(t => !IGNORAR.has(t.off)).map(t => [idDe(t.off), t]));
  const buf = Buffer.from(original), erros = [], fora = [];
  for (const [id, txt] of Object.entries(traducoes)) {
    const t = porId.get(id);
    if (!t) { erros.push({ id, erro: 'o texto não existe no code.bin' }); continue; }
    if (txt === t.texto) continue;
    if (formatos(txt) !== formatos(t.texto)) { erros.push({ id, erro: `os códigos de número precisam ser os mesmos do original (${formatos(t.texto) || 'nenhum'})` }); continue; }
    let bytes;
    try { bytes = codificar(txt); } catch (e) { erros.push({ id, erro: e.message }); continue; }
    if (!t.sobreposto && bytes.length <= t.espaco) {
      buf.fill(0, t.off, t.off + t.espaco);
      bytes.copy(buf, t.off);
    } else fora.push({ t, bytes });
  }
  if (!fora.length) return { ok: true, buf, exheader: null, erros, extensao: 0 };
  if (!exheader) return { ok: false, erros, erro: 'Há traduções que não cabem no lugar do original e falta o exheader.bin para aumentar o code.bin.' };
  const exh = lerExheader(exheader, original.length);
  const extIni = (exh.dataArq + exh.data.tam + exh.bss + 3) & ~3;
  let o = extIni;
  for (const f of fora) { f.dest = o; o += (f.bytes.length + 3) & ~3; }
  const extTam = o - extIni;
  if (extTam > LIMITE_EXTENSAO) return { ok: false, erros, erro: `Os textos que não cabem somam ${extTam} bytes, acima do limite de ${LIMITE_EXTENSAO}.` };
  const saida = Buffer.alloc(Math.ceil(o / 0x1000) * 0x1000);
  buf.copy(saida, 0, 0, exh.dataArq + exh.data.tam);                       // o bss e a área nova começam zerados
  for (const f of fora) {
    f.bytes.copy(saida, f.dest);
    for (const r of f.t.refs) saida.writeUInt32LE(f.dest + BASE, r);
  }
  return { ok: true, buf: saida, exheader: gravarExheader(exheader, o - exh.dataArq), erros, extensao: extTam };
}

module.exports = { conferir, extrair, inserir, codificar, decodificar, formatos, TAMANHO };
