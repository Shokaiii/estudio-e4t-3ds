// Testes da etapa 3: módulos gerais (LZ11, DARC, UMSBT, MSBT, BCLIM) e a aba Arquivos
// (abrir, editar texto e imagem, desfazer, SALVAR, incorporação do patch existente e verificação).
//   node testes\testar-arquivos.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const C = require('./construtores');
const { Sessao } = require('../nucleo/sessao');
const pluginsLib = require('../nucleo/plugins');
const png = require('../modulos/lib/png');
const lz = require('../modulos/lib/lz11');
const msbtMod = require('../modulos/msbt');
const darcMod = require('../modulos/darc');
const bclimMod = require('../modulos/bclim');
const umsbtMod = require('../modulos/umsbt');
const T = require('../modulos/lib/texturas');

let ok = 0, falhas = 0;
const fila = [];
const teste = (nome, fn) => fila.push([nome, fn]);

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'e4t-arquivos-'));
const TID = '0004000000086200';
const J = path.join(raiz, 'Jogo'), P = path.join(raiz, 'Patch'), PR = path.join(raiz, 'Projetos');
const T_ = (...p) => path.join(P, TID, ...p);
const escrever = (rel, dados) => { const p = path.join(J, ...rel.split('/')); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, dados); };

// ---------- arquivos do jogo de mentira ----------
const MENSAGENS = [{ rotulo: 'ola', texto: 'Hello!' }, { rotulo: 'tchau', texto: 'Bye.' }, { rotulo: 'nome', texto: 'Princess' }];
const COM_CODIGO = { rotulo: 'cor', raw: Buffer.concat([Buffer.from('A ', 'utf16le'), Buffer.from([0x0E, 0, 0, 0, 3, 0, 4, 0, 0xFF, 0, 0, 0]), Buffer.from('red', 'utf16le'), Buffer.from([0x0F, 0, 0, 0, 3, 0]), Buffer.from(' word', 'utf16le'), Buffer.alloc(2)]) };
const IMG = C.imagem(16, 8, 3);
const menuArc = C.darc([{ nome: 'botao.bclim', dados: C.bclim(IMG, 'RGBA8') }, { nome: 'texto.msbt', dados: C.msbt([...MENSAGENS, COM_CODIGO]) }, { nome: 'layout.bclyt', dados: Buffer.from('FLYT layout de mentira') }]);
fs.mkdirSync(path.join(J, 'exefs'), { recursive: true });
const exh = Buffer.alloc(0x800); exh.writeBigUInt64LE(BigInt('0x' + TID), 0x200);
fs.writeFileSync(path.join(J, 'exheader.bin'), exh);
fs.writeFileSync(path.join(J, 'exefs', 'code.bin'), Buffer.alloc(300, 1));
escrever('romfs/Layout/menu.arc', C.lz11(menuArc));
escrever('romfs/Message/a.msbt', C.msbt(MENSAGENS));
escrever('romfs/Message/b.umsbt', C.umsbt([C.msbt(MENSAGENS), C.msbt([{ rotulo: 'ola', texto: '¡Hola!' }, { rotulo: 'tchau', texto: 'Adiós.' }, { rotulo: 'nome', texto: 'Princesa' }])]));
escrever('romfs/Data/x.bin', Buffer.from([1, 2, 3, 4]));
fs.mkdirSync(P); fs.mkdirSync(PR);

const plugins = pluginsLib.criar(path.join(raiz, 'sem-plugins'));
const S = new Sessao({ raiz: path.join(__dirname, '..'), plugins, programa: '0.3.0' });

// lê um arquivo do patch e abre pacote/compressão
const lerPatch = (rel) => fs.readFileSync(T_(...rel.split('/')));
const msgs = (b) => Object.fromEntries(msbtMod.ler(b).entradas.map(e => [e.id, e.texto]));

