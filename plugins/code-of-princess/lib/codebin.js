// Textos do Code of Princess (EUA, v1.0) dentro de exefs\code.bin.
//
// Como o jogo guarda o texto
//  - Todos os textos ficam num único bloco de strings UTF-16LE (terminadas em 0)
//    dentro do code.bin. Os eventos (cenas) são "scripts" compilados no próprio
//    executável: instruções de 9 palavras de 32 bits (36 bytes).
//      0x44  arg1 = número da voz, começando em 1: arg1 = 1 é a 1ª entrada da tabela de
//            vozes (confirmado: 0 nunca aparece, o maior é 1270, e só com "−1" a duração
//            de cada voz acompanha o tamanho da fala — correlação 0,87 contra 0,16)
//      0x3C  arg1 = ponteiro do nome de quem fala, arg2 = ponteiro da fala
//  - Os ponteiros são endereços de memória: endereço = deslocamento no arquivo + 0x100000.
//
// Inserção
//  - O bloco de strings é reorganizado: cada texto fica no lugar original se couber;
//    os que crescem vão para o espaço livre (sobras, cópias repetidas que passam a
//    ser compartilhadas e lugares liberados). Só os ponteiros exatos para o início
//    de cada string são atualizados. Strings que têm ponteiros para o meio delas
//    (sufixos compartilhados) nunca são alteradas no lugar.
//  - Se faltar espaço, nada é gravado e o relatório diz quantos bytes faltam.
'use strict';

const BASE = 0x100000;
const POOL_INI = 0x3c69a6;          // início do bloco de textos UTF-16 (antes dele há dados e strings ASCII)
const POOL_FIM = 0x4087be;          // fim (depois dele vêm tabelas binárias)
const TAB_VOZ = 0x40b624;           // tabela de ponteiros com os nomes das vozes
const N_VOZES = 1270;
const vozDoScript = (vozes, n) => (n >= 1 && n <= N_VOZES ? vozes[n - 1] : null);   // número 1..1270 -> nome
const TAM_ESPERADO = 4304896;
const ASSINATURA = 'CodeOfPrincessV1.0E';
const INSTR = 9;                    // palavras por instrução de script
const OP_FALA = 0x3c, OP_VOZ = 0x44, OP_RETRATO = 0x36;   // 0x36: posição, nº do retrato (romfs/bu/BUP_xx), expressão

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const TRADUZIVEIS = new Set(['fala', 'nome', 'interface']);

function conferir(buf) {
  if (buf.length !== TAM_ESPERADO)
    throw new Error(`code.bin com tamanho inesperado (${buf.length} bytes; esperado ${TAM_ESPERADO}). ` +
      'Este programa foi feito para Code of Princess (EUA) v1.0 com o code.bin já descomprimido.');
  if (buf.indexOf(Buffer.from(ASSINATURA, 'latin1')) < 0)
    throw new Error('Este code.bin não parece ser do Code of Princess (EUA) v1.0.');
}

// ---- Conversão texto <-> bytes ----
// Códigos de controle (menores que 0x20, exceto quebra de linha) aparecem como {XX}.
// Os códigos no fim da string (ex.: {08}, fim de fala) ficam separados em "fim".
function decodificar(buf, ini, fim) {
  let s = '';
  for (let o = ini; o < fim; o += 2) {
    const c = u16(buf, o);
    if (c === 10) s += '\n';
    else if (c < 0x20) s += '{' + c.toString(16).toUpperCase().padStart(2, '0') + '}';
    else s += String.fromCharCode(c);
  }
  const m = s.match(/((?:\{[0-9A-F]{2}\})+)$/);
  return m ? { texto: s.slice(0, -m[1].length), fim: m[1] } : { texto: s, fim: '' };
}
function codificar(texto, fim) {
  const s = (texto + (fim || '')).replace(/\r\n?/g, '\n');
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const m = s[i] === '{' && /^\{([0-9A-Fa-f]{2})\}/.exec(s.slice(i));
    if (m) { out.push(parseInt(m[1], 16)); i += 3; continue; }
    out.push(s.charCodeAt(i));
  }
  out.push(0);
  const b = Buffer.alloc(out.length * 2);
  out.forEach((c, i) => b.writeUInt16LE(c, i * 2));
  return b;
}

