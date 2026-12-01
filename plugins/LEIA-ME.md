# Plugins

Cada plugin ensina ao Estúdio E4T 3DS as particularidades de um jogo: onde ficam os textos, as imagens
e os áudios, quais módulos leem cada arquivo, códigos de controle, prévia do balão, idiomas etc.

- **Plugin de um arquivo só:** `plugins\<nome>.js`
- **Plugin com mais arquivos** (módulos próprios, prévia, códigos...): `plugins\<nome>\plugin.js`

O programa escolhe o plugin pelo **Title ID** do jogo. Sem plugin, o projeto abre no modo genérico
(só a aba Arquivos).

## Campos obrigatórios (etapa 1)

```js
module.exports = {
  id: 'code-of-princess',                 // identificador único
  nome: 'Code of Princess',               // nome mostrado no programa
  versao: '1.0.0',
  titleIds: ['00040000000A2C00'],         // jogos atendidos (16 dígitos hexadecimais)
  recursos: ['Textos', 'Áudios', 'Imagens'],   // aparece na Tela Inicial
  descricao: 'EUA',                       // opcional
};
```

Os demais pontos (grupos e filtros das abas, módulos de cada arquivo, códigos, prévia, fonte, idiomas,
Configurações do Plugin, planilha .xlsx e Ajuda) entram junto com as abas, nas próximas etapas.

Um plugin nunca grava em disco: ele devolve dados e quem grava é o programa, pela regra das pastas.
