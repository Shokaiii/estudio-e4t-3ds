// Testes da etapa 2: sessão do projeto, incorporação do patch existente, SALVAR (gerar e apagar),
// verificação ao abrir e configurações do projeto e do plugin.
// Usa um plugin e um módulo de mentira, numa pasta temporária.
//   node testes\testar-sessao.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { Sessao } = require('../nucleo/sessao');
const pluginsLib = require('../nucleo/plugins');

let ok = 0, falhas = 0;
const fila = [];
const teste = (nome, fn) => fila.push([nome, fn]);

const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'e4t-sessao-'));
const TID = '00040000000A2C00';
const J = path.join(raiz, 'Jogo'), P = path.join(raiz, 'Patch'), PR = path.join(raiz, 'Projetos');
const T = (...p) => path.join(P, TID, ...p);

// jogo extraído de mentira
fs.mkdirSync(path.join(J, 'exefs'), { recursive: true });
fs.mkdirSync(path.join(J, 'romfs', 'txt'), { recursive: true });
const exh = Buffer.alloc(0x800); exh.writeBigUInt64LE(BigInt('0x' + TID), 0x200);
fs.writeFileSync(path.join(J, 'exheader.bin'), exh);
fs.writeFileSync(path.join(J, 'exefs', 'code.bin'), 'codigo');
for (const n of ['a', 'b', 'c']) fs.writeFileSync(path.join(J, 'romfs', 'txt', n + '.txt'), 'original ' + n);
fs.writeFileSync(path.join(J, 'romfs', 'dado.bin'), Buffer.from([1, 2, 3]));
// patch antigo: um .txt traduzido (módulo entende), um .bin editado à mão (ninguém entende) e um arquivo solto
fs.mkdirSync(T('romfs', 'txt'), { recursive: true });
fs.writeFileSync(T('romfs', 'txt', 'a.txt'), 'traduzido a');
fs.writeFileSync(T('romfs', 'dado.bin'), Buffer.from([9, 9, 9]));
fs.writeFileSync(T('notas.txt'), 'anotações');
fs.mkdirSync(PR);

// plugin de mentira com um módulo que entende .txt do romfs
const PL = path.join(raiz, 'plugins'); fs.mkdirSync(PL);
fs.writeFileSync(path.join(PL, 'teste.js'), `
const txt = {
  id: 'teste-txt', nome: 'Texto de teste',
  detectar: (rel) => rel.endsWith('.txt'),
  importarDoPatch({ rel, original, patch, projeto }) {
    if (patch.equals(original)) return false;
    projeto.definir('teste/' + rel, patch); return true;
  },
  gerar({ rel, projeto }) { return projeto.ler('teste/' + rel); },
  verificar({ rel, original }) { return original.toString().startsWith('original') ? null : 'conteúdo inesperado'; },
};
module.exports = {
  id: 'teste', nome: 'Jogo de Teste', versao: '1.0.0', titleIds: ['${TID}'], recursos: ['Textos'],
  textos: {}, ferramentas: { planilhaXlsx: { nome: 'Planilha', gerar: () => [] } },
  configuracoes: [
    { id: 'idioma', nome: 'Idioma substituído', tipo: 'opcoes', opcoes: [{ valor: 'en', nome: 'Inglês' }, { valor: 'es', nome: 'Espanhol' }], padrao: 'en' },
    { id: 'avisos', nome: 'Mostrar avisos', tipo: 'booleano', padrao: true },
  ],
  ajuda: [{ titulo: 'Códigos', texto: 'Texto de ajuda do jogo.' }],
  modulos: [txt],
};`);

const plugins = pluginsLib.criar(PL);
const S = new Sessao({ raiz: path.join(__dirname, '..'), plugins, programa: '0.2.0' });
// funções de apoio para "editar" como um módulo faria
const editar = (rel, texto) => { const p = S.projeto; p.definir('teste/' + rel, Buffer.from(texto)); p.alterar(d => { d.arquivos[rel] = { modulo: 'teste-txt' }; }); p.marcarPendente(); };
const desfazer = (rel) => { const p = S.projeto; p.remover('teste/' + rel); p.marcarPendente(); };

