# Estúdio E4T 3DS — Especificação

Versão do documento: 1 (27/11/2026) · Status: **aguardando aprovação**

Software para traduções feitas por fãs de jogos de Nintendo 3DS, com suporte a vários jogos por meio de **módulos** (formatos de arquivo) e **plugins** (particularidades de cada jogo). Sucessor do Estúdio ACNL Welcome amiibo e do Estúdio Code of Princess.

---

## 1. Base e tecnologia

- **Base de código:** Estúdio ACNLWA (v0.5.0) + Estúdio Code of Princess (v0.7.0). Mesma tecnologia: Electron 33, JavaScript puro, sem frameworks.
- **Estúdio E4T DS:** não entra como código. Aproveitamos só ideias: Tela Inicial com recentes e catálogo de jogos, menu suspenso na barra superior, Ajuda pelo F1 e verificação de ida e volta.
- **Visual:** o do ACNLWA/Code of Princess (tema claro/escuro, Bricolage Grotesque + Manrope + JetBrains Mono, lista à esquerda + área de trabalho à direita). Ícone no padrão do E4T DS. Cor principal **vermelha** por padrão, alterável nas Configurações do Programa.
- **Instalação manual, sem downloads automáticos:**
  - o Electron é baixado uma vez, como `.zip` portátil oficial, e extraído numa pasta;
  - o conteúdo do `.zip` do Electron é extraído em `ferramentas\electron\` (o `electron.exe` precisa dos outros arquivos do zip — DLLs, `.pak`, `icudtl.dat`, `locales\`, `resources\` — para funcionar);
  - o `Iniciar.bat` apenas executa `ferramentas\electron\electron.exe`. Se não encontrar, explica o que fazer e não baixa nada;
  - o Node.js só é necessário para rodar os testes.
- **GitHub:** `Shokaiii/estudio-e4t-3ds`, só para backup e versionamento. Todo o trabalho é local. Ao fim de cada etapa aprovada, o código é enviado ao repositório.

## 2. Pastas de um projeto

Ao criar um projeto, o usuário escolhe três pastas:

| Pasta | Conteúdo | Regra |
|---|---|---|
| **Jogo extraído** | `romfs\` (Azahar), `exefs\code.bin` e `exheader.bin` (CTRtool) | **Somente leitura.** Nada é criado, alterado ou apagado lá. |
| **Patch** | Arquivos gerados no formato LayeredFS | O programa cria `<pasta de patch>\<TitleID>\` no primeiro SALVAR |
| **Projeto** | O arquivo `.e4t` | — |

- **Title ID:** lido do `exheader.bin`.
- **Nome e ícone do jogo:** lidos de `exefs\icon.bin` (SMDH), quando existir.
- **Formato de gravação do Patch** (o que o Luma3DS e o Azahar leem direto):

  ```
  exefs\code.bin  →  <TitleID>\code.bin
  exheader.bin    →  <TitleID>\exheader.bin
  romfs\...       →  <TitleID>\romfs\...
  ```

  - Ícone e banner ficam de fora: não haverá remontagem de CIA/3DS, só LayeredFS.
- **Patch que já existia:** ao criar um projeto numa pasta de patch que já tem arquivos, eles são **incorporados ao projeto**.
  - Cada arquivo que um módulo entende é comparado com o original e as diferenças entram no projeto (ex.: um texto diferente do original vira "traduzido").
  - Arquivos que nenhum módulo entende ficam no patch intocados e nunca são apagados.
- **SALVAR:**
  - grava o `.e4t` e gera no Patch todos os arquivos alterados, sempre a partir do **original**, para não acumular perdas;
  - quando uma alteração é desfeita, o arquivo correspondente é **apagado** do Patch;
  - só apaga arquivos que o próprio projeto gerencia.
- **Pasta movida:** se uma pasta mudou de lugar sem ter sido alterada nas Configurações do Projeto, o programa pergunta onde ela está agora.

## 3. Arquivo do projeto (`.e4t`)

Pacote compactado (formato ZIP com outra extensão):

```
projeto.json     versão do formato, Title ID, plugin, pastas, configurações do projeto e do plugin,
                 status (pendente/traduzido/revisado), índice de tudo que está no pacote
