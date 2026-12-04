// Testes da etapa 7: menu Ferramentas — extrair/importar todos os textos (TXT, JSON, planilha), áudios e
// imagens, a planilha .xlsx e o TXT do Code of Princess.
//   node testes\testar-ferramentas.js                       (só com arquivos de mentira)
//   node testes\testar-ferramentas.js "D:\...\Rom Extraida"  (também com o Code of Princess)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const C = require('./construtores');
const { Sessao } = require('../nucleo/sessao');
const pluginsLib = require('../nucleo/plugins');
const png = require('../modulos/lib/png');
const wav = require('../modulos/lib/wav');
const cw = require('../modulos/lib/cwav');
const { gravarXlsx, lerXlsx } = require('../modulos/lib/xlsx');

let ok = 0, falhas = 0;
const fila = [];
const teste = (nome, fn) => fila.push([nome, fn]);
const ROM = process.argv[2] || process.env.E4T_COP_ROM;
const nada = () => {};

// ---------------- jogo e plugin de mentira ----------------
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'e4t-ferr-'));
const TID = '0004000000888800';
const J = path.join(raiz, 'Jogo'), P = path.join(raiz, 'Patch'), PR = path.join(raiz, 'Projetos'), PL = path.join(raiz, 'plugins'), SAI = path.join(raiz, 'saida');
const escrever = (rel, dados) => { const p = path.join(J, ...rel.split('/')); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, dados); };
fs.mkdirSync(path.join(J, 'exefs'), { recursive: true });
const exh = Buffer.alloc(0x800); exh.writeBigUInt64LE(BigInt('0x' + TID), 0x200);
fs.writeFileSync(path.join(J, 'exheader.bin'), exh);
fs.writeFileSync(path.join(J, 'exefs', 'code.bin'), Buffer.alloc(100, 1));
escrever('romfs/msg/menu.msbt', C.msbt([{ rotulo: 'novo', texto: 'New game' }, { rotulo: 'sair', texto: 'Quit' }, { rotulo: 'linhas', texto: 'Line one\nLine two' }]));
escrever('romfs/msg/fala.msbt', C.msbt([{ rotulo: 'oi', texto: 'Hello!' }, { rotulo: 'tchau', texto: 'Bye.' }]));
escrever('romfs/ui/titulo.bclim', C.bclim(C.imagem(16, 8, 1)));
escrever('romfs/ui/botao.bclim', C.bclim(C.imagem(8, 8, 2)));
const seno = (n, taxa) => [Float32Array.from({ length: n }, (_, i) => 0.4 * Math.sin(i / 7) * Math.min(1, i / 100, (n - i) / 100))];
escrever('romfs/som/voz_a.bcwav', cw.montarCwav(seno(8000, 16000), 16000, false));
escrever('romfs/som/voz_b.bcwav', cw.montarCwav(seno(4000, 16000), 16000, false));
for (const d of [P, PR, PL, SAI]) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(path.join(PL, 'teste.js'), `module.exports = { id: 'teste', nome: 'Jogo de teste', titleIds: ['${TID}'],
  textos: { fontes: ['romfs/msg/menu.msbt', 'romfs/msg/fala.msbt'], grupos: [{ id: 'menu', nome: 'Menu' }, { id: 'fala', nome: 'Falas' }],
    grupoDe: (e) => e.vpath.includes('menu') ? 'menu' : 'fala' },
  imagens: { grupos: [{ id: 'ui', nome: 'Interface' }] },
  audios: { grupos: [{ id: 'voz', nome: 'Vozes' }], filtro: { nome: 'Personagem', todos: 'Todos' },
    catalogo: (ctx) => ctx.listar('romfs/som').map(f => ({ id: f, nome: f.replace(/\\.bcwav$/, ''), grupo: 'voz', filtro: 'Ana', vpaths: ['romfs/som/' + f] })) },
};`);
const S = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(PL), programa: 'teste' });
const F = () => S.ferramentas;

