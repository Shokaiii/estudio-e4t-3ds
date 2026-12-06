// Plugin: Code of Princess (EUA, v1.0) — Title ID 00040000000A2C00.
// Vindo do Estúdio Code of Princess (v0.7.0).
//
// Textos: todos ficam no exefs\code.bin (bloco de strings UTF-16 + ponteiros dos scripts das cenas).
//   - Falas (1.142), Interface (970) e Nomes (37); 2.310 textos internos (arquivos, vozes...) ficam escondidos.
//   - Quando a tradução não cabe, o code.bin aumenta e o exheader.bin é ajustado (os dois vão para o patch).
//   - Códigos: {opcao} marca cada opção de uma escolha (é o {0B} do jogo). O fim de fala ({08}) fica
//     escondido e é mantido sozinho.
// Prévia: balão e placa do nome (common_all_ui.rtx), retrato (romfs\bu\BUP_*.rani) e fonte script12.fnt.
//
// Áudios (romfs):
//   _spec_en\voice\*.hcamx   vozes das cenas (HCA, mono, 32.728 Hz) — ligadas às falas do code.bin
//   _spec_en\sound\*.rarc    pacotes RARC (formato do jogo) com falas de combate (CV_*) e efeitos (se_*),
//                            cada som é um CWAV em DSP-ADPCM; o mesmo som pode estar em mais de um pacote
//   bgm\*.hcamx              músicas (HCA estéreo)
//   _spec_en\movie\*.moflex  vídeos com áudio embutido (sem suporte)
// Ligação voz -> fala: o script das cenas toca a voz (instrução 0x44) logo antes da fala (0x3C).
// Vozes "s1/s2" são partes de uma voz inteira (ALGO_07 = ALGO_07s1 + ALGO_07s2): o jogo toca as
// partes, uma por balão. "_a/_b" sem uso próprio herdam a fala da voz base.
'use strict';
const cb = require('./lib/codebin');
const rarc = require('./lib/rarc');
const imagens = require('./lib/imagens');
const { lerFonte } = require('./lib/fonte');
const { comporRetrato, pecasDoBalao } = require('./lib/balao');
const { lerXlsx } = require('../../modulos/lib/xlsx');

const REL_CODE = 'exefs/code.bin';
const REL_EXH = 'exheader.bin';
const REL_FONTE = 'romfs/_spec_en/font/script12.fnt';
const REL_UI = 'romfs/_spec_en/rtex/ui/common_all_ui.rtx';
const DIR_BU = 'romfs/bu';
const GRUPO = { fala: 'falas', interface: 'interface', nome: 'nomes' };

// {0B} do jogo <-> {opcao} na tela
const paraTela = (t) => t.replace(/\{0B\}/g, '{opcao}');
const paraJogo = (t) => t.replace(/\{opcao\}/g, '{0B}');

// a inserção é feita duas vezes por SALVAR (code.bin e exheader.bin): guarda o último resultado
let ultimaInsercao = null;
function inserir(code, trad, exh) {
  const chave = JSON.stringify(trad) + '|' + code.length + '|' + (exh ? exh.length : 0);
  if (ultimaInsercao && ultimaInsercao.chave === chave && ultimaInsercao.code === code) return ultimaInsercao.r;
  const r = cb.inserir(code, trad, exh);
  ultimaInsercao = { chave, code, r };
  return r;
}

// ---------------- formato: textos do code.bin ----------------
const codebin = {
  id: 'codebin-cop', nome: 'Textos do code.bin (Code of Princess)', tipo: 'texto',
  detectar(nome, b) {
    if (nome !== 'code.bin' || b.length !== 4304896) return false;
    try { cb.conferir(b); return true; } catch { return false; }
  },
  ler(b) {
    const r = cb.extrair(b);
    return { entradas: r.entradas.filter(e => GRUPO[e.tipo]).map(e => ({
      id: e.id, rotulo: null, texto: paraTela(e.texto),
      info: { tipo: e.tipo, personagem: e.personagem || '', deduzido: !!e.deduzido, outros: e.outros || [], vozes: e.vozes || [],
        ordem: e.ordem ?? null, cena: e.cena ?? null, retrato: e.retrato || null, fim: e.fim || '', bytes: e.bytes, refs: e.refs },
    })) };
  },
  montar(b, traducoes, opcoes = {}) {
    const trad = {};
    for (const [id, t] of traducoes) trad[id] = paraJogo(t);
    const exh = opcoes.existeOriginal && opcoes.existeOriginal(REL_EXH) ? opcoes.lerOriginal(REL_EXH) : null;
    const r = inserir(b, trad, exh);
    if (!r.ok) throw new Error(r.erro);
    return { buf: r.buf, erros: r.avisos.map(a => ({ id: '*', erro: a })) };
  },
  validar(texto) {
    for (const m of texto.matchAll(/\{[^{}]*\}/g)) if (!/^\{(opcao|[0-9A-Fa-f]{2})\}$/.test(m[0])) return `código desconhecido ${m[0]} (use {opcao})`;
    const solto = texto.replace(/\{[^{}]*\}/g, '').search(/[{}]/);
    if (solto >= 0) return `"${texto.replace(/\{[^{}]*\}/g, '')[solto]}" solto`;
    for (const ch of texto) if (ch.codePointAt(0) > 0xFFFF) return `o jogo não aceita o caractere ${ch}`;
    return null;
  },
};

