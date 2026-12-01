# Plugins

Cada plugin ensina ao Estúdio E4T 3DS as particularidades de um jogo: onde ficam os textos, as imagens
e os áudios, quais módulos leem cada arquivo, códigos de controle, prévia do balão, idiomas etc.

- **Plugin de um arquivo só:** `plugins\<nome>.js`
- **Plugin com mais arquivos** (módulos próprios, prévia, códigos...): `plugins\<nome>\plugin.js`

O programa escolhe o plugin pelo **Title ID** do jogo. Sem plugin, o projeto abre no modo genérico
(só a aba Arquivos).

## O que um plugin pode declarar (até a etapa 2)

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

  // abas que o jogo usa (a aba Arquivos sempre existe). O conteúdo de cada uma é definido nas etapas 4–6.
  textos: { /* grupos, filtros, códigos, prévia, fonte... */ },
  audios: { /* ... */ },
  imagens: { /* ... */ },

  // menu Ferramentas
  ferramentas: { planilhaXlsx: true },

  // Configurações do Plugin (valem por projeto). tipos: 'opcoes', 'booleano', 'texto', 'numero'
  configuracoes: [
    { id: 'idioma', nome: 'Idioma substituído pela tradução', tipo: 'opcoes',
      opcoes: [{ valor: 'en', nome: 'Inglês' }, { valor: 'es', nome: 'Espanhol' }], padrao: 'en',
      descricao: 'O texto deste idioma é trocado pela tradução.' },
  ],
  aoMudarConfiguracao(id, valor, { projeto }) {},     // opcional

  // parte da Ajuda (F1) específica do jogo — texto simples, "\n" quebra a linha
  ajuda: [{ titulo: 'Códigos de controle', texto: '...' }],

  // módulos de formatos exclusivos deste jogo (têm prioridade sobre os de modulos\)
  modulos: [require('./modulos/rtx')],
};
```

## Contrato de um módulo de formato

```js
module.exports = {
  id: 'msbt', nome: 'Textos MSBT',
  detectar(rel, original) { return rel.endsWith('.msbt'); },     // rel = caminho no jogo ("romfs/...")
  // um arquivo que já estava na pasta de patch: guarda no projeto o que difere do original
  importarDoPatch({ rel, original, patch, projeto }) { /* projeto.definir(...) */ return true; },
  // recria o arquivo com as alterações do projeto; null = sem alterações (sai do patch)
  gerar({ rel, original, projeto }) { return Buffer.from(...); },
  // ida e volta (verificação ao abrir): ler e remontar sem alterar deve dar os mesmos bytes
  verificar({ rel, original }) { return null; /* ou o texto do problema */ },
};
```

Quando um módulo muda algo que muda o arquivo gerado, ele registra o arquivo em `projeto.dados.arquivos`
e chama `projeto.marcarPendente()` (a bolinha fica vermelha até o próximo SALVAR).

Um plugin ou módulo nunca grava em disco: ele devolve dados e quem grava é o programa, pela regra das pastas.
