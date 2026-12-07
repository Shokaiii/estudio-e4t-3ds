# Plugins

Cada plugin ensina ao Estúdio E4T 3DS as particularidades de um jogo: onde ficam os textos, as imagens
e os áudios, quais módulos leem cada arquivo, códigos de controle, prévia do balão, idiomas etc.

- **Plugin de um arquivo só:** `plugins\<nome>.js`
- **Plugin com mais arquivos** (módulos próprios, prévia, códigos...): `plugins\<nome>\plugin.js`

O programa escolhe o plugin pelo **Title ID** do jogo. Sem plugin, o projeto abre no modo genérico
(só a aba Arquivos).

## O que um plugin pode declarar

```js
module.exports = {
  // obrigatórios
  id: 'code-of-princess',                 // identificador único
  nome: 'Code of Princess',               // nome mostrado no programa
  titleIds: ['00040000000A2C00'],         // jogos atendidos (16 dígitos hexadecimais)

  // informativos (Tela Inicial)
  versao: '1.0.0',
  recursos: ['Textos', 'Áudios', 'Imagens'],
  descricao: 'EUA',

  // abas que o jogo usa (a aba Arquivos sempre existe)
  textos: {
    fontes: ['exefs/code.bin'],                     // ou (arquivosDoJogo) => [caminhos virtuais]
    grupos: [{ id: 'falas', nome: 'Falas' }, { id: 'interface', nome: 'Interface' }],    // 1º menu
    grupoDe(e) { return 'falas'; },                 // e = { vpath, id, rotulo, original, info }; null = escondida
    filtro: { nome: 'Personagem', todos: 'Todos', grupos: ['falas'], valorDe: (e) => e.info.personagem },  // 2º menu
    ordem(a, b) { return 0; },
    codigos: [{ codigo: '{opcao}', nome: 'Opção de escolha', descricao: '...' }],   // botões de inserir
    infoDe(e) { return { personagem: 'Isabelle' }; },       // opcional: mais informações em e.info (lista, prévia);
                                                            // info.nota aparece como aviso no editor da mensagem
    referencias(e, ctx) { return [{ nome: 'Espanhol', texto: '...' }]; },   // opcional: outros idiomas (ctx.bytes())
    // opcional: a mesma mensagem repetida em vários arquivos (ex.: falas dos mapas do AotFM) tem a mesma chave;
    // só a primeira aparece (e.repeticoes = quantas cópias) e a tradução salva em qualquer uma vale para todas
    chaveDe(e) { return e.id; },
    // opcional: código no começo do texto que vira uma escolha no editor (ex.: artigo dos itens do ACNL);
    // vale para as mensagens cujo ORIGINAL casa com "regex"; o texto guardado = valor escolhido + o texto
    prefixos: [{ id: 'artigo', nome: 'Artigo', regex: '^\\{palavra:[nmf]:\\d+:\\d+\\}', padrao: '{palavra:m:1:3}',
      opcoes: [{ valor: '{palavra:m:1:3}', nome: 'Masculino (um / o)' }] }],
    previa: { script: 'previa.js', recurso(nome, args, ctx) { /* fonte, imagens... */ } },
    // opcional: Ferramentas › Importar arquivos do jogo traduzidos — arquivos que ficam de fora (devolve o motivo)
    // e uma nota mostrada na janela (texto ou ({ projeto }) => texto)
    ignorarNaImportacao(vpath) { return null; },
    notaArquivos: 'Os textos são lidos da parte em inglês.',
    // menu Ferramentas › Extrair/Importar todos os textos: troca a forma de um formato ('txt', 'json',
    // 'planilha') ou desliga com false. Sem isso valem os formatos padrão (nucleo\ferramentas.js).
    // entradas = as da aba Textos (k, vpath, id, grupo, filtro, original, traducao, status, info), na ordem
    // do plugin e só do escopo escolhido; importar devolve [{ k, texto, status? }] e o programa aplica as
    // regras (vazio ou igual ao original não mexe; mostra o resumo antes de gravar).
    exportacao: {
      txt: { nome: 'TXT', extensao: 'txt', exportar(entradas, ctx) { return '...'; }, importar(conteudo, entradas, ctx) { return []; } },
      json: false,
    },
  },
  audios: {
    grupos: [{ id: 'cena', nome: 'Cenas', descricao: '...' }, { id: 'musica', nome: 'Músicas' }],   // 1º menu
    filtro: { nome: 'Personagem', todos: 'Todos os personagens', grupos: ['cena'] },                 // 2º menu
    // lista dos áudios (ctx: listar(dir), lerOriginal(rel), existeOriginal(rel), arquivos())
    catalogo(ctx) {
      return [{ id: 'voz:HIME_01', nome: 'HIME_01', grupo: 'cena', filtro: 'Solange', ordem: 12,
        vpaths: ['romfs/voice/HIME_01.hcamx'],             // o mesmo som em vários lugares: a dublagem vale para todos
        falas: [{ vpath: 'exefs/code.bin', id: '3ECA98' }], // mensagens da aba Textos ligadas a este áudio
        texto: null, nota: 'observação mostrada na aba',
        info: null /* opcional: { codec, taxa, canais, duracao } já conhecidos, para não ler cada áudio */ }];
    },
    vozesDoTexto(e) { return ['romfs/voice/HIME_01.hcamx']; },   // botões Original / Dublada / Juntas na aba Textos
  },
  imagens: {
    grupos: [{ id: 'interface', nome: 'Interface', descricao: '...' }],      // 1º menu
    filtro: { nome: 'Pasta', todos: 'Todas as pastas' },                    // 2º menu (valor vem de cada arquivo)
    // opcional: sem ele, entram todos os arquivos que algum módulo de imagem reconhece pela extensão
    arquivos(ctx) { return ctx.arquivos().filter(r => r.endsWith('.rtx')).map(r => ({ vpath: r, grupo: 'interface', filtro: 'rtex/ui' })); },
    // ctx também tem lerTrecho(rel, posição, tamanho): um pedaço de um arquivo grande (ex.: o img.bin do NLP+)
    // opcional: o mesmo arquivo em outro idioma; aparece como botão ao lado da original (ex.: "Inglês")
    referencias(vpath, bytesOriginais) { return [/* { nome: 'Inglês', bytes } */]; },
  },

  // menu Ferramentas: planilha .xlsx própria do jogo (só exporta). gerar recebe { textos, audios }
  // (a lista da aba Textos e o catálogo de áudios) e devolve as abas: [{ nome, colunas: [{ titulo, largura }], linhas }]
  ferramentas: { planilhaXlsx: { nome: 'Planilha da dublagem', gerar(ctx) { return []; },
    // opcional: ler a planilha de volta -> [{ k, texto[, status] }] (aparece "Importar ..." no menu Ferramentas)
    importar(buffer, entradas, ctx) { return []; } } },

  // Configurações do Plugin (valem por projeto). tipos: 'opcoes', 'booleano', 'texto', 'numero'
  configuracoes: [
    { id: 'idioma', nome: 'Idioma substituído pela tradução', tipo: 'opcoes',
      opcoes: [{ valor: 'en', nome: 'Inglês' }, { valor: 'es', nome: 'Espanhol' }], padrao: 'en',
      descricao: 'O texto deste idioma é trocado pela tradução.' },
  ],
  aoMudarConfiguracao(id, valor, { projeto }) {},     // opcional
  avisosDoPatch({ projeto, gravados }) { return []; },  // opcional: avisos mostrados depois do SALVAR
  // opcional: chamado sempre que o projeto abre (com as pastas no lugar). api = { projeto, existeOriginal(rel),
  // textos: { salvar(vpath, alteracoes), edicoes(vpath) }, imagens: { importar(vpath, i, png), editada(vpath, i) },
  // ler(vpath) (bytes de um arquivo do jogo, também de dentro de pacotes), marca(chave[, valor]) } — "marca"
  // guarda no projeto que algo já foi feito (ex.: o ACNL preenche a tabela de artigos em português só na
  // primeira vez; o AotFM deixa as folhas da fonte com as letras do português como imagens editadas)
  aoAbrir(api) {},
  // opcional: onde fica a fonte de um layout BCLYT quando ela não está no mesmo pacote (aba Arquivos, largura do
  // texto nos painéis). nome = o nome guardado no layout (ex.: 'kk_KN_Font.bcfnt') -> vpath da fonte ou null
  fonteLayout(vpath, nome) { return null; },

  // parte da Ajuda (F1) específica do jogo — texto simples, "\n" quebra a linha; tabela opcional
  ajuda: [{ titulo: 'Códigos de controle', texto: '...' },
          { titulo: 'Grupos', tabela: { colunas: ['Grupo', 'Quantos'], linhas: [['Falas', '1.356']] } }],

  // módulos de formatos exclusivos deste jogo (têm prioridade sobre os de modulos\)
  modulos: [require('./modulos/rtx')],
};
```