// ---------------- manipulador: exheader.bin (acompanha o code.bin) ----------------
const exheader = {
  id: 'exheader-cop', nome: 'exheader.bin (espaço extra para os textos)', origem: 'plugin',
  rels: [REL_EXH],                     // o SALVAR sempre confere este arquivo
  detectar: (rel) => rel === REL_EXH,
  gerar({ original, projeto, lerOriginal }) {
    const b = projeto.ler(`textos/${REL_CODE}.json`);
    if (!b) return null;
    const ent = JSON.parse(b.toString('utf8')).entradas || {};
    const trad = {};
    for (const [id, v] of Object.entries(ent)) trad[id] = paraJogo(v.texto);
    if (!Object.keys(trad).length) return null;
    const r = inserir(lerOriginal(REL_CODE), trad, original);
    if (!r.ok) throw new Error(r.erro);
    return r.exheader || null;       // só muda quando os textos não cabem no espaço original
  },
  importarDoPatch: () => true,       // é sempre recalculado a partir dos textos
  verificar: () => null,
};

// ---------------- manipulador: code.bin no SALVAR ----------------
// Junta os textos traduzidos e a posição dos números da faixa de objetivo da missão (Configurações do
// Plugin). Passa na frente da árvore (prioridade) para que a posição valha mesmo sem textos traduzidos.
// detectar devolve false: a incorporação de um patch existente continua com o formato de textos.
const NUMEROS_CFG = {
  restantes: { px: 'missaoRestantesPx', dir: 'missaoRestantesDir' },
  faltam: { px: 'missaoFaltamPx', dir: 'missaoFaltamDir' },
};
function deslocNumeros(cfg = {}) {
  const r = {};
  for (const [k, c] of Object.entries(NUMEROS_CFG)) {
    const px = Math.abs(Math.round(Number(cfg[c.px]) || 0));
    r[k] = cfg[c.dir] === 'esquerda' ? -px : px;
  }
  return r;
}
const codebinSalvar = {
  id: 'codebin-salvar-cop', nome: 'code.bin (textos e posição dos números da faixa de missão)', origem: 'plugin',
  rels: [REL_CODE], prioridade: true,
  detectar: () => false,
  gerar({ original, projeto, lerOriginal }) {
    codebinSalvar.ultimosErros = [];
    let b = original;
    const j = projeto.ler(`textos/${REL_CODE}.json`);
    if (j) {
      const ent = JSON.parse(j.toString('utf8')).entradas || {};
      const trad = {};
      for (const [id, v] of Object.entries(ent)) if (v && typeof v.texto === 'string') trad[id] = paraJogo(v.texto);
      if (Object.keys(trad).length) {
        let exh = null;
        try { exh = lerOriginal(REL_EXH); } catch { exh = null; }   // sem exheader: só o espaço original
        const r = inserir(original, trad, exh);
        if (!r.ok) throw new Error(r.erro);
        b = r.buf;
        codebinSalvar.ultimosErros = r.avisos.map(a => `${REL_CODE}: ${a}`);
      }
    }
    b = cb.aplicarNumerosMissao(b, deslocNumeros(projeto.dados.configPlugin));
    return b === original || b.equals(original) ? null : b;
  },
  importarDoPatch: () => false,
  verificar: () => null,
};

