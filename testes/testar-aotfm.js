// Testes do plugin Attack of the Friday Monsters! A Tokyo Tale com os arquivos REAIS do jogo (não são
// distribuídos). Informe a pasta do jogo extraído (com exheader.bin e romfs):
//   node testes\testar-aotfm.js "E:\Projetos\Tradução\Attack of the Friday Monsters! A Tokyo Tale\ROM\EXTRAIDA"
// Tudo é feito numa pasta temporária: o jogo extraído só é lido.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { Sessao } = require('../nucleo/sessao');
const pluginsLib = require('../nucleo/plugins');
const L = require('../modulos/lz11');
const ofs3 = require('../modulos/ofs3');
const R = require('../plugins/attack-of-the-friday-monsters/lib/roteiro');

const ROM = process.argv[2] || process.env.E4T_AOTFM_ROM;
if (!ROM || !fs.existsSync(path.join(ROM, 'romfs', 'gkk', 'map_gz'))) {
  console.log('Informe a pasta do Attack of the Friday Monsters! extraído: node testes\\testar-aotfm.js "<pasta>"');
  process.exit(0);
}

let ok = 0, falhas = 0;
const fila = [];
const teste = (nome, fn) => fila.push([nome, fn]);
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'e4t-aotfm-'));
const P = path.join(raiz, 'Patch'), PR = path.join(raiz, 'Projetos');
fs.mkdirSync(P); fs.mkdirSync(PR);
const TID = '00040000000E7600';
const S = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(path.join(__dirname, '..', 'plugins')), programa: 'teste' });
const DIR = path.join(ROM, 'romfs', 'gkk', 'map_gz');
const noPatch = (mapa) => path.join(P, TID, 'romfs', 'gkk', 'map_gz', mapa + '.lz');
// falas de um mapa (do jogo ou do patch) -> { rótulo: texto }
function falas(buf) {
  const d = L.abrir(buf);
  const n = ofs3.listar(d).find(x => /^01\./.test(x.nome));
  let b = ofs3.extrair(d, n.nome);
  if (L.detectar('', b)) b = L.abrir(b);
  const r = {};
  for (const s of R.ler(b)) for (const f of s.falas) r[f.rotulo] = R.decodificar(f.raw);
  return r;
}
const mapas = fs.readdirSync(DIR).filter(f => f.endsWith('.lz')).sort();

teste('o plugin é escolhido pelo Title ID e a aba Textos aparece', async () => {
  const e = S.criar({ pastaJogo: ROM, pastaPatch: P, pastaProjeto: PR, nome: 'AotFM' });
  assert.strictEqual(e.plugin.id, 'attack-of-the-friday-monsters');
  assert.strictEqual(e.abas.textos, true);
});

teste('todo roteiro volta aos mesmos bytes; códigos legíveis vão e voltam', async () => {
  let n = 0, f = 0;
  for (const m of mapas) {
    const d = L.abrir(fs.readFileSync(path.join(DIR, m)));
    const x = ofs3.listar(d).find(y => /^01\./.test(y.nome));
    if (!x) continue;
    let b = ofs3.extrair(d, x.nome);
    if (L.detectar('', b)) b = L.abrir(b);
    if (!R.ehRoteiro(b)) continue;
    const t = new Map();
    for (const s of R.ler(b)) for (const fa of s.falas) { const txt = R.decodificar(fa.raw); assert.ok(R.codificar(txt).equals(fa.raw), m + ' ' + fa.rotulo); t.set(fa.rotulo, txt); f++; }
    assert.ok(R.montar(b, t).buf.equals(b), m);
    n++;
  }
  assert.strictEqual(n, 81); assert.strictEqual(f, 7103);
});

let LISTA;
teste('aba Textos: 2.738 textos (cada fala uma vez), grupos e quem fala', async () => {
  LISTA = S.textosListar();
  assert.deepStrictEqual(LISTA.erros, []);
  assert.deepStrictEqual(LISTA.grupos.map(g => g.id), ['episodios', 'extras', 'cartas', 'dicas', 'titulos', 'fichas', 'comentarios', 'interface', 'sistema']);
  const e = LISTA.entradas;
  const falas = e.filter(x => x.info && x.info.falante !== undefined);
  assert.strictEqual(new Set(falas.map(x => x.id)).size, falas.length);   // sem repetidas
  assert.strictEqual(falas.length, 2014 - 30);                            // 2S0000_xx (só espaços) ficam de fora
  const cont = (g) => e.filter(x => x.grupo === g).length;
  assert.deepStrictEqual(LISTA.grupos.map(g => cont(g.id)), [1356, 282, 333, 13, 28, 75, 390, 122, 139]);
  const emily = e.find(x => x.id === '0M1100_10');
  assert.strictEqual(emily.filtro, 'Bakery Lady / Emily'); assert.strictEqual(emily.info.placa, 'Emily');
  assert.strictEqual(e.find(x => x.id === '0M1000_00').info.placa, 'Bakery Lady');
  assert.strictEqual(e.find(x => x.id === '0M1100_N0').filtro, 'Sem nome (narração e sistema)');
  assert.ok(e.find(x => x.id === '0M1100_00').original.includes('Got it?{balao}{2001}In fact'));
  assert.ok(e.find(x => x.id === '0M1100_N0').original.includes('{balao:156}'));
  const rep = e.filter(x => x.repeticoes > 1);
  assert.ok(rep.length > 1000);
  assert.ok(LISTA.codigos.some(c => c.codigo === '{balao}'));
});