## Prévia

`previa.script` é um arquivo do plugin que roda na interface e registra
`window.E4TPrevias['<id do plugin>'] = { iniciar(elemento, api), mostrar(entrada, textoAtual) }`.
`api.recurso(nome, ...args)` chama `previa.recurso(nome, args, ctx)` no plugin, que lê os arquivos do jogo
(`ctx.lerOriginal`, `ctx.existeOriginal`, `ctx.listar`, `ctx.ler(vpath)` — também de dentro de pacotes — e
`ctx.texturaEditada(vpath, i)` — a textura editada na aba Imagens, ou null — e `ctx.paineisEditados(vpath)` — as
medidas de painéis de layout mudadas na aba Arquivos, `{ <id>: { largura?, altura?, x?, y?, fonteX?, fonteY?, espacoLetras?, espacoLinhas?, posicao?, alinhamento? } }`; imagens e outros painéis sem texto têm id `@nome`, só com largura, altura, x e y) e devolve o que a prévia precisa
(fonte, imagens...). Veja `code-of-princess\previa.js`, `acnl-welcome-amiibo\previa.js` e
`attack-of-the-friday-monsters\previa.js`.

## Letras novas numa fonte BCFNT

O módulo geral `modulos\bcfnt.js` tem `comporAcentos(fonte, folhas, letras, doadores)` (desenha letras
acentuadas com o acento da própria fonte sobre a letra base, nas células de caracteres que o jogo não usa) e
`remapear(fonte, itens)` (aponta os códigos novos para essas células, com a largura da letra base; a fonte só
ganha um bloco CMAP). Veja `attack-of-the-friday-monsters\lib\fonte.js`.