// ---------------- áudios ----------------
const DIR_VOZ = 'romfs/_spec_en/voice';
const DIR_SOM = 'romfs/_spec_en/sound';
const DIR_BGM = 'romfs/bgm';
// prefixos que não aparecem em nenhuma fala com nome no script
const NOMES_EXTRA = { SYTM4: 'Sistema (locutor)', SYTM: 'Sistema (locutor)' };
const RARC_NOME = {
  CV_BEE: 'Killer Bee', CV_BOMBER: 'Bomber', CV_DRAGON: 'Dragão', CV_GHOST: 'Fantasma', CV_GOLEM: 'Golem',
  CV_KOBOL: 'Kobold', CV_MANDO: 'Mandrágora', CV_TREE: 'Árvore', CV_VBAT: 'Morcego', COMMON_SE: 'Efeitos gerais',
};
const chaveVoz = (n) => n.replace(/_\d.*$/, '');
const prefixo = (n) => n.replace(/_.*/, '');
const ordemGrupo = { cena: 0, combate: 1, efeito: 2, musica: 3 };
// nomes-base possíveis de uma voz (ALGO_07s1 -> ALGO_07; ALLY_06_as1 -> ALLY_06_a -> ALLY_06)
function bases(nome) {
  const r = []; let n = nome;
  for (let i = 0; i < 4; i++) {
    const m = n.replace(/s\d+$/, '') !== n ? n.replace(/s\d+$/, '') : n.replace(/__\w+$/, '') !== n ? n.replace(/__\w+$/, '') : n.replace(/_[a-z]$/, '') !== n ? n.replace(/_[a-z]$/, '') : null;
    if (!m) break;
    r.push(m); n = m;
  }
  return r;
}