teste('código inválido é recusado e não é guardado', async () => {
  const x = LISTA.entradas.find(y => y.id === '0M1000_00');
  assert.match(S.textoDefinir(x.vpath, x.id, 'Oi {pagina}').erro, /desconhecido/);
  assert.match(S.textoDefinir(x.vpath, x.id, 'Oi {balao:31}').erro, /31/);
  assert.match(S.textoDefinir(x.vpath, x.id, 'Oi }').erro, /solto/);
});

const T1 = 'Como você consegue esquecer\nalguma coisa toda manhã?{balao}Toda manhã! Toda, toda manhã mesmo!!!';
let afetados, idA211;
teste('a tradução de uma fala vale para todos os mapas onde ela aparece', async () => {
  const x = LISTA.entradas.find(y => y.id === '0M1000_00');
  const r = S.textoDefinir(x.vpath, x.id, T1);
  assert.strictEqual(r.erro, null); assert.strictEqual(r.status, 'traduzido');
  const reps = S.textos.repeticoes(x.vpath, x.id);
  assert.strictEqual(reps.length, x.repeticoes);
  for (const [vp, id] of reps) assert.strictEqual(S.arvore.textosDe(vp).edicoes[id].texto, T1, vp);
  afetados = reps.map(([vp]) => vp.split('/').pop().split('.')[0]).sort();
  // revisado também vai para as cópias
  S.textoDefinir(x.vpath, x.id, { texto: T1, status: 'revisado' });
  for (const [vp, id] of reps) assert.strictEqual(S.arvore.textosDe(vp).edicoes[id].status, 'revisado');
  assert.strictEqual(S.textosListar().entradas.find(y => y.id === '0M1000_00').status, 'revisado');
});

teste('fala do roteiro comprimido de novo (A211xx) e editada pela aba Arquivos também se espalha', async () => {
  const vp = 'romfs/gkk/map_gz/A21105.lz::01.lz';
  const a = S.arquivoAbrir(vp);
  assert.strictEqual(a.formato.id, 'roteiro-aotfm');
  const id = idA211 = a.texto.entradas[0].id;
  S.textoSalvar(vp, { [id]: 'Fala traduzida pelo A21105' });
  for (const m of ['A21100', 'A21101', 'A21108']) assert.strictEqual(S.arvore.textosDe(`romfs/gkk/map_gz/${m}.lz::01.lz`).edicoes[id].texto, 'Fala traduzida pelo A21105');
  assert.strictEqual(S.textosListar().entradas.find(y => y.id === id).traducao, 'Fala traduzida pelo A21105');
});

teste('SALVAR: grava os mapas com as falas traduzidas; o resto do mapa fica igual', async () => {
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  const gravados = r.gravados.map(g => g.split('/').pop().replace('.lz', ''));
  for (const m of afetados) assert.ok(gravados.includes(m), m);
  assert.ok(gravados.includes('A21100') && gravados.includes('A21108'));
  for (const m of afetados) {
    const orig = fs.readFileSync(path.join(DIR, m + '.lz')), novo = fs.readFileSync(noPatch(m));
    const fo = falas(orig), fn = falas(novo);
    assert.strictEqual(fn['0M1000_00'], T1, m);
    if (fo[idA211] !== undefined) assert.strictEqual(fn[idA211], 'Fala traduzida pelo A21105', m);
    for (const k of Object.keys(fo)) if (k !== '0M1000_00' && k !== idA211) assert.strictEqual(fn[k], fo[k], m + ' ' + k);
    // os outros arquivos do mapa (modelos, texturas...) continuam iguais
    const a = L.abrir(orig), b = L.abrir(novo);
    for (const x of ofs3.listar(a)) if (!/^01\./.test(x.nome)) assert.ok(ofs3.extrair(a, x.nome).equals(ofs3.extrair(b, x.nome)), m + ' ' + x.nome);
  }
  assert.deepStrictEqual((await S.verificar()).problemas, []);
});