textos\          traduções
imagens\         PNGs editados, no mesmo caminho que têm na ROM
audios\          dublagens (WAV já na taxa e nos canais do original) e a versão já convertida para o
                 formato do jogo; deslocamento, status e nome do arquivo original ficam no projeto.json
```

- **Salvamento automático** do `.e4t` a cada alteração, sempre com cópia `.bak` da versão anterior.
- Imagens e áudios já guardados são copiados sem recompactar, e o salvamento automático roda numa thread separada, para o programa não travar em projetos grandes.
- **A bolinha da barra superior se refere ao Patch, não ao `.e4t`:**
  - verde: o Patch está igual ao projeto;
  - vermelha: há alterações ainda não geradas no Patch (falta clicar em SALVAR).

## 4. Tela Inicial

- **Lado esquerdo, um abaixo do outro:**
  - Abrir projeto existente;
  - Criar novo projeto: escolha das três pastas, Title ID detectado e plugin identificado;
  - Recentes: até 10 projetos, com ícone do jogo, nome, Title ID e data do último salvamento. Os que não forem encontrados aparecem marcados, com botão para tirar da lista.
- **Lado direito:** lista informativa dos plugins instalados (nome, Title IDs, recursos e versão).
- **Configurações do Programa:** acessíveis daqui e do menu Ferramentas (cor principal e outras que surgirem).
- **Onde ficam os dados do programa:** a lista de recentes e as configurações do programa ficam em `dados\`, dentro da pasta do programa.

## 5. Tela de Projeto — barra superior

Da esquerda para a direita:

1. **Ícone + "Estúdio E4T 3DS"**, com o subtítulo "Tradução de jogos de Nintendo 3DS".
2. **Quatro abas:** Arquivos · Textos · Imagens · Áudios. As abas sem suporte no plugin ficam desativadas. No modo genérico, só Arquivos fica ativa.
3. **Indicador do jogo:** Title ID numa linha, nome do jogo na outra, e a bolinha verde/vermelha.
4. **Hora do último salvamento.**
5. **Botão Ferramentas** (menu suspenso; a organização de cada formato de texto é definida pelo plugin do jogo, com um formato padrão para os demais):
   - Extrair todos os textos (escolha de formato: TXT, JSON ou Planilha) / Importar todos os textos (o usuário indica o formato);
   - Extrair todos os áudios (WAV ou MP3) / Importar todos os áudios;
   - Exportar todas as imagens (PNG) / Importar todas as imagens;
   - Planilha .xlsx, só quando o plugin habilita;
   - Configurações → Configurações do Projeto · Configurações do Plugin · Configurações do Programa;
   - Fechar Projeto (volta para a Tela Inicial).
6. **Botão SALVAR**, com o comportamento descrito na seção 2.
7. **Ajuda (F1)** e **tema claro/escuro**.

**Configurações do Projeto:** as três pastas e "Verificar arquivos ao abrir", ativada por padrão. Durante a verificação aparece uma tela de andamento avisando que ela pode ser desativada em Ferramentas › Configurações › Configurações do Projeto.

**Configurações do Plugin:** definidas por cada plugin. Por exemplo, qual idioma é substituído pela tradução e quais servem de referência. O plugin define o padrão e o usuário pode mudar.

## 6. Abas

### Arquivos
- Árvore da ROM extraída à esquerda, marcando os arquivos alterados.
- Ao clicar num arquivo que tem módulo, aparece uma visualização com as funções daquele tipo:
  - texto: editar e salvar;
  - imagem: exportar original, importar editada e salvar;
  - áudio: ouvir, exportar e importar;
  - pacotes (ex.: `.arc`): mostram os arquivos de dentro.
- Arquivo desconhecido: visualizador hexadecimal.
- **Os dados são os mesmos das outras abas:** o que se edita aqui aparece em Textos, Imagens ou Áudios, e o contrário também vale. O "salvar" de um arquivo grava no projeto, e o Patch só é gerado pelo SALVAR da barra.

### Textos
- Sem os botões Extrair/Inserir ao lado do título.
- **1º menu suspenso:** grupos definidos pelo plugin (no ACNL, Conversas/Interface/Mural/Cartas; no Code of Princess, Falas/Interface/Nomes).
- **2º menu suspenso:** filtro definido pelo plugin (por arquivo, por personagem etc.).
- Busca; filtro por status (Todos / Pendentes / Traduzidos / Revisados).
- Idiomas de referência.
- Códigos de controle legíveis e destacados, com botões para inserir.
- Prévia do balão fornecida pelo plugin.
- Avisos de largura, de código faltando ou inválido e de caractere que não existe na fonte.
- Atalhos (Alt+↑/↓ etc.).
- **Fonte:** o plugin pode acrescentar ou redesenhar caracteres na fonte do jogo, como no Pokémon Black/White do E4T DS. Para o BCFNT a capacidade fica no módulo geral. Para fontes exclusivas, em um módulo dentro do plugin.
- A referência ao "PATCH antigo" deixa de existir, porque o patch existente passa a ser incorporado ao projeto.

### Imagens
- Mesmo padrão do ACNLWA e do Code of Princess:
  - grupos definidos pelo plugin;
  - original e editada lado a lado, com zoom e a prévia "No jogo";
  - importar o PNG arrastando ou escolhendo, com conferência do tamanho e aviso de perda de cor ou transparência;
  - exportar (uma textura ou todas do arquivo);
  - "Alternar": a original e a editada no mesmo lugar, para achar diferenças pequenas.
- **Status das imagens** (manuais): começam sem status; o usuário marca como **pendente** as que precisam de edição; ao importar a imagem editada o status vira **editada** sozinho; desfazer volta a pendente.
- Porcentagem = editadas ÷ (pendentes + editadas), no nome da aba (opção nas Configurações do Programa, a mesma das abas Textos e Áudios).

### Áudios
- Mesmo padrão do Code of Princess:
  - grupos definidos pelo plugin;
  - ouvir;
  - exportar em WAV ou MP3 (um áudio ou todos);
  - **dublagem**: importa .wav/.ogg/.mp3/.flac/.m4a, mostra as ondas do original e da dublagem, toca juntos ou separados, tem deslocamento em ms, volumes e "sincronia aprovada";
  - aviso quando a dublagem é muito mais longa que o original;
  - status pendente / dublado / aprovado, com filtro;
  - "ouvir como fica no jogo" (a dublagem já convertida para o formato do jogo).
- A dublagem é convertida na importação para a taxa e os canais do original; só o WAV convertido fica no `.e4t`.
- No SALVAR, cada dublagem é convertida para o formato do jogo e essa versão fica guardada: só o que mudou é convertido de novo.
- Na aba Arquivos, os arquivos de áudio têm o mesmo player e a mesma importação (funciona sem plugin).
- Recurso padrão para todos os jogos.

## 7. Módulos e plugins

### Módulos (`modulos\`)
Cada formato de arquivo tem um módulo que sabe **ler, modificar e recriar** aquele formato. A regra que vale para todos: remontar um arquivo sem alterações devolve exatamente os mesmos bytes.

Primeiros módulos gerais, vindos dos estúdios atuais:
- MSBT/UMSBT;
- DARC (`.arc`);
- OFS3 (pacote da Level-5);
- BCSAR (pacote de som: os CWAV dos arquivos de ondas, com o nome do banco);
- BCLYT (textos dos layouts; medidas dos painéis na aba Arquivos, editáveis: largura, altura, X/Y, fonte, espaços entre letras e linhas, posição do texto no painel e alinhamento das linhas; imagens e outros painéis: largura, altura e X/Y);
- LZ11;
- texturas do 3DS (ETC1, ETC1A4, RGBA4/5551/8, RGB565/8, LA/L/A…);
- BCLIM;
- BCFNT;
- CGFX/BCRES;
- SMDH;
- PNG;
- HCA (decodificar e codificar);
- CWAV/DSP-ADPCM;
- BCSTM (músicas em stream: ler e regravar no codec do original);
- MP3 (lamejs);
- XLSX;
- ZIP;
- hexadecimal.

**Onde fica cada módulo:** formatos padrão da Nintendo ou de motores conhecidos vão em `modulos\`. Formatos inventados por um só jogo ficam dentro do plugin dele.

### Plugins (`plugins\`)
- **Arquivo ou pasta:**
  - plugin simples: um único arquivo `plugins\<nome>.js`;
  - plugin com módulos próprios, prévia, códigos etc.: uma pasta `plugins\<nome>\` com um `plugin.js` principal.
- **Ligação com o jogo:** cada plugin declara os Title IDs que atende. Ao abrir um projeto, o programa escolhe o plugin pelo Title ID.
- **Modo genérico:** sem plugin, só a aba Arquivos funciona, usando os módulos pelo tipo de arquivo.
- **O que o plugin informa ao programa:**
  - nome, versão e recursos;
  - grupos e filtros de cada aba e onde ficam os arquivos;
  - módulo de cada arquivo;
  - códigos de controle;
  - prévia do balão;
  - quem fala;
  - fonte e alterações nela;
  - idiomas (o padrão);
  - suas próprias configurações;
  - se a planilha .xlsx aparece;
  - a parte da Ajuda específica do jogo.
- **Segurança:** o plugin nunca grava em disco direto. Ele devolve dados, e quem grava é o programa, sempre pela regra das pastas (seção 2).
- **Primeiros plugins:** Code of Princess (o primeiro, usado nos testes) e Animal Crossing: New Leaf – Welcome amiibo. Os detalhes de cada um serão definidos na hora de criá-lo. As traduções de teste dos estúdios antigos **não** serão migradas.
- **Jogos novos:** você pede, eu analiso os arquivos do jogo e crio os módulos e o plugin.

#### Plugin Animal Crossing: New Leaf – Welcome amiibo (etapa 8)
- Só a versão americana (Title ID `0004000000198E00`). O patch antigo de 2020 não é trazido: você o refaz à mão.
- **Textos:** `.umsbt` de `romfs\Script` e o teclado da tela de toque. Grupos Conversas (Talk), Interface (Str e teclado),
  Mural (Bbs), Cartas (MailN/MailR) e Outros. 2º menu: quem fala nas Conversas (personalidade ou personagem); o banco de
  texto nos outros grupos. Mensagens só com códigos ficam escondidas.
- Códigos legíveis do estúdio antigo; nome de quem fala automático (sem campo editável).
- **Idioma substituído** (Configurações do Plugin): inglês (padrão), espanhol ou francês — um só; ele é o "Original" da aba
  Textos e os outros dois ficam sem alteração, como referência.
- **Artigos dos itens** (opção B): o `{palavra:…}` dos nomes de itens vira a escolha *Artigo* (masculino, feminino, plurais,
  sem artigo); `Str\STR_Article` recebe os artigos em português na primeira abertura do projeto.
- **Prévia:** balão com a fonte `Garden_msg_size16` (a editada, se houver), 3 linhas, `{pagina}`, gênero/plural; o limite de
  largura vem da frase em Configurações do Plugin (antes, `Limite máximo do balão.txt`).
- **Exportação:** TXT único (bloco `#### banco` + uma fala por linha); JSON com personalidade, banco, id, original,
  tradução e status; planilha com uma aba por personalidade (Banco · ID · Original · Tradução · Status). ID = rótulo do
  banco ou `#posição`. Sem planilha .xlsx própria.
