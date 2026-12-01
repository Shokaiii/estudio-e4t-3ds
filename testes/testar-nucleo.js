// Testes do núcleo (etapa 1): pacote ZIP, arquivo .e4t, leitura do jogo, regra das pastas,
// configurações e plugins. Tudo numa pasta temporária — não mexe em nenhum projeto.
//   node testes\testar-nucleo.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const zip = require('../nucleo/zip');
const jogo = require('../nucleo/jogo');
const pastas = require('../nucleo/pastas');
const { Projeto } = require('../nucleo/projeto');
const config = require('../nucleo/config');
const plugins = require('../nucleo/plugins');
const png = require('../modulos/lib/png');
const smdh = require('../modulos/lib/smdh');

let ok = 0, falhas = 0;
function teste(nome, fn) {
  try { fn(); ok++; console.log('  ok   ' + nome); }
  catch (e) { falhas++; console.log('  FALHOU ' + nome + '\n         ' + (e.stack || e.message).split('\n').slice(0, 3).join('\n         ')); }
}

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'e4t-teste-'));
const TID = '00040000000A2C00';

// Jogo extraído de mentira: exheader com o Title ID em 0x200, SMDH com nome e ícone vermelho, romfs.
function criarJogo(pasta, tid = TID, comIcone = true) {
  fs.mkdirSync(path.join(pasta, 'exefs'), { recursive: true });
  fs.mkdirSync(path.join(pasta, 'romfs', 'Script'), { recursive: true });
  const exh = Buffer.alloc(0x800); exh.writeBigUInt64LE(BigInt('0x' + tid), 0x200);
  fs.writeFileSync(path.join(pasta, 'exheader.bin'), exh);
  fs.writeFileSync(path.join(pasta, 'exefs', 'code.bin'), Buffer.from('codigo'));
  fs.writeFileSync(path.join(pasta, 'romfs', 'Script', 'a.msbt'), Buffer.from('texto original'));
  if (comIcone) {
    const s = Buffer.alloc(0x36C0); s.write('SMDH', 0, 'latin1');
    s.write('Code of Princess', 0x8 + 0x200 + 0, 'utf16le');            // inglês, nome curto
    s.write('Code of Princess', 0x8 + 0x200 + 0x80, 'utf16le');
    s.write('Atlus', 0x8 + 0x200 + 0x180, 'utf16le');
    for (let p = 0x24C0; p < 0x24C0 + 48 * 48 * 2; p += 2) s.writeUInt16LE(0xF800, p);   // vermelho puro
    fs.writeFileSync(path.join(pasta, 'exefs', 'icon.bin'), s);
  }
}

console.log('Pacote ZIP');
teste('grava, lê e confere CRC', () => {
  const a = path.join(raiz, 'a.zip');
  const grande = Buffer.alloc(200000, 7);
  zip.gravar(a, [{ nome: 'x.json', dados: Buffer.from('{"a":1}') }, { nome: 'pasta/ç ã.bin', dados: grande }, { nome: 'vazio', dados: Buffer.alloc(0) }]);
  const z = zip.abrir(a);
  assert.deepStrictEqual(z.nomes(), ['x.json', 'pasta/ç ã.bin', 'vazio']);
  assert.strictEqual(z.ler('x.json').toString(), '{"a":1}');
  assert.ok(z.ler('pasta/ç ã.bin').equals(grande));
  assert.strictEqual(z.ler('vazio').length, 0);
  z.fechar();
});
teste('copia entrada sem recompactar', () => {
  const a = path.join(raiz, 'a.zip'), b = path.join(raiz, 'b.zip');
  const z = zip.abrir(a);
  zip.gravar(b, [{ nome: 'pasta/ç ã.bin', bruto: z.bruto('pasta/ç ã.bin') }]);
  z.fechar();
  const y = zip.abrir(b); assert.ok(y.ler('pasta/ç ã.bin').equals(Buffer.alloc(200000, 7))); y.fechar();
});
teste('recusa arquivo que não é ZIP', () => {
  const c = path.join(raiz, 'c.e4t'); fs.writeFileSync(c, 'qualquer coisa que não é zip');
  assert.throws(() => zip.abrir(c), /não é um projeto válido/);
});
teste('o Windows/7-Zip conseguem abrir (formato padrão)', () => {
  // confere a assinatura do primeiro cabeçalho local e o fim do diretório central
  const buf = fs.readFileSync(path.join(raiz, 'a.zip'));
  assert.strictEqual(buf.readUInt32LE(0), 0x04034B50);
  assert.strictEqual(buf.readUInt32LE(buf.length - 22), 0x06054B50);
});

