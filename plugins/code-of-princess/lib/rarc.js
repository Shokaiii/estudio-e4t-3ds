// RARC1.00 — pacote de sons do Code of Princess (romfs\_spec_en\sound\*.rarc).
// Não é o RARC da Nintendo: é um formato próprio do jogo.
//   0x08 tamanho do arquivo · 0x10 número de posições na tabela · 0x20 tabela:
//   12 bytes por posição (deslocamento dos dados, tamanho, deslocamento do nome);
//   posições vazias ficam zeradas. Nomes em UTF-16 ("/HIME_148.dat"). Dados alinhados em 0x20.
// Cada arquivo é um CWAV (DSP-ADPCM). Veio do Estúdio Code of Princess (ferramentas\cwav.js).
'use strict';
const alinhar = (n, a) => Math.ceil(n / a) * a;

function lerRarc(buf) {
  if (buf.toString('latin1', 0, 8) !== 'RARC1.00') throw new Error('Não é um pacote RARC.');
  const n = buf.readUInt32LE(0x10), entradas = [];
  for (let i = 0; i < n; i++) {
    const o = 0x20 + i * 12, ini = buf.readUInt32LE(o), tam = buf.readUInt32LE(o + 4), pNome = buf.readUInt32LE(o + 8);
    if (!tam && !ini) continue;
    let e = pNome; while (e + 1 < buf.length && buf.readUInt16LE(e) !== 0) e += 2;
    const arquivo = buf.toString('utf16le', pNome, e).replace(/^\//, '');
    entradas.push({ slot: i, ini, tam, arquivo, nome: arquivo.replace(/\.[^.]*$/, '') });
  }
  return entradas;
}

// Troca os dados de algumas entradas (Map arquivo -> Buffer) e remonta o pacote.
function trocarNoRarc(buf, trocas) {
  const ents = lerRarc(buf).sort((a, b) => a.ini - b.ini);
  const inicioDados = Math.min(...ents.map(e => e.ini));
  const partes = [Buffer.from(buf.subarray(0, inicioDados))];
  let o = inicioDados;
  const novos = new Map();
  for (const e of ents) {
    const dados = trocas.get(e.arquivo) || buf.subarray(e.ini, e.ini + e.tam);
    const ini = alinhar(o, 0x20);
    if (ini > o) partes.push(Buffer.alloc(ini - o));
    partes.push(dados);
    novos.set(e.slot, { ini, tam: dados.length });
    o = ini + dados.length;
  }
  const fim = alinhar(o, 0x20);
  if (fim > o) partes.push(Buffer.alloc(fim - o));
  const out = Buffer.concat(partes);
  for (const [slot, v] of novos) { out.writeUInt32LE(v.ini, 0x20 + slot * 12); out.writeUInt32LE(v.tam, 0x20 + slot * 12 + 4); }
  out.writeUInt32LE(out.length, 0x08);
  return out;
}

// formato (conteiner) para a árvore de arquivos
const formato = {
  id: 'rarc-cop', nome: 'Pacote de sons RARC (Code of Princess)', tipo: 'conteiner', extensoes: ['.rarc'],
  detectar: (nome, b) => b.length >= 0x20 && b.toString('latin1', 0, 8) === 'RARC1.00',
  listar: (b) => lerRarc(b).map(e => ({ nome: e.arquivo, tamanho: e.tam })),
  extrair(b, nome) {
    const e = lerRarc(b).find(x => x.arquivo === nome);
    if (!e) throw new Error(`"${nome}" não está no pacote.`);
    return Buffer.from(b.subarray(e.ini, e.ini + e.tam));
  },
  substituir: (b, trocas) => trocarNoRarc(b, trocas),
};

module.exports = { lerRarc, trocarNoRarc, formato };