teste('desfazer a fala tira a tradução de todos os mapas e apaga os arquivos do patch', async () => {
  const x = LISTA.entradas.find(y => y.id === '0M1000_00');
  S.textoDefinir(x.vpath, x.id, null);
  const id = S.arquivoAbrir('romfs/gkk/map_gz/A21105.lz::01.lz').texto.entradas[0].id;
  S.textoSalvar('romfs/gkk/map_gz/A21100.lz::01.lz', { [id]: '' });
  const r = await S.salvarPatch();
  assert.strictEqual(r.gravados.length, 0);
  assert.ok(r.apagados.length >= afetados.length + 9);
  for (const m of afetados) assert.ok(!fs.existsSync(noPatch(m)), m);
});

teste('reabrir o projeto mantém as traduções', async () => {
  const x = LISTA.entradas.find(y => y.id === '0E0090_04');
  S.textoDefinir(x.vpath, x.id, 'Aceitar o desafio?');
  const arq = S.projeto.arquivo;
  S.fechar(); S.abrir(arq);
  const e = S.textosListar().entradas.find(y => y.id === '0E0090_04');
  assert.strictEqual(e.traducao, 'Aceitar o desafio?');
  for (const [vp, id] of S.textos.repeticoes(e.vpath, e.id)) assert.strictEqual(S.arvore.textosDe(vp).edicoes[id].texto, 'Aceitar o desafio?');
});

teste('dicas e tutorial (sys_data.lz): mesmo texto dos mapas, a tradução vai para os dois lugares', async () => {
  const L = S.textosListar();
  const d = L.entradas.find(x => x.id === '0M0300_N0');
  assert.strictEqual(d.grupo, 'dicas');
  const vpEV = 'romfs/gkk/sys_data/sys_data.lz::system_event.bin::EV_1s0000.bin';
  assert.ok(S.textos.repeticoes(d.vpath, d.id).some(([vp]) => vp === vpEV));
  const T = 'Uma dica sábia!{balao:151}O Sohta acabou de ganhar uma carta de monstro, que coisa boa!';
  assert.strictEqual(S.textoDefinir(d.vpath, d.id, T).erro, null);
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  assert.ok(r.gravados.includes('romfs/gkk/sys_data/sys_data.lz'));
  const sd = require('../modulos/lz11').abrir(fs.readFileSync(path.join(P, TID, 'romfs', 'gkk', 'sys_data', 'sys_data.lz')));
  const ev = ofs3.extrair(ofs3.extrair(sd, 'system_event.bin'), 'EV_1s0000.bin');
  const f = R.lerAvulso(ev)[0].falas.find(x => x.rotulo === '0M0300_N0');
  assert.strictEqual(R.decodificar(f.raw), T);
  assert.strictEqual(falas(fs.readFileSync(noPatch('A03000')))['0M0300_N0'], T);
  S.textoDefinir(d.vpath, d.id, null);
});

teste('títulos, fichas e comentários: campos de tamanho fixo, com limite', async () => {
  const L = S.textosListar().entradas;
  const ep = L.find(x => x.grupo === 'titulos' && x.id === 'EP01');
  assert.strictEqual(ep.original, 'A Fateful Friday Errand');
  assert.match(S.textoDefinir(ep.vpath, ep.id, 'x'.repeat(40)).erro, /até 39/);
  S.textoDefinir(ep.vpath, ep.id, 'Um recado fatídico de sexta-feira');
  const ficha = L.find(x => x.grupo === 'fichas' && x.id === 'C01.nome');
  assert.strictEqual(ficha.filtro, 'Pailar');
  S.textoDefinir(ficha.vpath, ficha.id, 'Pailar, o Planta');
  const com = L.find(x => x.grupo === 'comentarios' && x.id === 'G01.1');
  S.textoDefinir(com.vpath, com.id, 'Parece bom!▼Vamos lá!');
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  const tabelas = require('../plugins/attack-of-the-friday-monsters/lib/tabelas');
  const ler = (fmt, b) => Object.fromEntries(tabelas.formatos.find(f => f.id === fmt).ler(b).entradas.map(x => [x.id, x.texto]));
  const epb = ofs3.extrair(fs.readFileSync(path.join(P, TID, 'romfs', 'gkk', 'episode', 'episode.bin')), 'epsetting.dat');
  assert.strictEqual(ler('tabela-aotfm-episodios', epb).EP01, 'Um recado fatídico de sexta-feira');
  assert.strictEqual(ler('tabela-aotfm-episodios', epb).EP02, 'Love, Courage, and Confections');
  const cd = fs.readFileSync(path.join(P, TID, 'romfs', 'gkk', 'cardgame', 'carddata.bin'));
  assert.strictEqual(ler('tabela-aotfm-cartas', ofs3.extrair(cd, '00.bin'))['C01.nome'], 'Pailar, o Planta');
  assert.strictEqual(ler('tabela-aotfm-comentarios', ofs3.extrair(cd, '25.bin'))['G01.1'], 'Parece bom!▼Vamos lá!');
  for (const x of [ep, ficha, com]) S.textoDefinir(x.vpath, x.id, null);
});

