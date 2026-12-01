# Estúdio E4T 3DS — versão 0.2.0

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
  O conteúdo das abas chega nas próximas etapas (Arquivos 3, Textos 4, Áudios 5, Imagens 6).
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
                      verificação), sessao.js (o projeto aberto com seu plugin e módulos)
modulos\              formatos gerais: png.js, smdh.js
plugins\              um arquivo .js ou uma pasta com plugin.js por jogo (veja plugins\LEIA-ME.md)
src\                  interface (index.html, estilo.css, app.js, ícone)
testes\               testar-nucleo.js, testar-sessao.js
dados\                config.json, recentes.json e cache do Electron (fora do GitHub)
ferramentas\electron\ Electron portátil (fora do GitHub)
```

## Testes (para quem for mexer no código; precisa do Node.js)

```
node testes\testar-nucleo.js
node testes\testar-sessao.js
```
Testa, numa pasta temporária: pacote ZIP, leitura do jogo (Title ID, nome, ícone), regra das pastas
(formato LayeredFS, bloqueios, gravar/apagar), arquivo `.e4t` (criar, salvar com `.bak`, salvamento
automático, pasta movida), configurações, recentes e plugins. O `testar-sessao.js` usa um plugin e um
módulo de mentira para testar a incorporação do patch existente, o SALVAR (gravar, apagar, não mexer no
que é de fora), a verificação ao abrir, as Configurações do Projeto e do Plugin e o modo genérico.

Atalhos de desenvolvimento: `Ctrl+R` recarrega a interface; `Ctrl+Shift+I` abre as ferramentas do desenvolvedor.