function catalogo(ctx) {
  const code = ctx.lerOriginal(REL_CODE);
  const { entradas } = cb.extrair(code);
  const ligacoes = cb.ligarVozes(code);
  const ids = new Set(entradas.filter(e => GRUPO[e.tipo]).map(e => e.id));
  const porId = new Map(entradas.map(e => [e.id, e]));
  // 1) ligação feita pela extração de textos; 2) ligação direta no script (inclui falas cujo texto é
  // pedaço de outra string, sem tradução própria)
  const falaDaVoz = new Map();
  for (const e of entradas) if (e.tipo === 'fala') for (const v of e.vozes || []) if (!falaDaVoz.has(v)) falaDaVoz.set(v, e);
  for (const [v, l] of ligacoes) if (!falaDaVoz.has(v)) {
    const e = porId.get(l.id);
    falaDaVoz.set(v, e && e.tipo === 'fala' ? e : { id: null, idTexto: l.id, texto: l.texto, personagem: l.personagem, compartilhado: true });
  }
  // personagem mais comum por prefixo de voz (ex.: MR_A -> Villager A)
  const conta = {};
  for (const [v, e] of falaDaVoz) if (e.personagem && !/^\?+$/.test(e.personagem)) for (const k of [chaveVoz(v), prefixo(v)]) {
    const c = (conta[k] ||= {}); c[e.personagem] = (c[e.personagem] || 0) + 1;
  }
  const nomePorPrefixo = {};
  for (const [k, c] of Object.entries(conta)) nomePorPrefixo[k] = Object.entries(c).sort((a, b) => b[1] - a[1])[0][0];
  const quem = (n) => nomePorPrefixo[chaveVoz(n)] || nomePorPrefixo[prefixo(n)] || NOMES_EXTRA[chaveVoz(n)] || NOMES_EXTRA[prefixo(n)] || '';
  const refFala = (e) => e && e.id && ids.has(e.id) ? [{ vpath: REL_CODE, id: e.id }] : [];

  // fala, personagem e observação de uma voz
  function comFala(it, n) {
    let e = falaDaVoz.get(n), base = null;
    const partes = [];
    if (!e) for (let k = 1; falaDaVoz.has(n + 's' + k); k++) partes.push({ nome: n + 's' + k, fala: falaDaVoz.get(n + 's' + k) });
    if (!e && partes.length) e = partes[0].fala;
    if (!e) for (const b of bases(n)) if (falaDaVoz.has(b)) { e = falaDaVoz.get(b); base = b; break; }
    const pelaVoz = quem(n);
    let personagem = pelaVoz;
    if (e) {
      personagem = e.personagem && !/^\?+$/.test(e.personagem) ? e.personagem : pelaVoz || e.personagem || '';
      it.ordem = e.ordem ?? null;
      if (partes.length) {
        it.falas = partes.flatMap(x => refFala(x.fala));
        it.nota = `Voz inteira, não tocada pelo jogo: nas cenas ela é dividida em ${partes.map(x => x.nome).join(' + ')} (uma parte por balão). Para a dublagem valer no jogo, duble as partes.`;
      } else {
        it.falas = refFala(e);
        if (!it.falas.length) { it.texto = e.texto; it.idTexto = e.idTexto || null; it.nota = 'O texto desta fala é um pedaço de outra mensagem: não tem tradução própria na aba Textos.'; }
      }
      if (base) it.nota = `Variação da voz ${base}, não tocada diretamente pelo script; a fala mostrada é a da voz ${base}.`;
      if (e.personagem && /^\?+$/.test(e.personagem) && pelaVoz) it.nota = [it.nota, `No jogo quem fala aparece como "${e.personagem}"; a voz é de ${pelaVoz}.`].filter(Boolean).join(' ');
    }
    const m = /^(.*)s(\d+)$/.exec(n);
    if (m && !base && !partes.length) it.nota = [it.nota, `Parte ${m[2]} da voz ${m[1]} — é esta parte que o jogo toca neste balão.`].filter(Boolean).join(' ');
    it.filtro = personagem || 'Sem personagem';
    return it;
  }

  const itens = [];
  for (const f of ctx.listar(DIR_VOZ).filter(f => /\.hcamx$/i.test(f))) {
    const nome = f.replace(/\.hcamx$/i, '');
    const it = comFala({ id: 'voz:' + nome, nome, grupo: 'cena', vpaths: [`${DIR_VOZ}/${f}`] }, nome);
    if (!it.falas && it.texto == null) it.nota = 'Nenhuma fala do script toca esta voz. Pode ser usada fora das cenas (menus, modo livre) ou não ser usada no jogo.';
    itens.push(it);
  }
  const porNome = new Map();
  for (const f of ctx.listar(DIR_SOM).filter(f => /\.rarc$/i.test(f))) {
    const rel = `${DIR_SOM}/${f}`, pacote = f.replace(/\.rarc$/i, '');
    let ents; try { ents = rarc.lerRarc(ctx.lerOriginal(rel)); } catch { continue; }
    for (const e of ents) {
      let it = porNome.get(e.nome);
      if (it) { it.vpaths.push(`${rel}::${e.arquivo}`); it.pacotes.push(pacote); continue; }
      const efeito = /^se_/i.test(e.nome);
      it = { id: 'som:' + e.nome, nome: e.nome, grupo: efeito ? 'efeito' : 'combate', vpaths: [`${rel}::${e.arquivo}`], pacotes: [pacote] };
      if (efeito) it.filtro = RARC_NOME[pacote] || (pacote.startsWith('CV_') ? quem(pacote.slice(3)) : '') || 'Efeito sonoro';
      else { comFala(it, e.nome); if (!it.falas && it.texto == null) it.nota = 'Fala de combate (grito, golpe, reação). Não tem texto no jogo.'; }
      porNome.set(e.nome, it); itens.push(it);
    }
  }
  for (const it of porNome.values()) if (it.pacotes.length > 1)
    it.nota = [it.nota, `Este som está em ${it.pacotes.length} pacotes (${it.pacotes.join(', ')}); a dublagem vale para todos.`].filter(Boolean).join(' ');
  for (const f of ctx.listar(DIR_BGM).filter(f => /\.hcamx$/i.test(f))) {
    const nome = f.replace(/\.hcamx$/i, '');
    itens.push({ id: 'bgm:' + nome, nome, grupo: 'musica', vpaths: [`${DIR_BGM}/${f}`], nota: 'Música de fundo.' });
  }
  itens.sort((a, b) => ordemGrupo[a.grupo] - ordemGrupo[b.grupo] || (a.ordem ?? 1e9) - (b.ordem ?? 1e9) || a.nome.localeCompare(b.nome, undefined, { numeric: true }));
  return itens;
}

