# Estúdio E4T 3DS — versão 0.11.0

Tradução de jogos de Nintendo 3DS por LayeredFS, com **módulos** (formatos de arquivo) e **plugins**
(particularidades de cada jogo). Sucessor do Estúdio ACNL Welcome amiibo e do Estúdio Code of Princess.
O que o programa vai ser está em `ESPECIFICACAO.md`.

## Instalação (manual, uma vez só)

O programa não baixa nada sozinho. Ele precisa do **Electron 33.2.1** portátil dentro da pasta `ferramentas\electron\`:

1. Abra https://github.com/electron/electron/releases/tag/v33.2.1
2. Em *Assets*, baixe **`electron-v33.2.1-win32-x64.zip`** (cerca de 100 MB).
3. Extraia **todo o conteúdo** do zip dentro de `ferramentas\electron\`. Deve ficar assim:
   ```
   ferramentas\electron\electron.exe
   ferramentas\electron\resources\
   ferramentas\electron\locales\
   ferramentas\electron\ffmpeg.dll  (e as outras DLLs e arquivos .pak/.dat do zip)
   ```
4. Dê dois cliques em **`Iniciar.bat`**.

O `Iniciar.bat` só executa o programa. Se o Electron não estiver no lugar, ele mostra estes passos.
O Node.js **não** é necessário para usar o programa — só para rodar os testes.

## Se der erro

O que acontece fica registrado em `logs\programa.log`. Envie esse arquivo para o Claude.

## O que já funciona

### Etapa 1 — Tela Inicial e arquivo do projeto
- **Tela Inicial**
  - *Abrir projeto existente* (botão, `Ctrl+O` ou arrastar o `.e4t` para a janela).
  - *Criar novo projeto* (`Ctrl+N`): escolha da pasta do jogo extraído, da pasta de patch e da pasta + nome
    do arquivo do projeto. O programa lê o **Title ID** do `exheader.bin`, o **nome e o ícone** do
    `exefs\icon.bin`, mostra se existe plugin para o jogo (ou se vai abrir no modo genérico), onde os
    arquivos vão ficar (`<patch>\<TitleID>\`) e quantos arquivos já existem lá.
  - *Abertos recentemente*: até 10 projetos; os que não forem encontrados aparecem marcados e podem ser
    tirados da lista (✕).
  - *Plugins*: lista informativa dos plugins da pasta `plugins\` (e dos que não carregaram, com o motivo).
- **Configurações do Programa**: cor principal (padrão vermelho) e tema (automático, claro ou escuro).
- **Arquivo do projeto `.e4t`**: salvo sozinho a cada alteração; a versão anterior fica em `<nome>.e4t.bak`.
- **Pasta que mudou de lugar**: ao abrir, o programa pede para localizá-la.

### Etapa 2 — Tela de Projeto
- **Barra superior**: abas Arquivos · Textos · Imagens · Áudios (as que o plugin não usa ficam desativadas;
  no modo genérico só Arquivos), Title ID e nome do jogo com a **bolinha do patch**, hora do último
  salvamento do projeto, menu **Ferramentas**, botão **SALVAR**, Ajuda e tema.
- **SALVAR** (`Ctrl+S`): grava o `.e4t` e gera a pasta de patch a partir dos originais; o que teve a
  alteração desfeita é apagado do patch. Arquivos de fora do programa nunca são mexidos.
- **Bolinha**: verde = patch igual ao projeto; vermelha = falta clicar em SALVAR.
- **Patch que já existia**: ao criar e a cada abertura, os arquivos da pasta de patch que algum módulo
  entende são incorporados ao projeto; os outros ficam intocados (listados nas Configurações do Projeto).
- **Verificação ao abrir** (ligada por padrão): confere a pasta do jogo, os arquivos do projeto e se algo
  na pasta de patch foi mexido fora do programa (aí a bolinha fica vermelha e o SALVAR gera de novo).
  Mostra o andamento, avisa onde desativar e pode ser pulada.
- **Ferramentas**: Extrair/Importar textos e áudios, Exportar/Importar imagens e Planilha .xlsx (quando o
  plugin pede) já aparecem, desativados até a etapa 7; **Configurações** (do Projeto, do Plugin e do
  Programa) e **Fechar Projeto** (pergunta se quer gerar o patch quando ele está pendente — fechar a janela
  também pergunta).
- **Configurações do Projeto**: trocar a pasta do jogo (precisa ser o mesmo Title ID) e a de patch (a antiga
  fica como está; o próximo SALVAR gera tudo na nova), abrir as pastas, ligar/desligar a verificação.
- **Configurações do Plugin**: as opções que o plugin define (ex.: idioma substituído), por projeto.
- **Ajuda** (`F1`): parte do jogo (vinda do plugin) + parte geral do programa.

### Etapa 3 — Aba Arquivos e módulos gerais
- **Árvore da ROM** à esquerda (romfs, exefs e exheader.bin), com busca e o filtro *Só alterados*.
  Pacotes (`.arc`, `.umsbt`, os OFS3 da Level-5 e os `.bcsar` de som) abrem como pastas; arquivos comprimidos em LZ11 aparecem já descomprimidos.
  A bolinha marca o que foi alterado (inclusive as pastas e pacotes onde está).
- **Ao clicar num arquivo**:
  - **texto** (MSBT, os painéis de texto dos layouts BCLYT e os formatos dos plugins, como o code.bin do Code of Princess): o original ao lado
    de um campo para a tradução, salva sozinha no projeto (desde a etapa 4). Campo vazio = fica o original. Códigos de controle aparecem como `{grupo.tipo:PARÂMETROS}` (o plugin
    de cada jogo poderá mostrar nomes legíveis na etapa 4) e são conferidos antes de salvar.
    Nos layouts BCLYT, cada painel mostra também as medidas: largura e altura, posição X e Y (relativas ao painel
    de cima) e a posição na tela (somando os painéis de cima; centro = 0, 0, Y para cima), o tamanho da fonte e o
    espaço entre letras, e quanto o texto ocupa com a fonte do painel — em vermelho quando passa da largura do
    painel. A largura, a altura, a posição X/Y, o tamanho da fonte (X × Y), o espaço entre letras e entre linhas,
    a posição do texto no painel (em cima/no meio/embaixo × esquerda/meio/direita) e o alinhamento das linhas
    (seguem a posição, à esquerda, centralizadas, à direita) podem ser mudados ali. No fim da lista, *Imagens e outros
    painéis do layout* mostra os painéis sem texto (imagens, com o nome da textura; grupos; janelas), com largura,
    altura e posição X/Y editáveis; a busca também procura pelo nome da imagem (vão para o patch no SALVAR; *Voltar ao original*
    desfaz). A fonte é procurada no mesmo pacote do layout ou onde o plugin indicar; sem ela, a largura do texto
    não é medida.
  - **imagem** (BCLIM, CGFX/BCRES, BCFNT, SMDH): Original · Editada · *No jogo* (como fica depois do
    formato da textura); *Exportar original*, *Importar editada* (ou arrastar o PNG — salva sozinha no
    projeto desde a etapa 4), *Exportar editada* e *Desfazer*. O PNG precisa ter o mesmo tamanho da textura; avisos quando o formato
    não guarda transparência ou é comprimido (ETC1).
  - **pacote**: a lista do que tem dentro.
  - **qualquer arquivo**: modo **Hexadecimal** (com *Ir para* e, nos comprimidos, a opção de ver como está no disco)
    e *Exportar arquivo*.
  - *Desfazer alterações*: o arquivo (ou tudo dentro do pacote) volta ao original.
- **SALVAR** grava antes o que estiver aberto e ainda não salvo, e remonta os arquivos alterados a partir do
  original — inclusive pacotes comprimidos com arquivos de tamanho diferente dentro.
- **Patch que já existia**: textos e imagens alterados em MSBT, BCLIM etc. (mesmo dentro de pacotes e
  comprimidos) agora são incorporados ao projeto como edições.
- **Verificação ao abrir**: confere a ida e volta dos arquivos editados.
- Arquivos fora do LayeredFS (`exefs\icon.bin`, `banner.bin`) podem ser vistos, mas não editados.

### Etapa 4 — Aba Textos e plugin Code of Princess
- **Aba Textos** (para todos os jogos com plugin):
  - à esquerda: 1º menu (grupos do plugin), 2º menu (filtro do plugin, ex.: personagem), busca, status
    (Todas · Pendentes · Traduzidas · Revisadas, com a contagem), a lista e a barra de progresso;
  - à direita: Original, Tradução (salva sozinha enquanto você digita), caixa **Revisado**, contadores,
    botões dos códigos do jogo, *Copiar original* e a **prévia** do plugin;
  - status: escrever = *traduzido*; *Revisado* = revisado (marcar sem tradução aceita o original); mudar um
    texto revisado volta a *traduzido*; apagar = *pendente* (o jogo mostra o original);
  - `Alt+↓` / `Alt+↑`: próxima / anterior;
  - as traduções são as mesmas da aba Arquivos (editar numa aparece na outra);
  - porcentagem traduzida no nome da aba (pode ser desligada em Configurações do Programa).
- **A aba Arquivos também salva sozinha** (textos enquanto digita; imagens ao importar).
- **Plugin Code of Princess** (`plugins\code-of-princess\`, vindo do Estúdio Code of Princess):
  - textos do `exefs\code.bin`: Falas (1.142, na ordem do jogo, com personagem, voz e cena), Interface (970)
    e Nomes (37); os 2.310 textos internos ficam escondidos;
  - 2º menu: Personagem (nas Falas);
  - código `{opcao}` = marcador de opção da escolha (é o `{0B}` do jogo); o fim de fala (`{08}`) é mantido sozinho;
  - quando a tradução não cabe, o `code.bin` aumenta e o `exheader.bin` é ajustado — os dois vão para o patch;
  - prévia completa do estúdio antigo: balão, placa do nome, retrato na expressão do roteiro (‹ › troca),
    fonte `script12.fnt` (já tem todos os acentos do português), linha-limite e avisos de largura, linhas e
    caracteres fora da fonte.
  - **Configurações do Plugin › Faixa de missão**: move os dois números que o jogo escreve por cima de
    `_spec_en\misc\quest_target.rani` — "X left" (imagens 000 e 001) e "Defeat X More!" (só a 001, nas missões
    com meta) — quantos pixels e para que lado; a posição vai para o `code.bin` no SALVAR.

### Etapa 5 — Aba Áudios e dublagem
- **Módulos gerais de áudio**: **HCA** (`.hca`, `.hcamx`, da CRI) e **CWAV** (`.bcwav`, o áudio padrão do 3DS;
  lê PCM8, PCM16 e DSP-ADPCM e grava em DSP-ADPCM). Exportação em **WAV** ou **MP3** (lamejs).
- **Aba Áudios** (para os jogos cujo plugin declara os áudios), no mesmo fluxo do estúdio antigo:
  - à esquerda: 1º menu (grupos do plugin), 2º menu (personagem), busca, status (Todos · Sem dublagem ·
    Dublados · Aprovados, com a contagem), a lista e a barra de progresso;
  - à direita: a **fala ligada ao áudio** (original e tradução, vindas da aba Textos, com *Abrir na aba Textos*)
    e o **comparador**: ondas do original e da dublagem, tocar *Juntos* / *Só original* / *Só dublagem*
    (`Espaço`), **deslocamento** (vai para o jogo), volumes (só para ouvir), **Sincronia aprovada**,
    aviso de duração (verde/amarelo/vermelho), *Ouvir como fica no jogo*, exportar o original ou a dublagem
    e *Desfazer dublagem*;
  - **importar a dublagem**: arrastar o arquivo (WAV, OGG, MP3, FLAC, M4A) para a faixa ou *Escolher arquivo…*.
    Ele é convertido para a taxa e o número de canais do original e guardado no `.e4t` (só a versão convertida
    e o nome do arquivo original). Avisa quando a dublagem fica bem mais longa que o original;
  - `Alt+↓` / `Alt+↑`: próximo / anterior.
- **SALVAR**: converte as dublagens para o formato do jogo (com o deslocamento) e grava no patch — inclusive
  dentro de pacotes. A versão convertida fica guardada no projeto: só o que mudou é convertido de novo. Quando
  demora, aparece uma tela de andamento.
- **Aba Arquivos**: os áudios (soltos ou dentro de pacotes) abrem no mesmo comparador — dá para dublar também
  jogos sem plugin.
- **Aba Textos**: as falas com voz ganham os botões **Original**, **Dublada** e **Juntas**.
- **Patch que já existia**: áudios diferentes do original viram dublagens no projeto (sem mudar o arquivo).
- **Salvamento automático em segundo plano**: com dublagens o `.e4t` fica grande; agora ele é gravado numa
  thread separada e o programa não trava a cada alteração.
- **Plugin Code of Princess**: aba Áudios com *Cenas* (vozes `.hcamx` ligadas às falas, na ordem do jogo),
  *Combate* (pacotes `.rarc` — formato próprio do jogo, agora um módulo do plugin), *Efeitos* e *Músicas*;
  2º menu Personagem; vozes divididas em partes (`s1/s2`), variações e o mesmo som em vários pacotes
  (a dublagem vale para todos) são explicados na tela. Os vídeos (`.moflex`) continuam sem suporte.

### Etapa 6 — Aba Imagens
- **Aba Imagens** (para os jogos cujo plugin declara as imagens), no padrão do ACNLWA e do Code of Princess:
  - à esquerda: 1º menu (grupos do plugin), 2º menu (pasta), busca, filtro (Todos · Pendentes · Editadas,
    com a contagem de arquivos), a lista com as marcas *pend.* e *edit.* e a barra de progresso;
  - à direita: a **grade** de miniaturas (arquivos com várias texturas), **Original** e **Editada** lado a lado,
    *PNG* ou *No jogo* (como fica depois do formato da textura), zoom (*Ajustar*, 1×, 2×, 4×), **Alternar**
    (as duas no mesmo lugar: clique ou `Espaço` para trocar), *Exportar original/editada*, *Trocar PNG*,
    *Desfazer edição* e **Exportar todas** (todas as texturas do arquivo numa pasta);
  - importar: arrastar o PNG para "Editada" ou *Escolher PNG…* (mesmo tamanho da original, com avisos);
  - `Alt+↓` / `Alt+↑`: próxima / anterior textura.
- **Status das imagens**: começam **sem status**. Você marca como **Pendente** as que precisam ser editadas
  (uma a uma ou *Marcar todas como pendentes* no arquivo); ao importar a imagem editada ela vira **Editada**
  sozinha; desfazer a edição volta a pendente.
- **Porcentagem no nome das abas** Textos, Imagens (editadas ÷ pendentes + editadas) e Áudios (dublados).
  Desliga em Configurações do Programa.
- **Plugin Code of Princess**: módulos dos formatos do jogo — RTEX (`.rtx`), RANI (`.rani`, `.aniproj`) e
  RMDL (`.rmdl`), em RGBA4444, ETC1A4 e paleta de 8 bits — que também abrem na aba Arquivos. Grupos
  Interface, Retratos, Cenas, Personagens, Mapas e Efeitos. Na paleta, cores que não existem viram a mais
  próxima (com aviso). Quadros repetidos das animações aparecem uma vez só e a edição vale para todos.
- O ícone e o banner do menu HOME ficam fora do LayeredFS: aparecem só para ver.

### Etapa 7 — Menu Ferramentas
- **Extrair todos os textos**: tudo ou um grupo, em **TXT**, **JSON** ou **Planilha (.xlsx)**. A forma de cada
  formato é decidida pelo plugin do jogo (há um formato padrão para os outros jogos).
  - Code of Princess: o TXT é um arquivo só, com uma linha por mensagem e o texto original (quebra de linha
    = `\n`) — troque cada linha pela tradução; JSON e planilha (uma aba por grupo: ID · Personagem ·
    Original · Tradução · Status) são os padrões.
- **Importar todos os textos**: escolha o formato e o arquivo; aparece um resumo (novas, que mudam, iguais,
  vazias/iguais ao original e erros) antes de gravar. Vazio ou igual ao original não apaga nada; o importado
  fica "traduzido" ("revisado" só se o arquivo disser e o texto não mudar). No TXT do Code of Princess o grupo
  é reconhecido pelo número de linhas (ou escolhido na janela).
- **Extrair todos os áudios**: originais ou dublagens, WAV ou MP3, tudo ou um grupo, em pastas por grupo e
  personagem. **Importar todos os áudios**: escolha a pasta; cada arquivo vai para o áudio de mesmo nome
  (também nas subpastas), com resumo antes e andamento; substitui a dublagem que já existir.
- **Exportar todas as imagens**: todas ou só as pendentes, tudo ou um grupo, em PNG na estrutura de pastas do
  jogo (as editadas saem editadas). **Importar todas as imagens**: mesma estrutura; só os PNGs diferentes do
  original viram edição (resumo antes; tamanho errado = erro).
- **Planilha .xlsx do plugin** (Code of Princess: *Planilha da dublagem*, uma aba por personagem — ARQUIVO DE
  AUDIO · ARQUIVO DE TEXTO · TEXTO ORIGINAL · TEXTO TRADUZIDO). Ferramentas › **Importar Planilha da dublagem**
  traz de volta a coluna TEXTO TRADUZIDO de todas as abas (cada linha achada pelo ARQUIVO DE TEXTO), com o mesmo
  resumo antes de gravar e as mesmas regras de Importar todos os textos.
- Operações longas mostram o andamento e podem ser canceladas.
- **Ajuda (F1)** revisada, com a parte das Ferramentas, os atalhos de todas as abas e como usar o patch no
  3DS e no Azahar.

### Etapa 8 — Plugin Animal Crossing: New Leaf – Welcome amiibo
- **Plugin ACNL Welcome amiibo** (`plugins\acnl-welcome-amiibo\`, vindo do Estúdio ACNLWA), versão americana
  (Title ID `0004000000198E00`).
- **Textos** (`romfs\Script\*.umsbt` e o teclado da tela de toque): grupos *Conversas*, *Interface*, *Mural*,
  *Cartas* e *Outros*. Nas Conversas, o 2º menu mostra **quem fala** (a personalidade dos moradores ou o
  personagem); nos outros grupos, o **banco de texto**. Mensagens só com códigos não aparecem.
  - Códigos de controle legíveis do estúdio antigo (`{cor:importante}`, `{pausa:8}`, `{genero:o|a}`,
    `{plural:0:dia|dias}`...), com botões e o guia na Ajuda; a conversão volta aos mesmos bytes.
  - **Idioma substituído pela tradução** (Configurações do Plugin): inglês (padrão), espanhol ou francês — só
    ele muda; é o "Original" da aba Textos. **Referência**: o mesmo texto nos outros dois idiomas.
  - **Artigos dos itens**: o código do começo dos nomes de itens vira a escolha *Artigo* (masculino,
    feminino, plurais ou sem artigo) e a tabela `Str\STR_Article` já vem em português.
  - **Prévia**: o balão do jogo com a fonte `Garden_msg_size16` (a editada, se houver), 3 linhas por balão,
    `{pagina}`, cores, gênero/plural e o limite de largura (frase em Configurações do Plugin).
  - **Exportar/importar**: TXT único com um bloco por banco e as falas uma por linha; JSON com personalidade,
    banco, id, original, tradução e status; planilha com uma aba por personalidade (Banco · ID · Original ·
    Tradução · Status).
- **Imagens**: Interface (texturas dos `.arc` de `romfs\Layout`), Minijogos, Outros .arc, Placas, Modelos 3D,
  Fontes e Ícone e banner (ícones de `romfs\GameIcon`; o ícone e o banner do menu HOME só para ver).
- **Áudios**: músicas, jingles e efeitos em stream (`romfs\Sound\stream\*.bcstm`). Novo módulo geral
  **BCSTM** (lê PCM8/PCM16/DSP-ADPCM e grava no codec do original).
- Correções gerais: um `.arc` cujo último arquivo é um BCLIM era aberto como imagem; o nome e o ícone do jogo
  também são lidos de `exefs\icon.icn`.

### Etapa 9 — Plugin Attack of the Friday Monsters! A Tokyo Tale
- **Plugin AotFM** (`plugins\attack-of-the-friday-monsters\`), versão americana (Title ID `00040000000E7600`).
- Novos módulos gerais: **OFS3** (pacote da Level-5; os `.lz` dos mapas, `episode.bin`, `carddata.bin`,
  `sub_screen.bin`… abrem como pastas, também um dentro do outro) e **BCLYT** (os textos dos layouts, com
  tradução maior que o original, e as medidas dos painéis — largura e posição editáveis na aba Arquivos), e **BCSAR** (pacote de som do 3DS: os CWAV dos arquivos de ondas aparecem
  como `.bcwav`, com o nome do banco; a dublagem pode ser maior que o original).
- **Falas** dos roteiros dos mapas (`romfs\gkk\map_gz\*.lz` › `01.bin`, ou `01.lz` nos A211xx): 7.103 falas em
  81 mapas, mas só 2.014 diferentes — cada fala aparece uma vez na aba Textos e a tradução vale para todos os
  mapas onde ela está. Tradução de qualquer tamanho.
  - Grupos: *Episódios* (rótulos 0M/0E), *Conversas extras* (1E) e *Batalha de cartas* (3E/3S). Os 2S (só
    espaços) ficam de fora.
  - 2º menu: **quem fala**, pelo nome da placa que o jogo mostra (`sub_screen.bin` › `timg\name_NN_A/B`): placa A
    antes de a pessoa se apresentar, placa B depois (ex.: *Bakery Lady / Emily*).
  - Códigos: `{balao}` (próximo balão), `{balao:N}` (com outro número, nas narrações), `{2001}`/`{2003}` (marcas
    do jogo); quebra de linha = Enter.
  - Exportar/importar: TXT, JSON e planilha; as falas são identificadas só pelo rótulo (ex.: `0M1000_00`) e os
    outros textos por "onde:id" (`code.bin:179450`, `layout sub_tool:font_1`, `cartas:C01.nome`).
- **Outros textos**:
  - *Dicas e tutorial*: as 13 falas de `sys_data.lz` › `system_event.bin` (roteiros avulsos); o mesmo texto está
    nos mapas e a tradução vai para os dois lugares.
  - *Títulos dos episódios* (`episode.bin` › `epsetting.dat`, até 39 caracteres), *Fichas das cartas* e
    *Comentários na batalha* (`carddata.bin` › `00.bin`, até 159, e `25.bin`, até 319): campos de tamanho fixo.
  - *Interface*: os painéis de texto de 14 layouts (menus, salvar, caderno do SDD, batalha de cartas). Texto e
    sombra iguais no mesmo layout são traduzidos uma vez; moldes que o jogo preenche ("aaaa", "zzz",
    "EpisodeXX", números) ficam de fora.
  - *Sistema (code.bin)*: 139 textos (salvar/carregar, monstros e Glims, avisos da batalha). Cabe → fica no
    lugar; não cabe → vai para uma área nova no fim do code.bin e o `exheader.bin` é ajustado. Os `%d` precisam
    continuar iguais.
- **Fonte** (`kk_KN_Font.bcfnt`, duas cópias): ganha as letras do português (á à â ã é ê í ó ô õ ú ü ç, as
  maiúsculas, ª e º), desenhadas com o acento da própria fonte sobre a letra base, nas células do cirílico
  (que o jogo não usa). Na primeira abertura do projeto as folhas viram imagens editadas (dá para redesenhar
  na aba Imagens) e o SALVAR aponta os códigos novos. Novas funções gerais em `modulos\bcfnt.js`
  (`comporAcentos`, `remapear`, `lerLarguras`).
- **Prévia**: o balão montado como o jogo monta (peças do layout `msgWin_and_cardBattle`, placa e rosto de quem
  fala, texto com a fonte, o tamanho, o espaçamento e a sombra do jogo; balão de grito com `{2001}`), só o balão,
  sem o cenário; avisos de largura (a maior linha do jogo tem 273 px), de linhas por balão (4) e
  de caracteres que a fonte não tem. Na *Interface*, o texto no tamanho do painel do layout, mostrando onde o
  jogo quebra a linha sozinho.
- **Imagens**: BCLIM dos layouts e CGFX dos modelos, em grupos *Interface*, *Placas de nomes* (por
  personagem), *Batalha de cartas*, *Mapas*, *Personagens* e *Fonte*. Arquivos idênticos em vários lugares (a
  fonte nas duas cópias, o mesmo modelo em vários mapas) aparecem uma vez e a edição vale para todos. As
  imagens `.xi` da pasta `lv5` não são usadas pela versão americana.
- **Áudios**: os BCSTM de `sound\stream` em *Narrações* (a voz das falas _N, ligada à aba Textos, com os
  botões Original/Dublada/Juntas), *Vozes*, *Músicas* e *Efeitos*; e os 62 sons curtos do `sound\kk.bcsar` em
  *Efeitos curtos*, com o nome do jogo (o anúncio da rua de comércio, que tem fala, fica em *Vozes*).
- Ajuda do plugin: pode ter tabela (`ajuda: [{ titulo, texto, tabela: { colunas, linhas } }]`).
- Núcleo: **imagens repetidas** — o catálogo de imagens do plugin pode dizer `copias` de cada arquivo; só o
  primeiro aparece e importar/desfazer vale para todas as cópias. `audios.vozesDoTexto` recebe o ctx (para
  conferir se o arquivo existe).
- Núcleo: **mensagens repetidas** — o plugin pode informar `textos.chaveDe`; mensagens com a mesma chave
  aparecem uma vez e a tradução (salva pela aba Textos, pela aba Arquivos ou pela importação) vai para todas.

### Etapa 10 — Plugin New Love Plus+ (partes 1 a 6)
- **Plugin NLP+** (`plugins\new-love-plus\`), versão japonesa (Title ID `00040000000F4E00`). Referência em
  inglês: o patch de 2026 (zaccken e Cetaceaqua), configurado em Configurações do Plugin (vazio = a pasta
  `<pasta do jogo>-EN`). Fica para depois (parte 7): os extras do patch em inglês e a boca gerada pela dublagem.
- **Roteiros** (`romfs\script\bin\{script,NLP_01,NLP_02}\*.dbin2`): contêiner cifrado DBN2 com cenas SDL2;
  155.417 textos na aba (503.636 com as cópias — a tradução vale para as estações e as três pastas). Grupos:
  Manaka, Rinko, Nene, Comuns, Nomes, Interface, Leituras, Fixos e Sistema; 2º menu = arquivo (t001).
- **Interface** (`textresource_jpn.trb`, por seção; o `_config_` acompanha o tamanho novo), **textos fixos**
  (`textresource_resident_jpn.trb`, no lugar) e 13 textos visíveis do **code.bin**.
- **Vozes** (`Siren14Voice.spp`, 92.654): codec Siren14/G.722.1 Annex C em WASM (`modulos\lib\siren14.*`), ligadas
  às falas (Original/Dublada/Juntas). A dublagem vai para o fim do .spp; o índice e o lipsync acompanham.
- **img.bin** (680 MB, lido aos pedaços): pacotes PACK com .arc (BCLIM), texturas TEX/TEXI, `.l2mgtex` e fotos
  JPG (jpeg-js). Cada arquivo editado é comprimido para o MESMO tamanho do original (`modulos\lib\zlib-exato.js`,
  com o zopfli do Google em WASM em `modulos\lib\zopfli\`); o patch leva o img.bin inteiro.
- **Fonte** (FNTB 5370 e 5371): ganha `áàâãéêíóôõúüçÁÀÂÃÉÊÍÓÔÕÚÇªº«»—` nas células do cirílico/grego. **code.bin**: a
  rotina de quebra de linha passa a contar as letras acentuadas como meia largura (o jogo quebra no meio da
  palavra: use Enter).
- **Prévia**: janela de fala e botão de escolha com a fonte do jogo (30/26 colunas, 5/2 linhas).
- **Imagens**: Traduzidas no patch em inglês, Interface, Cartões de visita, Minijogos, Texturas soltas, Modelos 3D,
  Cenários e Fonte (27.726 arquivos); botão "Inglês" ao lado da original.
- **Áudios** (além das vozes): Músicas, Vozes do minijogo (P1 e P2 juntos), vozes curtas do sistema, Eventos de TV,
  Efeitos do sistema, Efeitos de eventos, Ambientes, Minijogos e DLC; aviso quando a dublagem passa da duração
  original.
- Núcleo e módulos gerais: contêiner com leitura parcial (`parcial`), catálogo de áudios com `info` e
  `avisoDuracao`, `validar` recebe id e vpath, imagens com `referencias` (outro idioma) e `ctx.lerTrecho`,
  manipulador com `prioridade`, texturas mantêm os blocos 8×8 que não mudaram (`codificar(..., { original })`),
  `bcfnt.comporLetra` exportado e o **BCSAR** refaz grupos (CGRP) com arquivos embutidos.

### Etapa 11 — ACNL Welcome amiibo: compatível com o Nimbus (Nuvem Tempesta) e prévia do balão do jogo
- **Ferramentas › Importar arquivos do jogo traduzidos** (todos os jogos): escolhe uma pasta ou arquivos traduzidos
  em outro programa (o mesmo arquivo do jogo, com o texto traduzido). Cada arquivo é reconhecido pelo fim do caminho
  (`<TitleID>\romfs\...`, `romfs\...`, `Script\Talk\...` ou só o nome, se for único) e cada mensagem pelo ID (no MSBT, o
  rótulo; sem rótulo, a posição). O que for diferente do original vira tradução. Se a mensagem já tem outra tradução
  no projeto, uma pergunta só decide para todas: manter a do projeto ou usar a do arquivo. O plugin pode deixar
  arquivos de fora (`textos.ignorarNaImportacao`; no ACNL, a `Str\STR_Article`) e dar uma nota (`textos.notaArquivos`).
  Com o Nimbus, a troca é pelos `.umsbt`, sempre na parte em **inglês** (o SALVAR avisa uma vez quando o idioma
  substituído é outro: `avisosDoPatch` do plugin).
- **Códigos**: 23 formatos novos (5.x, 8.x, 17.x, 18.x e o `{ilha:4:al|a la}`, um par de textos como o `{genero}`):
  todos os 2.125 códigos do jogo saem iguais nos dois programas (ficam em `#hex` só os que nenhum dos dois conhece:
  7.18, 8.7, 8.8, 15.10, os botões 19.1/19.2 e o 4.18 sem valor). Ícones da fonte e caracteres de controle aparecem
  como `{U+E008}` e a chave do texto como `{{` (a `}` sozinha é texto), a mesma escrita do Nimbus; o caractere cru
  continua aceito.