// ---------------- módulos sozinhos ----------------
teste('MSBT: lê rótulos, textos e códigos; remonta igual', async () => {
  const b = C.msbt([...MENSAGENS, COM_CODIGO]);
  const l = msbtMod.ler(b).entradas;
  assert.deepStrictEqual(l.map(e => e.id), ['ola', 'tchau', 'nome', 'cor']);
  assert.strictEqual(l[3].texto, 'A {0.3:FF000000}red{/0.3} word');
  assert.ok(msbtMod.montar(b, new Map(l.map(e => [e.id, e.texto]))).buf.equals(b));
  assert.match(msbtMod.validar('abc {0.3'), /solto/);
  assert.match(msbtMod.validar('{0.3:F}'), /par/);
  assert.strictEqual(msbtMod.validar('Olá {0.3:FF000000}vermelho{/0.3}'), null);
});
teste('MSBT: texto maior e menor', async () => {
  const b = C.msbt(MENSAGENS);
  const r = msbtMod.montar(b, new Map([['ola', 'Olá, tudo bem com você?'], ['tchau', 'Até']]));
  assert.deepStrictEqual(msgs(r.buf), { ola: 'Olá, tudo bem com você?', tchau: 'Até', nome: 'Princess' });
  assert.strictEqual(r.buf.readUInt32LE(0x12), r.buf.length);
});
teste('LZ11: reconhece só compressão válida', async () => {
  const lzMod = require('../modulos/lz11');
  assert.ok(lzMod.detectar('x', C.lz11(menuArc)));
  assert.ok(lzMod.abrir(C.lz11(menuArc)).equals(menuArc));
  assert.ok(!lzMod.detectar('x', Buffer.from([0x11, 1, 2, 3, 4, 5, 6, 7, 8])));
  assert.ok(!lzMod.detectar('x', menuArc));
});
teste('DARC: lista, extrai e troca (mesmo tamanho e tamanho diferente)', async () => {
  assert.deepStrictEqual(darcMod.listar(menuArc).map(x => x.nome), ['botao.bclim', 'texto.msbt', 'layout.bclyt']);
  assert.ok(darcMod.substituir(menuArc, new Map()).equals(menuArc));
  const novoTexto = C.msbt([{ rotulo: 'ola', texto: 'Um texto bem maior que o original para mudar o tamanho' }]);
  const out = darcMod.substituir(menuArc, new Map([['texto.msbt', novoTexto]]));
  assert.ok(darcMod.extrair(out, 'texto.msbt').equals(novoTexto));
  assert.ok(darcMod.extrair(out, 'botao.bclim').equals(darcMod.extrair(menuArc, 'botao.bclim')));
  assert.ok(darcMod.extrair(out, 'layout.bclyt').equals(darcMod.extrair(menuArc, 'layout.bclyt')));
  for (const n of ['botao.bclim', 'texto.msbt', 'layout.bclyt']) assert.strictEqual(out.indexOf(darcMod.extrair(out, n)) % 0x80, 0);
  assert.strictEqual(out.readUInt32LE(0x0C), out.length);
});
teste('UMSBT: idiomas como arquivos; troca um idioma com tamanho diferente', async () => {
  const b = fs.readFileSync(path.join(J, 'romfs/Message/b.umsbt'));
  assert.deepStrictEqual(umsbtMod.listar(b).map(x => x.nome), ['idioma0.msbt', 'idioma1.msbt']);
  const novo = msbtMod.montar(umsbtMod.extrair(b, 'idioma0.msbt'), new Map([['ola', 'Olá, mundo grande!']])).buf;
  const out = umsbtMod.substituir(b, new Map([['idioma0.msbt', novo]]));
  assert.strictEqual(msgs(umsbtMod.extrair(out, 'idioma0.msbt')).ola, 'Olá, mundo grande!');
  assert.strictEqual(msgs(umsbtMod.extrair(out, 'idioma1.msbt')).ola, '¡Hola!');
});
teste('BCLIM: lê e troca a textura', async () => {
  const b = C.bclim(IMG, 'RGBA8');
  const ctx = bclimMod.abrir(b);
  assert.deepStrictEqual([ctx.texturas[0].W, ctx.texturas[0].H, ctx.texturas[0].formato], [16, 8, 'RGBA8']);
  assert.ok(bclimMod.ler(ctx, ctx.texturas[0]).rgba.equals(IMG.rgba));
  const nova = C.imagem(16, 8, 99);
  const out = bclimMod.montar(ctx, new Map([[0, nova]]));
  assert.strictEqual(out.length, b.length);
  assert.ok(bclimMod.ler(bclimMod.abrir(out), bclimMod.abrir(out).texturas[0]).rgba.equals(nova.rgba));
});