// ---------------- exportar / importar textos ----------------
// TXT do Code of Princess: um arquivo só, uma linha por mensagem, na ordem da aba Textos, com o texto
// original. Quem traduz troca cada linha pela tradução; na importação, a linha diferente do original
// vira tradução. Quebra de linha dentro da mensagem = \n (e uma barra de verdade = \\).
// Exportando um grupo só (ex.: Falas), a importação reconhece o grupo pelo número de linhas.
const escTxt = (t) => String(t).replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
const desescTxt = (l) => l.replace(/\\(\\|n)/g, (m, c) => (c === 'n' ? '\n' : '\\'));
const exportacaoTxt = {
  nome: 'TXT (uma linha por mensagem)', extensao: 'txt',
  exportar: (entradas) => entradas.map(e => escTxt(e.original)).join('\r\n') + '\r\n',
  importar(conteudo, entradas, ctx) {
    let linhas = String(conteudo).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    const opcoes = ctx.escopo ? [[ctx.grupos.find(g => g.id === ctx.escopo).nome, entradas]]
      : [['todos os textos', ctx.todas], ...ctx.grupos.map(g => [g.nome, ctx.todas.filter(e => e.grupo === g.id)])];
    let alvo = null;
    for (const corte of [0, 1, 2]) {          // linhas vazias no fim do arquivo não contam
      const n = linhas.length - corte;
      if (corte && linhas.slice(n).some(x => x !== '')) break;
      alvo = opcoes.find(o => o[1].length === n);
      if (alvo) { linhas = linhas.slice(0, n); break; }
    }
    if (!alvo) throw new Error(`O TXT tem ${linhas.length} linhas, mas ${opcoes.map(o => `${o[0]} tem ${o[1].length}`).join(', ')}. Cada mensagem precisa ficar numa linha só (quebras de linha como \\n), sem apagar nem juntar linhas.`);
    return alvo[1].map((e, i) => ({ k: e.k, texto: desescTxt(linhas[i]) }));
  },
};

// Planilha da dublagem (a mesma do estúdio antigo): uma aba por personagem, com
// ARQUIVO DE AUDIO · ARQUIVO DE TEXTO · TEXTO ORIGINAL · TEXTO TRADUZIDO. Exporta e importa: na importação,
// vale a coluna TEXTO TRADUZIDO de cada linha, achada pelo ARQUIVO DE TEXTO (o ID da mensagem), em todas as abas.
const COLUNAS_DUB = [
  { titulo: 'ARQUIVO DE AUDIO', largura: 25.140625 }, { titulo: 'ARQUIVO DE TEXTO', largura: 26.85546875 },
  { titulo: 'TEXTO ORIGINAL', largura: 44.42578125 }, { titulo: 'TEXTO TRADUZIDO', largura: 54.28515625 },
];
const semNome = (p) => !String(p || '').trim() || /^\?+$/.test(String(p).trim());
function planilhaDublagem({ textos, audios }) {
  if (!textos) throw new Error('Os textos não foram lidos.');
  const cena = (audios || []).filter(i => i.grupo === 'cena');
  const porVoz = new Map(cena.map(i => [i.nome, i]));
  const donoDaVoz = (v) => { const it = porVoz.get(v); return it && it.filtro && it.filtro !== 'Sem personagem' ? it.filtro : ''; };
  const grupos = new Map();
  const grupo = (n) => { let g = grupos.get(n); if (!g) grupos.set(n, g = { linhas: [], comVoz: 0 }); return g; };
  const usadas = new Set();
  for (const e of textos.entradas.filter(x => x.grupo === 'falas')) {
    const info = e.info || {}, vozes = info.vozes || [];
    // quem fala: o nome do balão; nas falas com "???" (ou sem nome), o dono da voz
    let n = !semNome(info.personagem) ? info.personagem.trim() : '';
    if (!n) for (const v of vozes) { n = donoDaVoz(v); if (n) break; }
    if (!n) n = (info.personagem || '').trim();
    const g = grupo(n);
    vozes.forEach(v => usadas.add(v));
    if (vozes.length) g.comVoz++;
    g.linhas.push([vozes.join('\n'), e.id, e.original, e.traducao || '']);
  }
  // vozes que o jogo toca sobre um texto sem tradução própria (pedaço de outra mensagem)
  for (const it of cena.filter(i => !usadas.has(i.nome) && i.texto != null && !(i.falas && i.falas.length)).sort((a, b) => a.nome.localeCompare(b.nome))) {
    const g = grupo(it.filtro && it.filtro !== 'Sem personagem' ? it.filtro : ''); g.comVoz++;
    g.linhas.push([it.nome, it.idTexto || '', it.texto, '']);
  }
  const abas = [], semVoz = [];
  for (const [n, g] of grupos) {
    if (g.comVoz) abas.push({ nome: n || 'Sem nome', colunas: COLUNAS_DUB, linhas: g.linhas });
    else semVoz.push(...g.linhas);
  }
  abas.sort((a, b) => b.linhas.length - a.linhas.length || a.nome.localeCompare(b.nome));
  if (semVoz.length) abas.push({ nome: 'Sem voz', colunas: COLUNAS_DUB, linhas: semVoz });
  return abas;
}