- **Quem fala** revisto (pesquisa do Nimbus, conferida na ROM): Nat, Lyle, Lottie, Harvey, Blanca, Mabel, Leif,
  Saharah, Wendell, Isabelle (eventos e tutoriais), Snowtyke/Snowmam/Snowboy/Snowman, o minijogo de blocos (`PANE_`)
  e, nos arquivos de dois personagens (Sable e Mabel, Mr. e Don Resetti, Timmy e Reese, Lyle e Tom Nook) e nas
  conversas a três, **quem fala em cada mensagem** pela marca de cena antes do primeiro texto.
- **Módulo MSBT**: lê e grava texto em UTF-8 (e em um byte por letra, quando não é UTF-8 válido) — os 3 arquivos
  `_ASR` (440 mensagens) aparecem, marcados como "pode ficar como está" (listas de variações de nomes). Também com
  essa nota: o 翻訳不要 (texto provisório em japonês) e a `STR_Item_name_search`. A aba Textos mostra a nota do plugin
  (`info.nota`). As 4 mensagens com letras só dentro de `{genero}`/`{plural}` agora aparecem.
- **Teclado**: o SALVAR avisa quando o teclado de outro idioma (de antes da troca do idioma substituído) continua
  no patch.
- **Prévia do balão** refeita a partir do jogo: o layout `romfs\Layout\msgWin\msg_win.arc` (`msg_win.bclyt`) é lido
  inteiro (novo `modulos\lib\clyt.js`: painéis, materiais, etapas TEV e animações BCLAN) e desenhado com as texturas,
  as cores e as transparências do próprio jogo (`plugins\acnl-welcome-amiibo\lib\balao.js`; texturas editadas valem):
  o balão creme e marrom das falas, o azul-claro do sistema (texto no meio), a placa do nome (azul, rosa ou verde,
  com o nome na cor da placa), a setinha, o texto branco com sombra a partir de (39, 150), uma linha a cada 30 px, 320 px
  de largura com a **quebra sozinha do jogo** (no meio da palavra; avisada) e a 4ª linha abrindo um balão novo. Outras
  cores do jogo (dourado, rosa, verde, vermelho) no menu "Balão". Interface, mural e cartas: uma faixa com a fonte e o
  limite da linha mais longa do original.