teste('criar: escolhe o plugin pelo Title ID e incorpora o patch existente', async () => {
  const e = S.criar({ pastaJogo: J, pastaPatch: P, pastaProjeto: PR, nome: 'Teste' });
  assert.strictEqual(e.plugin.id, 'teste');
  assert.deepStrictEqual(e.abas, { arquivos: true, textos: true, imagens: false, audios: false });
  assert.strictEqual(e.plugin.ferramentas.planilhaXlsx, true);
  assert.strictEqual(e.incorporados, 1);
  assert.deepStrictEqual(Object.keys(S.projeto.dados.arquivos), ['romfs/txt/a.txt']);
  assert.strictEqual(S.projeto.ler('teste/romfs/txt/a.txt').toString(), 'traduzido a');
  assert.deepStrictEqual(e.externos, ['(fora do LayeredFS) notas.txt', 'romfs/dado.bin']);
  assert.strictEqual(e.patch.pendente, false);           // o patch já está igual ao projeto
  assert.strictEqual(e.configPlugin.idioma, 'en');      // padrão do plugin
});

teste('SALVAR: grava só o que mudou, sempre no formato LayeredFS', async () => {
  editar('romfs/txt/b.txt', 'traduzido b');
  assert.strictEqual(S.pendente, true);
  const r = (await S.salvarPatch());
  assert.deepStrictEqual(r.gravados, ['romfs/txt/b.txt']);
  assert.strictEqual(r.iguais, 1);                         // a.txt já estava certo
  assert.strictEqual(fs.readFileSync(T('romfs', 'txt', 'b.txt'), 'utf8'), 'traduzido b');
  assert.strictEqual(fs.readFileSync(path.join(J, 'romfs', 'txt', 'b.txt'), 'utf8'), 'original b');   // jogo intocado
  assert.strictEqual(r.estado.patch.pendente, false);
  assert.ok(r.estado.patch.salvo);
});

teste('SALVAR: alteração desfeita sai do patch; externos ficam intocados', async () => {
  desfazer('romfs/txt/a.txt');
  const r = (await S.salvarPatch());
  assert.deepStrictEqual(r.apagados, ['romfs/txt/a.txt']);
  assert.ok(!fs.existsSync(T('romfs', 'txt', 'a.txt')));
  assert.ok(fs.existsSync(T('romfs', 'dado.bin')) && fs.existsSync(T('notas.txt')));
  // texto igual ao original também sai do patch
  editar('romfs/txt/c.txt', 'original c');
  assert.deepStrictEqual((await S.salvarPatch()).gravados, []);
  assert.ok(!fs.existsSync(T('romfs', 'txt', 'c.txt')));
});

teste('verificação: tudo certo', async () => {
  const etapas = new Set();
  const r = await S.verificar((p) => etapas.add(p.etapa));
  assert.deepStrictEqual(r.problemas, []);
  assert.ok(r.arquivosJogo >= 6);
  assert.deepStrictEqual([...etapas].sort(), [1, 2, 3]);
});

teste('verificação: patch mexido fora do programa vira pendente e o SALVAR conserta', async () => {
  fs.writeFileSync(T('romfs', 'txt', 'b.txt'), 'mexido à mão');
  const r = await S.verificar();
  assert.strictEqual(r.problemas.length, 1);
  assert.match(r.problemas[0].texto, /alterado/);
  assert.strictEqual(r.estado.patch.pendente, true);
  assert.deepStrictEqual((await S.salvarPatch()).gravados, ['romfs/txt/b.txt']);
  assert.strictEqual(fs.readFileSync(T('romfs', 'txt', 'b.txt'), 'utf8'), 'traduzido b');
});

teste('verificação: pode ser interrompida', async () => {
  setImmediate(() => S.cancelarVerificacao());
  const r = await S.verificar();
  // conforme a velocidade pode terminar antes; o importante é não dar erro
  assert.ok(typeof r.interrompida === 'boolean');
});