- **Imagens:** Interface, Minijogos, Outros .arc, Placas, Modelos 3D, Fontes e Ícone e banner (2º menu: pasta).
- **Áudios:** aba ativa com as músicas, jingles e efeitos em stream (BCSTM). O `GardenSound.bcsar` (efeitos e vozes) fica
  para depois.

#### Plugin Attack of the Friday Monsters! A Tokyo Tale (etapa 9)
- Só a versão americana (Title ID `00040000000E7600`). Jogo da Level-5: módulos gerais novos **OFS3**, **BCLYT** e **BCSAR**.
- Partes: 1) módulos OFS3 e BCLYT · 2) falas dos mapas · 3) os outros textos (episódios, dicas, cartas,
  interface dos layouts, code.bin) · 4) fonte com os caracteres do português e prévia do balão · 5) imagens e
  áudios · 6) sons curtos do kk.bcsar. O envio ao GitHub é feito só com o plugin concluído.
- **Falas:** roteiros de `romfs\gkk\map_gz\*.lz`. A mesma fala (rótulo) se repete em vários mapas: aparece uma vez e
  a tradução vale para todos (recurso geral `textos.chaveDe`). Grupos Episódios (0M/0E), Conversas extras (1E),
  Batalha de cartas (3E/3S). 2º menu: quem fala, pelo nome das placas A/B. Códigos `{balao}`, `{balao:N}`,
  `{2001}`, `{2003}`. Exportação pelo rótulo.