## Pastas de um projeto

| Pasta | Conteúdo | Regra |
|---|---|---|
| Jogo extraído | `romfs\` (Azahar), `exefs\code.bin`, `exefs\icon.bin` e `exheader.bin` (CTRtool) | Somente leitura: nada é criado, alterado ou apagado |
| Patch | `<TitleID>\code.bin`, `<TitleID>\exheader.bin`, `<TitleID>\romfs\...` | Formato que o Luma3DS e o Azahar leem direto |
| Projeto | o arquivo `.e4t` (e o `.e4t.bak`) | — |

## Estrutura

```
Iniciar.bat           só executa ferramentas\electron\electron.exe
main.js · preload.js  janela, diálogos e ponte segura com a interface
nucleo\               config.js (configurações e recentes), jogo.js (Title ID, nome, ícone),
                      pastas.js (regra das pastas — única rota de gravação no patch),
                      plugins.js (carrega plugins\), modulos.js (registro dos módulos de formato),
                      projeto.js (arquivo .e4t), zip.js (pacote), patch.js (SALVAR, incorporação e
                      verificação), sessao.js (o projeto aberto com seu plugin e módulos),
                      arvore.js (arquivos do jogo, edições e o manipulador geral do SALVAR),
                      textos.js (índice da aba Textos), audios.js (índice da aba Áudios),
                      imagens.js (índice da aba Imagens), ferramentas.js (menu Ferramentas),
                      gravador.js (salvamento automático em segundo plano)
