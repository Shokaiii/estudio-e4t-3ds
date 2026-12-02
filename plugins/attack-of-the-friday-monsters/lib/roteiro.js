// Roteiros dos mapas do Attack of the Friday Monsters! (romfs\gkk\map_gz\*.lz › arquivo 01 do OFS3).
//
// Bloco do roteiro:
//   u32 N · N × (u32 número do roteiro, u32 tamanho, u32 início)   — os roteiros vêm em seguida, cada um
//   começando num múltiplo de 16 contado a partir do fim desta tabela (o bloco termina do mesmo jeito)
// Cada roteiro:
//   u32 H · H × u32 posições (contadas do começo do roteiro): [0] participantes, [1] ?, [2] código,
//   depois um par por fala: (posição do rótulo ou 0, posição da fala)
//   código do roteiro, e no fim as falas, uma atrás da outra:
//     rótulo (12 bytes ASCII, ex.: "0M1000_00") · u16 quem fala · texto UTF-16 · 0x1F (fim)
//     As falas "_N" (narração) têm a posição do rótulo preenchida e um 0x1F a mais no fim.
//     Depois vêm zeros até o próximo rótulo (que sempre começa num múltiplo de 4).
// Roteiro avulso (sys_data.lz › system_event.bin › EV_1s0000.bin e EV_3s0000.bin: dicas e tutorial das cartas):
//   um roteiro só, no mesmo formato, sem a tabela em volta.
// O código do roteiro chama as falas pelo número (ordem na tabela), então só as posições mudam.
//
// Códigos no texto:
//   0x0D          quebra de linha               → \n
//   0x1E + valor  próximo balão (valor = número, quase sempre 120 nas conversas; nas narrações varia
//                 e deve ser o tempo do balão)  → {balao} (120) ou {balao:N}
//   U+2001/U+2003 marca especial do jogo no começo de alguns balões → {2001} / {2003}
//   outros < 0x20 → {XX} (hexadecimal)
'use strict';

const BALAO_PADRAO = 120;

function lerTabela(b) {
  if (b.length < 16) return null;
  const n = b.readUInt32LE(0);
  if (n < 1 || n > 1000 || 4 + n * 12 > b.length) return null;
  const secs = [];
  for (let i = 0; i < n; i++) {
    const id = b.readUInt32LE(4 + i * 12), tam = b.readUInt32LE(8 + i * 12), ini = b.readUInt32LE(12 + i * 12);
    if (ini < 4 + n * 12 || ini + tam > b.length || tam < 16) return null;
    secs.push({ id, tam, ini });
  }
  return secs;
}

// lê um roteiro (s = os bytes do roteiro) -> { posicoes, falas: [{ k (índice do par), rotulo, falante, raw, ini, fim, ext }], inicioFalas }
function lerSecao(s) {
  const h = s.readUInt32LE(0);
  if (h < 3 || 4 + h * 4 > s.length || (h - 3) % 2) throw new Error('tabela do roteiro inválida');
  const pos = [];
  for (let i = 0; i < h; i++) pos.push(s.readUInt32LE(4 + i * 4));
  const falas = [];
  for (let k = 3; k < h; k += 2) {
    const ext = pos[k], p = pos[k + 1];
    if (p < 16 || p + 4 > s.length) throw new Error('posição de fala inválida');
    const rotulo = s.toString('latin1', p - 12, p).replace(/\0.*$/s, '');
    if (!/^[0-9][A-Z][0-9A-Z]{4}_[0-9A-Z]+$/.test(rotulo)) throw new Error('rótulo inválido: ' + rotulo);
    if (ext && ext !== p - 12) throw new Error('posição do rótulo inesperada em ' + rotulo);
    const falante = s.readUInt16LE(p);
    let e = p + 2;
    for (;;) {
      if (e + 2 > s.length) throw new Error('fala sem fim: ' + rotulo);
      const c = s.readUInt16LE(e); e += 2;
      if (c === 0x1F) break;
    }
    falas.push({ k, rotulo, falante, raw: s.subarray(p + 2, e - 2), ini: p - 12, fimTexto: e, ext: !!ext });
  }
  // as falas ficam em ordem no fim do roteiro, sem nada entre elas além dos zeros
  const ordem = falas.slice().sort((a, b) => a.ini - b.ini);
  for (let i = 0; i < ordem.length; i++) {
    const f = ordem[i], prox = i + 1 < ordem.length ? ordem[i + 1].ini : s.length;
    if (prox < f.fimTexto) throw new Error('falas sobrepostas em ' + f.rotulo);
    if (f.ext) { if (prox < f.fimTexto + 2 || s.readUInt16LE(f.fimTexto) !== 0x1F) throw new Error('narração sem o segundo fim: ' + f.rotulo); }
    const zeros = s.subarray(f.fimTexto + (f.ext ? 2 : 0), prox);
    if (zeros.some(x => x)) throw new Error('dados inesperados depois de ' + f.rotulo);
    if (f.ini % 4) throw new Error('rótulo fora do alinhamento: ' + f.rotulo);
    f.fim = prox;
  }
  const inicioFalas = ordem.length ? ordem[0].ini : s.length;
  for (let i = 0; i < 3; i++) if (pos[i] >= inicioFalas && ordem.length) throw new Error('posição do código dentro das falas');
  return { pos, falas, ordem, inicioFalas };
}

