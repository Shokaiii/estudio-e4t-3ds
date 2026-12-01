# Estúdio E4T 3DS — versão 0.1.0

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

## O que já funciona (etapa 1)

- **Tela Inicial**
  - *Abrir projeto existente* (botão, `Ctrl+O` ou arrastar o `.e4t` para a janela).
  - *Criar novo projeto* (`Ctrl+N`): escolha da pasta do jogo extraído, da pasta de patch e da pasta + nome
    do arquivo do projeto. O programa lê o **Title ID** do `exheader.bin`, o **nome e o ícone** do
    `exefs\icon.bin`, mostra se existe plugin para o jogo (ou se vai abrir no modo genérico), onde os
    arquivos vão ficar (`<patch>\<TitleID>\`) e quantos arquivos já existem lá.
  - *Abertos recentemente*: até 10 projetos, com ícone, nome, Title ID e último salvamento; os que não
    forem encontrados aparecem marcados e podem ser tirados da lista (✕).
  - *Plugins*: lista informativa dos plugins da pasta `plugins\` (e dos que não carregaram, com o motivo).
- **Configurações do Programa**: cor principal (8 cores prontas ou qualquer outra; padrão vermelho) e
  tema (automático, claro ou escuro). O botão da lua alterna claro/escuro.
- **Arquivo do projeto `.e4t`**: pacote ZIP com `projeto.json` e o ícone do jogo. Salvo sozinho a cada
  alteração; a versão anterior fica sempre em `<nome>.e4t.bak`.
- **Pasta que mudou de lugar**: ao abrir, se a pasta do jogo ou de patch não estiver mais onde estava, o
  programa pede para localizá-la (a pasta do jogo precisa ter o mesmo Title ID).
- **Tela de projeto provisória**: Title ID, nome, bolinha do patch, hora do último salvamento, as três
  pastas (com botão para abrir) e *Fechar projeto*. A Tela de Projeto completa é a etapa 2.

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
                      plugins.js (carrega plugins\), projeto.js (arquivo .e4t), zip.js (pacote)
modulos\              formatos gerais: png.js, smdh.js
plugins\              um arquivo .js ou uma pasta com plugin.js por jogo (veja plugins\LEIA-ME.md)
src\                  interface (index.html, estilo.css, app.js, ícone)
testes\               testar-nucleo.js
dados\                config.json, recentes.json e cache do Electron (fora do GitHub)
ferramentas\electron\ Electron portátil (fora do GitHub)
```

## Testes (para quem for mexer no código; precisa do Node.js)

```
node testes\testar-nucleo.js
```
Testa, numa pasta temporária: pacote ZIP, leitura do jogo (Title ID, nome, ícone), regra das pastas
(formato LayeredFS, bloqueios, gravar/apagar), arquivo `.e4t` (criar, salvar com `.bak`, salvamento
automático, pasta movida), configurações, recentes e plugins.

Atalhos de desenvolvimento: `Ctrl+R` recarrega a interface; `Ctrl+Shift+I` abre as ferramentas do desenvolvedor.
