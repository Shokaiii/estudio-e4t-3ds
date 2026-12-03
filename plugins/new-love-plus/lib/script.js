// Roteiros do New Love Plus+ (romfs\script\bin\<pasta>\*.dbin2 e *.sbin2) — formato da Konami.
//
// Cifra (a mesma do Love Plus de DS): um bloco começa com 4 letras + chave de 3 bytes + multiplicador.
//   Os 8 primeiros bytes ficam como estão; o byte i (i ≥ 8) é XOR com (chave[i % 3] + floor(i / 3) * mult) & 0xFF.
//   Aplicar de novo desfaz (é só XOR).
//
// Contêiner "DBN2" (.dbin2, textos) / "SBN2" (.sbin2, código), números em big-endian:
//   bloco cifrado com o cabeçalho: 0x00 magia · 0x04 chave · 0x08 u32 quantidade · 0x0C u32 (mesmo número)
//   0x10 entradas de 16 bytes: id de 8 bytes · u32 posição · u32 tamanho
//   depois, as partes em sequência; cada parte é outro bloco cifrado com a própria chave ("SDL2" / "SOB2").
//   O id de 8 bytes não é conferido pelo jogo (o patch em inglês copia o mesmo arquivo nas três pastas):
//   a remontagem mantém ids e chaves originais.
//
// Parte "SDL2" (textos de uma cena):
//   0x08 u16 registros · u16 textos · registros × (u32 posição do comando, u32 posição auxiliar) ·
//   textos × u32 posição · ... comandos ... · textos: u16 tamanho + UTF-8, cada um ocupando um espaço
//   alinhado a 4 (zeros de enchimento).
//   Comandos: 00 02 | u16 0x4000 + índice do nome | u16 índice da fala | 00 00  (fala; o nome é outro texto)
//             00 01 | u16 índice do texto                                    (opção de escolha)
//   Posição auxiliar de cada comando: u32 quantidade + u32 número de cada voz que toca com a fala (índice do
//   Siren14voice.bin). Números a partir de 0xFFFF0000 são trocados pelo jogo (voz com o apelido do jogador).
//   Com mais de um número, o segundo é sempre 0 (marca, não é voz): [voz, 0], [voz, 0, voz]...
//   A voz pode cobrir só o começo da fala (o resto aparece sem voz no jogo original).
//   O texto 0 é sempre "○○○○○○○○" (o nome do jogador, sem fala própria).
'use strict';

function cifrar(b, ini = 8, fim = b.length) {
  const k0 = b[4], k1 = b[5], k2 = b[6], m = b[7];
  const k = [k0, k1, k2];
  const o = Buffer.from(b);
  for (let i = ini; i < fim; i++) o[i] = b[i] ^ ((k[i % 3] + Math.floor(i / 3) * m) & 0xff);
  return o;
}

const MAGIAS = { DBN2: 'SDL2', SBN2: 'SOB2' };
const ehConteiner = (b) => b.length >= 16 && MAGIAS[b.toString('latin1', 0, 4)] !== undefined;

// abre o contêiner: { magia, n, n2, partes: [{ id (hex), pos, tam, dados (já decifrados) }] }
function abrir(b) {
  if (!ehConteiner(b)) throw new Error('Assinatura DBN2/SBN2 não encontrada.');
  const h0 = cifrar(b.subarray(0, 16));
  const n = h0.readUInt32BE(8);
  const fimCab = 16 + n * 16;
  if (fimCab > b.length) throw new Error('Cabeçalho do roteiro fora do arquivo.');
  const h = cifrar(b.subarray(0, fimCab));
  const partes = [];
  for (let i = 0; i < n; i++) {
    const q = 16 + i * 16;
    const pos = h.readUInt32BE(q + 8), tam = h.readUInt32BE(q + 12);
    if (pos + tam > b.length) throw new Error(`Parte ${i} do roteiro fora do arquivo.`);
    partes.push({ id: h.toString('hex', q, q + 8), pos, tam, dados: cifrar(b.subarray(pos, pos + tam)) });
  }
  return { magia: b.toString('latin1', 0, 4), n, n2: h.readUInt32BE(12), fimCab, partes };
}

// remonta com as partes trocadas (Map índice -> Buffer decifrado); as outras ficam com os bytes originais.
// Cada parte começa num múltiplo de 8; o enchimento original (bytes sem sentido) é mantido nas partes que
// não mudaram, e as partes novas são completadas com zeros.
function montar(b, trocas) {
  const c = abrir(b);
  const h = cifrar(b.subarray(0, c.fimCab));
  const pedacos = [];
  let pos = c.fimCab;
  const ench = (n) => (8 - (n % 8)) % 8;
  c.partes.forEach((p, i) => {
    const fimOrig = i + 1 < c.partes.length ? c.partes[i + 1].pos : b.length;
    const q = 16 + i * 16;
    if (trocas.has(i)) {
      const d = cifrar(trocas.get(i));
      h.writeUInt32BE(pos, q + 8); h.writeUInt32BE(d.length, q + 12);
      pedacos.push(d, Buffer.alloc(ench(pos + d.length)));
      pos += d.length + ench(pos + d.length);
    } else {
      h.writeUInt32BE(pos, q + 8);
      const d = b.subarray(p.pos, Math.max(p.pos + p.tam, fimOrig));
      pedacos.push(d); pos += d.length;
      if (pos % 8) { pedacos.push(Buffer.alloc(ench(pos))); pos += ench(pos); }
    }
  });
  if (!c.partes.length) pedacos.push(b.subarray(c.fimCab));
  return Buffer.concat([cifrar(h), ...pedacos]);
}