// ---------------- aba Arquivos ----------------
teste('lista os arquivos do jogo, com o que vai ou não para o patch', async () => {
  S.criar({ pastaJogo: J, pastaPatch: P, pastaProjeto: PR, nome: 'Teste' });
  const l = S.arquivosListar();
  assert.deepStrictEqual(l.arquivos.map(a => a.rel), ['exefs/code.bin', 'exheader.bin', 'romfs/Data/x.bin', 'romfs/Layout/menu.arc', 'romfs/Message/a.msbt', 'romfs/Message/b.umsbt']);
  assert.ok(l.arquivos.every(a => a.patchavel));
  assert.ok(l.extensoesConteiner.includes('.arc') && l.extensoesConteiner.includes('.umsbt'));
});
teste('abre um pacote comprimido e mostra o que tem dentro', async () => {
  const a = S.arquivoAbrir('romfs/Layout/menu.arc');
  assert.deepStrictEqual(a.envelopes, ['Compressão LZ11']);
  assert.strictEqual(a.formato.id, 'darc');
  assert.deepStrictEqual(a.filhos.map(f => f.vpath), ['romfs/Layout/menu.arc::botao.bclim', 'romfs/Layout/menu.arc::texto.msbt', 'romfs/Layout/menu.arc::layout.bclyt']);
  assert.strictEqual(S.arquivoAbrir('romfs/Layout/menu.arc::layout.bclyt').formato, null);       // desconhecido: hexadecimal
  const h = S.arquivoBytes('romfs/Layout/menu.arc::layout.bclyt', 0, 4);
  assert.strictEqual(Buffer.from(h.dados).toString(), 'FLYT');
});
teste('edita texto dentro do pacote; erro de código não é guardado', async () => {
  const v = 'romfs/Layout/menu.arc::texto.msbt';
  const r = S.textoSalvar(v, { ola: 'Olá!', cor: 'Uma {0.3:FF000000}palavra{/0.3} vermelha', nome: 'Princess', tchau: 'Tchau {0.3' });
  assert.strictEqual(r.salvas, 3);
  assert.strictEqual(r.erros.length, 1); assert.strictEqual(r.erros[0].id, 'tchau');
  assert.strictEqual(r.estado.patch.pendente, true);
  const e = r.arquivo.texto.entradas;
  assert.strictEqual(e.find(x => x.id === 'ola').traducao, 'Olá!');
  // igual ao original continua sendo tradução (nomes, "..."): fica guardada e marcada como traduzida
  assert.strictEqual(e.find(x => x.id === 'nome').traducao, 'Princess');
  assert.strictEqual(e.find(x => x.id === 'nome').status, 'traduzido');
  assert.ok(S.arquivoAbrir('romfs/Layout/menu.arc').editado);
});
teste('importa imagem dentro do pacote; tamanho errado é recusado', async () => {
  const v = 'romfs/Layout/menu.arc::botao.bclim';
  assert.throws(() => S.imagemImportar(v, 0, png.gravarPng(C.imagem(8, 8))), /16×8/);
  const nova = C.imagem(16, 8, 50);
  const r = S.imagemImportar(v, 0, png.gravarPng(nova));
  assert.strictEqual(r.arquivo.imagem.texturas[0].editada, true);
  assert.ok(png.lerPng(S.imagemPng(v, 0, 'editada')).rgba.equals(nova.rgba));
  assert.ok(png.lerPng(S.imagemPng(v, 0, 'original')).rgba.equals(IMG.rgba));
});
teste('SALVAR: remonta pacote comprimido com texto e imagem novos', async () => {
  const r = (await S.salvarPatch());
  assert.deepStrictEqual(r.gravados, ['romfs/Layout/menu.arc']);
  assert.deepStrictEqual(r.erros, []);
  const arc = lz.descomprimir(lerPatch('romfs/Layout/menu.arc'));
  const m = msgs(darcMod.extrair(arc, 'texto.msbt'));
  assert.strictEqual(m.ola, 'Olá!'); assert.strictEqual(m.cor, 'Uma {0.3:FF000000}palavra{/0.3} vermelha'); assert.strictEqual(m.tchau, 'Bye.');
  const ctx = bclimMod.abrir(darcMod.extrair(arc, 'botao.bclim'));
  assert.ok(bclimMod.ler(ctx, ctx.texturas[0]).rgba.equals(C.imagem(16, 8, 50).rgba));
  assert.ok(darcMod.extrair(arc, 'layout.bclyt').equals(Buffer.from('FLYT layout de mentira')));
  assert.strictEqual(r.estado.patch.pendente, false);
});
teste('edita um idioma do .umsbt e um .msbt solto', async () => {
  S.textoSalvar('romfs/Message/b.umsbt::idioma0.msbt', { ola: 'Oi, tudo bem?' });
  S.textoSalvar('romfs/Message/a.msbt', { nome: 'Princesa' });
  const r = (await S.salvarPatch());
  assert.deepStrictEqual(r.gravados.sort(), ['romfs/Message/a.msbt', 'romfs/Message/b.umsbt']);
  const b = lerPatch('romfs/Message/b.umsbt');
  assert.strictEqual(msgs(umsbtMod.extrair(b, 'idioma0.msbt')).ola, 'Oi, tudo bem?');
  assert.strictEqual(msgs(umsbtMod.extrair(b, 'idioma1.msbt')).ola, '¡Hola!');
  assert.strictEqual(msgs(lerPatch('romfs/Message/a.msbt')).nome, 'Princesa');
});
teste('verificação ao abrir passa (ida e volta dos arquivos editados)', async () => {
  const r = await S.verificar();
  assert.deepStrictEqual(r.problemas, []);
});
teste('desfazer: o arquivo volta ao original e sai do patch', async () => {
  S.desfazerArquivo('romfs/Message/a.msbt');
  const r = S.imagemDesfazer('romfs/Layout/menu.arc::botao.bclim', 0);
  assert.strictEqual(r.arquivo.imagem.texturas[0].editada, false);
  const s = (await S.salvarPatch());
  assert.deepStrictEqual(s.apagados, ['romfs/Message/a.msbt']);
  assert.deepStrictEqual(s.gravados, ['romfs/Layout/menu.arc']);          // ainda tem o texto
  S.desfazerArquivo('romfs/Layout/menu.arc');
  assert.deepStrictEqual((await S.salvarPatch()).apagados, ['romfs/Layout/menu.arc']);
  assert.ok(!fs.existsSync(T_('romfs', 'Layout')));
});
teste('a edição fica guardada no .e4t e volta ao reabrir', async () => {
  const arq = S.projeto.arquivo;
  S.fechar(); S.abrir(arq);
  const e = S.arquivoAbrir('romfs/Message/b.umsbt::idioma0.msbt').texto.entradas;
  assert.strictEqual(e.find(x => x.id === 'ola').traducao, 'Oi, tudo bem?');
  assert.strictEqual(e.find(x => x.id === 'ola').status, 'traduzido');
});
teste('incorpora um patch feito antes: textos e imagens viram edições; o resto fica intocado', async () => {
  S.fechar();
  const P2 = path.join(raiz, 'PatchAntigo'), T2 = (...p) => path.join(P2, TID, ...p);
  fs.mkdirSync(T2('romfs', 'Message'), { recursive: true }); fs.mkdirSync(T2('romfs', 'Layout'), { recursive: true }); fs.mkdirSync(T2('romfs', 'Data'), { recursive: true });
  fs.writeFileSync(T2('romfs', 'Message', 'a.msbt'), msbtMod.montar(C.msbt(MENSAGENS), new Map([['tchau', 'Até logo.']])).buf);
  const arc2 = darcMod.substituir(menuArc, new Map([['botao.bclim', C.bclim(C.imagem(16, 8, 77), 'RGBA8')]]));
  fs.writeFileSync(T2('romfs', 'Layout', 'menu.arc'), C.lz11(arc2));
  fs.writeFileSync(T2('romfs', 'Data', 'x.bin'), Buffer.from([9, 9]));
  const e = S.criar({ pastaJogo: J, pastaPatch: P2, pastaProjeto: PR, nome: 'Incorporado' });
  assert.strictEqual(e.incorporados, 2);
  assert.deepStrictEqual(e.externos, ['romfs/Data/x.bin']);
  assert.strictEqual(S.arquivoAbrir('romfs/Message/a.msbt').texto.entradas.find(x => x.id === 'tchau').traducao, 'Até logo.');
  assert.ok(png.lerPng(S.imagemPng('romfs/Layout/menu.arc::botao.bclim', 0, 'editada')).rgba.equals(C.imagem(16, 8, 77).rgba));
  assert.strictEqual(e.patch.pendente, false);
  // o SALVAR gera o mesmo conteúdo (o .msbt fica idêntico; o .arc é recomprimido)
  const r = (await S.salvarPatch());
  assert.ok(!r.gravados.includes('romfs/Message/a.msbt'));
  assert.ok(lz.descomprimir(fs.readFileSync(T2('romfs', 'Layout', 'menu.arc'))).equals(arc2));
  assert.deepStrictEqual(fs.readFileSync(T2('romfs', 'Data', 'x.bin')), Buffer.from([9, 9]));
});
teste('aba Textos: índice com grupos, filtro, status e o mesmo dado da aba Arquivos', async () => {
  const textosLib = require('../nucleo/textos');
  const X = textosLib.criar({ arvore: S.arvore, plugin: { textos: {
    fontes: ['romfs/Message/a.msbt', 'romfs/Message/b.umsbt::idioma0.msbt', 'romfs/Layout/menu.arc::texto.msbt'],
    grupos: [{ id: 'msg', nome: 'Mensagens' }, { id: 'menu', nome: 'Menu' }],
    grupoDe: (e) => e.vpath.includes('menu.arc') ? 'menu' : (e.id === 'nome' ? null : 'msg'),
    filtro: { nome: 'Arquivo', todos: 'Todos', valorDe: (e) => e.vpath.split('/').pop() },
  } } });
  const l = X.listar();
  assert.deepStrictEqual(l.grupos.map(g => g.id), ['msg', 'menu']);
  assert.strictEqual(l.entradas.filter(e => e.grupo === 'msg').length, 4);       // "nome" escondido
  assert.strictEqual(l.entradas.filter(e => e.grupo === 'menu').length, 4);
  const e = l.entradas.find(x => x.vpath === 'romfs/Message/a.msbt' && x.id === 'tchau');
  assert.strictEqual(e.traducao, 'Até logo.'); assert.strictEqual(e.status, 'traduzido'); assert.strictEqual(e.filtro, 'a.msbt');
  // revisado pela aba Textos aparece na aba Arquivos
  assert.strictEqual(S.textoDefinir('romfs/Message/a.msbt', 'ola', { texto: 'Hello!', status: 'revisado' }).status, 'revisado');
  assert.strictEqual(S.arquivoAbrir('romfs/Message/a.msbt').texto.entradas.find(x => x.id === 'ola').status, 'revisado');
  assert.strictEqual(S.textoDefinir('romfs/Message/a.msbt', 'ola', 'Olá!').status, 'traduzido');
  assert.strictEqual(S.textoDefinir('romfs/Message/a.msbt', 'ola', '').status, 'pendente');
  assert.match(S.textoDefinir('romfs/Message/a.msbt', 'ola', 'x {0.3').erro, /solto/);
  const r = X.resumo(); assert.strictEqual(r.total, 8); assert.ok(r.feitos >= 1);
});
teste('arquivo fora do LayeredFS: só visualização', async () => {
  fs.writeFileSync(path.join(J, 'exefs', 'icon.bin'), (() => { const s = Buffer.alloc(0x36C0); s.write('SMDH', 0, 'latin1'); return s; })());
  const a = S.arquivoAbrir('exefs/icon.bin');
  assert.strictEqual(a.patchavel, false); assert.strictEqual(a.formato.id, 'smdh');
  assert.throws(() => S.imagemImportar('exefs/icon.bin', 0, png.gravarPng(C.imagem(48, 48))), /LayeredFS/);
  assert.ok(png.lerPng(S.imagemPng('exefs/icon.bin', 0, 'original')).W === 48);
});
teste('ETC1: prévia "no jogo" e aviso de compressão', async () => {
  const v = 'romfs/Layout/etc.bclim';
  escrever(v, C.bclim(C.imagem(16, 16, 5), 'ETC1'));
  S.arvore.limparCache();
  const r = S.imagemImportar(v, 0, png.gravarPng(C.imagem(16, 16, 40)));
  assert.ok(r.avisos.some(a => /ETC1/.test(a)));
  const jogo = png.lerPng(S.imagemPng(v, 0, 'jogo'));
  assert.strictEqual(jogo.W, 16);
  void T;
});