console.log('Jogo extraído');
const pJogo = path.join(raiz, 'Jogo'); criarJogo(pJogo);
teste('lê Title ID, nome, editora e ícone', () => {
  const i = jogo.lerInfo(pJogo);
  assert.strictEqual(i.titleId, TID);
  assert.strictEqual(i.nome, 'Code of Princess');
  assert.strictEqual(i.editora, 'Atlus');
  assert.deepStrictEqual(i.avisos, []);
  const img = png.lerPng(i.icone);
  assert.strictEqual(img.W, 48);
  assert.deepStrictEqual([...img.rgba.subarray(0, 4)], [255, 0, 0, 255]);
});
teste('sem icon.bin: funciona com aviso e nome provisório', () => {
  const p = path.join(raiz, 'SemIcone'); criarJogo(p, '0004000000198E00', false);
  const i = jogo.lerInfo(p);
  assert.strictEqual(i.titleId, '0004000000198E00'); assert.strictEqual(i.icone, null);
  assert.strictEqual(i.nome, 'Jogo 0004000000198E00'); assert.ok(i.avisos.length === 1);
});
teste('sem exheader.bin: erro claro', () => {
  const p = path.join(raiz, 'Vazio'); fs.mkdirSync(p);
  assert.throws(() => jogo.lerInfo(p), /exheader\.bin/);
});
teste('exheader cifrado/errado: erro claro', () => {
  const p = path.join(raiz, 'Cifrado'); fs.mkdirSync(p); fs.writeFileSync(path.join(p, 'exheader.bin'), Buffer.alloc(0x800, 0xAB));
  assert.throws(() => jogo.lerInfo(p), /decifrado/);
});
teste('ordem dos pixels do ícone (blocos 8×8 em Z)', () => {
  const s = Buffer.alloc(0x36C0); s.write('SMDH', 0, 'latin1');
  s.writeUInt16LE(0xFFFF, 0x24C0 + 3 * 2);          // 4º pixel do 1º bloco = (x=1, y=1)
  s.writeUInt16LE(0x001F, 0x24C0 + 64 * 2);         // 1º pixel do 2º bloco = (x=8, y=0)
  const img = smdh.icone(s);
  assert.strictEqual(img.rgba[(1 * 48 + 1) * 4], 255);
  assert.strictEqual(img.rgba[(0 * 48 + 8) * 4 + 2], 255);
});

