// Módulo UMSBT (pacote): o mesmo arquivo de mensagens em vários idiomas (usado pelo Animal Crossing).
// Começa com uma tabela de pares (início, tamanho), um por idioma; cada idioma é um MSBT completo.
// Na árvore aparece como idioma0.msbt, idioma1.msbt... (o plugin do jogo diz qual idioma é qual).
'use strict';

function abrir(b) {
  const primeiro = b.readUInt32LE(0);
  if (primeiro < 8 || primeiro > 0x400 || primeiro % 8 || primeiro > b.length) throw new Error('Tabela de idiomas do .umsbt inválida.');
  const slots = [];
  for (let p = 0, i = 0; p < primeiro; p += 8, i++) {
    const inicio = b.readUInt32LE(p), tamanho = b.readUInt32LE(p + 4);
    if (!inicio || !tamanho) continue;
    if (inicio + tamanho > b.length || b.toString('latin1', inicio, inicio + 8) !== 'MsgStdBn') throw new Error(`Idioma ${i} do .umsbt aponta para fora do arquivo.`);
    slots.push({ nome: `idioma${i}.msbt`, inicio, tamanho, p });
  }
  if (!slots.length) throw new Error('O .umsbt não tem nenhum idioma.');
  return { primeiro, slots };
}

module.exports = {
  id: 'umsbt', nome: 'Pacote de idiomas UMSBT', tipo: 'conteiner', extensoes: ['.umsbt'],
  detectar(nome, b) { if (!/\.umsbt$/i.test(nome) || b.length < 16) return false; try { abrir(b); return true; } catch { return false; } },
  listar: (b) => abrir(b).slots.map(s => ({ nome: s.nome, tamanho: s.tamanho })),
  extrair(b, nome) {
    const s = abrir(b).slots.find(x => x.nome === nome);
    if (!s) throw new Error('Não existe no pacote: ' + nome);
    return b.subarray(s.inicio, s.inicio + s.tamanho);
  },
  substituir(b, trocas) {
    const { slots } = abrir(b);
    for (const k of trocas.keys()) if (!slots.some(s => s.nome === k)) throw new Error('Não existe no pacote: ' + k);
    if (slots.every(s => !trocas.has(s.nome) || trocas.get(s.nome).length === s.tamanho)) {
      const out = Buffer.from(b);
      for (const s of slots) if (trocas.has(s.nome)) trocas.get(s.nome).copy(out, s.inicio);
      return out;
    }
    // remonta: tabela + idiomas na ordem original, cada um alinhado a 16 bytes (com o mesmo preenchimento)
    const ordem = slots.slice().sort((x, y) => x.inicio - y.inicio);
    const primeiroFim = ordem[0].inicio + ordem[0].tamanho;
    const encher = ordem.length > 1 && ordem[1].inicio > primeiroFim ? b[primeiroFim] : 0;
    const partes = [Buffer.from(b.subarray(0, ordem[0].inicio))];
    let pos = ordem[0].inicio;
    const tabela = partes[0];
    for (const s of ordem) {
      const pad = (16 - (pos % 16)) % 16;
      if (pad) { partes.push(Buffer.alloc(pad, encher)); pos += pad; }
      const d = trocas.has(s.nome) ? trocas.get(s.nome) : b.subarray(s.inicio, s.inicio + s.tamanho);
      tabela.writeUInt32LE(pos, s.p); tabela.writeUInt32LE(d.length, s.p + 4);
      partes.push(d); pos += d.length;
    }
    const fimOriginal = ordem[ordem.length - 1].inicio + ordem[ordem.length - 1].tamanho;
    if (b.length > fimOriginal) partes.push(Buffer.alloc((16 - (pos % 16)) % 16, encher));
    return Buffer.concat(partes);
  },
};