// ---- Leitura do bloco de strings e dos ponteiros ----
function analisar(buf) {
  conferir(buf);
  const strings = [];              // {ini, fim (sem o 0), slot (até a próxima string)}
  const porIni = new Map();
  let o = POOL_INI;
  while (o < POOL_FIM) {
    if (u16(buf, o) === 0) { o += 2; continue; }
    let e = o;
    while (e < POOL_FIM && u16(buf, e) !== 0) e += 2;
    const s = { ini: o, fim: e, refs: [], meio: 0 };
    porIni.set(o, s); strings.push(s);
    o = e + 2;
  }
  strings.forEach((s, i) => { s.slot = (i + 1 < strings.length ? strings[i + 1].ini : POOL_FIM) - s.ini; });

  // Ponteiros: toda palavra alinhada cujo valor cai no bloco de strings.
  const nW = buf.length >> 2;
  const W = new Uint32Array(nW);
  for (let i = 0; i < nW; i++) W[i] = buf.readUInt32LE(i * 4);
  const lo = POOL_INI + BASE, hi = POOL_FIM + BASE;
  let k = 0;
  const pIni = POOL_INI >> 2, pFim = (POOL_FIM + 3) >> 2;
  for (let i = 0; i < nW; i++) {
    if (i >= pIni && i < pFim) continue;      // dentro do próprio texto: são letras, não ponteiros
    const v = W[i];
    if (v < lo || v >= hi || (v & 1)) continue;
    const off = v - BASE;
    const s = porIni.get(off);
    if (s) { s.refs.push(i * 4); continue; }
    // ponteiro para o meio de uma string (sufixo compartilhado); ignora valores que
    // parecem dois números de 16 bits (metade baixa < 0x100).
    if ((v & 0xff00) === 0) continue;
    while (k > 0 && strings[k].ini > off) k--;
    while (k + 1 < strings.length && strings[k + 1].ini <= off) k++;
    const p = strings[k];
    if (p && off > p.ini && off <= p.fim) p.meio++;
  }
  return { W, strings, porIni };
}

function nomesDasVozes(buf) {
  const nomes = [];
  for (let i = 0; i < N_VOZES; i++) {
    const p = buf.readUInt32LE(TAB_VOZ + i * 4) - BASE;
    let e = p; while (u16(buf, e) !== 0) e += 2;
    nomes.push(buf.toString('utf16le', p, e));
  }
  return nomes;
}