function ler(b) {
  const secs = lerTabela(b);
  if (!secs) throw new Error('Não é um bloco de roteiro do AotFM.');
  for (const s of secs) Object.assign(s, lerSecao(b.subarray(s.ini, s.ini + s.tam)));
  return secs;
}

function ehRoteiro(b) {
  try { const s = ler(b); return s.some(x => x.falas.length); } catch { return false; }
}

// roteiro avulso: um roteiro só, sem a tabela
function lerAvulso(b) { return [{ id: 0, ini: 0, tam: b.length, ...lerSecao(b) }]; }
function ehAvulso(b) {
  if (b.length < 16) return false;
  try { return lerAvulso(b)[0].falas.length > 0; } catch { return false; }
}

// ---------------- texto <-> bytes ----------------
function decodificar(raw) {
  let t = '';
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const c = raw.readUInt16LE(i);
    if (c === 0x0D) t += '\n';
    else if (c === 0x1E) {
      const v = i + 3 < raw.length ? raw.readUInt16LE(i + 2) : null; i += 2;
      t += v === BALAO_PADRAO ? '{balao}' : `{balao:${v}}`;
    } else if (c === 0x2001 || c === 0x2003) t += `{${c.toString(16).toUpperCase()}}`;
    else if (c < 0x20 || c === 0x7B || c === 0x7D) t += `{${c.toString(16).toUpperCase().padStart(2, '0')}}`;
    else t += String.fromCharCode(c);
  }
  return t;
}

const CODIGO = /\{([^{}]*)\}/g;
function codificar(texto) {
  const u = [];
  let i = 0;
  const s = String(texto).replace(/\r\n?/g, '\n');
  for (const m of s.matchAll(CODIGO)) {
    literal(s.slice(i, m.index), u);
    const c = m[1];
    let r;
    if (c === 'balao') u.push(0x1E, BALAO_PADRAO);
    else if ((r = /^balao:(\d{1,5})$/.exec(c))) {
      const v = +r[1];
      if (v < 1 || v > 0xFFFF || v === 0x1F) throw new Error(`{balao:${r[1]}}: o número precisa ser de 1 a 65535 (e diferente de 31)`);
      u.push(0x1E, v);
    } else if (c === '2001' || c === '2003') u.push(parseInt(c, 16));
    else if ((r = /^([0-9A-Fa-f]{2})$/.exec(c))) {
      const v = parseInt(r[1], 16);
      if (v === 0x1F || v === 0x1E || v === 0x0D) throw new Error(`o código {${c}} não pode ser usado direto (use {balao} ou a quebra de linha)`);
      u.push(v);
    } else throw new Error(`código desconhecido {${c}} (use {balao}, {balao:N}, {2001} ou {2003})`);
    i = m.index + m[0].length;
  }
  literal(s.slice(i), u);
  const b = Buffer.alloc(u.length * 2);
  u.forEach((c, k) => b.writeUInt16LE(c, k * 2));
  return b;
}
function literal(t, u) {
  for (const ch of t) {
    const c = ch.codePointAt(0);
    if (ch === '{' || ch === '}') throw new Error(`"${ch}" solto (os códigos são escritos entre chaves, ex.: {balao})`);
    if (c > 0xFFFF) throw new Error(`o jogo não aceita o caractere ${ch}`);
    if (ch === '\n') u.push(0x0D);
    else if (c < 0x20) throw new Error('caractere de controle no texto');
    else u.push(c);
  }
}
function validar(texto) { try { codificar(texto); return null; } catch (e) { return e.message; } }