// ---------------- mensagens repetidas (textos.chaveDe do plugin) ----------------
teste('mensagens repetidas: aparecem uma vez e a tradução vale para todas as cópias', async () => {
  S.fechar();
  const TR = '0004000000099900';
  const J2 = path.join(raiz, 'JogoRep'), P2 = path.join(raiz, 'PatchRep'), PL = path.join(raiz, 'pluginsRep');
  for (const n of ['m1', 'm2', 'm3']) {
    const p = path.join(J2, 'romfs', 'msg', n + '.msbt'); fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, C.msbt([{ rotulo: 'comum', texto: 'Same line' }, { rotulo: 'so_' + n, texto: 'Only ' + n }]));
  }
  fs.mkdirSync(path.join(J2, 'exefs'), { recursive: true });
  const e2 = Buffer.alloc(0x800); e2.writeBigUInt64LE(BigInt('0x' + TR), 0x200);
  fs.writeFileSync(path.join(J2, 'exheader.bin'), e2); fs.writeFileSync(path.join(J2, 'exefs', 'code.bin'), Buffer.alloc(8));
  fs.mkdirSync(P2); fs.mkdirSync(PL);
  fs.writeFileSync(path.join(PL, 'rep.js'), `module.exports = { id: 'rep', nome: 'Repetidas', titleIds: ['${TR}'],
    textos: { fontes: ['romfs/msg/m1.msbt', 'romfs/msg/m2.msbt', 'romfs/msg/m3.msbt'], chaveDe: (e) => e.id === 'comum' ? 'comum' : null } };`);
  const S2 = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(PL), programa: 'teste' });
  try {
    S2.criar({ pastaJogo: J2, pastaPatch: P2, pastaProjeto: PR, nome: 'Repetidas' });
    const l = S2.textosListar().entradas;
    assert.deepStrictEqual(l.map(e => e.k), ['romfs/msg/m1.msbt|comum', 'romfs/msg/m1.msbt|so_m1', 'romfs/msg/m2.msbt|so_m2', 'romfs/msg/m3.msbt|so_m3']);
    assert.strictEqual(l[0].repeticoes, 3);
    // salvar pela aba Arquivos numa cópia vale para todas (e aparece na aba Textos)
    S2.textoSalvar('romfs/msg/m3.msbt', { comum: 'Mesma fala' });
    assert.strictEqual(S2.textosListar().entradas[0].traducao, 'Mesma fala');
    const r = await S2.salvarPatch();
    assert.deepStrictEqual(r.gravados.sort(), ['romfs/msg/m1.msbt', 'romfs/msg/m2.msbt', 'romfs/msg/m3.msbt']);
    for (const n of ['m1', 'm2', 'm3']) assert.strictEqual(msgs(fs.readFileSync(path.join(P2, TR, 'romfs', 'msg', n + '.msbt'))).comum, 'Mesma fala');
    // desfazer pela aba Textos tira de todas
    S2.textoDefinir('romfs/msg/m1.msbt', 'comum', null);
    assert.strictEqual((await S2.salvarPatch()).apagados.length, 3);
  } finally { S2.fechar(); }
});

(async () => {
  for (const [nome, fn] of fila) {
    try { await fn(); ok++; console.log('  ok   ' + nome); }
    catch (e) { falhas++; console.log('  FALHOU ' + nome + '\n         ' + (e.stack || e.message).split('\n').slice(0, 5).join('\n         ')); }
  }
  try { S.fechar(); } catch {}
  fs.rmSync(raiz, { recursive: true, force: true });
  console.log(`\n${ok} ok, ${falhas} com falha`);
  process.exitCode = falhas ? 1 : 0;
})();
