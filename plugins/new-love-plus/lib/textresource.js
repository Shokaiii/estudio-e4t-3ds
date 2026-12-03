// Textos da interface do New Love Plus+ (romfs\SystemData\TextResource).
//
// textresource_jpn.trb — seções "XXXX" + u32 tamanho (little-endian), cada uma começando num múltiplo de 4:
//   STRI  uma entrada de 8 bytes por texto: u32 posição na STRB · u16 tamanho em bytes · u16 tipo
//         tipo 0 = texto codificado pelo dicionário · tipo 1 = UTF-8 direto · tipo 2 = vazio
//   CDEI  u16 posição de cada pedaço do dicionário na CDEB
//   STRB  os textos. Tipo 0: byte < 0x80 = pedaço; 0x80|alto + baixo = pedaço de 2 bytes; 0 = fim.
//         Tipo 1: UTF-8 terminado em 0.
//   CDEB  os pedaços do dicionário (UTF-8 terminado em 0)
//   CONF, INDX  índices de busca (não dependem da posição dos textos)
//   Depois da última seção há 8 bytes zerados.
// Traduções entram como tipo 1, no fim da STRB (como no patch em inglês); os textos não traduzidos e o
// dicionário ficam como estão. textresource_config.trb guarda o tamanho do textresource_jpn.trb (0x08).
//
// textresource_resident_jpn.trb — textos terminados em 0 em espaços de tamanho fixo (os zeros depois de
// cada texto). "TOP" marca o começo de cada lista. A tradução fica no mesmo lugar: cabe até o fim do espaço.
'use strict';

function secoes(b) {
  const lista = [];
  let p = 0;
  while (p + 8 <= b.length) {
    const nome = b.toString('latin1', p, p + 4);
    if (!/^[A-Z ]{4}$/.test(nome)) break;
    const tam = b.readUInt32LE(p + 4);
    if (p + 8 + tam > b.length) throw new Error('Seção ' + nome + ' fora do arquivo.');
    lista.push({ nome, pos: p, tam, dados: b.subarray(p + 8, p + 8 + tam) });
    p = (p + 8 + tam + 3) & ~3;
  }
  if (!lista.length || lista[0].nome !== 'STRI') throw new Error('Assinatura STRI não encontrada.');
  return { lista, fim: p, porNome: Object.fromEntries(lista.map(s => [s.nome, s])) };
}

const ehTextresource = (b) => b.length >= 16 && b.toString('latin1', 0, 4) === 'STRI';

function ler(b) {
  const s = secoes(b);
  const STRI = s.porNome.STRI.dados, STRB = s.porNome.STRB.dados, CDEI = s.porNome.CDEI.dados, CDEB = s.porNome.CDEB.dados;
  const pedacos = [];
  for (let i = 0; i + 2 <= CDEI.length; i += 2) {
    const o = CDEI.readUInt16LE(i); let z = o;
    while (z < CDEB.length && CDEB[z]) z++;
    pedacos.push(CDEB.subarray(o, z));
  }
  const n = STRI.length / 8, textos = [];
  for (let i = 0; i < n; i++) {
    const o = STRI.readUInt32LE(i * 8), tam = STRI.readUInt16LE(i * 8 + 4), tipo = STRI.readUInt16LE(i * 8 + 6);
    if (tipo === 1) { textos.push({ texto: STRB.toString('utf8', o, o + tam), tipo }); continue; }
    if (tipo !== 0) { textos.push({ texto: '', tipo }); continue; }
    const partes = [];
    let j = o;
    while (j < STRB.length && STRB[j]) {
      let k;
      if (STRB[j] & 0x80) { k = ((STRB[j] & 0x7f) << 8) | STRB[j + 1]; j += 2; } else { k = STRB[j]; j++; }
      if (k >= pedacos.length) throw new Error(`Texto ${i}: pedaço ${k} do dicionário não existe.`);
      partes.push(pedacos[k]);
    }
    textos.push({ texto: Buffer.concat(partes).toString('utf8'), tipo });
  }
  return textos;
}

