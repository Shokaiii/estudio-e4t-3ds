// Testes do plugin Code of Princess com os arquivos REAIS do jogo (não são distribuídos).
// Informe a pasta do jogo extraído (com exefs\code.bin e exheader.bin):
//   node testes\testar-code-of-princess.js "D:\...\Rom Extraida"
// Tudo é feito numa pasta temporária: o jogo extraído só é lido.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { Sessao } = require('../nucleo/sessao');
const pluginsLib = require('../nucleo/plugins');

const ROM = process.argv[2] || process.env.E4T_COP_ROM;
if (!ROM || !fs.existsSync(path.join(ROM, 'exefs', 'code.bin'))) {
  console.log('Informe a pasta do Code of Princess extraído: node testes\\testar-code-of-princess.js "<pasta>"');
  process.exit(0);
}

let ok = 0, falhas = 0;
const fila = [];
const teste = (nome, fn) => fila.push([nome, fn]);
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'e4t-cop-'));
const P = path.join(raiz, 'Patch'), PR = path.join(raiz, 'Projetos');
fs.mkdirSync(P); fs.mkdirSync(PR);
const TID = '00040000000A2C00';
const S = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(path.join(__dirname, '..', 'plugins')), programa: 'teste' });
const cb = require('../plugins/code-of-princess/lib/codebin');