function importarPlanilhaDublagem(conteudo, entradas, ctx) {
  const todas = (ctx && ctx.todas) || entradas;
  const porId = new Map();
  for (const e of todas) if (!porId.has(String(e.id))) porId.set(String(e.id), e.k);
  const norm = (x) => String(x == null ? '' : x).trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const r = [];
  let abasLidas = 0;
  for (const a of lerXlsx(conteudo)) {
    // a linha de títulos pode não ser a primeira (alguém pode ter posto um título em cima)
    let cab = -1, cId = -1, cTr = -1;
    for (let i = 0; i < Math.min(a.linhas.length, 10) && cab < 0; i++) {
      const l = (a.linhas[i] || []).map(norm);
      const x = l.indexOf('ARQUIVO DE TEXTO'), y = l.indexOf('TEXTO TRADUZIDO');
      if (x >= 0 && y >= 0) { cab = i; cId = x; cTr = y; }
    }
    if (cab < 0) continue;
    abasLidas++;
    for (const l of a.linhas.slice(cab + 1)) {
      const id = String(l[cId] == null ? '' : l[cId]).trim(), tr = l[cTr] == null ? '' : String(l[cTr]);
      if (!id || !tr.trim()) continue;
      r.push({ k: porId.get(id) || `planilha|${id}`, texto: tr });
    }
  }
  if (!abasLidas) throw new Error('Não encontrei nenhuma aba com as colunas "ARQUIVO DE TEXTO" e "TEXTO TRADUZIDO". Use a planilha da dublagem exportada pelo programa (ou pelo estúdio antigo).');
  return r;
}