// traducoes: Map(id (índice) -> texto)
function montar(b, traducoes) {
  const s = secoes(b);
  const orig = ler(b), erros = [];
  const STRI = Buffer.from(s.porNome.STRI.dados);
  const novos = [];
  let fimStrb = s.porNome.STRB.tam;
  for (const [id, texto] of traducoes) {
    const i = Number(id);
    if (!Number.isInteger(i) || i < 0 || i >= orig.length) { erros.push({ id, erro: 'Texto inexistente.' }); continue; }
    const t = String(texto);
    if (t === orig[i].texto) continue;
    const u = Buffer.from(t, 'utf8');
    if (u.length > 0xffff) { erros.push({ id, erro: 'Texto grande demais.' }); continue; }
    STRI.writeUInt32LE(fimStrb, i * 8); STRI.writeUInt16LE(u.length, i * 8 + 4); STRI.writeUInt16LE(1, i * 8 + 6);
    novos.push(u, Buffer.alloc(1));
    fimStrb += u.length + 1;
  }
  if (!novos.length) return { buf: Buffer.from(b), erros };
  const STRB = Buffer.concat([s.porNome.STRB.dados, ...novos]);
  const partes = [];
  let tam = 0;
  for (const sec of s.lista) {
    const dados = sec.nome === 'STRI' ? STRI : sec.nome === 'STRB' ? STRB : sec.dados;
    const cab = Buffer.alloc(8); cab.write(sec.nome, 0, 'latin1'); cab.writeUInt32LE(dados.length, 4);
    partes.push(cab, dados); tam += 8 + dados.length;
    const r = (4 - (tam % 4)) % 4; if (r) { partes.push(Buffer.alloc(r)); tam += r; }
  }
  partes.push(b.subarray(s.fim));
  return { buf: Buffer.concat(partes), erros };
}

// ---------- config: tamanho do textresource_jpn.trb ----------
const ehConfig = (b) => b.length >= 12 && b.toString('latin1', 0, 4) === 'SIZE';
function ajustarConfig(cfg, tamanho) {
  const o = Buffer.from(cfg);
  o.writeUInt32LE(tamanho, 8);
  return o;
}

// ---------- resident (espaços fixos) ----------
const ehResident = (b) => b.length > 8 && b[0] === 0 && b.toString('latin1', 1, 4) === 'TOP';
function lerResident(b) {
  const r = [];
  let p = 0, lista = 0;
  while (p < b.length) {
    while (p < b.length && b[p] === 0) p++;
    if (p >= b.length) break;
    let z = p; while (z < b.length && b[z]) z++;
    let fim = z; while (fim < b.length && b[fim] === 0) fim++;
    let ini = p;
    if (b.toString('latin1', p, p + 3) === 'TOP') { ini = p + 3; lista++; }      // marca de começo de lista (fica)
    r.push({ id: ini.toString(16).padStart(5, '0'), pos: ini, texto: b.toString('utf8', ini, z), max: fim - ini - 1, lista });
    p = fim;
  }
  return r;
}
function montarResident(b, traducoes) {
  const L = new Map(lerResident(b).map(e => [e.id, e]));
  const o = Buffer.from(b), erros = [];
  for (const [id, texto] of traducoes) {
    const e = L.get(String(id));
    if (!e) { erros.push({ id, erro: 'Texto inexistente.' }); continue; }
    const u = Buffer.from(String(texto), 'utf8');
    if (u.length > e.max) { erros.push({ id, erro: `Não cabe: até ${e.max} bytes (este tem ${u.length}).` }); continue; }
    o.fill(0, e.pos, e.pos + e.max + 1);
    u.copy(o, e.pos);
  }
  return { buf: o, erros };
}

module.exports = { secoes, ehTextresource, ler, montar, ehConfig, ajustarConfig, ehResident, lerResident, montarResident };