console.log('Regra das pastas');
const pPatch = path.join(raiz, 'Patch'); fs.mkdirSync(pPatch);
const P = pastas.criar({ jogo: pJogo, patch: pPatch, titleId: TID });
teste('caminhos no formato LayeredFS', () => {
  assert.strictEqual(P.destino('exefs/code.bin'), path.join(pPatch, TID, 'code.bin'));
  assert.strictEqual(P.destino('exheader.bin'), path.join(pPatch, TID, 'exheader.bin'));
  assert.strictEqual(P.destino('romfs/Script/a.msbt'), path.join(pPatch, TID, 'romfs', 'Script', 'a.msbt'));
  assert.throws(() => P.destino('exefs/icon.bin'), /LayeredFS/);
  assert.throws(() => P.destino('exefs/banner.bin'), /LayeredFS/);
});
teste('bloqueia caminhos que saem da pasta', () => {
  for (const r of ['../x', 'romfs/../../x', 'C:/Windows/x', '/romfs/a', '']) assert.throws(() => P.destino(r));
});
teste('grava no patch e nunca no jogo extraído', () => {
  const antes = fs.readFileSync(path.join(pJogo, 'romfs', 'Script', 'a.msbt'));
  P.gravar('romfs/Script/a.msbt', Buffer.from('texto traduzido'));
  assert.ok(fs.readFileSync(path.join(pJogo, 'romfs', 'Script', 'a.msbt')).equals(antes));
  assert.strictEqual(P.lerPatch('romfs/Script/a.msbt').toString(), 'texto traduzido');
  P.gravar('exefs/code.bin', Buffer.from('novo'));
  assert.ok(fs.existsSync(path.join(pPatch, TID, 'code.bin')));
});
teste('não grava arquivo que não existe no jogo', () => {
  assert.throws(() => P.gravar('romfs/nao/existe.bin', Buffer.from('x')), /não existe no jogo/);
});
teste('lista o patch e separa o que o LayeredFS não usa', () => {
  fs.writeFileSync(path.join(pPatch, TID, 'leia.txt'), 'manual');
  const l = P.listarPatch();
  assert.deepStrictEqual(l.arquivos.sort(), ['exefs/code.bin', 'romfs/Script/a.msbt']);
  assert.deepStrictEqual(l.outros, ['leia.txt']);
});
teste('apagar tira o arquivo e as pastas vazias, mas não o resto', () => {
  assert.strictEqual(P.apagar('romfs/Script/a.msbt'), true);
  assert.ok(!fs.existsSync(path.join(pPatch, TID, 'romfs')));
  assert.ok(fs.existsSync(path.join(pPatch, TID, 'leia.txt')));
  assert.strictEqual(P.apagar('romfs/Script/a.msbt'), false);
});
teste('pastas que se misturam são recusadas', () => {
  assert.throws(() => pastas.criar({ jogo: pJogo, patch: pJogo, titleId: TID }));
  assert.throws(() => pastas.criar({ jogo: pJogo, patch: path.join(pJogo, 'romfs'), titleId: TID }));
  assert.throws(() => pastas.criar({ jogo: path.join(pPatch, 'x'), patch: pPatch, titleId: TID }));
  assert.ok(pastas.validarSeparacao({ jogo: pJogo, patch: pPatch, arquivoProjeto: path.join(pJogo, 'p.e4t') }).length === 1);
});

console.log('Arquivo de projeto (.e4t)');
const arq = path.join(raiz, 'Projetos', 'Code of Princess.e4t'); fs.mkdirSync(path.dirname(arq));
teste('cria com projeto.json e ícone', () => {
  const p = Projeto.criar({ arquivo: arq, pastaJogo: pJogo, pastaPatch: pPatch, plugin: null, programa: '0.1.0' });
  assert.ok(fs.existsSync(arq)); assert.ok(!fs.existsSync(arq + '.bak'));
  const r = Projeto.espiar(arq);
  assert.strictEqual(r.titleId, TID); assert.strictEqual(r.nome, 'Code of Princess'); assert.ok(png.lerPng(r.icone).W === 48);
  assert.strictEqual(p.dados.config.verificarAoAbrir, true); assert.strictEqual(p.dados.plugin, null);
});
teste('acrescenta .e4t ao nome e recusa nome já usado', () => {
  assert.throws(() => Projeto.criar({ arquivo: arq.replace(/\.e4t$/, ''), pastaJogo: pJogo, pastaPatch: pPatch }), /Já existe/);
});
teste('recusa projeto dentro da pasta do jogo', () => {
  assert.throws(() => Projeto.criar({ arquivo: path.join(pJogo, 'x.e4t'), pastaJogo: pJogo, pastaPatch: pPatch }), /somente leitura/);
});
teste('abre, altera, salva com .bak e mantém o conteúdo', () => {
  const p = Projeto.abrir(arq);
  p.definir('textos/a.json', Buffer.from('{"oi":"olá"}'));
  p.definir('imagens/romfs/x.png', png.gravarPng({ W: 2, H: 2, rgba: Buffer.alloc(16, 200) }));
  p.alterar(d => { d.config.verificarAoAbrir = false; });
  p.salvarAgora();
  assert.ok(fs.existsSync(arq + '.bak'));
  const q = Projeto.abrir(arq);
  assert.strictEqual(q.dados.config.verificarAoAbrir, false);
  assert.strictEqual(q.ler('textos/a.json').toString(), '{"oi":"olá"}');
  assert.ok(q.ler('icone.png'));                       // copiado do pacote anterior
  q.remover('textos/a.json'); q.salvarAgora();
  const r = Projeto.abrir(arq);
  assert.strictEqual(r.ler('textos/a.json'), null); assert.ok(r.ler('imagens/romfs/x.png'));
  // o .bak é a versão anterior e continua abrindo
  assert.strictEqual(Projeto.abrir(arq + '.bak').ler('textos/a.json').toString(), '{"oi":"olá"}');
  [p, q, r].forEach(x => clearTimeout(x.timer));
});
teste('salvamento automático depois da espera', (done) => {
  const p = Projeto.abrir(arq);
  let salvo = null; p.aoSalvar = (r) => { salvo = r; };
  p.alterar(d => { d.configPlugin.teste = 1; });
  assert.ok(p.sujo); p.fechar();                         // fechar grava o que estiver pendente
  assert.ok(salvo && salvo.salvo); assert.strictEqual(Projeto.abrir(arq).dados.configPlugin.teste, 1);
});
teste('pasta que mudou de lugar é detectada e relocalizada', () => {
  const p = Projeto.abrir(arq);
  const novo = path.join(raiz, 'Jogo movido'); fs.renameSync(pJogo, novo);
  assert.deepStrictEqual(p.pastasFaltando().map(x => x.qual), ['jogo']);
  const outro = path.join(raiz, 'SemIcone');
  assert.throws(() => p.mudarPasta('jogo', outro), /outro jogo/);
  p.mudarPasta('jogo', novo); p.fechar();
  assert.deepStrictEqual(Projeto.abrir(arq).pastasFaltando(), []);
  fs.renameSync(novo, pJogo); const q = Projeto.abrir(arq); q.mudarPasta('jogo', pJogo); q.fechar();
});