modulos\              formatos gerais: msbt, umsbt, darc, ofs3, lz11, bclim, bclyt, cgfx, bcfnt, smdh, hca, cwav, bcstm, bcsar
modulos\lib\          bibliotecas: png, texturas (todos os formatos de textura do 3DS), lz11, smdh,
                      hca e hca-codificador (CriTools/VGAudio), cwav (DSP-ADPCM), wav, mp3 + lamejs, reamostrar,
                      xlsx (ler e gravar planilhas), siren14 (G.722.1C, WASM), zlib-exato (zlib com o tamanho pedido,
                      com o zopfli do Google em WASM, Apache-2.0), jpeg (jpeg-js, BSD),
                      clyt (layouts BCLYT e animações BCLAN lidos inteiros, para as prévias)
plugins\              um arquivo .js ou uma pasta com plugin.js por jogo (veja plugins\LEIA-ME.md)
  code-of-princess\    plugin.js, previa.js (prévia na interface) e lib\ (code.bin, fonte, balão, texturas, rarc, imagens)
  acnl-welcome-amiibo\ plugin.js, previa.js e lib\ (umsbt, códigos, personagens, fonte, balão do jogo, ícone, banner)
  attack-of-the-friday-monsters\ plugin.js, previa.js e lib\ (roteiro dos mapas, personagens, code.bin, tabelas fixas, fonte)
  new-love-plus\       plugin.js, previa.js e lib\ (roteiros, textresource, code.bin, vozes, img.bin, pacotes PACK,
                      texturas e fotos, fonte FNTB, imagens)