## Módulos

Há dois tipos de módulo (detalhes em `nucleo\modulos.js`):

**Formatos** — sabem ler e recriar um tipo de arquivo. A aba Arquivos e o SALVAR usam todos eles
juntos: pacotes dentro de pacotes, compressão, textos, imagens e áudios.

```js
module.exports = {
  id: 'msbt', nome: 'Textos MSBT', tipo: 'texto', extensoes: ['.msbt'],
  detectar(nome, bytes) { return bytes.toString('latin1', 0, 8) === 'MsgStdBn'; },
  // tipo 'texto'
  ler(bytes) { return { entradas: [{ id, rotulo, texto }] }; },
  montar(bytes, traducoes /* Map(id -> texto) */) { return { buf, erros: [{ id, erro }] }; },
  validar(texto, { id, vpath }) { return null; /* ou o problema; id e vpath dizem qual mensagem é */ },
};
// tipo 'imagem':    abrir(bytes, nomeDoArquivo) -> { texturas: [{ i, nome, W, H, formato, problema?, detalhe?, igualA?, iguais? }] }
//                  ler(ctx, t) -> { W, H, rgba } · montar(ctx, Map(i -> img)) -> Buffer
//                  opcionais: simular(ctx, t, img) -> img ("No jogo") · avisos(ctx, t, img) -> [texto]
//                  igualA: quadro repetido (usa os dados da textura igualA; a edição vai para ela)
// tipo 'audio':     info(bytes) -> { codec, taxa, canais, amostras, duracao, laco, problema? } · decodificar(bytes) -> { canais: [Float32Array], taxa }
//                  codificar(original, canais) -> Buffer   (a interface já entrega a dublagem na taxa e nos canais do original)
// tipo 'conteiner': listar(bytes) -> [{ nome, tamanho }] · extrair(bytes, nome) · substituir(bytes, Map(nome -> Buffer))
//                  opcional parcial: { detectar(nome), listar(io), extrair(io, nome) } — pacote grande, solto na pasta do
//                  jogo, lido aos pedaços (io = { rel, tamanho, ler(pos, n), lerOriginal(rel) }). Ex.: as vozes do NLP+.
// tipo 'envelope':  abrir(bytes) -> Buffer · fechar(Buffer) -> Buffer      (compressão: não vira pasta na árvore)
```

Regra de ouro: remontar sem alterações tem que devolver exatamente os mesmos bytes (a verificação ao abrir
confere isso nos arquivos editados).

**Manipuladores** — cuidam de um arquivo do jogo inteiro no SALVAR, para casos que os formatos não
cobrem (ex.: textos dentro do `code.bin`). O manipulador geral `arvore` (em `nucleo\arvore.js`) já
atende todos os arquivos que algum formato entende.

```js
module.exports = {
  id: 'codebin-cop', nome: 'Textos do code.bin',
  detectar(rel, original) { return rel === 'exefs/code.bin'; },
  importarDoPatch({ rel, original, patch, projeto }) { return false; },   // incorporar um patch antigo
  gerar({ rel, original, projeto }) { return null; /* Buffer ou null = sem alterações */ },
  verificar({ rel, original }) { return null; },
  // opcionais: rels: ['exefs/exheader.bin'] — cuida sempre destes arquivos no SALVAR (mesmo sem edição);
  //            prioridade: true — passa na frente da árvore para eles (ex.: o code.bin do NLP+, que junta os
  //            textos e uma correção na rotina de quebra de linha)
};
```

Quando um módulo muda algo que muda o arquivo gerado, ele registra o arquivo em `projeto.dados.arquivos`
e chama `projeto.marcarPendente()` (a bolinha fica vermelha até o próximo SALVAR).

Um plugin ou módulo nunca grava em disco: ele devolve dados e quem grava é o programa, pela regra das pastas.