// ---------------- textos ----------------
teste('formatos padrão: TXT, JSON e planilha', async () => {
  S.criar({ pastaJogo: J, pastaPatch: P, pastaProjeto: PR, nome: 'Ferramentas' });
  assert.deepStrictEqual(F().formatosTexto().map(f => f.id), ['txt', 'json', 'planilha']);
});
teste('TXT padrão: blocos "####"; o que mudou vira tradução, o resto não mexe', async () => {
  const e = F().textosExportar({ formato: 'txt' });
  assert.strictEqual(e.quantidade, 5);
  let t = e.dados.toString('utf8');
  assert.match(t, /#### romfs\/msg\/menu\.msbt \| novo\r\nNew game/);
  t = t.replace('\r\nNew game\r\n', '\r\nNovo jogo\r\n').replace('Line one\r\nLine two', 'Linha um\r\nLinha dois');
  const p = F().textosPrevia({ formato: 'txt', conteudo: Buffer.from(t) });
  assert.deepStrictEqual([p.novas, p.alteradas, p.ignoradas, p.erros.length], [2, 0, 3, 0]);
  F().textosAplicar(p.mudancas);
  const l = S.textosListar().entradas;
  assert.strictEqual(l.find(x => x.id === 'novo').traducao, 'Novo jogo');
  assert.strictEqual(l.find(x => x.id === 'linhas').traducao, 'Linha um\nLinha dois');
  assert.strictEqual(l.find(x => x.id === 'sair').status, 'pendente');
});
teste('JSON: só um grupo; vazio não apaga; "revisado" vale se o texto não mudou', async () => {
  const e = F().textosExportar({ formato: 'json', escopo: 'menu' });
  const j = JSON.parse(e.dados.toString('utf8').replace(/^\uFEFF/, ''));
  assert.strictEqual(j.entradas.length, 3);
  assert.strictEqual(j.entradas[0].traducao, 'Novo jogo');
  j.entradas[0].status = 'Revisado';                       // mesmo texto, agora revisado
  j.entradas[1].traducao = 'Sair';                         // nova
  j.entradas[2].traducao = '';                             // vazio: não apaga "Linha um..."
  const p = F().textosPrevia({ formato: 'json', escopo: 'menu', conteudo: Buffer.from(JSON.stringify(j)) });
  assert.deepStrictEqual([p.novas, p.alteradas, p.ignoradas], [1, 1, 1]);
  F().textosAplicar(p.mudancas);
  const l = S.textosListar().entradas;
  assert.strictEqual(l.find(x => x.id === 'novo').status, 'revisado');
  assert.strictEqual(l.find(x => x.id === 'sair').traducao, 'Sair');
  assert.strictEqual(l.find(x => x.id === 'linhas').traducao, 'Linha um\nLinha dois');
});
teste('planilha: uma aba por grupo; editada fora (outra ferramenta) e importada', async () => {
  const e = F().textosExportar({ formato: 'planilha' });
  const abas = lerXlsx(e.dados);
  assert.deepStrictEqual(abas.map(a => a.nome), ['Menu', 'Falas']);
  assert.deepStrictEqual(abas[0].linhas[0], ['Arquivo', 'ID', 'Arquivo', 'Original', 'Tradução', 'Status']);
  // regrava como faria outro programa: muda a tradução de "oi" e põe um ID que não existe
  const falas = abas[1].linhas;
  falas[1][4] = 'Olá!'; falas.push(['romfs/msg/fala.msbt', 'naoexiste', '', '', 'x', '']);
  const b = gravarXlsx(abas.map(a => ({ nome: a.nome, colunas: a.linhas[0].map(t => ({ titulo: t })), linhas: a.linhas.slice(1) })));
  const p = F().textosPrevia({ formato: 'planilha', conteudo: b });
  assert.deepStrictEqual([p.novas, p.erros.length], [1, 1]);
  assert.match(p.erros[0], /não encontrada/);
  F().textosAplicar(p.mudancas);
  assert.strictEqual(S.textosListar().entradas.find(x => x.id === 'oi').traducao, 'Olá!');
});
teste('formato do plugin substitui o padrão (e pode ser desligado)', async () => {
  const m = S.plugin.modulo;
  m.textos.exportacao = { json: false, txt: { nome: 'TXT do jogo', extensao: 'txt', exportar: (es) => es.map(x => x.original).join('\n'), importar: (c, es) => c.split('\n').map((l, i) => ({ k: es[i].k, texto: l })) } };
  assert.deepStrictEqual(F().formatosTexto().map(f => f.nome), ['TXT do jogo', 'Planilha (.xlsx)']);
  const e = F().textosExportar({ formato: 'txt', escopo: 'fala' });
  assert.strictEqual(e.dados.toString('utf8').replace(/^\uFEFF/, ''), 'Hello!\nBye.');
  const p = F().textosPrevia({ formato: 'txt', escopo: 'fala', conteudo: Buffer.from('Hello!\nTchau.') });
  assert.deepStrictEqual([p.novas, p.ignoradas], [1, 1]);
  delete m.textos.exportacao;
});

// ---------------- imagens ----------------
teste('imagens: exportar (todas / só pendentes) e importar só as diferentes', async () => {
  S.imagensMarcar('romfs/ui/botao.bclim', [0], true);
  const pend = await F().imagensExportar({ pasta: path.join(SAI, 'pend'), quais: 'pendentes' }, nada);
  assert.deepStrictEqual([pend.feitos, fs.existsSync(path.join(SAI, 'pend', 'romfs', 'ui', 'botao.png'))], [1, true]);
  const todas = await F().imagensExportar({ pasta: path.join(SAI, 'img') }, nada);
  assert.strictEqual(todas.feitos, 2);
  // edita uma; a outra continua igual ao original
  const arq = path.join(SAI, 'img', 'romfs', 'ui', 'botao.png');
  const img = png.lerPng(fs.readFileSync(arq)); for (let k = 0; k < img.rgba.length; k += 4) img.rgba[k] = 255 - img.rgba[k];
  fs.writeFileSync(arq, png.gravarPng(img));
  fs.writeFileSync(path.join(SAI, 'img', 'perdida.png'), png.gravarPng(C.imagem(8, 8)));
  const p = await F().imagensPrevia({ pasta: path.join(SAI, 'img') }, nada);
  assert.deepStrictEqual([p.novas, p.iguais, p.naoReconhecidos], [1, 1, ['perdida.png']]);
  const a = await F().imagensAplicar(p.mudancas, nada);
  assert.strictEqual(a.feitas, 1);
  assert.strictEqual(S.imagensTexturas('romfs/ui/botao.bclim').texturas[0].status, 'editada');
  // exportar de novo e importar: tudo igual, nada muda
  await F().imagensExportar({ pasta: path.join(SAI, 'img2') }, nada);
  const p2 = await F().imagensPrevia({ pasta: path.join(SAI, 'img2') }, nada);
  assert.deepStrictEqual([p2.novas, p2.alteradas, p2.iguais], [0, 0, 2]);
});

// ---------------- áudios ----------------
teste('áudios: extrair originais e dublagens; importar liga pelo nome', async () => {
  const o = await F().audiosExportar({ pasta: path.join(SAI, 'aud'), qual: 'original', formato: 'wav' }, nada);
  assert.strictEqual(o.feitos, 2);
  assert.ok(fs.existsSync(path.join(SAI, 'aud', 'Vozes', 'Ana', 'voz_a.wav')));
  const d0 = await F().audiosExportar({ pasta: path.join(SAI, 'dub0'), qual: 'dublagem', formato: 'wav' }, nada);
  assert.strictEqual(d0.feitos, 0, 'sem dublagens ainda');
  const pasta = path.join(SAI, 'dublados', 'sub'); fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, 'VOZ_A.ogg'), Buffer.from('x'));
  fs.writeFileSync(path.join(pasta, 'outro.mp3'), Buffer.from('x'));
  fs.writeFileSync(path.join(pasta, 'leia.txt'), Buffer.from('x'));
  const p = F().audiosPrevia({ pasta: path.join(SAI, 'dublados') });
  assert.deepStrictEqual([p.ligados.map(x => x.nome), p.naoReconhecidos, p.novos], [['voz_a'], [path.join('sub', 'outro.mp3')], 1]);
  assert.deepStrictEqual([p.ligados[0].taxa, p.ligados[0].canais], [16000, 1]);
  // (a conversão é feita pela interface; aqui a dublagem entra direto)
  S.audioDublar(p.ligados[0].vpaths, wav.gravarWav({ canais: seno(6000, 16000), taxa: 16000 }), 'VOZ_A.ogg');
  assert.strictEqual(F().audiosPrevia({ pasta: path.join(SAI, 'dublados') }).substituidos, 1);
  const d = await F().audiosExportar({ pasta: path.join(SAI, 'dub'), qual: 'dublagem', formato: 'mp3' }, nada);
  assert.deepStrictEqual([d.feitos, fs.existsSync(path.join(SAI, 'dub', 'Vozes', 'Ana', 'voz_a.mp3'))], [1, true]);
});
teste('cancelar interrompe a exportação', async () => {
  let n = 0;
  const r = await F().audiosExportar({ pasta: path.join(SAI, 'canc'), qual: 'original', formato: 'wav' }, () => { if (++n === 1) F().cancelar(); });
  assert.strictEqual(r.cancelado, true); assert.ok(r.feitos < 2);
  S.fechar();
});