// ---- Extração ----
function extrair(buf) {
  const { W, strings, porIni } = analisar(buf);
  const vozes = nomesDasVozes(buf);
  const info = new Map();          // ini -> {tipo, personagens:Set, vozes:Set, ordem}
  const pega = ini => { let x = info.get(ini); if (!x) info.set(ini, x = { personagens: new Set(), vozes: new Set(), ordem: Infinity, fala: false, nome: false }); return x; };

  let ordem = 0, cena = 0, ultimo = -1;
  for (let i = 0; i + 2 < W.length; i++) {
    if (W[i] !== OP_FALA) continue;
    const txt = W[i + 2] - BASE;
    if (!porIni.has(txt)) continue;
    const x = pega(txt);
    if (i * 4 - ultimo > 0x800) cena++;
    ultimo = i * 4;
    x.fala = true;
    if (x.ordem === Infinity) { x.ordem = ordem++; x.cena = cena; x.addr = i * 4; x.inst = i; }
    const nome = W[i + 1] - BASE;
    if (nome >= POOL_INI && nome < POOL_FIM && !(nome & 1)) {
      let e = nome; while (u16(buf, e) !== 0) e += 2;
      const n = decodificar(buf, nome, e).texto;
      x.personagens.add(n); if (x.inst === i) x.nomeInst = n;
      if (porIni.has(nome)) pega(nome).nome = true;   // nomes que são pedaço de outra string não podem ser traduzidos à parte
    }
    for (let j = 1; j <= 3; j++) {           // instrução de voz logo antes da fala
      const a = i - j * INSTR;
      if (a < 0 || W[a] === OP_FALA) break;
      if (W[a] === OP_VOZ && vozDoScript(vozes, W[a + 1])) { x.vozes.add(vozDoScript(vozes, W[a + 1])); break; }
    }
  }

  const retratos = retratosDasFalas(buf, W);
  for (const x of info.values()) if (x.fala) x.retrato = retratos(x.inst, x.nomeInst || '');

  const ehArquivo = t => /^[\w./\\-]+\.(rani|rbox|hcamx|rarc|rtx|rmdl|moflex|fnt|aniproj|shbin|bin)$/i.test(t);
  const nomeVoz = new Set(vozes);
  const japones = t => /[぀-ヿ一-鿿]/.test(t) && !/[A-Za-z]/.test(t);
  const entradas = [];
  for (const s of strings) {
    const { texto, fim } = decodificar(buf, s.ini, s.fim);
    const x = info.get(s.ini);
    let tipo = x?.fala ? 'fala' : x?.nome ? 'nome' : 'interface';
    if (!s.refs.length) tipo = 'sem-uso';   // nunca exibida inteira (no máximo um pedaço dela)
    else if (ehArquivo(texto) || nomeVoz.has(texto) || japones(texto) || !texto.trim()) tipo = 'interno';
    const e = {
      id: s.ini.toString(16).toUpperCase().padStart(6, '0'),
      tipo, texto, fim, bytes: (s.fim - s.ini) / 2 * 2 + 2, refs: s.refs.length,
    };
    if (x?.fala) {
      e.ordem = x.ordem; e.cena = x.cena;
      e.vozes = [...x.vozes];
      e.personagem = [...x.personagens][0] || '';
      if (x.personagens.size > 1) e.outros = [...x.personagens].slice(1);
      if (x.retrato) e.retrato = x.retrato;
    }
    entradas.push(e);
  }
  // Prefixo da voz -> personagem mais comum (preenche falas sem nome no script).
  const conta = {};
  for (const e of entradas) if (e.personagem && e.vozes?.length) {
    const p = e.vozes[0].replace(/_.*/, ''); (conta[p] ||= {})[e.personagem] = (conta[p][e.personagem] || 0) + 1;
  }
  const prefixo = {};
  for (const [p, c] of Object.entries(conta)) prefixo[p] = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
  for (const e of entradas) if (e.tipo === 'fala' && !e.personagem && e.vozes?.length)
    { const n = prefixo[e.vozes[0].replace(/_.*/, '')]; if (n) { e.personagem = n; e.deduzido = true; } }
  return { entradas, vozes, prefixo };
}

// Retrato de cada fala: a instrução 0x36 (mostrar retrato) mais recente cujo
// retrato pertence a quem fala. Qual retrato é de quem sai do próprio roteiro:
// o personagem que fala logo depois de cada 0x36.
function retratosDasFalas(buf, W) {
  const ops = [];
  for (let i = 0; i + INSTR < W.length; i++) {
    if (W[i] !== OP_RETRATO || W[i + 1] > 7 || W[i + 2] < 1 || W[i + 2] > 18 || W[i + 3] > 63) continue;
    let ok = true; for (let k = 4; k < INSTR; k++) if (W[i + k]) { ok = false; break; }
    if (ok) ops.push({ i, bup: W[i + 2], expr: W[i + 3] });
  }
  const nomeEm = p => { let e = p; while (u16(buf, e) !== 0) e += 2; return decodificar(buf, p, e).texto; };
  const conta = {};
  for (const o of ops) for (let j = 1; j <= 4; j++) {
    const a = o.i + j * INSTR;
    if (W[a] === OP_FALA) { const n = W[a + 1] - BASE; if (n >= POOL_INI && n < POOL_FIM) { const nm = nomeEm(n); (conta[o.bup] ||= {})[nm] = (conta[o.bup][nm] || 0) + 1; } break; }
  }
  const dono = {};   // retrato -> personagem
  for (const [b, c] of Object.entries(conta)) dono[b] = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
  return (inst, nome) => {
    if (inst == null) return null;
    let lo = 0, hi = ops.length;            // último 0x36 antes da fala
    while (lo < hi) { const m = (lo + hi) >> 1; if (ops[m].i < inst) lo = m + 1; else hi = m; }
    for (let k = lo - 1; k >= 0 && (inst - ops[k].i) * 4 <= 0x8000; k--) {
      const o = ops[k];
      if (dono[o.bup] === nome || (!nome && inst - o.i <= 4 * INSTR)) return { bup: o.bup, expr: o.expr };
    }
    const b = Object.keys(dono).find(b => dono[b] === nome);   // sem 0x36 por perto: retrato padrão
    return b ? { bup: +b, expr: null } : null;
  };
}