// ---------- SDL2 ----------
const ehSdl = (d) => d.length >= 12 && d.toString('latin1', 0, 4) === 'SDL2';

function lerSdl(d) {
  if (!ehSdl(d)) throw new Error('Parte de texto (SDL2) não reconhecida.');
  const nReg = d.readUInt16BE(8), nTxt = d.readUInt16BE(10);
  const tabTxt = 12 + nReg * 8;
  const textos = [];
  for (let i = 0; i < nTxt; i++) {
    const o = d.readUInt32BE(tabTxt + i * 4), t = d.readUInt16BE(o);
    textos.push(d.toString('utf8', o + 2, o + 2 + t));
  }
  // papel de cada texto: fala (com o índice do nome de quem fala), nome ou escolha
  const papel = new Array(nTxt).fill(null);
  for (let r = 0; r < nReg; r++) {
    const p = d.readUInt32BE(12 + r * 8), tipo = d.readUInt16BE(p);
    if (tipo === 2) {
      const nome = d.readUInt16BE(p + 2) & 0x3fff, fala = d.readUInt16BE(p + 4);
      const aux = d.readUInt32BE(12 + r * 8 + 4), nv = aux + 4 <= d.length ? d.readUInt32BE(aux) : 0;
      const vozes = [];
      for (let k = 0; k < nv && k < 64; k++) { const v = d.readUInt32BE(aux + 4 + k * 4); if (k > 0 && v === 0) continue; vozes.push(v); }
      if (fala < nTxt) papel[fala] = { tipo: 'fala', nome, vozes };
      if (nome < nTxt && !papel[nome]) papel[nome] = { tipo: 'nome' };
    } else if (tipo === 1) {
      const t = d.readUInt16BE(p + 2);
      if (t < nTxt && !papel[t]) papel[t] = { tipo: 'escolha' };
    }
  }
  return { nReg, nTxt, tabTxt, textos, papel };
}

function montarSdl(d, novos) {
  const s = lerSdl(d);
  if (!s.nTxt) return Buffer.from(d);
  const base = d.readUInt32BE(s.tabTxt);
  const partes = [d.subarray(0, base)];
  let tam = base;
  const posicoes = [];
  for (const texto of novos) {
    const u = Buffer.from(texto, 'utf8');
    if (u.length > 0xffff) throw new Error('Texto grande demais (mais de 65.535 bytes).');
    const ocup = (2 + u.length + 3) & ~3;
    const x = Buffer.alloc(ocup);
    x.writeUInt16BE(u.length, 0); u.copy(x, 2);
    posicoes.push(tam); partes.push(x); tam += ocup;
  }
  const out = Buffer.concat(partes, tam);
  posicoes.forEach((p, i) => out.writeUInt32BE(p, s.tabTxt + i * 4));
  return out;
}

// ---------- arquivo .dbin2 inteiro como uma lista de textos (id "cena:índice") ----------
function lerTextos(b) {
  const c = abrir(b);
  const r = [];
  c.partes.forEach((p, cena) => {
    if (!ehSdl(p.dados)) return;
    const s = lerSdl(p.dados);
    s.textos.forEach((texto, i) => {
      const pa = s.papel[i] || { tipo: 'solto' };
      r.push({ id: `${String(cena).padStart(2, '0')}:${i}`, cena, indice: i, texto, tipo: pa.tipo,
        falante: pa.tipo === 'fala' ? s.textos[pa.nome] : null, vozes: pa.vozes || [] });
    });
  });
  return r;
}

// traducoes: Map(id -> texto)
function montarTextos(b, traducoes) {
  const c = abrir(b);
  const porCena = new Map(), erros = [];
  for (const [id, texto] of traducoes) {
    const m = /^(\d+):(\d+)$/.exec(String(id));
    if (!m) { erros.push({ id, erro: 'Identificador desconhecido.' }); continue; }
    const cena = +m[1], i = +m[2];
    if (!c.partes[cena] || !ehSdl(c.partes[cena].dados)) { erros.push({ id, erro: 'Cena inexistente.' }); continue; }
    if (!porCena.has(cena)) porCena.set(cena, new Map());
    porCena.get(cena).set(i, String(texto));
  }
  const trocas = new Map();
  for (const [cena, mapa] of porCena) {
    const d = c.partes[cena].dados, s = lerSdl(d);
    const novos = s.textos.slice();
    let mudou = false;
    for (const [i, t] of mapa) {
      if (i >= novos.length) { erros.push({ id: `${String(cena).padStart(2, '0')}:${i}`, erro: 'Texto inexistente.' }); continue; }
      if (novos[i] !== t) { novos[i] = t; mudou = true; }
    }
    if (mudou) trocas.set(cena, montarSdl(d, novos));
  }
  return { buf: trocas.size ? montar(b, trocas) : Buffer.from(b), erros };
}

module.exports = { cifrar, ehConteiner, abrir, montar, ehSdl, lerSdl, montarSdl, lerTextos, montarTextos };