teste('interface (layouts): texto e sombra iguais traduzidos uma vez; moldes ficam de fora', async () => {
  const L = S.textosListar().entradas.filter(x => x.grupo === 'interface');
  assert.ok(!L.some(x => /aaaa|zzz|EpisodeXX|０/.test(x.original)));
  const ng = L.find(x => x.original === 'New Game');
  assert.strictEqual(ng.filtro, 'Layout sta_menu');
  const save = L.find(x => x.original === 'Save data not found.');
  assert.ok(save.repeticoes >= 2);
  S.textoDefinir(ng.vpath, ng.id, 'Novo jogo');
  S.textoDefinir(save.vpath, save.id, 'Nenhum dado salvo foi encontrado.');
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  const darc = require('../modulos/darc'), bclyt = require('../modulos/bclyt');
  const t = (arc, lyt) => bclyt.ler(darc.extrair(arc, lyt)).entradas;
  const title = fs.readFileSync(path.join(P, TID, 'romfs', 'gkk', 'lyt', 'title.arc'));
  assert.strictEqual(t(title, 'blyt/sta_menu.bclyt').find(x => x.id === ng.id).texto, 'Novo jogo');
  const sub = ofs3.extrair(fs.readFileSync(path.join(P, TID, 'romfs', 'gkk', 'lyt', 'sub_screen.bin')), '00.arc');
  const cop = t(sub, 'blyt/' + save.vpath.split('/').pop()).filter(x => x.texto === 'Nenhum dado salvo foi encontrado.');
  assert.strictEqual(cop.length, save.repeticoes);                       // texto e sombra
  for (const x of [ng, save]) S.textoDefinir(x.vpath, x.id, null);
});

teste('sistema (code.bin): no lugar quando cabe; maior vai para a área nova e o exheader acompanha', async () => {
  const L = S.textosListar().entradas.filter(x => x.grupo === 'sistema');
  const vazio = L.find(x => x.original === 'Empty'), salvar = L.find(x => x.original.startsWith('Saving...'));
  S.textoDefinir(vazio.vpath, vazio.id, 'Vazio');
  let r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  assert.ok(r.gravados.includes('exefs/code.bin'));
  assert.ok(!fs.existsSync(path.join(P, TID, 'exheader.bin')));       // coube: o exheader não muda
  S.textoDefinir(salvar.vpath, salvar.id, 'Salvando o seu progresso no cartão...\nPor favor, não desligue o console agora.');
  r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  const code = fs.readFileSync(path.join(P, TID, 'code.bin')), exh = fs.readFileSync(path.join(P, TID, 'exheader.bin'));
  assert.ok(code.length > 0x198000);
  assert.ok(0x17C000 + exh.readUInt32LE(0x38) <= code.length);          // o segmento de dados vai até a área nova
  assert.strictEqual(exh.readUInt32LE(0x3C), 0);                           // o bss passou a fazer parte dele
  const CB = require('../plugins/attack-of-the-friday-monsters/lib/codebin');
  const orig = fs.readFileSync(path.join(ROM, 'exefs', 'code.bin'));
  const ref = [...Array(orig.length >> 2).keys()].find(i => orig.readUInt32LE(i * 4) === parseInt(salvar.id, 16) + 0x100000);
  const p = code.readUInt32LE(ref * 4) - 0x100000;
  assert.ok(p >= 0x198000);
  let fim = p; while (code.readUInt16LE(fim)) fim += 2;
  assert.strictEqual(CB.decodificar(code, p, fim), 'Salvando o seu progresso no cartão...\nPor favor, não desligue o console agora.');
  assert.deepStrictEqual((await S.verificar()).problemas, []);
  for (const x of [vazio, salvar]) S.textoDefinir(x.vpath, x.id, null);
  r = await S.salvarPatch();
  assert.ok(r.apagados.includes('exefs/code.bin') && r.apagados.includes('exheader.bin'));
});

teste('exportar e importar sem mexer em nada não muda nenhum texto (todos os grupos, 3 formatos)', async () => {
  const F = S.ferramentas;
  for (const g of S.textosListar().grupos) for (const formato of ['txt', 'json', 'planilha']) {
    const pr = F.textosPrevia({ formato, escopo: g.id, conteudo: F.textosExportar({ formato, escopo: g.id }).dados });
    assert.deepStrictEqual([pr.erros, pr.mudancas.map(m => m.id)], [[], []], `${g.id} ${formato}`);
  }
});