// ---- Exheader (para aumentar o code.bin) ----
// Campos do "System Control Info" (SCI): cada segmento = endereço, páginas, tamanho.
function lerExheader(exh, tamCode) {
  if (!exh || exh.length < 0x400) throw new Error('exheader.bin inválido (menos de 1 KB).');
  const seg = o => ({ addr: exh.readUInt32LE(o), paginas: exh.readUInt32LE(o + 4), tam: exh.readUInt32LE(o + 8) });
  const x = { text: seg(0x10), ro: seg(0x20), data: seg(0x30), bss: exh.readUInt32LE(0x3c) };
  x.dataArq = (x.text.paginas + x.ro.paginas) * 0x1000;       // onde o segmento data começa no code.bin
  const ok = x.text.addr === BASE && x.ro.addr === BASE + x.text.paginas * 0x1000 &&
    x.data.addr === BASE + x.dataArq && x.dataArq + x.data.tam <= tamCode && tamCode <= x.dataArq + x.data.paginas * 0x1000 + 0x1000;
  if (!ok) throw new Error('O exheader.bin não corresponde a este code.bin (ou está criptografado). ' +
    'Extraia o exheader da mesma ROM, já descriptografado.');
  return x;
}
function gravarExheader(exh, dataTam, bss) {
  const n = Buffer.from(exh);
  n.writeUInt32LE(Math.ceil(dataTam / 0x1000), 0x34);
  n.writeUInt32LE(dataTam, 0x38);
  n.writeUInt32LE(bss, 0x3c);
  return n;
}
const LIMITE_EXTENSAO = 1024 * 1024;   // até 1 MB a mais para textos

// ---- Inserção ----
// traducoes: { id: textoTraduzido }. exheader (opcional): Buffer do exheader.bin original;
// com ele, o que não couber no bloco original vai para uma área nova no fim do code.bin.
function inserir(original, traducoes, exheader) {
  let r = montar(original, traducoes, { compartilhar: false });
  if (!r.ok) r = montar(original, traducoes, { compartilhar: true });
  if (!r.ok && exheader) r = montar(original, traducoes, { compartilhar: true, exheader });
  if (!r.ok && !exheader) r.erro += ' Com o exheader.bin da ROM, o programa pode aumentar o code.bin e colocar o excedente numa área nova.';
  return r;
}