// ---------------- imagens ----------------
// Arquivos com texturas: _spec_en\rtex\**\*.rtx (interface e efeitos), *.rani / *.aniproj (animações:
// retratos em bu\, personagens em chara\, cenas em chara_bg\ e misc\), map\*.rmdl (cenários) e o
// ícone do menu HOME (exefs\icon.bin, só para ver).
const EXT_IMG = /\.(rtx|rani|aniproj|rmdl)$/i;
function grupoImagem(rel) {
  const r = rel.toLowerCase();
  if (r.startsWith('exefs/')) return 'interface';
  if (r.includes('/rtex/effect/')) return 'efeito';
  if (r.includes('/rtex/ui/') || r.startsWith('romfs/_spec_en/misc/')) return 'interface';
  if (r.startsWith('romfs/bu/')) return 'retrato';
  if (r.startsWith('romfs/chara/')) return 'personagem';
  if (r.startsWith('romfs/map/')) return 'mapa';
  return 'cena';
}
function arquivosDeImagem(ctx) {
  return ctx.arquivos().filter(rel => EXT_IMG.test(rel) || rel === 'exefs/icon.bin').map(rel => ({
    vpath: rel, grupo: grupoImagem(rel),
    filtro: rel.split('/').slice(1, -1).join('/').replace(/^_spec_en\//, '') || rel.split('/')[0],
  }));
}

// ---------------- prévia ----------------
const cache = new Map();
function guardado(chave, fn) { if (!cache.has(chave)) cache.set(chave, fn()); return cache.get(chave); }
let fonteAtual = null;

const previa = {
  script: 'previa.js',
  recurso(nome, args, ctx) {
    switch (nome) {
      case 'fonte':
        return guardado('fonte', () => ctx.existeOriginal(REL_FONTE) ? (fonteAtual = lerFonte(ctx.lerOriginal(REL_FONTE))) : null);
      case 'balao':
        return guardado('balao', () => ctx.existeOriginal(REL_UI) ? pecasDoBalao(ctx.lerOriginal(REL_UI)) : null);
      case 'limites':
        // largura e linhas máximas das falas originais (medidas com a fonte do jogo)
        return guardado('limites', () => {
          const f = fonteAtual || (ctx.existeOriginal(REL_FONTE) ? lerFonte(ctx.lerOriginal(REL_FONTE)) : null);
          if (!f) return { largura: 300, linhas: 3 };
          const larg = (l) => { let w = 0; for (const ch of l.replace(/\{[^{}]*\}/g, '')) { const g = f.glifos[ch] || f.glifos['?']; w += g ? g.w : 0; } return w; };
          let w = 0, n = 0;
          for (const e of cb.extrair(ctx.lerOriginal(REL_CODE)).entradas) {
            if (e.tipo !== 'fala') continue;
            const ls = e.texto.split('\n'); n = Math.max(n, ls.length); for (const l of ls) w = Math.max(w, larg(l));
          }
          return { largura: w || 300, linhas: n || 3 };
        });
      case 'retrato': {
        const bup = Number(args[0]), expr = args[1] == null ? null : Number(args[1]);
        if (!Number.isInteger(bup) || bup < 1 || bup > 99) return null;
        const k = 'retrato:' + bup + ':' + expr;
        if (cache.has(k)) return cache.get(k);
        const pref = `BUP_${String(bup).padStart(2, '0')}_`;
        const arq = ctx.listar(DIR_BU).find(f => f.toUpperCase().startsWith(pref) && f.toLowerCase().endsWith('.rani'));
        let r = null;
        if (arq) { r = comporRetrato(ctx.lerOriginal(`${DIR_BU}/${arq}`), expr); if (r) r.arquivo = arq; }
        cache.set(k, r);
        return r;
      }
      default: throw new Error('Recurso de prévia desconhecido: ' + nome);
    }
  },
};

module.exports = {
  id: 'code-of-princess', nome: 'Code of Princess', versao: '0.1.0', descricao: 'EUA, v1.0',
  titleIds: ['00040000000A2C00'],
  recursos: ['Textos (code.bin)', 'Prévia do balão', 'Áudios e dublagem', 'Imagens'],

  textos: {
    fontes: [REL_CODE],
    exportacao: { txt: exportacaoTxt },          // JSON e planilha: os formatos padrão do programa
    grupos: [{ id: 'falas', nome: 'Falas' }, { id: 'interface', nome: 'Interface' }, { id: 'nomes', nome: 'Nomes' }],
    grupoDe: (e) => (e.info && GRUPO[e.info.tipo]) || null,
    filtro: {
      nome: 'Personagem', todos: 'Todos os personagens', grupos: ['falas'],
      valorDe: (e) => { const p = e.info && e.info.personagem; return p ? p : 'Sem nome'; },
    },
    // falas na ordem do jogo; interface e nomes na ordem em que estão no code.bin
    ordem: (a, b) => (a.info.ordem ?? 1e9) - (b.info.ordem ?? 1e9) || a.id.localeCompare(b.id),
    codigos: [{ codigo: '{opcao}', nome: 'Opção de escolha', descricao: 'Marca o começo de cada opção numa escolha (o jogo mostra o cursor ali). Use uma vez por opção.' }],
    previa,
  },

  audios: {
    grupos: [
      { id: 'cena', nome: 'Cenas', descricao: 'Vozes das cenas (romfs\\_spec_en\\voice)' },
      { id: 'combate', nome: 'Combate', descricao: 'Falas de combate (romfs\\_spec_en\\sound\\CV_*.rarc)' },
      { id: 'efeito', nome: 'Efeitos', descricao: 'Efeitos sonoros (romfs\\_spec_en\\sound)' },
      { id: 'musica', nome: 'Músicas', descricao: 'Músicas (romfs\\bgm)' },
    ],
    filtro: { nome: 'Personagem', todos: 'Todos os personagens', grupos: ['cena', 'combate', 'efeito'] },
    catalogo,
    vozesDoTexto: (e) => (e.info && e.info.vozes || []).map(n => `${DIR_VOZ}/${n}.hcamx`),
  },

  imagens: {
    grupos: [
      { id: 'interface', nome: 'Interface', descricao: 'Telas e menus: rtex\\ui, _spec_en\\misc e o ícone do menu HOME — onde fica o texto desenhado' },
      { id: 'retrato', nome: 'Retratos', descricao: 'Retratos das conversas (romfs\\bu)' },
      { id: 'cena', nome: 'Cenas', descricao: 'Animações de cena e prévias de personagem (chara_bg)' },
      { id: 'personagem', nome: 'Personagens', descricao: 'Sprites dos personagens (romfs\\chara)' },
      { id: 'mapa', nome: 'Mapas', descricao: 'Texturas dos cenários (romfs\\map)' },
      { id: 'efeito', nome: 'Efeitos', descricao: 'Efeitos visuais (rtex\\effect)' },
    ],
    filtro: { nome: 'Pasta', todos: 'Todas as pastas' },
    arquivos: arquivosDeImagem,
  },

  configuracoes: [
    { id: 'missaoRestantesPx', nome: 'Faixa de missão — número "X left": mover quantos pixels', tipo: 'numero', padrao: 0,
      descricao: 'Número de inimigos restantes, nas imagens quest_target_000 e quest_target_001 (_spec_en\\misc\\quest_target.rani). Use quando a tradução muda o lugar do número. 0 = posição original (x = 288; a imagem começa em x = 122, então o número fica na coluna 166 da imagem). Vale para as duas imagens.' },
    { id: 'missaoRestantesDir', nome: 'Faixa de missão — número "X left": direção', tipo: 'opcoes', padrao: 'direita',
      opcoes: [{ valor: 'direita', nome: 'Para a direita' }, { valor: 'esquerda', nome: 'Para a esquerda' }] },
    { id: 'missaoFaltamPx', nome: 'Faixa de missão — número "Defeat X More!": mover quantos pixels', tipo: 'numero', padrao: 0,
      descricao: 'Quantos inimigos faltam para a meta, só na imagem quest_target_001 (missões com meta, como as Missões Bônus e as cooperativas). 0 = posição original (x = 172; coluna 50 da imagem).' },
    { id: 'missaoFaltamDir', nome: 'Faixa de missão — número "Defeat X More!": direção', tipo: 'opcoes', padrao: 'direita',
      opcoes: [{ valor: 'direita', nome: 'Para a direita' }, { valor: 'esquerda', nome: 'Para a esquerda' }] },
  ],

  ferramentas: { planilhaXlsx: { nome: 'Planilha da dublagem', gerar: planilhaDublagem, importar: importarPlanilhaDublagem } },

  ajuda: [
    { titulo: 'Textos do Code of Princess', texto: 'Todos os textos ficam no exefs\\code.bin: Falas (as conversas das cenas, na ordem do jogo), Interface (menus, missões, itens) e Nomes (personagens).\nQuebre as linhas com Enter, como no original: o jogo não quebra sozinho. A prévia mostra a largura limite (a da fala original mais larga) e avisa se passar.' },
    { titulo: 'Códigos', texto: '{opcao} marca o começo de cada opção de uma escolha (só aparece na escolha final do jogo).\nO fim de cada fala (o jogo espera o botão) é mantido sozinho e não aparece no texto.' },
    { titulo: 'Espaço no code.bin', texto: 'O bloco de textos do code.bin não tem folga. Quando a tradução não cabe, o programa aumenta o code.bin e ajusta o exheader.bin — os dois vão juntos para o patch. Copie a pasta do Title ID inteira para o cartão SD.' },
    { titulo: 'Áudios do Code of Princess', texto: 'Cenas: as vozes das conversas (HCA), na ordem do jogo e ligadas às falas. Combate: gritos e falas das lutas, dentro dos pacotes .rarc (CWAV em DSP-ADPCM). Efeitos e Músicas também podem ser trocados.\nAlgumas vozes são divididas em partes (ALGO_07s1, ALGO_07s2): o jogo toca as partes, uma por balão — duble as partes. Um mesmo som de combate pode estar em mais de um pacote: a dublagem vale para todos.\nOs vídeos (.moflex) ainda não são suportados.' },
    { titulo: 'Imagens do Code of Princess', texto: 'Formatos do jogo: RTEX (.rtx, uma textura), RANI (.rani e .aniproj, animações com vários quadros) e RMDL (.rmdl, cenários). Interface e retratos usam RGBA4444; efeitos e cenários, ETC1A4 (comprimido); personagens e cenas, paleta de 8 bits.\nNa paleta, todos os quadros do arquivo usam as mesmas cores: uma cor que não existe nela vira a mais próxima (confira "No jogo"). Quadros repetidos aparecem uma vez só e a edição vale para todos.\nQuase todo o texto desenhado fica no grupo Interface (rtex\\ui e misc).' },
    { titulo: 'Números da faixa de missão', texto: 'A faixa do objetivo da missão (_spec_en\\misc\\quest_target.rani) tem dois números escritos pelo jogo por cima da imagem: "X left" (inimigos restantes, nas imagens 000 e 001) e "Defeat X More!" (quantos faltam, só na 001, usada nas missões com meta). Se a tradução muda o lugar deles, ajuste em Ferramentas › Configurações › Configurações do Plugin: quantos pixels e para que lado. A mudança vai para o code.bin no SALVAR.\nO número usa dois espaços de largura ("%2d"): com um algarismo, fica encostado à direita. Os dois ficam na mesma altura da faixa, e o "X left" usa a mesma posição nas duas imagens.' },
    { titulo: 'Prévia', texto: 'A prévia usa os arquivos do próprio jogo: o balão e a placa do nome, o retrato de quem fala (na expressão do roteiro; ‹ › mostra as outras) e a fonte script12.fnt, que já tem todos os acentos do português.' },
  ],

  modulos: [codebin, codebinSalvar, exheader, rarc.formato, ...imagens.formatos],
};
