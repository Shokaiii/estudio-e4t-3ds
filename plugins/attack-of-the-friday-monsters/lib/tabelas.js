// Tabelas de textos em campos de tamanho fixo do AotFM (UTF-16LE, terminadas em 0, o resto do campo zerado).
//   epsetting.dat (episode\episode.bin › epsetting.dat): títulos dos episódios
//     registros de 0xC0 bytes: u32 número · título em 0x50 bytes (até 39 caracteres) · dados do episódio
//   carddata.bin › 00.bin: fichas das cartas de monstro
//     16 registros de 0x640 bytes (o último vazio) = 5 campos de 0x140 bytes (até 159 caracteres):
//     tipo do monstro, nome, altura, peso e descrição (quebra de linha = \n)
//   carddata.bin › 25.bin: comentários dos adversários na batalha de cartas
//     65 grupos de 0xF10 bytes: u32 número do grupo + 12 bytes zerados, e 6 comentários de 0x280 bytes
//     (até 319 caracteres; o jogo usa ▼ para quebrar a linha)
// A tradução não pode passar do tamanho do campo.
'use strict';

const CAMPOS_CARTA = ['tipo', 'nome', 'altura', 'peso', 'descricao'];
const NOME_CAMPO = { tipo: 'Tipo do monstro', nome: 'Nome', altura: 'Altura', peso: 'Peso', descricao: 'Descrição' };

// definição de cada tabela: confere o arquivo e lista os campos { id, rotulo, ini, tam, info }
const TABELAS = {
  episodios: {
    nome: 'Títulos dos episódios (AotFM)', arquivo: /^epsetting\.dat$/, tam: 0x50,
    confere: (b) => b.length > 0 && b.length % 0xC0 === 0,
    campos(b) {
      const r = [];
      for (let o = 0; o < b.length; o += 0xC0) {
        const n = b.readUInt32LE(o);
        r.push({ id: 'EP' + String(n).padStart(2, '0'), rotulo: `Episódio ${n}`, ini: o + 4, tam: 0x50, info: { episodio: n } });
      }
      return r;
    },
  },
  cartas: {
    nome: 'Fichas das cartas (AotFM)', arquivo: /^00\.bin$/, tam: 0x140,
    confere: (b) => b.length === 16 * 0x640 + 1,
    campos(b) {
      const r = [];
      for (let c = 0; c < 16; c++) CAMPOS_CARTA.forEach((campo, k) => {
        r.push({ id: `C${String(c + 1).padStart(2, '0')}.${campo}`, rotulo: `Carta ${c + 1} · ${NOME_CAMPO[campo]}`, ini: c * 0x640 + k * 0x140, tam: 0x140,
          info: { carta: c + 1, campo, nomeCarta: lerCampo(b, c * 0x640 + 0x140, 0x140) } });
      });
      return r;
    },
  },
  comentarios: {
    nome: 'Comentários na batalha de cartas (AotFM)', arquivo: /^25\.bin$/, tam: 0x280,
    confere: (b) => b.length === 65 * 0xF10 && b.readUInt32LE(0) === 1 && b.readUInt32LE(64 * 0xF10) === 65,
    campos(b) {
      const r = [];
      for (let g = 0; g < 65; g++) {
        const n = b.readUInt32LE(g * 0xF10);
        for (let k = 0; k < 6; k++)
          r.push({ id: `G${String(n).padStart(2, '0')}.${k + 1}`, rotulo: `Grupo ${n} · ${k + 1}`, ini: g * 0xF10 + 0x10 + k * 0x280, tam: 0x280, info: { grupoComentario: n } });
      }
      return r;
    },
  },
};

function lerCampo(b, ini, tam) {
  let e = ini;
  while (e + 1 < ini + tam && (b[e] | b[e + 1])) e += 2;
  return b.toString('utf16le', ini, e);
}
function codificar(t, tam) {
  const s = String(t).replace(/\r\n?/g, '\n');
  for (const ch of s) {
    if (ch.codePointAt(0) > 0xFFFF) throw new Error(`o jogo não aceita o caractere ${ch}`);
    if (ch !== '\n' && ch.codePointAt(0) < 0x20) throw new Error('caractere de controle no texto');
  }
  const b = Buffer.from(s, 'utf16le');
  if (b.length + 2 > tam) throw new Error(`texto longo demais: até ${tam / 2 - 1} caracteres (tem ${s.length})`);
  return b;
}

function formato(chave) {
  const T = TABELAS[chave];
  return {
    id: 'tabela-aotfm-' + chave, nome: T.nome, tipo: 'texto',
    detectar: (nome, b) => T.arquivo.test(nome) && T.confere(b),
    ler(b) {
      return { entradas: T.campos(b).map(c => ({ id: c.id, rotulo: c.rotulo, texto: lerCampo(b, c.ini, c.tam), info: { ...c.info, tabela: chave, limite: c.tam / 2 - 1 } }))
        .filter(e => e.texto !== '') };
    },
    montar(b, traducoes) {
      const campos = new Map(T.campos(b).map(c => [c.id, c])), erros = [];
      const out = Buffer.from(b);
      for (const [id, t] of traducoes) {
        const c = campos.get(id);
        if (!c) { erros.push({ id, erro: 'o campo não existe' }); continue; }
        try {
          const bytes = codificar(t, c.tam);
          out.fill(0, c.ini, c.ini + c.tam); bytes.copy(out, c.ini);
        } catch (e) { erros.push({ id, erro: e.message }); }
      }
      return { buf: out, erros };
    },
    validar(texto) { try { codificar(texto, T.tam); return null; } catch (e) { return e.message; } },
  };
}

module.exports = { formatos: Object.keys(TABELAS).map(formato), lerCampo, TABELAS };