// ---------------- Code of Princess ----------------
if (ROM && fs.existsSync(path.join(ROM, 'exefs', 'code.bin'))) {
  const RP = path.join(raiz, 'COP-Patch'); fs.mkdirSync(RP);
  const SC = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(path.join(__dirname, '..', 'plugins')), programa: 'teste' });
  teste('COP: TXT com uma linha por mensagem, original; reconhece o grupo pelo número de linhas', async () => {
    SC.criar({ pastaJogo: ROM, pastaPatch: RP, pastaProjeto: PR, nome: 'COP-ferr' });
    const G = SC.ferramentas;
    assert.strictEqual(G.formatosTexto()[0].nome, 'TXT (uma linha por mensagem)');
    const e = G.textosExportar({ formato: 'txt', escopo: 'falas' });
    const linhas = e.dados.toString('utf8').replace(/^\uFEFF/, '').split('\r\n');
    assert.strictEqual(linhas.length, 1142 + 1);
    const k = linhas.findIndex((l, i) => i > 0 && l.includes('\\n'));
    assert.ok(k >= 0, 'quebra de linha vira \\n');
    linhas[k] = 'Primeira linha\\nSegunda linha';
    linhas[0] = 'Traduzido';
    const p = G.textosPrevia({ formato: 'txt', conteudo: Buffer.from(linhas.join('\r\n')) });          // escopo: reconhecer sozinho
    assert.deepStrictEqual([p.novas, p.ignoradas, p.erros.length], [2, 1140, 0], JSON.stringify([p.novas, p.ignoradas, p.alteradas, p.iguais, p.erros.slice(0,3)]));
    assert.ok(p.mudancas.some(m => m.texto === 'Primeira linha\nSegunda linha'));
    G.textosAplicar(p.mudancas);
    assert.throws(() => G.textosPrevia({ formato: 'txt', conteudo: Buffer.from(linhas.slice(5).join('\r\n')) }), /linhas/);
  });
  teste('COP: planilha da dublagem (uma aba por personagem)', async () => {
    const r = SC.ferramentas.planilhaPlugin();
    const abas = lerXlsx(r.dados);
    assert.ok(abas.length > 5);
    assert.deepStrictEqual(abas[0].linhas[0], ['ARQUIVO DE AUDIO', 'ARQUIVO DE TEXTO', 'TEXTO ORIGINAL', 'TEXTO TRADUZIDO']);
    const todas = abas.flatMap(a => a.linhas.slice(1));
    assert.ok(todas.some(l => l[3] === 'Traduzido'), 'a tradução aparece na planilha');
  });

  teste('COP: importar a planilha da dublagem (tradução achada pelo ARQUIVO DE TEXTO)', async () => {
    assert.strictEqual(SC.estado().plugin.ferramentas.planilhaImportar, true);
    const abas = lerXlsx(SC.ferramentas.planilhaPlugin().dados);
    // traduz duas linhas de abas diferentes e deixa uma linha de título em cima numa delas
    // (linhas de fala ainda sem tradução e cujo ID só aparece uma vez na planilha)
    const conta = new Map(); for (const a of abas) for (const l of a.linhas.slice(1)) if (l[1]) conta.set(l[1], (conta.get(l[1]) || 0) + 1);
    const livre = (l) => l[1] && !l[3] && conta.get(l[1]) === 1;
    const com = abas.filter(a => a.linhas.slice(1).some(livre));
    const a1 = com[0], a2 = com[1];
    const l1 = a1.linhas.slice(1).find(livre), l2 = a2.linhas.slice(1).find(livre);
    l1[3] = 'Fala importada da planilha'; l2[3] = 'Outra fala\nem duas linhas';
    const COL = ['ARQUIVO DE AUDIO', 'ARQUIVO DE TEXTO', 'TEXTO ORIGINAL', 'TEXTO TRADUZIDO'].map(t => ({ titulo: t }));
    const xl = gravarXlsx(abas.map(a => (a === a2 ? { nome: a.nome, colunas: [{ titulo: 'Planilha da dublagem' }, { titulo: '' }, { titulo: '' }, { titulo: '' }], linhas: a.linhas } : { nome: a.nome, colunas: COL, linhas: a.linhas.slice(1) })), 'teste');
    const p = SC.ferramentas.textosPrevia({ formato: 'planilha-plugin', conteudo: xl });
    assert.strictEqual(p.erros.length, 0, p.erros.join('; '));
    assert.strictEqual(p.novas, 2);
    SC.ferramentas.textosAplicar(p.mudancas);
    const L = SC.textosListar();
    assert.strictEqual(L.entradas.find(e => e.id === l1[1]).traducao, 'Fala importada da planilha');
    assert.strictEqual(L.entradas.find(e => e.id === l2[1]).traducao, 'Outra fala\nem duas linhas');
    assert.throws(() => SC.ferramentas.textosPrevia({ formato: 'planilha-plugin', conteudo: gravarXlsx([{ nome: 'x', colunas: [{ titulo: 'A' }], linhas: [['1']] }], 't') }), /ARQUIVO DE TEXTO/);
    SC.fechar();
  });
}

(async () => {
  for (const [nome, fn] of fila) {
    try { await fn(); ok++; console.log('  ok   ' + nome); }
    catch (e) { falhas++; console.log('  FALHOU ' + nome + '\n         ' + String(e.stack || e).split('\n').slice(0, 4).join('\n         ')); }
  }
  console.log(`\n${ok} ok, ${falhas} com falha`);
  try { S.fechar(); } catch {}
  fs.rmSync(raiz, { recursive: true, force: true });
  process.exit(falhas ? 1 : 0);
})();