function montar(original, traducoes, { compartilhar, exheader }) {
  const buf = Buffer.from(original);
  const { strings, porIni } = analisar(buf);
  const tipos = new Map(extrair(original).entradas.map(e => [e.id, e.tipo]));
  const avisos = [];
  const exh = exheader ? lerExheader(exheader, original.length) : null;

  // Texto final de cada string
  const final = strings.map(s => {
    const id = s.ini.toString(16).toUpperCase().padStart(6, '0');
    const orig = decodificar(buf, s.ini, s.fim);
    const t = traducoes[id];
    const tipo = tipos.get(id);
    const pode = TRADUZIVEIS.has(tipo) && s.refs.length > 0;
    const mudou = pode && typeof t === 'string' && t !== orig.texto;
    return { s, id, tipo, pode, mudou, bytes: mudou ? codificar(t, orig.fim) : buf.subarray(s.ini, s.fim + 2) };
  });
  for (const id of Object.keys(traducoes)) {
    if (!porIni.has(parseInt(id, 16))) avisos.push(`ID ${id} não existe no code.bin e foi ignorado.`);
    else if (!TRADUZIVEIS.has(tipos.get(id))) avisos.push(`ID ${id} é de uso interno do jogo e não foi alterado.`);
  }

  // Strings que não podem ser regravadas no lugar: de uso interno (nomes de
  // arquivo, vozes, etc.), sem ponteiro identificável ou com ponteiro para o meio.
  const fixa = f => !f.pode || f.s.meio > 0;

  // Repetidas: textos finais iguais passam a usar uma única cópia.
  const canon = new Map();
  for (const f of final) {
    if (fixa(f) || !compartilhar) continue;
    const k = f.bytes.toString('hex');
    if (canon.has(k)) f.copiaDe = canon.get(k); else canon.set(k, f);
  }

  // Espaço livre: sobras dos lugares + lugares inteiros liberados.
  const livres = [];
  const libera = (ini, tam) => { if (tam >= 4) livres.push({ ini, tam }); };
  const realocar = [];
  for (const f of final) {
    const { s } = f;
    if (f.copiaDe) { libera(s.ini, s.slot); f.dest = null; continue; }
    if (fixa(f)) {
      // fica intacta no lugar; se traduzida, a nova versão vai para outro lugar
      libera(s.fim + 2, s.slot - (s.fim + 2 - s.ini));
      if (f.mudou) realocar.push(f); else f.dest = s.ini;
      continue;
    }
    if (f.bytes.length <= s.slot) { f.dest = s.ini; libera(s.ini + f.bytes.length, s.slot - f.bytes.length); }
    else { realocar.push(f); libera(s.ini, s.slot); }
  }
  for (const l of livres) { if (l.ini & 1) { l.ini++; l.tam--; } l.tam &= ~1; }
  livres.sort((a, b) => b.tam - a.tam);
  realocar.sort((a, b) => b.bytes.length - a.bytes.length);
  const excedente = [];
  for (const f of realocar) {
    const l = livres.find(l => l.tam >= f.bytes.length);
    if (!l) { excedente.push(f); continue; }
    f.dest = l.ini; l.ini += f.bytes.length; l.tam -= f.bytes.length;
    livres.sort((a, b) => b.tam - a.tam);
  }
  const livreTotal = livres.reduce((a, l) => a + l.tam, 0);
  const falta = excedente.reduce((a, f) => a + f.bytes.length, 0);

  // Área nova no fim do code.bin (segmento data + bss zerado + textos).
  let extIni = 0, extTam = 0;
  if (falta > 0) {
    if (!exh) return { ok: false, falta, livre: livreTotal, avisos,
      erro: `Faltam ${falta} bytes no bloco de textos do code.bin.` };
    extIni = (exh.dataArq + exh.data.tam + exh.bss + 3) & ~3;
    let o = extIni;
    for (const f of excedente) { f.dest = o; f.ext = true; o += f.bytes.length; }
    extTam = o - extIni;
    if (extTam > LIMITE_EXTENSAO) return { ok: false, falta: extTam - LIMITE_EXTENSAO, livre: 0, avisos,
      erro: `Os textos excedentes somam ${extTam} bytes, acima do limite de ${LIMITE_EXTENSAO} bytes.` };
  }

  // Monta o novo bloco: limpa tudo que não é fixo e regrava.
  const pool = Buffer.from(buf.subarray(POOL_INI, POOL_FIM));
  const novo = Buffer.alloc(POOL_FIM - POOL_INI);
  for (const f of final) if (fixa(f)) buf.copy(novo, f.s.ini - POOL_INI, f.s.ini, f.s.fim + 2);
  for (const f of final) if (f.dest != null && !f.ext) f.bytes.copy(novo, f.dest - POOL_INI);
  for (const f of final) if (fixa(f) && !novo.subarray(f.s.ini - POOL_INI, f.s.fim + 2 - POOL_INI).equals(pool.subarray(f.s.ini - POOL_INI, f.s.fim + 2 - POOL_INI)))
    throw new Error(`Erro interno: a string fixa ${f.id} foi sobrescrita.`);
  novo.copy(buf, POOL_INI);

  // Atualiza ponteiros
  let alterados = 0;
  for (const f of final) {
    const alvo = f.copiaDe ? f.copiaDe.dest : f.dest;
    if (alvo == null || alvo === f.s.ini) continue;
    for (const r of f.s.refs) { buf.writeUInt32LE(alvo + BASE, r); alterados++; }
  }

  let saida = buf, exhNovo = null;
  if (extTam > 0) {
    const fimData = exh.dataArq + exh.data.tam;
    const tamFinal = extIni + extTam;
    saida = Buffer.alloc(Math.ceil(tamFinal / 0x1000) * 0x1000);   // zeros = bss original
    buf.copy(saida, 0, 0, fimData);
    for (const f of excedente) f.bytes.copy(saida, f.dest);
    exhNovo = gravarExheader(exheader, tamFinal - exh.dataArq, 0);
  }
  return {
    ok: true, buf: saida, exheader: exhNovo, avisos, livre: livreTotal, ponteiros: alterados,
    traduzidas: final.filter(f => f.mudou).length, compartilhou: compartilhar,
    extensao: extTam, noExtensao: excedente.length,
  };
}