teste('fechar e abrir de novo mantém tudo; configuração de verificar ao abrir', async () => {
  S.mudarConfig({ verificarAoAbrir: false });
  const arq = S.projeto.arquivo; S.fechar();
  const e = S.abrir(arq);
  assert.strictEqual(e.config.verificarAoAbrir, false);
  assert.strictEqual(e.patch.pendente, false);
  assert.deepStrictEqual(Object.keys(S.projeto.dados.patch.gerados), ['romfs/txt/b.txt']);
  assert.strictEqual(e.incorporados, 0);                  // nada novo para incorporar
});

teste('Configurações do Plugin: valida e marca o patch como pendente', async () => {
  const e = S.mudarConfigPlugin('idioma', 'es');
  assert.strictEqual(e.configPlugin.idioma, 'es');
  assert.strictEqual(e.patch.pendente, true);
  assert.throws(() => S.mudarConfigPlugin('idioma', 'jp'), /inválida/);
  assert.throws(() => S.mudarConfigPlugin('nada', 1), /desconhecida/);
  assert.strictEqual(S.mudarConfigPlugin('avisos', 0).configPlugin.avisos, false);
  (await S.salvarPatch());
});

teste('pasta de patch nova: o próximo SALVAR gera tudo nela; a antiga fica como está', async () => {
  const P2 = path.join(raiz, 'Patch2'); fs.mkdirSync(P2);
  const e = S.mudarPasta('patch', P2);
  assert.strictEqual(e.patch.pendente, true);
  assert.deepStrictEqual((await S.salvarPatch()).gravados, ['romfs/txt/b.txt']);
  assert.ok(fs.existsSync(path.join(P2, TID, 'romfs', 'txt', 'b.txt')));
  assert.ok(fs.existsSync(T('romfs', 'txt', 'b.txt')));
  assert.throws(() => S.mudarPasta('patch', path.join(J, 'romfs')));   // dentro do jogo: recusado
});

teste('sem plugin: modo genérico (só Arquivos) e o patch existente fica intocado', async () => {
  S.fechar();
  const vazio = pluginsLib.criar(path.join(raiz, 'nenhum'));
  const S2 = new Sessao({ raiz: path.join(__dirname, '..'), plugins: vazio, programa: '0.2.0' });
  const e = S2.criar({ pastaJogo: J, pastaPatch: P, pastaProjeto: PR, nome: 'Generico' });
  assert.strictEqual(e.plugin, null);
  assert.deepStrictEqual(e.abas, { arquivos: true, textos: false, imagens: false, audios: false });
  assert.strictEqual(e.incorporados, 0);
  assert.ok(e.externos.includes('romfs/txt/b.txt'));
  const r = await S2.salvarPatch();
  assert.deepStrictEqual([r.gravados, r.apagados], [[], []]);
  assert.ok(fs.existsSync(T('romfs', 'txt', 'b.txt')));
  S2.fechar();
});

teste('plugin removido: o arquivo do patch não é apagado', async () => {
  const vazio = pluginsLib.criar(path.join(raiz, 'nenhum'));
  const S3 = new Sessao({ raiz: path.join(__dirname, '..'), plugins: vazio, programa: '0.2.0' });
  S3.abrir(path.join(PR, 'Teste.e4t'));
  S3.mudarPasta('patch', P);
  S3.projeto.alterar(d => { d.patch.gerados['romfs/txt/b.txt'] = 'x'; });
  const r = await S3.salvarPatch();
  assert.ok(r.erros.length >= 1 && r.erros.every(e => /não está disponível/.test(e.erro)));
  assert.ok(fs.existsSync(T('romfs', 'txt', 'b.txt')));
  assert.strictEqual(r.estado.patch.pendente, true);
  S3.fechar();
});

(async () => {
  for (const [nome, fn] of fila) {
    try { await fn(); ok++; console.log('  ok   ' + nome); }
    catch (e) { falhas++; console.log('  FALHOU ' + nome + '\n         ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n         ')); }
  }
  try { S.fechar(); } catch {}
  fs.rmSync(raiz, { recursive: true, force: true });
  console.log(`\n${ok} ok, ${falhas} com falha`);
  process.exitCode = falhas ? 1 : 0;
})();