teste('o plugin é escolhido pelo Title ID e a aba Textos aparece', async () => {
  const e = S.criar({ pastaJogo: ROM, pastaPatch: P, pastaProjeto: PR, nome: 'COP' });
  assert.strictEqual(e.plugin.id, 'code-of-princess');
  assert.strictEqual(e.abas.textos, true);
  assert.ok(e.plugin.previa.endsWith('code-of-princess/previa.js'));
});
let L;
teste('lista Falas, Interface e Nomes, com personagem nas falas', async () => {
  L = S.textosListar();
  const n = (g) => L.entradas.filter(e => e.grupo === g).length;
  assert.deepStrictEqual([n('falas'), n('interface'), n('nomes')], [1142, 970, 37]);
  const f = L.entradas.filter(e => e.grupo === 'falas');
  assert.ok(f.every((e, i) => i === 0 || e.info.ordem >= f[i - 1].info.ordem));
  assert.ok(f.filter(e => e.filtro && e.filtro !== 'Sem nome').length > 900);
  assert.strictEqual(L.entradas.find(e => e.original.includes('{opcao}')).grupo, 'falas');
});
teste('ida e volta: sem traduções o code.bin fica igual (verificação)', async () => {
  const r = await S.verificar();
  assert.deepStrictEqual(r.problemas, []);
});
teste('tradução curta: só o code.bin vai para o patch', async () => {
  const f = L.entradas.find(e => e.grupo === 'falas');
  const r = S.textoDefinir(f.vpath, f.id, 'Oi!');
  assert.strictEqual(r.erro, null); assert.strictEqual(r.status, 'traduzido'); assert.strictEqual(r.pendente, true);
  const s = (await S.salvarPatch());
  assert.deepStrictEqual(s.erros, []);
  assert.deepStrictEqual(s.gravados, ['exefs/code.bin']);
  const code = fs.readFileSync(path.join(P, TID, 'code.bin'));
  assert.strictEqual(code.length, 4304896);
  assert.ok(cb.extrair(code).entradas.some(e => e.texto === 'Oi!'));
});
teste('códigos: {opcao} vira {0B}; código desconhecido é recusado', async () => {
  const e = L.entradas.find(x => x.original.includes('{opcao}'));
  assert.match(S.textoDefinir(e.vpath, e.id, '{opcao}Destruir a pedra\n{xx}Outra').erro, /desconhecido/);
  assert.strictEqual(S.textoDefinir(e.vpath, e.id, '  {opcao}Destruir a Pedra Empírea  \n  {opcao}Deixar Distille renascer um dia  ').erro, null);
  (await S.salvarPatch());
  const code = fs.readFileSync(path.join(P, TID, 'code.bin'));
  assert.ok(cb.extrair(code).entradas.some(x => x.texto.includes('{0B}Destruir a Pedra Empírea')));
});
teste('revisado, e voltar a pendente', async () => {
  const f = L.entradas.filter(e => e.grupo === 'nomes')[0];
  assert.strictEqual(S.textoDefinir(f.vpath, f.id, { texto: f.original, status: 'revisado' }).status, 'revisado');
  assert.strictEqual(S.textoDefinir(f.vpath, f.id, f.original + ' X').status, 'traduzido');
  assert.strictEqual(S.textoDefinir(f.vpath, f.id, '').status, 'pendente');
});
teste('traduções longas: code.bin aumenta e exheader.bin vai junto para o patch', async () => {
  const falas = L.entradas.filter(e => e.grupo === 'falas').slice(0, 400);
  for (const f of falas) S.textoDefinir(f.vpath, f.id, f.original.replace(/\w/g, 'ã') + ' — uma frase bem mais comprida em português');
  const s = (await S.salvarPatch());
  assert.deepStrictEqual(s.erros, []);
  assert.ok(s.gravados.includes('exheader.bin'));
  const code = fs.readFileSync(path.join(P, TID, 'code.bin'));
  assert.ok(code.length > 4304896);
  const exh = fs.readFileSync(path.join(P, TID, 'exheader.bin'));
  assert.ok(!exh.equals(fs.readFileSync(path.join(ROM, 'exheader.bin'))));
  assert.strictEqual(S.textosResumo().feitos, 401);
});
teste('desfazer tudo: code.bin e exheader.bin saem do patch', async () => {
  S.desfazerArquivo('exefs/code.bin');
  const s = (await S.salvarPatch());
  assert.deepStrictEqual(s.apagados.sort(), ['exefs/code.bin', 'exheader.bin']);
  assert.ok(!fs.existsSync(path.join(P, TID)));
});
teste('faixa de missão: Configurações do Plugin movem os números no code.bin (mesmo sem textos)', async () => {
  const xs = (b) => [b.readFloatLE(0x1e2e18 - 0x100000), b.readFloatLE(0x1e2e1c - 0x100000)];
  assert.deepStrictEqual(xs(fs.readFileSync(path.join(ROM, 'exefs', 'code.bin'))), [288, 172]);
  S.mudarConfigPlugin('missaoRestantesPx', 20);
  S.mudarConfigPlugin('missaoFaltamPx', '12');
  S.mudarConfigPlugin('missaoFaltamDir', 'esquerda');
  let s = await S.salvarPatch();
  assert.deepStrictEqual(s.erros, []);
  assert.deepStrictEqual(s.gravados, ['exefs/code.bin']);
  let code = fs.readFileSync(path.join(P, TID, 'code.bin'));
  assert.deepStrictEqual(xs(code), [308, 160]);
  const orig = fs.readFileSync(path.join(ROM, 'exefs', 'code.bin'));
  let dif = 0; for (let i = 0; i < orig.length; i++) if (orig[i] !== code[i]) dif++;
  assert.ok(dif > 0 && dif <= 8, 'só os 2 números mudam (' + dif + ' bytes)');
  // junto com textos (inclusive os que aumentam o code.bin)
  const f = L.entradas.find(e => e.grupo === 'falas');
  S.textoDefinir(f.vpath, f.id, 'Oi!');
  s = await S.salvarPatch();
  assert.deepStrictEqual(s.erros, []);
  code = fs.readFileSync(path.join(P, TID, 'code.bin'));
  assert.deepStrictEqual(xs(code), [308, 160]);
  assert.ok(cb.extrair(code).entradas.some(e => e.texto === 'Oi!'));
  // fora da tela: erro no SALVAR
  S.mudarConfigPlugin('missaoRestantesPx', 200);
  s = await S.salvarPatch();
  assert.ok(s.erros.length && /fora da tela/.test(s.erros[0].erro));
  // de volta a 0 e sem textos: o code.bin sai do patch
  S.mudarConfigPlugin('missaoRestantesPx', 0);
  S.mudarConfigPlugin('missaoFaltamPx', 0);
  S.desfazerArquivo('exefs/code.bin');
  s = await S.salvarPatch();
  assert.deepStrictEqual(s.erros, []);
  assert.ok(!fs.existsSync(path.join(P, TID, 'code.bin')));
});
teste('prévia: fonte com os acentos do português e limites das falas', async () => {
  const f = S.previaRecurso('fonte', []);
  if (!f) return;            // sem a fonte na pasta de teste
  for (const c of 'áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ') assert.ok(f.glifos[c], 'falta ' + c);
  const lim = S.previaRecurso('limites', []);
  assert.ok(lim.largura > 200 && lim.linhas >= 2);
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