// ---------------- remontagem ----------------
// traducoes: Map(rótulo -> texto). Todas as falas com o mesmo rótulo (roteiros repetidos) recebem a tradução.
function montar(b, traducoes, { avulso = false } = {}) {
  const secs = avulso ? lerAvulso(b) : ler(b), erros = [];
  const rotulos = new Set(secs.flatMap(s => s.falas.map(f => f.rotulo)));
  const novos = new Map();
  for (const [id, t] of traducoes) {
    if (!rotulos.has(id)) { erros.push({ id, erro: 'a fala não existe neste mapa' }); continue; }
    try { novos.set(id, codificar(t)); } catch (e) { erros.push({ id, erro: e.message }); }
  }
  const muda = (f) => novos.has(f.rotulo) && !novos.get(f.rotulo).equals(f.raw);
  if (!secs.some(s => s.falas.some(muda))) return { buf: Buffer.from(b), erros };
  if (avulso) return { buf: remontarSecao(b, secs[0], novos), erros };

  const tab = 4 + secs.length * 12;
  const al16 = (x) => tab + Math.ceil((x - tab) / 16) * 16;
  const partes = [Buffer.from(b.subarray(0, tab))];
  let pos = tab;
  const novasSecs = [];
  for (const s of secs) {
    const orig = b.subarray(s.ini, s.ini + s.tam);
    let dados = orig;
    if (s.falas.some(muda)) dados = remontarSecao(orig, s, novos);
    const ini = al16(pos);
    if (ini > pos) { partes.push(Buffer.alloc(ini - pos)); pos = ini; }
    novasSecs.push({ ini, tam: dados.length });
    partes.push(dados); pos += dados.length;
  }
  const fimOrig = b.length - al16(secs[secs.length - 1].ini + secs[secs.length - 1].tam);   // sobra depois do último (0 no jogo)
  const fim = al16(pos) + Math.max(0, fimOrig);
  if (fim > pos) partes.push(Buffer.alloc(fim - pos));
  const out = Buffer.concat(partes);
  novasSecs.forEach((x, i) => { out.writeUInt32LE(x.tam, 8 + i * 12); out.writeUInt32LE(x.ini, 12 + i * 12); });
  return { buf: out, erros };
}

function remontarSecao(orig, s, novos) {
  const partes = [Buffer.from(orig.subarray(0, s.inicioFalas))];
  let pos = s.inicioFalas;
  const novoIni = new Map();
  for (const f of s.ordem) {
    novoIni.set(f, pos);
    let reg;
    if (novos.has(f.rotulo) && !novos.get(f.rotulo).equals(f.raw)) {
      const txt = novos.get(f.rotulo);
      const fimTxt = 12 + 2 + txt.length + 2 + (f.ext ? 2 : 0);
      reg = Buffer.alloc((fimTxt + 3) & ~3);
      orig.copy(reg, 0, f.ini, f.ini + 14);                  // rótulo e quem fala
      txt.copy(reg, 14);
      reg.writeUInt16LE(0x1F, 14 + txt.length);
      if (f.ext) reg.writeUInt16LE(0x1F, 16 + txt.length);
    } else reg = orig.subarray(f.ini, f.fim);                // igual: copia como está (com os zeros)
    partes.push(reg); pos += reg.length;
  }
  const out = Buffer.concat(partes);
  for (const f of s.falas) {
    const ini = novoIni.get(f);
    if (f.ext) out.writeUInt32LE(ini, 4 + f.k * 4);
    out.writeUInt32LE(ini + 12, 4 + (f.k + 1) * 4);
  }
  return out;
}

module.exports = { ler, ehRoteiro, lerAvulso, ehAvulso, decodificar, codificar, validar, montar, BALAO_PADRAO };
