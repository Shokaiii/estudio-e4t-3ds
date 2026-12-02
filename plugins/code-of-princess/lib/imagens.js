// Formatos de imagem do Code of Princess (formatos próprios do jogo). Veio do Estúdio Code of
// Princess (ferramentas\imagens.js), adaptado para o contrato de módulo 'imagem'.
//
//   *.rtx                  RTEX — uma textura (interface: RGBA4444; efeitos: ETC1A4)
//   *.rani / *.aniproj     RANI — animação com várias texturas (quadros):
//                          RGBA4444 (interface, retratos) ou paleta 8 bits com RLE (personagens, cenas)
//   *.rmdl                 RMDL — modelo do cenário; texturas ETC1A4
//
// Tabela de texturas (RANI/RMDL), 20 bytes por textura:
//   u32 deslocamento, u32 tamanho, u16 formato, u16 0x10, u16 largura, u16 altura, u32 bytes por linha
//   RANI: tabela em u32@0x10; a paleta (formato 0x78) fica em u32@0x28:
//         12 bytes de cabeçalho (u16@+8 = número de cores) + cores RGBA4444 (compartilhada por todos os quadros).
//   RMDL: tabela em u32@0x1C.
// Quadros que apontam para os mesmos dados aparecem uma vez só (igualA / iguais): a edição vale para todos.
'use strict';
const tx = require('./textura');

// nomes no padrão do programa (os avisos e a descrição do formato usam estes nomes)
const NOME = { 0x000D: 'RGBA4', 0x1002: 'ETC1A4', 0x0078: 'Paleta 8 bits' };

function tabela(buf, nomeBase) {
  const magia = buf.toString('latin1', 0, 4), tamanho = buf.length;
  if (magia === 'RTEX') {
    return { tipo: 'RTEX', tamanho, texturas: [{ i: 0, nome: nomeBase, W: buf.readUInt16LE(8), H: buf.readUInt16LE(10), fmt: buf.readUInt16LE(0x18), off: buf.readUInt32LE(0x10), tam: buf.readUInt32LE(0x14) }] };
  }
  const posTab = magia === 'RANI' ? buf.readUInt32LE(0x10) : buf.readUInt32LE(0x1C);
  if (posTab + 4 > tamanho) return { tipo: magia, tamanho, texturas: [] };
  const n = buf.readUInt32LE(posTab);
  if (!n || n > 100000 || posTab + 4 + n * 20 > tamanho) return { tipo: magia, tamanho, texturas: [] };
  const dig = n > 999 ? 4 : 3, texturas = [], porOff = new Map();
  for (let i = 0; i < n; i++) {
    const o = posTab + 4 + i * 20;
    const e = { i, nome: `${nomeBase}_${String(i).padStart(dig, '0')}`, off: buf.readUInt32LE(o), tam: buf.readUInt32LE(o + 4), fmt: buf.readUInt16LE(o + 8), W: buf.readUInt16LE(o + 12), H: buf.readUInt16LE(o + 14) };
    if (porOff.has(e.off)) { e.igualA = porOff.get(e.off); texturas[e.igualA].iguais = (texturas[e.igualA].iguais || 0) + 1; }
    else porOff.set(e.off, i);
    texturas.push(e);
  }
  let paleta = null;
  if (magia === 'RANI' && texturas.some(e => e.fmt === 0x78)) {
    const pp = buf.readUInt32LE(0x28);
    if (pp + 12 <= tamanho) {
      const nc = Math.min(256, buf.readUInt16LE(pp + 8) || 256);
      paleta = { pos: pp + 12, cores: Array.from({ length: nc }, (_, k) => buf.readUInt16LE(pp + 12 + k * 2)) };
    }
  }
  return { tipo: magia, tamanho, posTab, texturas, paleta };
}

function problemaDe(e, tab) {
  if (!tx.FORMATOS[e.fmt]) return 'formato ' + tx.nomeFormato(e.fmt) + ' não suportado';
  if (e.W % 8 || e.H % 8 || !e.W || !e.H) return `tamanho ${e.W}×${e.H} não é múltiplo de 8`;
  if (e.fmt === 0x78 && !tab.paleta) return 'paleta não encontrada';
  const esperado = e.fmt === 0x78 ? null : e.W * e.H * tx.FORMATOS[e.fmt].bpp;
  if (esperado && e.tam < esperado) return 'tamanho dos dados não confere';
  if (e.off + e.tam > tab.tamanho) return 'dados fora do arquivo';
  return null;
}

function decodificar(d, e, tab) {
  if (e.fmt === 0x000D) return tx.decodificarRgba4(d, e.W, e.H);
  if (e.fmt === 0x1002) return tx.decodificarEtc1a4(d, e.W, e.H);
  if (e.fmt === 0x0078) return tx.decodificarPaleta(d, e.W, e.H, tab.paleta.cores);
  throw new Error('Formato não suportado: ' + tx.nomeFormato(e.fmt));
}
const comoImg = (u8, W, H) => ({ W, H, rgba: Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength) });

