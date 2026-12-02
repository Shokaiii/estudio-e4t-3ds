# Estúdio E4T 3DS — versão 0.8.0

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
  Pacotes (`.arc`, `.umsbt`) abrem como pastas; arquivos comprimidos em LZ11 aparecem já descomprimidos.
  A bolinha marca o que foi alterado (inclusive as pastas e pacotes onde está).
- **Ao clicar num arquivo**:
  - **texto** (MSBT e os formatos dos plugins, como o code.bin do Code of Princess): o original ao lado
    de um campo para a tradução, salva sozinha no projeto (desde a etapa 4). Campo vazio = fica o original. Códigos de controle aparecem como `{grupo.tipo:PARÂMETROS}` (o plugin
    de cada jogo poderá mostrar nomes legíveis na etapa 4) e são conferidos antes de salvar.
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
  AUDIO · ARQUIVO DE TEXTO · TEXTO ORIGINAL · TEXTO TRADUZIDO).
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
modulos\              formatos gerais: msbt, umsbt, darc, lz11, bclim, cgfx, bcfnt, smdh, hca, cwav, bcstm
modulos\lib\          bibliotecas: png, texturas (todos os formatos de textura do 3DS), lz11, smdh,
                      hca e hca-codificador (CriTools/VGAudio), cwav (DSP-ADPCM), wav, mp3 + lamejs, reamostrar,
                      xlsx (ler e gravar planilhas)
plugins\              um arquivo .js ou uma pasta com plugin.js por jogo (veja plugins\LEIA-ME.md)
  code-of-princess\    plugin.js, previa.js (prévia na interface) e lib\ (code.bin, fonte, balão, texturas, rarc, imagens)
  acnl-welcome-amiibo\ plugin.js, previa.js e lib\ (umsbt, códigos, personagens, fonte, ícone, banner)
src\                  interface (index.html, estilo.css, app.js, arquivos.js, textos.js, audios.js, imagens.js, ferramentas.js,
                      som.js — tocar, converter a dublagem e o comparador —, ícone)
testes\               testar-nucleo.js, testar-sessao.js, testar-arquivos.js (+ construtores.js),
                      testar-audios.js, testar-imagens.js, testar-ferramentas.js, testar-code-of-princess.js e
                      testar-acnl.js (com os arquivos reais dos jogos)
dados\                config.json, recentes.json e cache do Electron (fora do GitHub)
ferramentas\electron\ Electron portátil (fora do GitHub)
```

## Testes (para quem for mexer no código; precisa do Node.js)

```
node testes\testar-nucleo.js
node testes\testar-sessao.js
node testes\testar-arquivos.js
node testes\testar-audios.js "D:\Users\janvi\Projetos\Código da Princesa\Rom Extraida"
node testes\testar-imagens.js "D:\Users\janvi\Projetos\Código da Princesa\Rom Extraida"
node testes\testar-ferramentas.js "D:\Users\janvi\Projetos\Código da Princesa\Rom Extraida"
node testes\testar-code-of-princess.js "D:\Users\janvi\Projetos\Código da Princesa\Rom Extraida"
node testes\testar-acnl.js "D:\Users\janvi\Projetos\Animal Crossing New Leaf\acnlwaUSAextraido"
```
Testa, numa pasta temporária: pacote ZIP, leitura do jogo (Title ID, nome, ícone), regra das pastas
(formato LayeredFS, bloqueios, gravar/apagar), arquivo `.e4t` (criar, salvar com `.bak`, salvamento
automático, pasta movida), configurações, recentes e plugins. O `testar-sessao.js` usa um plugin e um
módulo de mentira para testar a incorporação do patch existente, o SALVAR (gravar, apagar, não mexer no
que é de fora), a verificação ao abrir, as Configurações do Projeto e do Plugin e o modo genérico.
O `testar-arquivos.js` monta arquivos MSBT, UMSBT, DARC, BCLIM e LZ11 de mentira (`construtores.js`) e testa
os módulos, a edição de textos e imagens dentro de pacotes comprimidos, o SALVAR, o desfazer, a
incorporação de um patch antigo, a verificação e o índice da aba Textos. O `testar-code-of-princess.js` usa o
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
tradução com artigo só no idioma escolhido (inglês ou espanhol), TXT/JSON/planilha, fonte da prévia, imagens dos .arc
e as músicas BCSTM (decodificar e regravar).

Atalhos de desenvolvimento: `Ctrl+R` recarrega a interface; `Ctrl+Shift+I` abre as ferramentas do desenvolvedor.
