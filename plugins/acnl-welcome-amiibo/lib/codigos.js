// Códigos de controle dos textos (MSBT) em formato legível.
//
// No arquivo do jogo, um código é: 0x0E, grupo (u16), tipo (u16), tamanho (u16) e os parâmetros.
// Aqui ele vira um texto entre chaves, por exemplo:
//
//   {cor:importante}texto{/cor}      cor do texto               (grupo 0, tipo 3)
//   {tamanho:150}                    tamanho em % (100 = normal)  (0.2)
//   {pagina}                         troca de balão/página        (0.4)
//   {pausa:8}                        pausa em quadros (60 = 1 s)  (7.0)
//   {expressao:15}                   expressão/animação de quem fala (3.15)
//   Prefeit{genero:o|a}              masculino|feminino conforme o jogador (14.6)
//   {plural:0:dia|dias}              singular|plural conforme o número 0 (14.9)
//   {jogador} {cidade} {item:0}      nomes que o jogo preenche (5.x / 17.x)
//
// Códigos sem nome próprio usam o nome da família + o tipo: {cena:5}, {som:8:2}, {aleatorio:1:31,33,35}.
// Parâmetro que não segue o formato conhecido aparece em hexadecimal com "#": {som:8:#02AB}.
// A forma antiga ({3.15}, {7.0:10000000}) continua sendo aceita na entrada.
//
// A conversão é exata nos dois sentidos: texto -> bytes -> texto devolve o mesmo código.
// Este arquivo roda no Node (ferramentas) e no navegador (interface), por isso não usa Buffer.
(function (raiz, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m; else raiz.Codigos = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------- tabelas
  // Cores (de romfs\Script\CTR_GardenPlus.msbp). 0xFFFF = volta à cor normal.
  const CORES = [
    { nome: 'padrao', rgb: '#000000', desc: 'cor normal (0 / Default)' },
    { nome: 'cidade', rgb: '#F55AE6', desc: 'rosa (1 / Town)' },
    { nome: 'importante', rgb: '#00BEDC', desc: 'azul (2 / Important) — termos importantes, preços, horários' },
    { nome: 'jogador', rgb: '#00C300', desc: 'verde (3 / Player) — nomes de jogadores' },
    { nome: 'personagem', rgb: '#F08C00', desc: 'laranja (4 / NPC) — nomes de personagens' },
    { nome: 'tweet', rgb: '#A5BEDC', desc: 'azul-acinzentado (5 / Tweet)' },
    { nome: 'ilha', rgb: '#FF2020', desc: 'vermelho (6 / ForEscapeIsland)' },
  ];
  const GENERO_PALAVRA = ['n', 'm', 'f'];          // 14.0, primeiro byte

  // Família de cada grupo: nome usado quando o código não tem nome próprio.
  const FAMILIA = {
    0: 'sistema', 1: 'g1', 2: 'gesto', 3: 'expressao', 4: 'numero', 5: 'nome', 6: 'apelido-base',
    7: 'ritmo', 8: 'escolha', 9: 'aleatorio', 10: 'condicao', 11: 'g11', 12: 'cena', 13: 'som',
    14: 'gramatica', 15: 'opcoes', 16: 'olhar', 17: 'variavel', 18: 'texto', 19: 'dialogo', 20: 'ilha',
  };
  const DESC_FAMILIA = {
    2: 'Animação de personagens especiais (Resetti, Chip...). Só copiar.',
    3: 'Expressão/animação de quem está falando. Pode mudar de lugar para acompanhar a frase.',
    4: 'Número ou data que o jogo preenche.',
    5: 'Nome ou palavra que o jogo preenche.',
    6: 'Parte do apelido. Só copiar.',
    7: 'Ritmo da fala (pausas e efeitos).',
    8: 'Menu de escolhas (as opções vêm nas linhas seguintes). Só copiar.',
    9: 'Sorteia a próxima mensagem entre as indicadas. Só copiar.',
    10: 'Escolhe a próxima mensagem por uma condição do jogo. Só copiar.',
    12: 'Conversa a três: quem fala/para quem olha. Só copiar.',
    13: 'Som ou efeito sonoro. Só copiar.',
    14: 'Gramática: artigo, gênero e plural.',
    15: 'Menu de escolhas (as opções vêm nas linhas seguintes). Só copiar.',
    16: 'Câmera/olhar dos personagens. Só copiar.',
    17: 'Nome que o jogo preenche a partir de uma variável (número entre parênteses).',
    18: 'Texto que o jogo preenche (nome de insígnia, padrão, etc.).',
    19: 'Botões de janelas do sistema. Só copiar.',
    20: 'Nome que o jogo preenche no minijogo da ilha.',
  };

  // Formato do parâmetro de cada código, conferido em todos os textos da ROM.
  //   nada  sem parâmetro          u8  um byte + 0xCD de enchimento      u16/u32  número
  //   u16s/u32s  lista de números   hex  bytes em hexadecimal
  const FORMATO = {};
  const fmt = (g, tipos, f) => { for (const t of tipos) FORMATO[g + '.' + t] = f; };
  const faixa = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  fmt(0, [1], 'u16');
  fmt(4, faixa(6, 12), 'u16'); fmt(4, faixa(13, 20), 'u8');
  fmt(5, faixa(14, 21), 'u16'); fmt(5, [4, 26, 28, 30, 31, 35], 'u8');
  fmt(7, [8, 9], 'u32');
  fmt(8, [0, 1, 5, 6], 'u32s');
  fmt(9, faixa(0, 10), 'u16s'); fmt(10, faixa(0, 40), 'u16s');
  fmt(11, faixa(0, 10), 'u8');
  fmt(13, [0, 1, 2, 3, 4, 8], 'u8');
  fmt(15, faixa(0, 10), 'u16s');
  fmt(16, faixa(0, 10), 'u8');
  fmt(17, [0, 1, 2, 3, 4], 'u16');
  fmt(18, [6, 10, 11], 'u8');
  fmt(19, [3], 'u8');
  fmt(20, [0, 1, 2], 'u8');
  // conferidos em 2026-12 (pesquisa do Nimbus + ROM inteira, nos três idiomas): antes ficavam em #hex
  fmt(5, [10, 24, 27, 33, 34], 'u8'); fmt(5, [29], 'u16');
  fmt(8, [2, 3, 4], 'u32s'); fmt(8, [10], 'u16s');
  fmt(17, [6, 9], 'u16');
  fmt(18, [0, 3, 4, 5, 7, 12, 19, 22, 23, 24], 'u8');
  fmt(20, [4], 's2');                              // {ilha:4:al|a la}: par de textos, como o {genero} (só es/fr)

  // Códigos com nome próprio. "arg": formato do parâmetro (além dos de FORMATO):
  //   cor, palavra, s2 (2 textos), s3n (byte+3 textos), s3u16 (u16+3 textos), plural (byte+3 textos)
  const NOMEADOS = [
    // ---- sistema
    { g: 0, t: 0, nome: 'furigana', arg: 'hex', desc: 'Leitura em japonês (furigana). Não aparece no texto em inglês.' },
    { g: 0, t: 1, nome: 'fonte', arg: 'u16', desc: 'Troca a fonte.' },
    { g: 0, t: 2, nome: 'tamanho', arg: 'u16', desc: 'Tamanho do texto em %. 100 = normal, 150 = 1,5×, 75 = menor. Volte para {tamanho:100} depois.', ex: '{tamanho:150}UAU!{tamanho:100}' },
    { g: 0, t: 3, nome: 'cor', arg: 'cor', desc: 'Cor do texto até o {/cor}. Cores: ' + CORES.map(c => c.nome).join(', ') + '.', ex: '{cor:importante}1.000 sinos{/cor}' },
    { g: 0, t: 4, nome: 'pagina', arg: 'nada', desc: 'Fecha o balão atual e continua num novo (o jogador aperta A).' },
    // ---- números e datas
    { g: 4, t: 0, nome: 'ano', arg: 'nada', desc: 'Ano atual.' },
    { g: 4, t: 1, nome: 'mes', arg: 'nada', desc: 'Nome do mês atual.' },
    { g: 4, t: 2, nome: 'dia', arg: 'nada', desc: 'Dia do mês atual.' },
    { g: 4, t: 3, nome: 'hora', arg: 'nada', desc: 'Hora atual.' },
    { g: 4, t: 4, nome: 'minuto', arg: 'nada', desc: 'Minuto atual.' },
    { g: 4, t: 13, nome: 'ano', arg: 'u8', desc: 'Ano de uma data guardada (variável N).' },
    { g: 4, t: 14, nome: 'mes', arg: 'u8', desc: 'Mês de uma data guardada (variável N).' },
    { g: 4, t: 15, nome: 'dia', arg: 'u8', desc: 'Dia de uma data guardada (variável N).' },
    { g: 4, t: 16, nome: 'hora', arg: 'u8', desc: 'Hora de um horário guardado (variável N).' },
    // ---- nomes
    { g: 5, t: 0, nome: 'jogador', arg: 'nada', desc: 'Nome do jogador (prefeito).' },
    { g: 5, t: 1, nome: 'falante', arg: 'nada', desc: 'Nome de quem está falando.' },
    { g: 5, t: 5, nome: 'cidade', arg: 'nada', desc: 'Nome da cidade.' },
    { g: 5, t: 7, nome: 'bordao', arg: 'nada', desc: 'Bordão do morador (a palavrinha que ele repete no fim das frases).' },
    { g: 5, t: 8, nome: 'apelido', arg: 'nada', desc: 'Como o morador chama o jogador (nome ou apelido).' },
    { g: 5, t: 9, nome: 'dia-semana', arg: 'nada', desc: 'Dia da semana.' },
    { g: 5, t: 22, nome: 'ampm', arg: 'nada', desc: 'a.m. / p.m. do horário.' },
    { g: 17, t: 0, nome: 'jogador', arg: 'u16', desc: 'Nome de um jogador guardado na variável N (amigo, visitante...).' },
    { g: 17, t: 1, nome: 'morador', arg: 'u16', desc: 'Nome de um morador guardado na variável N.' },
    { g: 17, t: 2, nome: 'cidade', arg: 'u16', desc: 'Nome de uma cidade guardada na variável N.' },
    { g: 17, t: 3, nome: 'item', arg: 'u16', desc: 'Nome de um item guardado na variável N.' },
    // ---- ritmo
    { g: 7, t: 0, nome: 'pausa', arg: 'u32', desc: 'Pausa na escrita, em quadros (60 = 1 segundo).', ex: 'Hmm{pausa:8}.{pausa:8}.{pausa:8}.' },
    { g: 7, t: 1, nome: 'espera', arg: 'nada', desc: 'Espera o jogador apertar A sem trocar de balão (provável).' },
    // ---- gramática
    { g: 14, t: 0, nome: 'palavra', arg: 'palavra', desc: 'Fica no início de nomes de itens: gênero (m/f/n), nº do artigo indefinido e nº do definido na tabela Str\\STR_Article (1 = 1ª linha). Ex.: {palavra:m:1:3}.' },
    { g: 14, t: 1, nome: 'artigo', arg: 'fixo:definido', desc: 'Põe o artigo definido do próximo nome (o/a/os/as), conforme o {palavra} dele.' },
    { g: 14, t: 2, nome: 'artigo', arg: 'fixo:indefinido', desc: 'Põe o artigo indefinido do próximo nome (um/uma...), conforme o {palavra} dele.' },
    { g: 14, t: 3, nome: 'artigo', arg: 'fixo:nenhum', desc: 'Próximo nome sem artigo.' },
    { g: 14, t: 4, nome: 'artigo', arg: 'fixo:maiusculo', desc: 'Próximo nome com a primeira letra maiúscula (provável).' },
    { g: 14, t: 5, nome: 'genero-outro', arg: 's2', desc: 'Masculino|feminino conforme o outro jogador citado na frase (amigo, visitante).', ex: '{jogador:0} é {genero-outro:o|a} melhor amig{genero-outro:o|a}' },
    { g: 14, t: 6, nome: 'genero', arg: 's2', desc: 'Masculino|feminino conforme o jogador.', ex: 'Olá, Prefeit{genero:o|a}!' },
    { g: 14, t: 7, nome: 'genero-morador', arg: 's2', desc: 'Masculino|feminino conforme o morador citado na frase.', ex: 'Traga {genero-morador:ele|ela} aqui.' },
    { g: 14, t: 8, nome: 'genero-de', arg: 's3n', desc: 'Masculino|feminino conforme o nome guardado na variável N.', ex: '{genero-de:0:Ele|Ela} é demais!' },
    { g: 14, t: 9, nome: 'plural', arg: 'plural', desc: 'Singular|plural conforme o número guardado na variável N. Um 3º texto, se houver, é o usado quando o número é zero.', ex: '{numero:7:0} {plural:0:dia|dias}' },
    { g: 14, t: 10, nome: 'elisao', arg: 's2', desc: 'Francês: forma antes de consoante|antes de vogal (de |d\').' },
    { g: 14, t: 18, nome: 'genero-ref', arg: 's3u16', desc: 'Masculino|feminino conforme uma palavra indicada pelo número (usado em espanhol e francês).' },
  ];

  // Índices
  const POR_CODIGO = new Map();            // 'g.t' -> entrada nomeada
  const POR_NOME = new Map();              // nome -> [entradas]
  for (const e of NOMEADOS) {
    POR_CODIGO.set(e.g + '.' + e.t, e);
    if (!POR_NOME.has(e.nome)) POR_NOME.set(e.nome, []);
    POR_NOME.get(e.nome).push(e);
  }
  const FAMILIA_POR_NOME = new Map(Object.entries(FAMILIA).map(([g, n]) => [n, +g]));

  // ---------------------------------------------------------------- bytes
  const hex = (b) => Array.from(b, x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
  function deHex(s) {
    if (!/^(?:[0-9a-fA-F]{2})*$/.test(s)) throw new Error('hexadecimal inválido: ' + s);
    const b = new Uint8Array(s.length / 2);
    for (let i = 0; i < b.length; i++) b[i] = parseInt(s.substr(i * 2, 2), 16);
    return b;
  }
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const de16 = (n) => [n & 255, (n >> 8) & 255];
  const de32 = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  function utf16(b, o, n) { let s = ''; for (let i = 0; i < n; i += 2) s += String.fromCharCode(u16(b, o + i)); return s; }
  function deUtf16(s) { const r = []; for (let i = 0; i < s.length; i++) r.push(...de16(s.charCodeAt(i))); return r; }

  // Lê uma sequência de textos (u16 tamanho em bytes + UTF-16) do início ao fim de b, a partir de o.
  function lerTextos(b, o) {
    const r = [];
    while (o < b.length) {
      if (o + 2 > b.length) return null;
      const n = u16(b, o); o += 2;
      if (n % 2 || o + n > b.length) return null;
      r.push(utf16(b, o, n)); o += n;
    }
    return r;
  }
  const textoSeguro = (s) => !/[{}|\u0000-\u0009\u000B-\u001F]/.test(s);   // pode ir dentro de {…|…}
  const escreverTextos = (lista) => lista.flatMap(s => [...de16(s.length * 2), ...deUtf16(s)]);

  // ---------------------------------------------------------------- bytes -> texto
  // Formata o parâmetro conforme "f". Devolve null se os bytes não seguem o formato.
  function argParaTexto(f, p) {
    switch (f) {
      case 'nada': return p.length ? null : '';
      case 'u8': return p.length === 2 && p[1] === 0xCD ? String(p[0]) : null;
      case 'u16': return p.length === 2 ? String(u16(p, 0)) : null;
      case 'u32': return p.length === 4 ? String(u32(p, 0)) : null;
      case 'u16s': return p.length && p.length % 2 === 0 ? Array.from({ length: p.length / 2 }, (_, i) => u16(p, i * 2)).join(',') : null;
      case 'u32s': return p.length && p.length % 4 === 0 ? Array.from({ length: p.length / 4 }, (_, i) => u32(p, i * 4)).join(',') : null;
      case 'hex': return p.length ? hex(p) : '';
      case 'cor': {
        if (p.length !== 2) return null;
        const n = u16(p, 0);
        return CORES[n] ? CORES[n].nome : (n === 0xFFFF ? null : String(n));
      }
      case 'palavra': {
        if (p.length !== 4 || p[3] !== 0xCD || p[0] > 2) return null;
        return GENERO_PALAVRA[p[0]] + ':' + p[1] + ':' + p[2];
      }
      case 's2': {
        const t = lerTextos(p, 0);
        return t && t.length === 2 && t.every(textoSeguro) ? t.join('|') : null;
      }
      case 's3n': case 'plural': {
        if (p.length < 2 || p[1] !== 0xCD) return null;
        const t = lerTextos(p, 2);
        if (!t || t.length !== 3 || !t.every(textoSeguro)) return null;
        if (f === 's3n') return p[0] + ':' + t[0] + '|' + t[1] + (t[2] ? '|' + t[2] : '');
        // plural: no arquivo a ordem é [zero, um, vários]; aqui fica singular|plural|zero
        return p[0] + ':' + t[1] + '|' + t[2] + (t[0] ? '|' + t[0] : '');
      }
      case 's3u16': {
        if (p.length < 2) return null;
        const t = lerTextos(p, 2);
        if (!t || t.length !== 3 || !t.every(textoSeguro)) return null;
        return u16(p, 0) + ':' + t[0] + '|' + t[1] + (t[2] ? '|' + t[2] : '');
      }
      default:
        if (f && f.startsWith('fixo:')) return p.length ? null : f.slice(5);
        return null;
    }
  }

  // Um código do arquivo -> texto. fecha = código de fechamento (0x0F).
  function paraTexto(g, t, params, fecha) {
    const p = params || new Uint8Array(0);
    const fam = FAMILIA[g] || ('g' + g);
    if (fecha) return `{/${fam}:${t}}`;
    const e = POR_CODIGO.get(g + '.' + t);
    if (e) {
      if (e.arg === 'cor' && p.length === 2 && u16(p, 0) === 0xFFFF) return '{/cor}';
      const a = argParaTexto(e.arg, p);
      if (a != null) return e.arg.startsWith('fixo:') ? `{${e.nome}:${a}}` : (a === '' && e.arg === 'nada' ? `{${e.nome}}` : `{${e.nome}:${a}}`);
    }
    const f = FORMATO[g + '.' + t] || (p.length ? null : 'nada');
    const a = f ? argParaTexto(f, p) : null;
    if (a != null) return a === '' ? `{${fam}:${t}}` : `{${fam}:${t}:${a}}`;
    return `{${fam}:${t}:#${hex(p)}}`;
  }

  // ---------------------------------------------------------------- texto -> bytes
  // Qualquer coisa entre chaves sem chaves dentro. Os textos de gênero/plural podem ter quebra de linha.
  // "{{" é uma chave de verdade no texto (a "}" sozinha também é texto); {U+E008} é um caractere escrito pelo
  // número (os ícones da fonte, área de uso privado, e os caracteres de controle menos a quebra de linha).
  // Mesma escrita do Nimbus (Nuvem Tempesta), para copiar e colar entre os dois.
  const REGEX = /\{\{|\{[^{}]*\}/g;
  const REGEX_UNI = /^\{U\+([0-9A-Fa-f]{4,6})\}$/;
  // caracteres que o texto mostra como {U+XXXX}
  const ESCONDIDO = (cp) => (cp >= 0xE000 && cp <= 0xF8FF) || cp >= 0xF0000 || (cp < 0x20 && cp !== 0x0A) || cp === 0x7F;
  const uni = (cp) => '{U+' + cp.toString(16).toUpperCase().padStart(4, '0') + '}';
  // texto puro do arquivo -> texto do programa ({ -> {{, ícones e controles -> {U+XXXX})
  function escaparTexto(t) {
    let r = '';
    for (const ch of String(t)) {
      const cp = ch.codePointAt(0);
      r += ch === '{' ? '{{' : ESCONDIDO(cp) ? uni(cp) : ch;
    }
    return r;
  }
  const REGEX_ANTIGO = /^\{(\/?)(\d+)\.(\d+)(?::([0-9A-Fa-f]*))?\}$/;

  function argParaBytes(f, s) {
    const num = (x, max) => {
      if (!/^\d+$/.test(x)) throw new Error(`"${x}" não é um número`);
      const n = +x; if (n > max) throw new Error(`${n} passa do máximo (${max})`); return n;
    };
    const lista = (x) => x.split(',').map(v => v.trim());
    const partes = (x, n) => { const i = x.indexOf(':'); if (i < 0) throw new Error('falta o número antes de ":"'); return [x.slice(0, i), x.slice(i + 1)]; };
    const formas = (x, min, max) => {
      const r = x.split('|');
      if (r.length < min || r.length > max) throw new Error(`use ${min === max ? min : min + ' ou ' + max} formas separadas por |`);
      return r;
    };
    switch (f) {
      case 'nada': if (s !== '') throw new Error('este código não tem valor'); return [];
      case 'u8': return [num(s, 255), 0xCD];
      case 'u16': return de16(num(s, 0xFFFF));
      case 'u32': return de32(num(s, 0xFFFFFFFF));
      case 'u16s': return lista(s).flatMap(v => de16(num(v, 0xFFFF)));
      case 'u32s': return lista(s).flatMap(v => de32(num(v, 0xFFFFFFFF)));
      case 'hex': return Array.from(deHex(s.replace(/^#/, '')));
      case 'cor': {
        const i = CORES.findIndex(c => c.nome === s);
        if (i >= 0) return de16(i);
        if (/^\d+$/.test(s)) return de16(num(s, 0xFFFE));
        throw new Error(`cor desconhecida "${s}". Use: ${CORES.map(c => c.nome).join(', ')}`);
      }
      case 'palavra': {
        const r = s.split(':');
        if (r.length !== 3) throw new Error('use {palavra:gênero:indefinido:definido}, ex.: {palavra:m:1:3}');
        const gi = GENERO_PALAVRA.indexOf(r[0]);
        if (gi < 0) throw new Error('gênero deve ser m, f ou n');
        return [gi, num(r[1], 255), num(r[2], 255), 0xCD];
      }
      case 's2': return escreverTextos(formas(s, 2, 2));
      case 's3n': { const [n, x] = partes(s); const r = formas(x, 2, 3); return [num(n, 255), 0xCD, ...escreverTextos([r[0], r[1], r[2] || ''])]; }
      case 'plural': { const [n, x] = partes(s); const r = formas(x, 2, 3); return [num(n, 255), 0xCD, ...escreverTextos([r[2] || '', r[0], r[1]])]; }
      case 's3u16': { const [n, x] = partes(s); const r = formas(x, 2, 3); return [...de16(num(n, 0xFFFF)), ...escreverTextos([r[0], r[1], r[2] || ''])]; }
      default: throw new Error('formato desconhecido');
    }
  }

  // Texto de um código ("{cor:importante}") -> { g, t, params: Uint8Array, fecha }. Lança erro se inválido.
  function interpretar(token) {
    if (token === '{{') return { literal: '{' };
    const u = REGEX_UNI.exec(token);
    if (u) {
      const cp = parseInt(u[1], 16);
      if (cp > 0x10FFFF || (cp >= 0xD800 && cp <= 0xDFFF)) throw new Error('caractere inválido');
      return { literal: String.fromCodePoint(cp) };
    }
    const ant = REGEX_ANTIGO.exec(token);
    if (ant) return { g: +ant[2], t: +ant[3], params: deHex(ant[4] || ''), fecha: !!ant[1] };
    if (!/^\{[^{}]*\}$/.test(token)) throw new Error('código mal formado');
    let corpo = token.slice(1, -1);
    if (corpo === '/cor') return { g: 0, t: 3, params: new Uint8Array([0xFF, 0xFF]), fecha: false };
    let fecha = false;
    if (corpo.startsWith('/')) { fecha = true; corpo = corpo.slice(1); }
    const i = corpo.indexOf(':');
    const nome = (i < 0 ? corpo : corpo.slice(0, i)).trim();
    const resto = i < 0 ? null : corpo.slice(i + 1);
    if (!nome) throw new Error('código sem nome');

    // família + tipo: {som:8:2}, {cena:5}, {ritmo:9:#3C000000}, {g21:3}
    const g = FAMILIA_POR_NOME.has(nome) ? FAMILIA_POR_NOME.get(nome) : (/^g\d+$/.test(nome) ? +nome.slice(1) : null);
    if (g != null && resto != null && /^\d+(?::|$)/.test(resto)) {
      const j = resto.indexOf(':');
      const t = +(j < 0 ? resto : resto.slice(0, j));
      const a = j < 0 ? '' : resto.slice(j + 1);
      if (t > 0xFFFF || g > 0xFFFF) throw new Error('número de código grande demais');
      if (fecha) { if (a) throw new Error('código de fechamento não tem valor'); return { g, t, params: new Uint8Array(0), fecha }; }
      let bytes;
      if (a.startsWith('#')) bytes = argParaBytes('hex', a);
      else {
        const nomeado = POR_CODIGO.get(g + '.' + t);
        const f = FORMATO[g + '.' + t] || (nomeado && !nomeado.arg.startsWith('fixo:') ? nomeado.arg : (a === '' ? 'nada' : null));
        if (!f) throw new Error(`não sei o formato do valor de ${nome}:${t}; use #hex`);
        bytes = argParaBytes(f, a);
      }
      return { g, t, params: new Uint8Array(bytes), fecha };
    }
    if (fecha) throw new Error(`fechamento desconhecido: {/${nome}}`);

    const cands = POR_NOME.get(nome);
    if (!cands) throw new Error(`código desconhecido: ${nome}`);
    // artigo:definido etc. — escolhe pela palavra
    const fixo = cands.find(e => e.arg === 'fixo:' + resto);
    if (fixo) return { g: fixo.g, t: fixo.t, params: new Uint8Array(0), fecha: false };
    const e = cands.find(c => !c.arg.startsWith('fixo:') && ((c.arg === 'nada') === (resto == null)));
    if (!e) {
      if (cands[0].arg.startsWith('fixo:')) throw new Error(`use {${nome}:${cands.map(c => c.arg.slice(5)).join('|')}}`);
      throw new Error(resto == null ? `{${nome}} precisa de um valor` : `{${nome}} não tem valor`);
    }
    const bytes = resto != null && resto.startsWith('#') && e.arg !== 'hex' && !/^s|plural/.test(e.arg) ? argParaBytes('hex', resto) : argParaBytes(e.arg, resto == null ? '' : resto);
    return { g: e.g, t: e.t, params: new Uint8Array(bytes), fecha: false };
  }

  // ---------------------------------------------------------------- utilidades
  // Forma padrão de um código (converte a forma antiga). Se não for código válido, devolve null.
  function normalizarCodigo(token) {
    try { const c = interpretar(token); return c.literal != null ? escaparTexto(c.literal) || token : paraTexto(c.g, c.t, c.params, c.fecha); } catch { return null; }
  }
  // Converte todos os códigos de um texto para a forma padrão; o que não for código fica como está.
  const normalizar = (s) => String(s).replace(REGEX, m => normalizarCodigo(m) || m);

  // Lista os códigos de um texto: [{ texto, inicio, fim, ok, erro?, g?, t?, nome? }]
  function listar(s) {
    const r = []; let m; REGEX.lastIndex = 0;
    while ((m = REGEX.exec(s))) {
      const item = { texto: m[0], inicio: m.index, fim: m.index + m[0].length, ok: true };
      try { const c = interpretar(m[0]); Object.assign(item, c); } catch (e) { item.ok = false; item.erro = e.message; }
      r.push(item);
    }
    return r;
  }

  // Chave usada para comparar original x tradução: códigos de gramática e de formatação (e a troca
  // de balão, que a tradução pode dividir de outro jeito) podem ter textos diferentes ou nem existir.
  const OPCIONAIS = new Set(['0.2', '0.3', '0.4', '7.0', '14.0', '14.1', '14.2', '14.3', '14.4', '14.5', '14.6', '14.7', '14.8', '14.9', '14.10', '14.18', '20.4']);
  function chave(c) {
    if (c.literal != null) return null;
    const k = c.g + '.' + c.t;
    if (OPCIONAIS.has(k)) return null;
    return paraTexto(c.g, c.t, c.params, c.fecha);
  }
  // Variáveis que viram nome na prévia
  const ehNome = (c) => !!c && !c.fecha && [4, 5, 6, 17, 18, 20].includes(c.g);

  // Descrição para o usuário (dica ao passar o mouse)
  function descrever(token) {
    let c; try { c = interpretar(token); } catch (e) { return 'Código inválido: ' + e.message; }
    if (c.literal === '{') return 'Uma chave "{" de verdade, no texto.';
    if (c.literal != null) return `Caractere U+${c.literal.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')} (ícone ou letra especial da fonte do jogo). Só copiar.`;
    const e = POR_CODIGO.get(c.g + '.' + c.t);
    const base = e ? e.desc : (DESC_FAMILIA[c.g] || 'Código de controle do jogo. Só copiar.');
    return `${base}\n(no arquivo: grupo ${c.g}, tipo ${c.t}${c.params.length ? ', ' + hex(c.params) : ''})`;
  }
  const corDe = (token) => { try { const c = interpretar(token); if (c.g === 0 && c.t === 3) { const n = u16(c.params, 0); return CORES[n] ? CORES[n].rgb : null; } } catch {} return null; };

  // Formas de um código de gramática com textos ({genero:o|a} -> ['o','a']); null se não for desse tipo.
  // Ordem: masculino|feminino[|neutro] ou singular|plural[|zero].
  function formas(token) {
    let c; try { c = interpretar(token); } catch { return null; }
    if (c.literal != null || c.fecha) return null;
    const e = POR_CODIGO.get(c.g + '.' + c.t);
    const f = e ? e.arg : FORMATO[c.g + '.' + c.t];            // o 20.4 ({ilha:4:al|a la}) não tem nome próprio
    if (!['s2', 's3n', 'plural', 's3u16'].includes(f)) return null;
    const a = argParaTexto(f, c.params); if (a == null) return null;
    return (f === 's2' ? a : a.slice(a.indexOf(':') + 1)).split('|');
  }
  // Texto que pode aparecer na tela: sem códigos, mas com todas as formas de gênero/plural
  // (para conferir se os caracteres existem na fonte).
  const textoVisivel = (s) => String(s).replace(REGEX, m => { let c = null; try { c = interpretar(m); } catch {} if (c && c.literal != null) return c.literal; const f = formas(m); return f ? f.join('') : (normalizarCodigo(m) ? '' : m); });

  // Confere os códigos da tradução contra o original. Gramática e formatação (gênero, plural, artigo,
  // cor, tamanho, pausa) podem mudar livremente; os demais precisam continuar lá.
  function conferir(en, tr) {
    const chaves = (s) => listar(s).filter(c => c.ok && c.literal == null).map(c => chave(c)).filter(Boolean);
    const cont = (l) => l.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());
    const ca = cont(chaves(en)), cb = cont(chaves(tr));
    return {
      falta: [...ca].filter(([k, n]) => (cb.get(k) || 0) < n).map(([k]) => k),
      sobra: [...cb].filter(([k, n]) => (ca.get(k) || 0) < n).map(([k]) => k),
      invalidos: listar(tr).filter(c => !c.ok),
    };
  }

  // Guia para a interface
  const EXEMPLO_FORMA = { 'genero-morador': '{genero-morador:ele|ela}', elisao: "{elisao:de |d'}", 'genero-ref': '{genero-ref:16:o|a}' };
  const GUIA = NOMEADOS.filter(e => !['furigana', 'fonte'].includes(e.nome)).map(e => ({
    forma: EXEMPLO_FORMA[e.nome] || (e.arg === 'nada' ? `{${e.nome}}` : e.arg.startsWith('fixo:') ? `{${e.nome}:${e.arg.slice(5)}}` :
      e.arg === 'cor' ? '{cor:importante}' : e.arg === 's2' ? `{${e.nome}:o|a}` :
      e.arg === 's3n' ? `{${e.nome}:0:o|a}` : e.arg === 'plural' ? `{${e.nome}:0:dia|dias}` :
      e.arg === 'palavra' ? '{palavra:m:1:3}' : e.arg === 'u32' ? `{${e.nome}:10}` : e.arg === 'u16' && e.nome === 'tamanho' ? '{tamanho:150}' : `{${e.nome}:0}`),
    codigo: e.g + '.' + e.t, desc: e.desc, ex: e.ex || '',
  })).concat([{ forma: '{/cor}', codigo: '0.3', desc: 'Volta à cor normal.', ex: '' }])
    .concat(Object.entries(DESC_FAMILIA).map(([g, d]) => ({ forma: `{${FAMILIA[g]}:…}`, codigo: g + '.x', desc: d, ex: '' })));

  return { CORES, FAMILIA, NOMEADOS, GUIA, REGEX, escaparTexto, chavesSoltas: true, paraTexto, interpretar, normalizar, normalizarCodigo, listar, chave, descrever, corDe, ehNome, formas, textoVisivel, conferir, hex, deHex };
});