- **Outros textos (parte 3):** Dicas e tutorial (sys_data.lz; mesmos rótulos dos mapas), Títulos dos episódios,
  Fichas das cartas e Comentários na batalha (campos fixos, com limite), Interface (14 layouts; texto e sombra
  juntos; moldes de fora) e Sistema (code.bin; o que não cabe vai para uma área nova e o exheader é ajustado).
- **Fonte e prévia (parte 4):** a kk_KN_Font (duas cópias iguais) ganha as letras do português nas células do
  cirílico, compostas com o acento da própria fonte; ficam como imagens editadas (aba Imagens) e o SALVAR aponta
  os códigos (capacidade geral em `modulos\bcfnt.js`). Prévia com o balão, a placa de quem fala e avisos de
  largura (340 = caixa de 258 px), linhas (4; 3 nos comentários) e caracteres faltando. Ajuda com tabela dos grupos.
- **Imagens e áudios (parte 5):** Imagens em Interface, Placas de nomes, Batalha de cartas, Mapas, Personagens e
  Fonte; arquivos idênticos aparecem uma vez e a edição vale para todos (recurso geral "imagens repetidas"). Áudios:
  Narrações (ligadas às falas _N), Vozes, Músicas e Efeitos (BCSTM), e Efeitos curtos (os 62 CWAV do
  kk.bcsar; o anúncio da rua de comércio tem fala e fica em Vozes). Fora: imagens lv5 (IMGC, sobras do Guild02 que
  o jogo não carrega) e vídeos.