teste('exportar e importar (TXT, JSON e planilha) pelo rótulo; a importação também vale para todos os mapas', async () => {
  const F = S.ferramentas;
  for (const formato of ['txt', 'json', 'planilha']) {
    const ex = F.textosExportar({ formato, escopo: 'cartas' });
    assert.strictEqual(ex.quantidade, 333);
    let conteudo = ex.dados;
    const alvo = '3E7001_00', novo = `Parece bom! (${formato})`;
    if (formato === 'txt') {
      const t = conteudo.toString('utf8');
      assert.ok(t.includes('#### 3E7001_00 | '));
      conteudo = Buffer.from(t.replace(/(#### 3E7001_00 \| [^\r\n]*\r\n)[^\r\n]*/, `$1${novo}`), 'utf8');
    } else if (formato === 'json') {
      const j = JSON.parse(conteudo.toString('utf8').replace(/^﻿/, ''));
      assert.ok(j.entradas[0].quemFala);
      j.entradas.find(x => x.id === alvo).traducao = novo;
      conteudo = Buffer.from(JSON.stringify(j), 'utf8');
    } else {
      const { lerXlsx, gravarXlsx } = require('../modulos/lib/xlsx');
      const abas = lerXlsx(conteudo);
      assert.deepStrictEqual(abas.map(a => a.nome), ['Batalha de cartas']);
      const a = abas[0]; const l = a.linhas.find(x => x[0] === alvo); l[3] = novo;
      conteudo = gravarXlsx([{ nome: a.nome, colunas: a.linhas[0].map(t => ({ titulo: t, largura: 20 })), linhas: a.linhas.slice(1) }], 'x');
    }
    const pr = F.textosPrevia({ formato, escopo: 'cartas', conteudo });
    assert.deepStrictEqual(pr.erros, [], formato);
    assert.strictEqual(pr.mudancas.length, 1, formato);
    F.textosAplicar(pr.mudancas);
    const e = S.textosListar().entradas.find(x => x.id === alvo);
    assert.strictEqual(e.traducao, novo, formato);
    for (const [vp, id] of S.textos.repeticoes(e.vpath, e.id)) assert.strictEqual(S.arvore.textosDe(vp).edicoes[id].texto, novo, formato + ' ' + vp);
  }
});

teste('exportar/importar outros grupos: id "onde:id" (code.bin, layout, fichas)', async () => {
  const F = S.ferramentas;
  for (const [escopo, id, novo] of [['sistema', 'code.bin:17972C', 'Vazio'], ['interface', null, 'Novo jogo'], ['fichas', 'cartas:C02.nome', 'Progenodonte']]) {
    let t = F.textosExportar({ formato: 'txt', escopo }).dados.toString('utf8');
    const alvo = id || (t.match(/#### (layout sta_menu:[^ ]+) \| [^\r\n]*\r\nNew Game/) || [])[1];
    assert.ok(alvo, escopo);
    const re = new RegExp('(#### ' + alvo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' \\| [^\\r\\n]*\\r\\n)[^\\r\\n]*');
    assert.ok(re.test(t), alvo);
    t = t.replace(re, `$1${novo}`);
    const pr = F.textosPrevia({ formato: 'txt', escopo, conteudo: Buffer.from(t, 'utf8') });
    assert.deepStrictEqual(pr.erros, [], escopo);
    assert.strictEqual(pr.mudancas.length, 1, escopo);
    F.textosAplicar(pr.mudancas);
    assert.strictEqual(S.textosListar().entradas.find(x => x.k === pr.mudancas[0].k).traducao, novo);
  }
});

teste('fonte: letras do português nas células do cirílico, nas duas cópias, e a prévia usa a fonte nova', async () => {
  const FONTE = require('../plugins/attack-of-the-friday-monsters/lib/fonte');
  const B = require('../modulos/bcfnt'), darc = require('../modulos/darc');
  for (const vp of FONTE.FONTES) {
    const a = S.arquivoAbrir(vp);
    assert.strictEqual(a.formato.id, 'fonte-aotfm', vp);
    assert.deepStrictEqual(a.imagem.texturas.filter(t => t.editada).map(t => t.i), [30, 31, 32, 33, 34, 35], vp);
  }
  // prévia: os códigos novos existem e têm a largura da letra base
  const f = S.previaRecurso('fonte', []), m = new Map(f.mapa);
  for (const ch of FONTE.LETRAS) assert.ok(m.has(ch.codePointAt(0)), ch);
  assert.ok(!m.has('Ж'.codePointAt(0)));
  assert.deepStrictEqual(f.larg[m.get('é'.codePointAt(0))], f.larg[m.get('e'.codePointAt(0))]);
  // SALVAR: as duas cópias iguais, com as letras novas; o tamanho quase não muda
  await S.salvarPatch();
  const t = darc.extrair(fs.readFileSync(path.join(P, TID, 'romfs', 'gkk', 'lyt', 'title.arc')), 'font/kk_KN_Font.bcfnt');
  const sub = darc.extrair(ofs3.extrair(fs.readFileSync(path.join(P, TID, 'romfs', 'gkk', 'lyt', 'sub_screen.bin')), '00.arc'), 'font/kk_KN_Font.bcfnt');
  assert.ok(t.equals(sub));
  const orig = darc.extrair(fs.readFileSync(path.join(ROM, 'romfs', 'gkk', 'lyt', 'title.arc')), 'font/kk_KN_Font.bcfnt');
  assert.ok(t.length - orig.length < 2048);                       // o bloco de busca refeito vai para o fim
  // como o console: o primeiro bloco CMAP cuja faixa contém o código decide (o 0000–FFFF esconde os de depois)
  const fi = t.readUInt16LE(6); let pp = t.readUInt32LE(fi + 0x18), dono = null;
  while (pp) { const c = pp - 8; if (0xE1 >= t.readUInt16LE(c + 8) && 0xE1 <= t.readUInt16LE(c + 10)) { dono = c; break; } pp = t.readUInt32LE(c + 16); }
  assert.ok(dono != null);
  const nScan = t.readUInt16LE(dono + 20), codigos = [];
  for (let i = 0; i < nScan; i++) codigos.push(t.readUInt16LE(dono + 22 + i * 4));
  assert.ok(codigos.includes(0xE1) && codigos.includes(0xE7));
  assert.deepStrictEqual(codigos, [...codigos].sort((x, y) => x - y));
  const fo = B.lerFonte(t);
  assert.strictEqual(fo.mapa.size, B.lerFonte(orig).mapa.size);   // o cirílico sai, o português entra
  assert.strictEqual(fo.mapa.get('ã'.codePointAt(0)), B.lerFonte(orig).mapa.get(FONTE.DOADORES[3].codePointAt(0)));
  // desfazer uma folha tira as letras dela
  const vp = FONTE.FONTES[0], folha = B.celula(fo, fo.mapa.get('á'.codePointAt(0))).folha;
  S.arvore.desfazerImagem(vp, folha);
  await S.salvarPatch();
  const t2 = darc.extrair(fs.readFileSync(path.join(P, TID, 'romfs', 'gkk', 'lyt', 'title.arc')), 'font/kk_KN_Font.bcfnt');
  assert.ok(!B.lerFonte(t2).mapa.has('á'.codePointAt(0)));
  assert.ok(B.lerFonte(t2).mapa.has('Ç'.codePointAt(0)));
});

teste('prévia: peças do balão, placa e rosto de quem fala e medidas dos painéis dos layouts', async () => {
  const p = S.previaRecurso('balao', []);
  for (const n of ['msg_win_A0', 'msg_win_A1', 'msg_win_B0', 'msg_win_B1', 'msg_win_y', 'page_mk']) assert.ok(p[n] && p[n].W && p[n].rgba.length === p[n].W * p[n].H * 4, n);
  assert.deepStrictEqual([p.msg_win_A0.W, p.msg_win_A0.H], [56, 96]);
  const emily = S.previaRecurso('falante', [256 + 7]);                 // placa B (o nome) e o rosto
  assert.deepStrictEqual([emily.placa.W, emily.placa.H, emily.rosto.W], [144, 24, 32]);
  const pai = S.previaRecurso('falante', [1]);                        // o 01 tem rosto A/B
  assert.ok(pai.placa && pai.rosto);
  assert.deepStrictEqual(S.previaRecurso('falante', [0xFFFF]), { placa: null, rosto: null });
  const pn = S.previaRecurso('painel', ['romfs/gkk/lyt/title.arc::blyt/sta_menu.bclyt', 'font_02']);
  assert.ok(Math.abs(pn.largura - 83.16) < 0.01 && Math.abs(pn.fonteX - 23.04) < 0.01);
  assert.strictEqual(S.previaRecurso('painel', ['romfs/gkk/lyt/title.arc::blyt/sta_menu.bclyt', 'nao_existe']), null);
});

teste('aba Arquivos: medidas dos painéis dos layouts com a fonte do jogo; largura mudada vale na prévia', async () => {
  const vp = 'romfs/gkk/lyt/title.arc::blyt/sta_menu.bclyt';
  const a = S.arquivoAbrir(vp);
  const pn = a.texto.paineis.font_02;
  assert.ok(Math.abs(pn.largura - 83.16) < 0.01 && pn.telaY === 1 && pn.fonte === 'kk_KN_Font.bcfnt');
  const m = a.texto.metricas['kk_KN_Font.bcfnt'];
  assert.ok(m && m.largura === 24 && m.avancos.length > 500);
  // "Continue" mede exatamente a largura do painel (o layout foi feito do tamanho do texto)
  const av = new Map(m.avancos), w = [...'Continue'].reduce((x, ch) => x + av.get(ch.codePointAt(0)) * pn.fonteX / m.largura, 0) + 7 * pn.espacoLetras;
  assert.ok(Math.abs(w - pn.largura) < 0.5);
  // notebook.arc não tem a fonte: o plugin diz onde ela está
  const nb = S.arquivoAbrir('romfs/gkk/lyt/notebook.arc::blyt/techo_ue.bclyt');
  assert.ok(nb.texto.metricas['kk_KN_Font.bcfnt']);
  // imagem AUTOSAVE da tela de escolher o save: pic1 auto_mk_00..02 (uma por espaço), textura auto_mk.bclim
  const sl = 'romfs/gkk/lyt/title.arc::blyt/save_load.bclyt', sa = S.arquivoAbrir(sl);
  const am = sa.texto.paineis['@auto_mk_00'];
  assert.deepStrictEqual([am.tipo, am.textura, am.pai, am.y, am.telaY], ['pic1', 'auto_mk.bclim', 'tag_01', -13, 46]);
  S.painelSalvar(sl, '@auto_mk_00', { x: 90, y: -20 });
  const rs = await S.salvarPatch();
  assert.deepStrictEqual(rs.erros, []);
  const tn = fs.readFileSync(path.join(P, TID, 'romfs/gkk/lyt/title.arc'));
  const gs = require('../modulos/bclyt').geometria(require('../modulos/darc').extrair(tn, 'blyt/save_load.bclyt')).paineis;
  assert.deepStrictEqual([gs['@auto_mk_00'].x, gs['@auto_mk_00'].y, gs['@auto_mk_01'].y], [90, -20, -13]);
  S.painelSalvar(sl, '@auto_mk_00', null);
  S.painelSalvar(vp, 'font_02', { largura: 100 });
  assert.strictEqual(S.previaRecurso('painel', [vp, 'font_02']).largura, 100);
  S.painelSalvar(vp, 'font_02', null);
  assert.ok(Math.abs(S.previaRecurso('painel', [vp, 'font_02']).largura - 83.16) < 0.01);
});

teste('imagens: grupos, fonte uma vez só (com a cópia), placas por personagem', async () => {
  const I = S.exigirImagens().listar();
  assert.deepStrictEqual(I.grupos.map(g => g.id), ['interface', 'placas', 'cartas', 'mapas', 'personagens', 'fonte']);
  const fontes = I.arquivos.filter(a => a.grupo === 'fonte');
  assert.deepStrictEqual(fontes.map(a => a.vpath), ['romfs/gkk/lyt/title.arc::font/kk_KN_Font.bcfnt']);
  assert.deepStrictEqual(S.imagens.copias(fontes[0].vpath), ['romfs/gkk/lyt/sub_screen.bin::00.arc::font/kk_KN_Font.bcfnt']);
  const placa = I.arquivos.find(a => /name_07_B/.test(a.vpath));
  assert.strictEqual(placa.grupo, 'placas'); assert.strictEqual(placa.filtro, 'Bakery Lady / Emily');
  assert.ok(!I.arquivos.some(a => /test|card3d_test|lv5\//.test(a.vpath)));
});

teste('imagens repetidas: editar a fonte ou um modelo de mapa vale para todas as cópias', async () => {
  const png = require('../modulos/lib/png');
  const I = S.exigirImagens().listar();
  // fonte: editar a folha 0 na cópia que aparece muda as duas
  const vf = I.arquivos.find(a => a.grupo === 'fonte').vpath, copia = S.imagens.copias(vf)[0];
  const img = png.lerPng(S.arvore.imagemPng(vf, 0, 'original'));
  img.rgba[3] = 255;   // um pixel diferente
  S.imagemImportar(vf, 0, png.gravarPng(img));
  assert.ok(S.arvore.abrir(copia).imagem.texturas.find(t => t.i === 0).editada);
  S.imagemDesfazer(vf, 0);
  assert.ok(!S.arvore.abrir(copia).imagem.texturas.find(t => t.i === 0).editada);
  // modelo de mapa com cópias em outros mapas
  const m = I.arquivos.find(a => a.grupo === 'mapas' && S.imagens.copias(a.vpath).length >= 1);
  assert.ok(m, 'nenhum modelo repetido nos mapas');
  const cs = S.imagens.copias(m.vpath);
  const t0 = S.arvore.abrir(m.vpath).imagem.texturas[0];
  const im = png.lerPng(S.arvore.imagemPng(m.vpath, t0.i, 'original'));
  for (let k = 0; k < im.rgba.length; k += 4) { im.rgba[k] = 255 - im.rgba[k]; }
  S.imagemImportar(m.vpath, t0.i, png.gravarPng(im));
  for (const c of cs) assert.ok(S.arvore.abrir(c).imagem.texturas.find(t => t.i === t0.i).editada, c);
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  for (const c of [m.vpath, ...cs]) assert.ok(r.gravados.includes(c.split('::')[0]), c);
  S.arvore.desfazer(m.vpath);
  for (const c of cs) assert.ok(!S.arvore.abrir(c).imagem.texturas.some(t => t.editada), c);
});

teste('áudios: narrações ligadas às falas; a voz aparece na aba Textos; dublagem vira BCSTM no SALVAR', async () => {
  const A = S.audiosListar();
  assert.deepStrictEqual(A.grupos.map(g => g.id), ['narracoes', 'vozes', 'musicas', 'efeitos', 'curtos']);
  const itens = A.itens || A.audios;
  const n = itens.find(x => x.id === 'strm:0m0300_N0');
  assert.strictEqual(n.grupo, 'narracoes');
  assert.strictEqual(n.falas[0].id, '0M0300_N0');
  const fala = S.textosListar().entradas.find(x => x.id === '0M0300_N0');
  assert.deepStrictEqual(fala.vozes, ['romfs/gkk/sound/stream/0m0300_N0.dspadpcm.bcstm']);
  if (itens.find(x => x.id === 'strm:BGM01')) assert.strictEqual(itens.find(x => x.id === 'strm:BGM01').grupo, 'musicas');
  // dublagem
  const wav = require('../modulos/lib/wav');
  const seg = new Float32Array(32728).map((_, i) => Math.sin(i / 10) * 0.3);
  S.audioDublar(n.vpaths, wav.gravarWav({ canais: [seg], taxa: 32728 }), 'teste.wav');
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  const saida = path.join(P, TID, 'romfs', 'gkk', 'sound', 'stream', '0m0300_N0.dspadpcm.bcstm');
  const bcstm = require('../modulos/bcstm');
  const info = bcstm.info(fs.readFileSync(saida));
  assert.strictEqual(info.codec, 'DSP-ADPCM'); assert.strictEqual(info.taxa, 32728);
  S.audioDesfazer(n.vpaths);
});

teste('áudios do kk.bcsar: 62 sons com o nome do jogo; o anúncio dublado volta ao pacote no SALVAR', async () => {
  const bcsar = require('../modulos/bcsar');
  const SAR = 'romfs/gkk/sound/kk.bcsar';
  const orig = fs.readFileSync(path.join(ROM, SAR));
  assert.ok(bcsar.substituir(orig, new Map()).equals(orig));
  const itens = S.audiosListar().itens || S.audiosListar().audios;
  const sar = itens.filter(x => x.id.startsWith('sar:'));
  assert.strictEqual(sar.length, 62);
  assert.strictEqual(sar.filter(x => x.grupo === 'curtos').length, 60);
  assert.ok(sar.find(x => x.nome === 'SE_SYS_CURSOR').filtro === 'Menu');
  assert.ok(sar.find(x => x.nome === 'SE_BATTLE_CMAN_FOOT').filtro === 'Batalha');
  const an = sar.find(x => x.nome === 'SE_ENV_SHOUTENGAI_ANNOUNCE');
  assert.strictEqual(an.grupo, 'vozes'); assert.ok(/fala/.test(an.nota));
  assert.strictEqual(an.vpaths[0], SAR + '::SE_ENV_SHOUTENGAI_ANNOUNCE.bcwav');
  // dublagem mais longa que o original (20 s contra 16,7 s; a tela converte a taxa antes)
  const wav = require('../modulos/lib/wav');
  const seg = new Float32Array(12000 * 20).map((_, i) => Math.sin(i / 7) * 0.3);
  S.audioDublar(an.vpaths, wav.gravarWav({ canais: [seg], taxa: 12000 }), 'anuncio.wav');
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  assert.ok(r.gravados.includes(SAR));
  const novo = fs.readFileSync(path.join(P, TID, SAR));
  const cwav = require('../modulos/cwav');
  const info = cwav.info(bcsar.extrair(novo, 'SE_ENV_SHOUTENGAI_ANNOUNCE.bcwav'));
  assert.strictEqual(info.taxa, 12000); assert.ok(Math.abs(info.duracao - 20) < 0.01);
  for (const x of bcsar.listar(orig)) if (x.nome !== 'SE_ENV_SHOUTENGAI_ANNOUNCE.bcwav') assert.ok(bcsar.extrair(novo, x.nome).equals(bcsar.extrair(orig, x.nome)), x.nome);
  S.audioDesfazer(an.vpaths);
  const r2 = await S.salvarPatch();
  assert.ok(r2.apagados.includes(SAR));
});

(async () => {
  for (const [nome, fn] of fila) {
    try { await fn(); ok++; console.log('  ok  ' + nome); }
    catch (e) { falhas++; console.log('FALHA ' + nome + '\n      ' + (e && e.stack || e).toString().split('\n').slice(0, 3).join('\n      ')); }
  }
  S.fechar();
  fs.rmSync(raiz, { recursive: true, force: true });
  console.log(`\n${ok} ok, ${falhas} falha(s)`);
  process.exit(falhas ? 1 : 0);
})();