// Aplica as imagens editadas sobre o arquivo original. edicoes: [{ e, rgba }]
function remontar(original, tab, edicoes) {
  let buf = Buffer.from(original);
  const anexos = [];
  let fimAnexo = buf.length;
  for (const { e, rgba } of edicoes) {
    if (e.fmt === 0x000D) { tx.codificarRgba4(rgba, e.W, e.H).copy(buf, e.off); continue; }
    if (e.fmt === 0x1002) { tx.codificarEtc1a4(rgba, e.W, e.H, original.subarray(e.off, e.off + e.tam)).dados.copy(buf, e.off); continue; }
    if (e.fmt === 0x0078) {
      const r = tx.codificarPaleta(rgba, e.W, e.H, tab.paleta.cores);
      const mesmos = tab.texturas.filter(t => t.off === e.off);          // quadros que usam os mesmos dados
      let off = e.off;
      if (r.dados.length > e.tam) {          // não cabe no lugar: vai para o fim do arquivo
        off = (fimAnexo + 3) & ~3;
        anexos.push({ off, dados: r.dados });
        fimAnexo = off + r.dados.length;
      } else {
        r.dados.copy(buf, off);
        buf.fill(0, off + r.dados.length, off + e.tam);
      }
      for (const t of mesmos) {
        const pe = tab.posTab + 4 + t.i * 20;
        buf.writeUInt32LE(off, pe); buf.writeUInt32LE(r.dados.length, pe + 4);
      }
      continue;
    }
    throw new Error('Formato não suportado: ' + tx.nomeFormato(e.fmt));
  }
  if (anexos.length) {
    const novoTam = (fimAnexo + 0x3FF) & ~0x3FF;          // os arquivos originais terminam alinhados em 0x400
    const novo = Buffer.alloc(novoTam);
    buf.copy(novo);
    for (const a of anexos) a.dados.copy(novo, a.off);
    if (novo.readUInt32LE(8) === original.length) novo.writeUInt32LE(novoTam, 8);          // u32@0x08 = tamanho do arquivo
    buf = novo;
  }
  return buf;
}

function criarFormato({ id, nome, magias, extensoes }) {
  return {
    id, nome, tipo: 'imagem', extensoes,
    detectar: (n, b) => b.length >= 0x30 && magias.includes(b.toString('latin1', 0, 4)) && (n === undefined || extensoes.some(x => String(n).toLowerCase().endsWith(x))),
    abrir(b, nomeArquivo) {
      const base = String(nomeArquivo || 'textura').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '');
      const tab = tabela(b, base);
      const texturas = tab.texturas.map(e => {
        const t = { i: e.i, nome: e.nome, W: e.W, H: e.H, formato: NOME[e.fmt] || tx.nomeFormato(e.fmt), e };
        const p = problemaDe(e, tab); if (p) t.problema = p;
        if (e.igualA != null) t.igualA = e.igualA;
        if (e.iguais) t.iguais = e.iguais;
        if (e.fmt === 0x78) t.detalhe = `paleta do arquivo com ${tab.paleta ? tab.paleta.cores.length : 0} cores`;
        return t;
      });
      return { buf: b, tab, texturas };
    },
    ler: (ctx, t) => comoImg(decodificar(ctx.buf.subarray(t.e.off, t.e.off + t.e.tam), t.e, ctx.tab), t.W, t.H),
    montar(ctx, trocas) {
      const edicoes = [];
      for (const [i, img] of trocas) {
        const t = ctx.texturas[i]; if (!t || t.problema) continue;
        const antes = decodificar(ctx.buf.subarray(t.e.off, t.e.off + t.e.tam), t.e, ctx.tab);
        if (Buffer.from(antes.buffer, antes.byteOffset, antes.byteLength).equals(Buffer.from(img.rgba))) continue;   // igual ao original: não mexe
        edicoes.push({ e: t.e, rgba: img.rgba });
      }
      return remontar(ctx.buf, ctx.tab, edicoes);
    },
    // como a imagem fica no jogo (passando pelo formato da textura)
    simular(ctx, t, img) {
      const e = t.e;
      if (e.fmt === 0x000D) return comoImg(tx.decodificarRgba4(tx.codificarRgba4(img.rgba, e.W, e.H), e.W, e.H), e.W, e.H);
      if (e.fmt === 0x1002) return comoImg(tx.decodificarEtc1a4(tx.codificarEtc1a4(img.rgba, e.W, e.H, ctx.buf.subarray(e.off, e.off + e.tam)).dados, e.W, e.H), e.W, e.H);   // os blocos que não mudaram ficam como no original
      const r = tx.codificarPaleta(img.rgba, e.W, e.H, ctx.tab.paleta.cores);
      return comoImg(tx.decodificarPaleta(r.dados, e.W, e.H, ctx.tab.paleta.cores), e.W, e.H);
    },
    avisos(ctx, t, img) {
      const e = t.e, a = [];
      if (e.fmt === 0x0078) {
        const r = tx.codificarPaleta(img.rgba, e.W, e.H, ctx.tab.paleta.cores);
        if (r.aproximados) a.push(`${r.aproximados} pixels têm cores que não existem na paleta do arquivo (${ctx.tab.paleta.cores.length} cores, compartilhada por todos os quadros): eles viram a cor mais próxima. Confira a prévia "No jogo".`);
      }
      if (t.iguais) a.push(`Esta imagem é usada em ${t.iguais + 1} quadros da animação: a edição vale para todos.`);
      return a;
    },
  };
}

const formatos = [
  criarFormato({ id: 'rtex-cop', nome: 'Textura RTEX (Code of Princess)', magias: ['RTEX'], extensoes: ['.rtx'] }),
  criarFormato({ id: 'rani-cop', nome: 'Animação RANI (Code of Princess)', magias: ['RANI'], extensoes: ['.rani', '.aniproj'] }),
  criarFormato({ id: 'rmdl-cop', nome: 'Modelo RMDL (Code of Princess)', magias: ['RMDL'], extensoes: ['.rmdl'] }),
];

module.exports = { formatos, tabela, remontar };