console.log('Configurações e recentes');
const C = config.criar(path.join(raiz, 'dados'));
teste('padrões, cor e tema', () => {
  assert.strictEqual(C.config().cor, '#C93A33'); assert.strictEqual(C.config().tema, 'auto');
  C.mudarConfig({ cor: '#2f8a4e', tema: 'escuro' });
  assert.strictEqual(C.config().cor, '#2F8A4E'); assert.strictEqual(C.config().tema, 'escuro');
  assert.throws(() => C.mudarConfig({ cor: 'vermelho' }));
});
teste('recentes: até 10, sem repetir, mais novo primeiro', () => {
  for (let i = 0; i < 12; i++) C.lembrar({ caminho: path.join(raiz, `p${i}.e4t`), nome: 'P' + i, titleId: TID });
  C.lembrar({ arquivo: path.join(raiz, 'p5.e4t'), nome: 'P5', titleId: TID });   // resumo() do projeto usa "arquivo"
  const r = C.recentes();
  assert.strictEqual(r.length, 10); assert.strictEqual(r[0].nome, 'P5');
  assert.strictEqual(r.filter(x => x.nome === 'P5').length, 1);
  C.esquecer(path.join(raiz, 'p5.e4t')); assert.ok(!C.recentes().some(x => x.nome === 'P5'));
});

console.log('Plugins');
teste('carrega arquivo único e pasta; acha pelo Title ID; mostra erros', () => {
  const pp = path.join(raiz, 'plugins'); fs.mkdirSync(path.join(pp, 'pasta'), { recursive: true });
  fs.writeFileSync(path.join(pp, 'um.js'), `module.exports={id:'um',nome:'Um',versao:'1.2.0',titleIds:['${TID}'],recursos:['Textos']}`);
  fs.writeFileSync(path.join(pp, 'pasta', 'plugin.js'), `module.exports={id:'dois',nome:'Dois',titleIds:['0004000000198e00']}`);
  fs.writeFileSync(path.join(pp, 'ruim.js'), `module.exports={id:'ruim'}`);
  fs.writeFileSync(path.join(pp, 'zz-repetido.js'), `module.exports={id:'tres',nome:'Três',titleIds:['${TID}']}`);
  const L = plugins.criar(pp), l = L.listar();
  assert.deepStrictEqual(l.plugins.map(x => x.id).sort(), ['dois', 'um']);
  assert.strictEqual(l.erros.length, 2);
  assert.strictEqual(L.paraTitleId(TID).info.nome, 'Um');
  assert.strictEqual(L.paraTitleId('0004000000198E00').info.id, 'dois');
  assert.strictEqual(L.paraTitleId('0004000000000000'), null);
});
teste('a pasta plugins do programa carrega sem erros', () => {
  const l = plugins.criar(path.join(__dirname, '..', 'plugins')).listar();
  assert.deepStrictEqual(l.erros, []);
});

fs.rmSync(raiz, { recursive: true, force: true });
console.log(`\n${ok} ok, ${falhas} com falha`);
process.exitCode = falhas ? 1 : 0;
