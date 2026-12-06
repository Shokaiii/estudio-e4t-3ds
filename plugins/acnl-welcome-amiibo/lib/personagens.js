// Quem fala em cada arquivo de conversa (romfs\Script\Talk).
//
// Moradores: o prefixo do arquivo é a personalidade (nomes internos em japonês):
//   AN aneki   (irmã / "uchi")     BO bonyari (preguiçoso)
//   FU futsuu  (normal)            HA hakihaki (atlético)
//   GE genki   (animada)           KO kowai   (rabugento)
//   OT otona   (esnobe)            ZK kiza    (convencido)
// Personagens especiais: NPC_<nome interno> e <código>_Autocamp (visitantes do acampamento).
// Minijogo de blocos (Welcome amiibo): PANE_<B|G><n>_<personalidade>_Story_* e PANE_SP_Story_*.
// Os nomes foram conferidos pelo conteúdo dos textos (falas, cartas, a ficha dos visitantes e a lista de nomes);
// a revisão de 2026-12 veio da pesquisa do Nimbus (Nuvem Tempesta) e foi conferida na ROM.
// Arquivos em que falam dois personagens: a marca de cena antes do primeiro texto diz quem fala (falanteDaMensagem).
// Este arquivo roda no Node e na interface.
(function (raiz, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m; else raiz.Personagens = m;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PERSONALIDADES = {
    AN: { nome: 'Irmã', sexo: 'f', desc: 'moradoras irmã (uchi)' },
    FU: { nome: 'Normal', sexo: 'f', desc: 'moradoras normais' },
    GE: { nome: 'Animada', sexo: 'f', desc: 'moradoras animadas (peppy)' },
    OT: { nome: 'Esnobe', sexo: 'f', desc: 'moradoras esnobes (snooty)' },
    BO: { nome: 'Preguiçoso', sexo: 'm', desc: 'moradores preguiçosos (lazy)' },
    HA: { nome: 'Atlético', sexo: 'm', desc: 'moradores atléticos (jock)' },
    KO: { nome: 'Rabugento', sexo: 'm', desc: 'moradores rabugentos (cranky)' },
    ZK: { nome: 'Convencido', sexo: 'm', desc: 'moradores convencidos (smug)' },
  };
  const ORDEM = ['AN', 'FU', 'GE', 'OT', 'BO', 'HA', 'KO', 'ZK'];

  // NPC_<nome interno> -> nome no jogo (inglês). A chave é o 1º pedaço depois de "NPC_"
  // (e, se existir, o 2º: "Cafe_Tanukichi", "Secretary_Advice"...).
  const NPC = {
    Tanukichi: 'Tom Nook', Kodanuki: 'Timmy & Tommy', Secretary: 'Isabelle', Countdown: 'Isabelle',
    Fireworks: 'Isabelle', Rover: 'Rover', Totakeke: 'K.K. Slider', DjKeKe: 'DJ KK', Tunekichi: 'Redd',
    Stand: 'Redd', Kappei: "Kapp'n", KappeiM: "Kapp'n", KappeiF: "Kapp'n", Kappei_Mom: 'Grams',
    Kappei_Wife: 'Leilani', Kappei_Kid1: 'Leila?', Kappei_Song: "Kapp'n", 'Hu-ko': 'Celeste', 'Hu-ta': 'Blathers',
    Periko: 'Pelly', Perimi: 'Phyllis', Perio: 'Pete', Kinuyo: 'Mabel', Asami: 'Sable', Shisho: 'Dr. Shrunk',
    Master: 'Brewster', Jonny: 'Gulliver', Kaburiba: 'Joan', Frankrin: 'Franklin', Jingle: 'Jingle',
    Pumpking: 'Jack', Pyontarou: 'Zipper', KameyamaA: 'Nat', KameyamaB: 'Nat', Kotobuki: 'Tortimer',
    Tourguide: 'Tortimer', Reset: 'Mr. Resetti', Racket: 'Don Resetti', Station: 'Porter', Dream: 'Luna',
    Mysterycat: 'Blanca', Gardening: 'Leif', Furniture: 'Cyrus e Reese', Recycle: 'Reese', Catherine: 'Harriet',
    Grace: 'Gracie', Hakkemie: 'Katrina', Haniwa: 'Lloid', Honma: 'Lyle', Maiko: 'Katie', Kicks: 'Kicks',
    Berlina: 'Pavé', Palloncino: 'Phineas', PoliceA: 'Copper', PoliceB: 'Booker', Uomasa: 'Chip',
    UomasaA: 'Chip', UomasaB: 'Chip', Rakosuke: 'Pascal', Yutarou: 'Wisp', Yutarou_Speech: 'vários', Exhibition: 'Digby',
    Takumi: 'Lottie', Kate: 'Labelle', Kappei_Kid1: 'Leila', Autocamper: 'Harvey', Cleaning: 'Leif', Event: 'Isabelle',
    Rollan: 'Saharah', Seiichi: 'Wendell', Evaluation: 'vários',
    Howto_1: 'Isabelle', Howto_2: 'Pete', Howto_4: 'Isabelle',
    Prologue_1: 'vários', Prologue_3_4: 'Tom Nook', Prologue: 'Isabelle',
    Snowman_A: 'Snowtyke', Snowman_B: 'Snowmam', Snowman_C: 'Snowboy', Snowman_D: 'Snowman',
  };
  // Arquivos com dois personagens (o nome inteiro do arquivo): [o primeiro, o segundo], pela marca de cena de
  // cada mensagem. No NPC_Tanukichi, a Lottie fala a mensagem 119.
  const DOIS = {
    NPC_Asami: ['Sable', 'Mabel'], NPC_Reset_Center: ['Mr. Resetti', 'Don Resetti'], NPC_Howto_3: ['Timmy', 'Reese'],
    NPC_Honma_3P: ['Lyle', 'Tom Nook'], NPC_Tanukichi: ['Tom Nook', 'Lyle'],
  };
  const FIXAS = { NPC_Tanukichi: { 119: 'Lottie' } };
  // Café do Brewster: nestes clientes, o Brewster também fala no mesmo arquivo (sem marca que diga quem)
  const CAFE_COM_BREWSTER = new Set(['DjKeKe', 'Grace', 'KappeiF', 'KappeiM', 'Kicks', 'Kotobuki', 'Periko', 'Perimi', 'Perio', 'Tanukichi']);
  // Minijogo de blocos, modo história dos personagens especiais (PANE_SP_Story_<fase>)
  const BLOCOS = { Init: 'Tortimer', R1: 'Tortimer', RF: 'Cornimer', R4_Berlina: 'Pavé', R4_Kaizo: 'Cyrus',
    R4_Pump: 'Jack', R4_Reiji: 'Leif', R4_Reset: 'Mr. Resetti', R4_Shisho: 'Dr. Shrunk', R4_Tunekichi: 'Redd', R6: 'Isabelle' };
  // Café: NPC_Cafe_<quem> e NPC_CafeOrder_<quem> (clientes do café do Brewster)
  // Visitantes do acampamento: <código>_Autocamp_X
  const ACAMPAMENTO = {
    ALP: 'Cyrus', ALW: 'Reese', BEV: 'Chip', BOA: 'Joan', CHM: 'Nat', CML: 'Saharah', END: 'K.K. Slider',
    GST: 'Wisp', HGH: 'Mabel', KPP: "Kapp'n", LRM: 'Tommy', LRN: 'Timmy', MKA: 'Blanca', MOO: 'Mr. Resetti',
    OTG: 'Lottie', OWL: 'Blathers', OWS: 'Celeste', PCK: 'Pavé', PKN: 'Jack', PLA: 'Booker', PLC: 'Copper',
    PYN: 'Zipper', RCI: 'Tom Nook', SEG: 'Gulliver', SEO: 'Pascal', SKK: 'Kicks', SNT: 'Jingle',
    SZA: 'Isabelle', SZO: 'Digby', TUK: 'Franklin', WRL: 'Wendell', XCT: 'Rover',
  };

  const nomeArq = (rel) => String(rel).split('/').pop().replace(/\.u?msbt$/i, '');

  // Categoria do arquivo: código da personalidade, 'especial', 'sistema' ou 'outro'.
  // Devolve { cat, falante, com? }  (com = personalidade da outra parte numa conversa a três)
  const morador = (k) => (PERSONALIDADES[k].sexo === 'f' ? 'Moradora ' : 'Morador ') + PERSONALIDADES[k].nome;
  function de(rel) {
    const n = nomeArq(rel), p = n.split('_');
    // menus do minijogo de blocos (Str\PANE_UI_*)
    if (p[0] === 'PANE' && !/(^|\/)Talk\//i.test(rel)) return { cat: 'sistema', falante: null };
    if (!/(^|\/)Talk\//i.test(rel)) {
      // fora de Talk (interface, mural...): só a personalidade, se o nome indicar
      const k = p.find(x => PERSONALIDADES[x]);
      return k ? { cat: k, falante: null } : { cat: 'outro', falante: null };
    }
    if (PERSONALIDADES[p[0]]) {
      const m = /_3P_([A-Za-z]{2})(?:_|$)/.exec(n);
      const com = m && PERSONALIDADES[m[1].toUpperCase()] ? m[1].toUpperCase() : null;
      return { cat: p[0], falante: morador(p[0]), com };
    }
    // minijogo de blocos: modo história de cada personalidade e dos personagens especiais
    if (p[0] === 'PANE') {
      if (/^[BG]\d$/.test(p[1]) && PERSONALIDADES[p[2]]) return { cat: p[2], falante: morador(p[2]) };
      if (p[1] === 'SP') return { cat: 'especial', falante: BLOCOS[p.slice(3).join('_')] || null };
      return { cat: 'sistema', falante: null };
    }
    // visitantes do acampamento: <código>_Autocamp (e <código>_F/M_Autocamp); o NPC_Autocamper é o Harvey
    if (/^[A-Z]{3}(_[FM])?_Autocamp(_|$)/.test(n)) {
      const nome = ACAMPAMENTO[p[0]];
      return { cat: 'especial', falante: nome || null };
    }
    if (p[0] === 'NPC') {
      if (p[1] === 'Cafe' || p[1] === 'CafeOrder') {
        const quem = p[2];
        const nome = ({ Tanukichi: 'Tom Nook' })[quem] || NPC[quem] || ({ Exhibition: 'Digby', Secretary: 'Isabelle', Reset: 'Mr. Resetti' })[quem] || null;
        return { cat: 'especial', falante: nome && p[1] === 'Cafe' && CAFE_COM_BREWSTER.has(quem) ? nome + ' e Brewster' : nome };
      }
      if (p[1] === 'Obj' || p[1] === 'Coppa') return { cat: 'sistema', falante: null };
      const dois = p[1] + '_' + p[2], tres = p[1] + '_' + p[2] + '_' + p[3];
      const nome = NPC[tres] || NPC[dois] || NPC[p[1]] || NPC[p[1].replace(/\d+$/, '')] || null;
      const par = DOIS[n] || null;
      return par ? { cat: 'especial', falante: par.join(' e '), dois: par, fixas: FIXAS[n] || null } : { cat: 'especial', falante: nome };
    }
    if (/^(SYS|GAME|ISLAND)$/.test(p[0])) return { cat: 'sistema', falante: null };
    return { cat: 'outro', falante: null };
  }

  const CATEGORIAS = [
    ...ORDEM.map(k => ({ id: k, nome: PERSONALIDADES[k].nome, desc: PERSONALIDADES[k].desc, grupo: PERSONALIDADES[k].sexo === 'f' ? 'Moradoras' : 'Moradores' })),
    { id: 'especial', nome: 'Personagens especiais', desc: 'Isabelle, Tom Nook, Rover, visitantes do acampamento...', grupo: 'Outros' },
    { id: 'sistema', nome: 'Sistema e minijogos', desc: 'mensagens do sistema, objetos, ilha', grupo: 'Outros' },
    { id: 'outro', nome: 'Outros', desc: '', grupo: 'Outros' },
  ];

  // Quem fala numa mensagem dos arquivos de dois personagens e das conversas a três. Olha os códigos antes do
  // primeiro texto; a ÚLTIMA marca manda: {cena:1} ou o par {cena:0}{cena:5} = o primeiro; {cena:2} ou o par
  // {cena:0}{cena:7} = o segundo. Nas conversas a três (<A>_3P_<B>): o último par {cena:0}{cena:5} é o A e
  // {cena:0}{cena:7}, o B; sem par, a primeira {cena:5} ou {cena:7}; sem elas, a primeira {cena:1} (A) ou {cena:2} (B).
  // q = de(rel) · id = ID da mensagem · texto = o original (com os códigos legíveis). -> nome | null (= o do arquivo)
  function falanteDaMensagem(q, id, texto) {
    if (!q || (!q.dois && !q.com)) return null;
    if (q.fixas && q.fixas[id]) return q.fixas[id];
    // as marcas de cena antes do primeiro texto
    const marcas = []; let resto = String(texto || '');
    for (;;) {
      const m = /^\s*(\{[^{}]*\})/.exec(resto);
      if (!m) break;
      const c = /^\{cena:(\d+)\}$/.exec(m[1]);
      if (c) marcas.push(+c[1]);
      resto = resto.slice(m[0].length);
    }
    let lado = null;
    if (q.dois) {
      for (let i = 0; i < marcas.length; i++) {
        if (marcas[i] === 1) lado = 0; else if (marcas[i] === 2) lado = 1;
        else if (marcas[i] === 0 && marcas[i + 1] === 5) { lado = 0; i++; } else if (marcas[i] === 0 && marcas[i + 1] === 7) { lado = 1; i++; }
      }
      return q.dois[lado == null ? 0 : lado];
    }
    // conversa a três
    for (let i = 0; i + 1 < marcas.length; i++) if (marcas[i] === 0 && (marcas[i + 1] === 5 || marcas[i + 1] === 7)) lado = marcas[i + 1] === 5 ? 0 : 1;
    if (lado == null) { const k = marcas.find(x => x === 5 || x === 7); if (k != null) lado = k === 5 ? 0 : 1; }
    if (lado == null) { const k = marcas.find(x => x === 1 || x === 2); if (k != null) lado = k === 1 ? 0 : 1; }
    if (lado == null) return null;
    return lado === 0 ? q.falante : morador(q.com);
  }

  return { PERSONALIDADES, ORDEM, NPC, ACAMPAMENTO, BLOCOS, CATEGORIAS, de, falanteDaMensagem };
});