src\                  interface (index.html, estilo.css, app.js, arquivos.js, textos.js, audios.js, imagens.js, ferramentas.js,
                      som.js — tocar, converter a dublagem e o comparador —, ícone)
testes\               testar-nucleo.js, testar-sessao.js, testar-arquivos.js (+ construtores.js), testar-ofs3-bclyt.js, testar-aotfm.js,
                      testar-audios.js, testar-imagens.js, testar-ferramentas.js, testar-code-of-princess.js e
                      testar-acnl.js e testar-nlp.js (com os arquivos reais dos jogos)
dados\                config.json, recentes.json e cache do Electron (fora do GitHub)
ferramentas\electron\ Electron portátil (fora do GitHub)
```

## Testes (para quem for mexer no código; precisa do Node.js)

```
node testes\testar-nucleo.js
node testes\testar-sessao.js
node testes\testar-arquivos.js
node testes\testar-ofs3-bclyt.js "E:\Projetos\Tradução\Attack of the Friday Monsters! A Tokyo Tale\ROM\EXTRAIDA"
node testes\testar-audios.js "D:\Users\janvi\Projetos\Código da Princesa\Rom Extraida"
node testes\testar-imagens.js "D:\Users\janvi\Projetos\Código da Princesa\Rom Extraida"
node testes\testar-ferramentas.js "D:\Users\janvi\Projetos\Código da Princesa\Rom Extraida"
node testes\testar-code-of-princess.js "D:\Users\janvi\Projetos\Código da Princesa\Rom Extraida"
node testes\testar-acnl.js "D:\Users\janvi\Projetos\Animal Crossing New Leaf\acnlwaUSAextraido"
node testes\testar-aotfm.js "E:\Projetos\Tradução\Attack of the Friday Monsters! A Tokyo Tale\ROM\EXTRAIDA"
```
Testa, numa pasta temporária: pacote ZIP, leitura do jogo (Title ID, nome, ícone), regra das pastas
(formato LayeredFS, bloqueios, gravar/apagar), arquivo `.e4t` (criar, salvar com `.bak`, salvamento
automático, pasta movida), configurações, recentes e plugins. O `testar-sessao.js` usa um plugin e um
módulo de mentira para testar a incorporação do patch existente, o SALVAR (gravar, apagar, não mexer no
que é de fora), a verificação ao abrir, as Configurações do Projeto e do Plugin e o modo genérico.
O `testar-arquivos.js` monta arquivos MSBT, UMSBT, DARC, BCLIM e LZ11 de mentira (`construtores.js`) e testa
os módulos, a edição de textos e imagens dentro de pacotes comprimidos, o SALVAR, o desfazer, a
incorporação de um patch antigo, a verificação e o índice da aba Textos. O `testar-ofs3-bclyt.js` testa
os pacotes OFS3 (tipos 0, 1 e 2, subtipo 1, trocas maiores e menores) e os textos dos layouts BCLYT (espaço
reservado, erros) e o SALVAR de um layout dentro de LZ11 > OFS3 > OFS3 > DARC; com a pasta do Attack of the
Friday Monsters!, também a ida e volta de todos os OFS3 (605) e BCLYT (30, 322 painéis) do jogo. O `testar-code-of-princess.js` usa o
jogo real (só lê a pasta): 1.142/970/37 textos, ida e volta sem alteração, tradução curta (só o code.bin vai
para o patch), códigos, status, traduções longas (code.bin aumenta e o exheader.bin vai junto) e desfazer.
O `testar-audios.js` testa WAV, MP3, CWAV (solto e dentro de um pacote), dublagem recusada por taxa/canais,
importar, ouvir no formato do jogo, SALVAR com a versão convertida guardada, deslocamento, aprovada, reabrir,
exportar, desfazer, incorporação e o salvamento em segundo plano; com a pasta do jogo, também o HCA real e a
aba Áudios do Code of Princess (vozes ligadas às falas e sons em vários pacotes RARC).
O `testar-imagens.js` testa o catálogo da aba Imagens, os status (sem status, pendente à mão, editada sozinha,
desfazer volta a pendente), a porcentagem, reabrir e o SALVAR; com a pasta do jogo, também RTEX, RANI (paleta)
e RMDL reais — sem mudança dão os mesmos bytes e o arquivo editado mostra o mesmo que a prévia "No jogo".
O `testar-ferramentas.js` testa os formatos de texto padrão (TXT, JSON, planilha regravada por outro programa),
as regras da importação, o formato próprio de um plugin, exportar/importar imagens (todas, pendentes, só as
diferentes), extrair áudios e ligar dublagens pelo nome, cancelar; com a pasta do jogo, também o TXT do Code
of Princess (grupo reconhecido pelo número de linhas) e a planilha da dublagem.
O `testar-acnl.js` usa o ACNL Welcome amiibo real (pode ser só uma parte da romfs): ida e volta de todos os
.umsbt, grupos e quem fala, tabela de artigos em português (uma vez só), referência nos outros idiomas,
tradução com artigo só no idioma escolhido (inglês ou espanhol), quem fala (também mensagem a mensagem), os arquivos
UTF-8 `_ASR`, os formatos novos de código e o `{U+XXXX}`, a importação de `.umsbt` traduzidos (conflitos e a
`STR_Article` de fora), TXT/JSON/planilha, fonte e balão da prévia, imagens dos .arc e as músicas BCSTM.
O `testar-aotfm.js` usa o Attack of the Friday Monsters! real: ida e volta dos 81 roteiros (7.103 falas), aba
Textos com 1.984 falas únicas, grupos e quem fala, códigos inválidos, tradução espalhada por todos os mapas
(também pela aba Arquivos e nos roteiros comprimidos A211xx), SALVAR (o resto do mapa fica igual), desfazer,
reabrir e exportar/importar TXT, JSON e planilha; também dicas (sys_data.lz), títulos, fichas e comentários (limites),
layouts (texto e sombra), code.bin (no lugar e na área nova, com o exheader) e a ida e volta da exportação de todos os
grupos; fonte com as letras do português nas duas cópias (e desfazer uma folha tira as letras dela); imagens
(grupos, fonte e modelos repetidos: a edição vale para as cópias) e áudios (narrações ligadas às falas, dublagem
gravada em BCSTM).
O `testar-arquivos.js` também testa as mensagens repetidas.

Atalhos de desenvolvimento: `Ctrl+R` recarrega a interface; `Ctrl+Shift+I` abre as ferramentas do desenvolvedor.