## 8. Estrutura do programa

```
E4T Studio 3DS\
  Iniciar.bat           só executa o programa
  LEIA-ME.md            instalação manual, uso e testes
  ESPECIFICACAO.md      este documento
  package.json · main.js · preload.js
  nucleo\               regra das pastas, arquivo .e4t, plugins, módulos, verificação, patch
  modulos\              formatos gerais
  plugins\              um arquivo ou uma pasta por jogo
  src\                  interface (Tela Inicial, Tela de Projeto, abas, configurações, ajuda)
  testes\               testes de cada módulo (ida e volta byte a byte) e das regras de pastas
  dados\                config.json e recentes.json (não vão para o GitHub)
  ferramentas\
    electron\           Electron portátil (todo o conteúdo do zip), extraído manualmente; fora do GitHub
```

## 9. Etapas de desenvolvimento

Cada etapa termina com um resumo para você aprovar. Erros e ajustes também. Depois da aprovação, o código vai para o GitHub.

1. **Esqueleto:**
   - `Iniciar.bat` + Electron portátil em `ferramentas\electron\`;
   - janela, tema e cor;
   - Tela Inicial (criar/abrir projeto, recentes, lista de plugins);
   - Configurações do Programa;
   - formato `.e4t` com salvamento automático e `.bak`;
   - leitura do Title ID, nome e ícone;
   - primeiro envio ao GitHub.
2. **Tela de Projeto:**
   - barra superior completa;
   - menu Ferramentas;
   - Configurações do Projeto e do Plugin;
   - SALVAR (gerar e apagar no Patch, bolinha);
   - incorporação do patch existente;
   - verificação ao abrir, com tela de andamento.
3. **Aba Arquivos + módulos gerais:** árvore, visualizadores, hexadecimal, modo genérico.
4. **Plugin Code of Princess — Textos:** code.bin + exheader, códigos, prévia, fonte.
5. **Aba Áudios:** padrão Code of Princess, com dublagem.
6. **Aba Imagens.**
7. **Ferramentas:** extrair/importar tudo (TXT/JSON/Planilha, WAV/MP3, PNG), planilha .xlsx, Ajuda F1.
8. **Plugin Animal Crossing: New Leaf – Welcome amiibo.**
9. **Plugin Attack of the Friday Monsters! A Tokyo Tale** (módulos OFS3, BCLYT e BCSAR, mensagens e imagens repetidas).
