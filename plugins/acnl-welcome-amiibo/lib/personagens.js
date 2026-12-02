// Quem fala em cada arquivo de conversa (romfs\Script\Talk).
//
// Moradores: o prefixo do arquivo é a personalidade (nomes internos em japonês):
//   AN aneki   (irmã / "uchi")     BO bonyari (preguiçoso)
//   FU futsuu  (normal)            HA hakihaki (atlético)
//   GE genki   (animada)           KO kowai   (rabugento)
//   OT otona   (esnobe)            ZK kiza    (convencido)
// Personagens especiais: NPC_<nome interno> e <código>_Autocamp (visitantes do acampamento).
// Os nomes foram conferidos pelo conteúdo dos textos; os marcados com "?" são prováveis.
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
    Pumpking: 'Jack', Pyontarou: 'Zipper', KameyamaA: 'Tortimer', KameyamaB: 'Tortimer', Kotobuki: 'Tortimer',
    Tourguide: 'Tortimer', Reset: 'Mr. Resetti', Racket: 'Don Resetti', Station: 'Porter', Dream: 'Luna',
    Mysterycat: 'Blanca', Gardening: 'Leif', Furniture: 'Cyrus', Recycle: 'Reese', Catherine: 'Harriet',
    Grace: 'Gracie', Hakkemie: 'Katrina', Haniwa: 'Lloid', Honma: 'Lottie', Maiko: 'Katie', Kicks: 'Kicks',
    Berlina: 'Pavé', Palloncino: 'Phineas', PoliceA: 'Copper', PoliceB: 'Booker', Uomasa: 'Chip',
    UomasaA: 'Chip', UomasaB: 'Chip', Rakosuke: 'Pascal', Yutarou: 'Wisp', Exhibition: 'Digby',
    Takumi: 'Harvey?', Kate: 'Labelle?', Howto_2: 'Pete', Prologue_1: 'Rover', Prologue: 'Isabelle', Snowman: 'Família Boneco de Neve',
  };
  // Café: NPC_Cafe_<quem> e NPC_CafeOrder_<quem> (clientes do café do Brewster)
  // Visitantes do acampamento: <código>_Autocamp_X
  const ACAMPAMENTO = {
    ALP: 'Cyrus', ALW: 'Reese', BEV: 'Chip', BOA: 'Joan', CHM: 'Nat', CML: 'Saharah', END: 'K.K. Slider',
    GST: 'Wisp', HGH: 'Mabel?', KPP: "Kapp'n", LRM: 'Tommy', LRN: 'Timmy', MKA: 'Porter', MOO: 'Mr. Resetti',
    OTG: 'Lottie', OWL: 'Blathers', OWS: 'Celeste', PCK: 'Pavé', PKN: 'Jack', PLA: 'Booker', PLC: 'Copper',
    PYN: 'Zipper', RCI: 'Tom Nook', SEG: 'Gulliver', SEO: 'Pascal', SKK: 'Kicks', SNT: 'Jingle',
    SZA: 'Isabelle', SZO: 'Digby', TUK: 'Franklin', WRL: 'Wendell', XCT: 'Rover',
  };

  const nomeArq = (rel) => String(rel).split('/').pop().replace(/\.u?msbt$/i, '');

  // Categoria do arquivo: código da personalidade, 'especial', 'sistema' ou 'outro'.
  // Devolve { cat, falante, com? }  (com = personalidade da outra parte numa conversa a três)
  function de(rel) {
    const n = nomeArq(rel), p = n.split('_');
    if (!/(^|\/)Talk\//i.test(rel)) {
      // fora de Talk (interface, mural...): só a personalidade, se o nome indicar
      const k = p.find(x => PERSONALIDADES[x]);
      return k ? { cat: k, falante: null } : { cat: 'outro', falante: null };
    }
    if (PERSONALIDADES[p[0]]) {
      const pe = PERSONALIDADES[p[0]];
      const m = /_3P_([A-Za-z]{2})\b/.exec(n);
      const com = m && PERSONALIDADES[m[1].toUpperCase()] ? m[1].toUpperCase() : null;
      return { cat: p[0], falante: (pe.sexo === 'f' ? 'Moradora ' : 'Morador ') + pe.nome, com };
    }
    if (/_Autocamp/.test(n)) {
      const nome = ACAMPAMENTO[p[0]];
      return { cat: 'especial', falante: nome || null };
    }
    if (p[0] === 'NPC') {
      if (p[1] === 'Cafe' || p[1] === 'CafeOrder') {
        const quem = p[2];
        return { cat: 'especial', falante: NPC[quem] || ({ Exhibition: 'Digby', Secretary: 'Isabelle', Reset: 'Mr. Resetti' })[quem] || null };
      }
      if (p[1] === 'Obj' || p[1] === 'Coppa') return { cat: 'sistema', falante: null };
      const dois = p[1] + '_' + p[2], tres = p[1] + '_' + p[2] + '_' + p[3];
      const nome = NPC[tres] || NPC[dois] || NPC[p[1]] || NPC[p[1].replace(/\d+$/, '')] || null;
      return { cat: 'especial', falante: nome };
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

  return { PERSONALIDADES, ORDEM, NPC, ACAMPAMENTO, CATEGORIAS, de };
});