// ---- Vozes -> falas (para a aba Áudio) ----
// Para cada instrução de voz (0x44) procura a fala (0x3C) seguinte no script, até
// "janela" instruções adiante, parando em outra voz. Diferente de extrair(), aceita
// falas cujo texto é um pedaço de outra string (ex.: "..." compartilhado).
function ligarVozes(buf, janela = 6) {
  conferir(buf);
  const nW = buf.length >> 2;
  const W = new Uint32Array(nW);
  for (let i = 0; i < nW; i++) W[i] = buf.readUInt32LE(i * 4);
  const vozes = nomesDasVozes(buf);
  const texto = p => {
    const o = p - BASE;
    if (o < POOL_INI || o >= POOL_FIM || (o & 1)) return null;
    let e = o; while (e < POOL_FIM && u16(buf, e) !== 0) e += 2;
    return decodificar(buf, o, e).texto;
  };
  const r = new Map();
  for (let i = 0; i + INSTR < nW; i++) {
    if (W[i] !== OP_VOZ || !vozDoScript(vozes, W[i + 1])) continue;
    const nome = vozDoScript(vozes, W[i + 1]);
    if (r.has(nome)) continue;
    for (let k = 1; k <= janela; k++) {
      const a = i + k * INSTR;
      if (a + 2 >= nW || W[a] === OP_VOZ) break;
      if (W[a] !== OP_FALA) continue;
      const t = texto(W[a + 2]);
      if (t == null) break;
      r.set(nome, { texto: t, personagem: texto(W[a + 1]) || '', id: (W[a + 2] - BASE).toString(16).toUpperCase().padStart(6, '0') });
      break;
    }
  }
  return r;
}

// Lê de volta os textos de um code.bin (para conferir uma inserção).
function lerTextoEm(buf, ptrOff) {
  const p = buf.readUInt32LE(ptrOff) - BASE;
  let e = p; while (u16(buf, e) !== 0) e += 2;
  return decodificar(buf, p, e);
}

// ---- Números da faixa de objetivo da missão (romfs\_spec_en\misc\quest_target.rani) ----
// O jogo desenha a faixa (quadros 000 "Defeat All Enemies!  X left" e 001 "Defeat X More!  X left")
// em x = 122 e escreve os números por cima, com "%2d", na mesma altura (y = 8). A posição x de cada
// número é um float que só o construtor da faixa (0x1E2500) usa, cada um na sua própria entrada do
// "literal pool" — trocar esses 4 bytes não mexe em mais nada.
//   restantes: "X left" (inimigos restantes), nos quadros 000 e 001 — x = 288 (0x1E2E18)
//   faltam:    "Defeat X More!" (quantos faltam para a meta), só no quadro 001 — x = 172 (0x1E2E1C)
// O quadro 001 aparece nas missões com meta de inimigos (Missões Bônus e cooperativas).
const NUMEROS_MISSAO = {
  restantes: { pos: 0x1e2e18 - BASE, x: 288 },
  faltam: { pos: 0x1e2e1c - BASE, x: 172 },
};
// desloc: { restantes: px, faltam: px } (positivo = para a direita). Devolve o mesmo buffer se nada muda.
function aplicarNumerosMissao(buf, desloc) {
  let out = buf;
  for (const [k, n] of Object.entries(NUMEROS_MISSAO)) {
    const d = Math.round(Number(desloc && desloc[k]) || 0);
    if (!d) continue;
    if (buf.length <= n.pos + 4 || buf.readFloatLE(n.pos) !== n.x)
      throw new Error('code.bin diferente do esperado na posição dos números da faixa de missão.');
    const x = n.x + d;
    if (x < 0 || x > 400) throw new Error(`Número "${k === 'restantes' ? 'X left' : 'Defeat X More!'}" da faixa de missão fora da tela (x = ${x}; a tela vai de 0 a 400).`);
    if (out === buf) out = Buffer.from(buf);
    out.writeFloatLE(x, n.pos);
  }
  return out;
}

module.exports = { extrair, ligarVozes, inserir, lerExheader, analisar, decodificar, codificar, lerTextoEm, conferir, aplicarNumerosMissao, NUMEROS_MISSAO, POOL_INI, POOL_FIM, BASE };
