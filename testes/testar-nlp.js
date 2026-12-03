// Testes do plugin New Love Plus+ com os arquivos REAIS do jogo (não são distribuídos). Informe a pasta do
// jogo extraído (com exheader.bin e romfs) e, se quiser, a pasta com o patch em inglês já aplicado:
//   node testes\testar-nlp.js "E:\Projetos\Tradução\New Love Plus Plus\ROM\EXTRAIDA" ["...\EXTRAIDA-EN"]
// Tudo é feito numa pasta temporária: o jogo extraído só é lido.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { Sessao } = require('../nucleo/sessao');
const pluginsLib = require('../nucleo/plugins');
const SC = require('../plugins/new-love-plus/lib/script');
const TR = require('../plugins/new-love-plus/lib/textresource');
const CB = require('../plugins/new-love-plus/lib/codebin');
const VZ = require('../plugins/new-love-plus/lib/vozes');
const SIREN = require('../modulos/lib/siren14');
const IB = require('../plugins/new-love-plus/lib/imgbin');
const PK = require('../plugins/new-love-plus/lib/pak');
const FONTE = require('../plugins/new-love-plus/lib/fonte');
const pngLib = require('../modulos/lib/png');
const zlibNode = require('zlib');
const wavLib = require('../modulos/lib/wav');

const ROM = process.argv[2] || process.env.E4T_NLP_ROM;
const EN = process.argv[3] || process.env.E4T_NLP_EN || (ROM ? ROM.replace(/[\\/]+$/, '') + '-EN' : '');
const BIN = ROM ? path.join(ROM, 'romfs', 'script', 'bin') : '';
if (!ROM || !fs.existsSync(path.join(BIN, 'script'))) {
  console.log('Informe a pasta do New Love Plus+ extraído: node testes\\testar-nlp.js "<pasta>" ["<pasta com o patch em inglês>"]');
  process.exit(0);
}
const temEN = fs.existsSync(path.join(EN, 'romfs', 'script', 'bin'));
const DTR = path.join(ROM, 'romfs', 'SystemData', 'TextResource');

let ok = 0, falhas = 0;
const fila = [];
const teste = (nome, fn) => fila.push([nome, fn]);
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'e4t-nlp-'));
const P = path.join(raiz, 'Patch'), PR = path.join(raiz, 'Projetos');
fs.mkdirSync(P); fs.mkdirSync(PR);
const TID = '00040000000F4E00';
const S = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(path.join(__dirname, '..', 'plugins')), programa: 'teste' });
const PASTAS = ['script', 'NLP_01', 'NLP_02'].filter(p => fs.existsSync(path.join(BIN, p)));
const arquivos = (pasta, ext) => fs.readdirSync(path.join(BIN, pasta)).filter(f => f.endsWith(ext)).sort();

teste('cifra e contêiner: todo .dbin2 e .sbin2 volta aos mesmos bytes', async () => {
  let n = 0;
  for (const pasta of PASTAS) for (const f of [...arquivos(pasta, '.dbin2'), ...arquivos(pasta, '.sbin2')]) {
    const b = fs.readFileSync(path.join(BIN, pasta, f));
    assert.ok(SC.montar(b, new Map()).equals(b), pasta + '/' + f);
    n++;
  }
  assert.ok(n > 0);
  console.log(`      (${n} arquivos)`);
});

let TOTAL = 0;
teste('textos: ler e remontar sem mudanças devolve o mesmo arquivo; todas as partes são SDL2', async () => {
  for (const pasta of PASTAS) for (const f of arquivos(pasta, '.dbin2')) {
    const b = fs.readFileSync(path.join(BIN, pasta, f));
    for (const p of SC.abrir(b).partes) assert.ok(SC.ehSdl(p.dados), pasta + '/' + f);
    const L = SC.lerTextos(b);
    TOTAL += L.length;
    assert.ok(SC.montarTextos(b, new Map(L.map(e => [e.id, e.texto]))).buf.equals(b), pasta + '/' + f);
  }
  console.log(`      (${TOTAL} textos)`);
});

teste('textos maiores e com acentos: a cena muda, as outras partes ficam iguais e o alinhamento é mantido', async () => {
  const f = arquivos('script', '.dbin2').find(x => SC.lerTextos(fs.readFileSync(path.join(BIN, 'script', x))).some(e => e.tipo === 'fala'));
  const b = fs.readFileSync(path.join(BIN, 'script', f));
  const L = SC.lerTextos(b);
  const alvo = L.find(e => e.tipo === 'fala');
  const novo = 'Ação, coração e pão — ' + 'x'.repeat(200) + '\nsegunda linha';
  const r = SC.montarTextos(b, new Map([[alvo.id, novo]]));
  assert.deepStrictEqual(r.erros, []);
  const L2 = SC.lerTextos(r.buf);
  assert.strictEqual(L2.length, L.length);
  L2.forEach((e, i) => assert.strictEqual(e.texto, e.id === alvo.id ? novo : L[i].texto));
  const a = SC.abrir(b), c = SC.abrir(r.buf);
  c.partes.forEach((p, i) => { assert.strictEqual(p.pos % 8, 0); assert.strictEqual(p.id, a.partes[i].id); if (i !== alvo.cena) assert.ok(p.dados.equals(a.partes[i].dados)); });
});

let LISTA;
teste('o plugin é escolhido pelo Title ID; aba Textos com os grupos e sem o "○○○○○○○○"', async () => {
  const e = S.criar({ pastaJogo: ROM, pastaPatch: P, pastaProjeto: PR, nome: 'NLP' });
  assert.strictEqual(e.plugin.id, 'new-love-plus');
  assert.strictEqual(e.abas.textos, true);
  LISTA = S.textosListar();
  assert.deepStrictEqual(LISTA.erros, []);
  assert.deepStrictEqual(LISTA.grupos.map(g => g.id), ['manaka', 'rinko', 'nene', 'comuns', 'nomes', 'interface', 'leituras', 'fixos', 'sistema']);
  const es = LISTA.entradas;
  assert.ok(!es.some(x => /^○+$/.test(x.original)));
  const cont = Object.fromEntries(LISTA.grupos.map(g => [g.id, es.filter(x => x.grupo === g.id).length]));
  console.log('      ' + JSON.stringify(cont) + ` — ${es.length} na aba, ${es.reduce((s, x) => s + (x.repeticoes || 1), 0)} com as cópias`);
  // um nome aparece uma vez só
  const nomes = es.filter(x => x.grupo === 'nomes').map(x => x.original);
  assert.strictEqual(new Set(nomes).size, nomes.length);
  if (es.some(x => x.vpath.includes('/script/t'))) assert.ok(nomes.includes('高嶺'));
  // falas têm quem fala; o filtro é o arquivo
  const fala = es.find(x => x.info && x.info.tipo === 'fala');
  assert.ok(fala.info.falante != null);
  assert.match(fala.filtro, /^[tkap]\d+$/);
});

teste('a tradução vale para as cópias (estações e as três pastas) e vai para o patch', async () => {
  // a fala com mais cópias
  const x = LISTA.entradas.filter(e => e.grupo !== 'nomes').sort((a, b) => (b.repeticoes || 1) - (a.repeticoes || 1))[0];
  const T = 'Tradução de teste — ação';
  const r = S.textoDefinir(x.vpath, x.id, T);
  assert.strictEqual(r.erro, null);
  const res = await S.salvarPatch();
  assert.deepStrictEqual(res.erros, []);
  const arq = x.vpath.split('/').pop();
  let achadas = 0;
  for (const pasta of PASTAS) {
    const orig = path.join(BIN, pasta, arq), gerado = path.join(P, TID, 'romfs', 'script', 'bin', pasta, arq);
    if (!fs.existsSync(orig)) continue;
    const Lo = SC.lerTextos(fs.readFileSync(orig));
    const n = Lo.filter(e => e.texto === x.original).length;
    if (!n) continue;
    assert.ok(fs.existsSync(gerado), 'não gerado: ' + pasta + '/' + arq);
    const Lg = SC.lerTextos(fs.readFileSync(gerado));
    Lg.forEach((e, i) => assert.strictEqual(e.texto, Lo[i].texto === x.original ? T : Lo[i].texto));
    achadas += n;
  }
  assert.strictEqual(achadas, x.repeticoes || 1);
  console.log(`      (${achadas} cópias de "${x.original.slice(0, 20)}")`);
  // desfazer apaga do patch
  S.textoDefinir(x.vpath, x.id, null);
  const r2 = await S.salvarPatch();
  assert.ok(r2.apagados.length > 0);
});

teste('exportar e importar TXT pelo ID arquivo:cena:texto', async () => {
  const exp = require('../plugins/new-love-plus/plugin').textos.exportacao.txt;
  const es = LISTA.entradas.slice(0, 30);
  const txt = exp.exportar(es);
  assert.match(txt, /#### [tkap]\d+:\d\d:\d+ \| /);
  const volta = exp.importar(txt.replace(es[1].original.replace(/\n/g, '\r\n'), 'novo'), es, { todas: LISTA.entradas });
  assert.strictEqual(volta.length, es.length);
  assert.strictEqual(volta[1].k, es[1].k);
  assert.strictEqual(volta[1].texto, 'novo');
});

teste('referência em inglês (pasta "-EN" ao lado): mesma cena e mesmo índice', async () => {
  if (!temEN) { console.log('      (sem a pasta do patch em inglês: pulado)'); return; }
  const x = LISTA.entradas.find(e => e.vpath.includes('/script/') && e.info.tipo === 'fala' && fs.existsSync(path.join(EN, ...e.vpath.split('/'))));
  if (!x) { console.log('      (nenhum arquivo em comum: pulado)'); return; }
  const r = S.textosReferencias(x.vpath, x.id);
  assert.strictEqual(r.length, 1);
  assert.match(r[0].texto, /[A-Za-z]/);
  console.log(`      ${x.original.slice(0, 20)} → ${r[0].texto.replace(/\n/g, ' ').slice(0, 40)}`);
});

teste('interface: textresource, textos fixos e code.bin voltam aos mesmos bytes', async () => {
  const b = fs.readFileSync(path.join(DTR, 'textresource_jpn.trb'));
  const L = TR.ler(b);
  assert.strictEqual(L.length, 25346);
  assert.ok(TR.montar(b, new Map(L.map((t, i) => [String(i), t.texto]))).buf.equals(b));
  const r = fs.readFileSync(path.join(DTR, 'textresource_resident_jpn.trb'));
  assert.ok(TR.montarResident(r, new Map(TR.lerResident(r).map(e => [e.id, e.texto]))).buf.equals(r));
  const c = fs.readFileSync(path.join(ROM, 'exefs', 'code.bin'));
  const LC = CB.extrair(c);
  assert.strictEqual(LC.length, 13);
  assert.ok(CB.montar(c, new Map(LC.map(e => [e.id, e.texto]))).buf.equals(c));
});

teste('aba Textos: grupos da interface, listas escondidas e limites dos textos fixos', async () => {
  LISTA = S.textosListar();
  const es = LISTA.entradas;
  const tr = es.filter(x => x.vpath.endsWith('textresource_jpn.trb'));
  assert.ok(!tr.some(x => +x.id >= 15559 && +x.id <= 18724));                 // caracteres da digitação
  assert.ok(!tr.some(x => +x.id >= 22514 && +x.id <= 23355));                 // palavras bloqueadas
  assert.ok(tr.filter(x => x.grupo === 'leituras').length > 3000);
  assert.strictEqual(tr.find(x => x.id === '500').filtro, 'Datas, províncias e apelidos');
  const fixos = es.filter(x => x.grupo === 'fixos');
  assert.ok(fixos.length > 1000 && !fixos.some(x => x.original.includes('▲')));
  assert.strictEqual(es.filter(x => x.grupo === 'sistema').length, 13);
  console.log('      ' + ['interface', 'leituras', 'fixos', 'sistema'].map(g => `${g}: ${es.filter(x => x.grupo === g).length}`).join(' · '));
  const f = fixos.find(x => x.original === '高嶺ちゃん');
  assert.match(S.textoDefinir(f.vpath, f.id, 'Takane-chan com acentuação demais').erro, /Não cabe/);
  assert.strictEqual(S.textoDefinir(f.vpath, f.id, 'Takane-chan').erro, null);
  const c = es.find(x => x.grupo === 'sistema' && x.original === '%d月 %d日');
  assert.strictEqual(S.textoDefinir(c.vpath, c.id, '%d/%d').erro, null);
});

teste('interface no patch: textresource cresce, o config acompanha e o resto fica igual', async () => {
  const ui = LISTA.entradas.find(x => x.vpath.endsWith('textresource_jpn.trb') && x.id === '500');
  S.textoDefinir(ui.vpath, ui.id, 'Nene-kun (ção)');
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  const base = path.join(P, TID, 'romfs', 'SystemData', 'TextResource');
  const novo = fs.readFileSync(path.join(base, 'textresource_jpn.trb'));
  const L0 = TR.ler(fs.readFileSync(path.join(DTR, 'textresource_jpn.trb'))), L1 = TR.ler(novo);
  L1.forEach((t, i) => assert.strictEqual(t.texto, i === 500 ? 'Nene-kun (ção)' : L0[i].texto));
  const cfg = fs.readFileSync(path.join(base, 'textresource_config.trb'));
  assert.strictEqual(cfg.readUInt32LE(8), novo.length);
  const res = fs.readFileSync(path.join(base, 'textresource_resident_jpn.trb'));
  assert.ok(TR.lerResident(res).some(e => e.texto === 'Takane-chan'));
  const code = fs.readFileSync(path.join(P, TID, 'code.bin'));
  assert.strictEqual(code.length, CB.TAMANHO);
  assert.ok(code.includes(Buffer.from('%d/%d\0')));
  if (temEN) assert.strictEqual(S.textosReferencias(ui.vpath, ui.id)[0].texto, 'Nene-kun');
  // desfazer tudo da interface apaga os quatro arquivos do patch
  S.textoDefinir(ui.vpath, ui.id, null);
  const f = LISTA.entradas.find(x => x.grupo === 'fixos' && x.original === '高嶺ちゃん'); S.textoDefinir(f.vpath, f.id, null);
  const c = LISTA.entradas.find(x => x.grupo === 'sistema' && x.original === '%d月 %d日'); S.textoDefinir(c.vpath, c.id, null);
  await S.salvarPatch();
  for (const n of ['textresource_jpn.trb', 'textresource_config.trb', 'textresource_resident_jpn.trb']) assert.ok(!fs.existsSync(path.join(base, n)), n);
  assert.ok(!fs.existsSync(path.join(P, TID, 'code.bin')));
});

const SOM = path.join(ROM, 'romfs', 'Plus', 'Sound');
const temVozes = fs.existsSync(path.join(SOM, 'Siren14Voice.spp'));
teste('vozes: índice, lipsync e codec Siren14 (decodificar e recodificar)', async () => {
  if (!temVozes) { console.log('      (sem Siren14Voice.spp: pulado)'); return; }
  const idx = fs.readFileSync(path.join(SOM, 'Siren14voice.bin'));
  const I = VZ.lerIndice(idx);
  assert.strictEqual(I.length, 92654);
  assert.ok(VZ.gravarIndice(I, idx.readUInt32LE(I.length * 8)).equals(idx));
  const lip = fs.readFileSync(path.join(ROM, 'romfs', 'SystemData', 'Lipsync', 'lipsync_jpn.lip'));
  assert.strictEqual(lip.readUInt32BE(12), 92654);
  assert.ok(VZ.ajustarLip(lip, new Map(I.map((e, i) => [i, e.tam]))).equals(lip));   // valor = tamanho / 3
  const fd = fs.openSync(path.join(SOM, 'Siren14Voice.spp'), 'r');
  try {
    for (const id of [0, 1, 10500, 75000, 92653]) {
      const b = Buffer.alloc(I[id].tam); fs.readSync(fd, b, 0, b.length, I[id].pos);
      const a = SIREN.decodificar(b);
      assert.strictEqual(a.length, b.length / 46 * 640);
      const d = SIREN.decodificar(SIREN.codificar(a));
      let s = 0, x2 = 0, y2 = 0; for (let i = 0; i < a.length; i++) { s += a[i] * d[i + 640]; x2 += a[i] * a[i]; y2 += d[i + 640] * d[i + 640]; }
      assert.ok(s / Math.sqrt(x2 * y2) > 0.97, 'voz ' + id);
    }
  } finally { fs.closeSync(fd); }
});

let AUD;
teste('aba Áudios: as 92.654 vozes, grupos e as falas ligadas', async () => {
  if (!temVozes) { console.log('      (sem Siren14Voice.spp: pulado)'); return; }
  AUD = S.audiosListar();
  assert.strictEqual(AUD.itens.filter(i => i.id.startsWith('voz:')).length, 92654);
  const cont = {}; for (const i of AUD.itens) if (i.id.startsWith('voz:')) cont[i.grupo] = (cont[i.grupo] || 0) + 1;
  console.log('      ' + JSON.stringify(cont));
  const it = AUD.itens.find(i => i.grupo === 'v-nene' && i.falas.length);
  assert.ok(it && it.taxa === 32000 && it.canais === 1 && it.duracao > 0);
  // faixas das vozes que não aparecem nos roteiros (para achar os nomes e apelidos)
  const soltas = AUD.itens.filter(i => i.grupo === 'v-outras').map(i => i.ordem);
  const faixas = []; for (const v of soltas) { const f = faixas[faixas.length - 1]; if (f && v === f[1] + 1) f[1] = v; else faixas.push([v, v]); }
  console.log(`      vozes fora dos roteiros: ${soltas.length} em ${faixas.length} faixas; maiores: ` +
    faixas.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).slice(0, 8).map(f => `${f[0]}–${f[1]}`).join(', '));
  // aba Textos: a fala tem a voz
  const L = S.textosListar().entradas;
  const fala = L.find(e => e.vozes && e.vozes.length);
  assert.ok(fala && /Siren14Voice\.spp::\d{5}\.s14$/.test(fala.vozes[0]));
});

teste('dublagem de uma voz: o patch leva o .spp com a voz no fim, o índice e o lipsync', async () => {
  if (!temVozes) { console.log('      (sem Siren14Voice.spp: pulado)'); return; }
  const it = AUD.itens.find(i => i.grupo === 'v-nene' && i.falas.length);
  const vp = it.vpaths[0], id = VZ.idDe(vp.split('::').pop());
  const seg = new Float32Array(32000 * 2).map((_, i) => Math.sin(i / 9) * 0.3);           // 2 s
  S.audioDublar([vp], wavLib.gravarWav({ canais: [seg], taxa: 32000 }), 'teste.wav');
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  const tamOrig = fs.statSync(path.join(SOM, 'Siren14Voice.spp')).size;
  const pS = path.join(P, TID, 'romfs', 'Plus', 'Sound');
  const spp = path.join(pS, 'Siren14Voice.spp'), idx = fs.readFileSync(path.join(pS, 'Siren14voice.bin'));
  const I = VZ.lerIndice(idx);
  assert.strictEqual(I[id].pos, tamOrig);
  assert.strictEqual(fs.statSync(spp).size, tamOrig + I[id].tam);
  assert.strictEqual(idx.readUInt32LE(I.length * 8), tamOrig + I[id].tam);
  assert.strictEqual(I[id].tam, (Math.ceil(64000 / 640) + 1) * 46);
  const lip = fs.readFileSync(path.join(P, TID, 'romfs', 'SystemData', 'Lipsync', 'lipsync_jpn.lip'));
  assert.strictEqual(lip.readUInt32BE(16 + id * 8 + 4), Math.floor(I[id].tam / 3));
  // a voz nova volta parecida com a dublagem
  const fd = fs.openSync(spp, 'r'); const b = Buffer.alloc(I[id].tam); fs.readSync(fd, b, 0, b.length, I[id].pos); fs.closeSync(fd);
  const d = SIREN.decodificar(b);
  let s = 0, x2 = 0, y2 = 0; for (let i = 0; i < seg.length; i++) { const y = d[i + 640] / 32768; s += seg[i] * y; x2 += seg[i] * seg[i]; y2 += y * y; }
  assert.ok(s / Math.sqrt(x2 * y2) > 0.9);
  // desfazer apaga os três do patch
  S.audioDesfazer([vp]);
  await S.salvarPatch();
  for (const f of [spp, path.join(pS, 'Siren14voice.bin'), path.join(P, TID, 'romfs', 'SystemData', 'Lipsync', 'lipsync_jpn.lip')]) assert.ok(!fs.existsSync(f), f);
});

// ---------------- músicas, efeitos e outras vozes (parte 6) ----------------
teste('sons: músicas, vozes do minijogo (P1+P2), vozes do sistema, TV, efeitos, ambientes, minijogos e DLC', async () => {
  if (!AUD) { console.log('      (pulado)'); return; }
  const sons = AUD.itens.filter(i => i.id.startsWith('snd:'));
  const cont = {}; for (const i of sons) cont[i.grupo] = (cont[i.grupo] || 0) + 1;
  console.log('      ' + JSON.stringify(cont));
  assert.strictEqual(cont.musicas, 81);
  assert.strictEqual(cont['vx-minijogo'], 198);
  assert.strictEqual(cont.tv, 3);
  for (const g of ['v-manaka', 'v-rinko', 'v-nene']) assert.strictEqual(sons.filter(i => i.grupo === g && i.filtro === 'Sistema').length, 4, g);
  assert.ok(cont['ef-sistema'] > 30 && cont['ef-eventos'] > 300 && cont.ambientes > 100 && cont.minijogos > 50 && cont.dlc > 10);
  assert.ok(!sons.some(i => /::BGM/.test(i.vpaths[0])), 'instrumentos das músicas sequenciadas ficam de fora');
  assert.ok(sons.filter(i => i.grupo === 'vx-minijogo').every(i => i.vpaths.length === 2));
  const erros = sons.filter(i => i.erro || i.problema);
  assert.deepStrictEqual(erros.map(i => i.nome + ': ' + (i.erro || i.problema)), []);
  assert.ok(sons.every(i => i.avisoDuracao));
  assert.strictEqual(sons.filter(i => i.filtro === 'Outros').length, 2);
});

teste('dublagem de um efeito do grupo embutido (SE_SYS) e de uma voz do minijogo (vai para P1 e P2)', async () => {
  if (!AUD) { console.log('      (pulado)'); return; }
  const bcsarM = require('../modulos/bcsar');
  const sons = AUD.itens.filter(i => i.id.startsWith('snd:'));
  const ef = sons.find(i => i.grupo === 'ef-sistema'), vx = sons.find(i => i.grupo === 'vx-minijogo');
  const tom = (taxa, seg) => new Float32Array(Math.round(taxa * seg)).map((_, i) => Math.sin(i / 7) * 0.3);
  S.audioDublar(ef.vpaths, wavLib.gravarWav({ canais: Array.from({ length: ef.canais }, () => tom(ef.taxa, ef.duracao * 2)), taxa: ef.taxa }), 'efeito.wav');
  S.audioDublar(vx.vpaths, wavLib.gravarWav({ canais: Array.from({ length: vx.canais }, () => tom(vx.taxa, 1)), taxa: vx.taxa }), 'voz.wav');
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  // a lista avisa: a dublagem do efeito ficou mais longa
  const it = S.audiosListar().itens.find(i => i.id === ef.id);
  assert.ok(it.dub && it.dub.duracao > it.duracao && it.avisoDuracao);
  // BCSAR: só a onda trocada muda; o resto (sequências, bancos, outras ondas) fica igual
  const rel = ef.vpaths[0].split('::')[0], nome = ef.vpaths[0].split('::')[1];
  const orig = fs.readFileSync(path.join(ROM, rel)), novo = fs.readFileSync(path.join(P, TID, rel));
  for (const x of bcsarM.listar(orig)) if (x.nome !== nome) assert.ok(bcsarM.extrair(novo, x.nome).equals(bcsarM.extrair(orig, x.nome)), x.nome);
  assert.ok(require('../modulos/cwav').info(bcsarM.extrair(novo, nome)).duracao > ef.duracao * 1.5);
  const pa = bcsarM.abrir(orig), pb = bcsarM.abrir(novo);
  pa.arquivos.forEach((a, i) => { if (a.externo) return; const t = orig.toString('latin1', a.pos, a.pos + 4); if (t === 'CSEQ' || t === 'CBNK') assert.ok(orig.subarray(a.pos, a.pos + a.tam).equals(novo.subarray(pb.arquivos[i].pos, pb.arquivos[i].pos + pb.arquivos[i].tam)), 'arquivo ' + i); });
  // voz do minijogo: P1 e P2 no patch, iguais
  const [p1, p2] = vx.vpaths.map(v => fs.readFileSync(path.join(P, TID, v)));
  assert.ok(p1.equals(p2));
  S.audioDesfazer(ef.vpaths); S.audioDesfazer(vx.vpaths);
  await S.salvarPatch();
  assert.ok(!fs.existsSync(path.join(P, TID, rel)));
});

// ---------------- img.bin: imagens e fonte (parte 5) ----------------
const IMG = path.join(ROM, 'romfs', 'img.bin');
const temImg = fs.existsSync(IMG);
const leitor = (arq) => (pos, n) => { const fd = fs.openSync(arq, 'r'); try { const b = Buffer.alloc(n); const k = fs.readSync(fd, b, 0, n, pos); return b.subarray(0, k); } finally { fs.closeSync(fd); } };
let ENTS = null;
teste('img.bin: índice, pacotes PACK (a área descomprimida bate com o índice) e as duas fontes', async () => {
  if (!temImg) { console.log('      (sem img.bin: pulado)'); return; }
  const ler = leitor(IMG);
  ENTS = IB.lerIndice(ler);
  const com = IB.comDados(ENTS);
  assert.strictEqual(ENTS.length, 5794);
  let paks = 0;
  for (const e of com) if (e.tipo === 'PAK ') {
    const c = ler(e.inicio, 0x20);
    assert.strictEqual(c.toString('latin1', 0, 4), 'PACK', 'entrada ' + e.i);
    assert.strictEqual(c.readUInt32LE(0x14), e.a, 'área descomprimida da entrada ' + e.i);
    assert.ok(c.readUInt32LE(0x18) <= e.espaco || e.espaco == null, 'tamanho da entrada ' + e.i);
    paks++;
  }
  for (const i of [5370, 5371]) {
    const f = FONTE.ler(ler(ENTS[i].inicio, ENTS[i].a));
    assert.strictEqual(f.n, 3905);
    for (let k = 1; k < f.n; k++) assert.ok(f.regs[k].codigo >= f.regs[k - 1].codigo);
  }
  console.log(`      (${com.length} entradas com dados, ${paks} pacotes)`);
});

let IMGS = null;
teste('aba Imagens: grupos e quantidades', async () => {
  if (!temImg) { console.log('      (sem img.bin: pulado)'); return; }
  const t0 = Date.now();
  IMGS = S.imagensListar();
  const cont = {}; for (const a of IMGS.arquivos) cont[a.grupo] = (cont[a.grupo] || 0) + 1;
  console.log(`      ${JSON.stringify(cont)} — ${IMGS.arquivos.length} arquivos em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  assert.strictEqual(cont.fonte, 2);
  assert.ok(cont.interface > 5000 && cont.modelos > 1000 && cont.cenarios > 1000 && cont.minijogos > 1000);
  if (temEN) assert.ok(cont.ingles > 500, 'imagens mudadas pelo inglês');
  // as fontes já vêm com a folha 1 editada (letras do português)
  for (const vp of FONTE.FONTES) assert.ok(S.imagensTexturas(vp).texturas.some(t => t.i === 0 && t.status === 'editada'), vp);
});

teste('texturas: TEX, .l2mgtex, BCLIM e JPG abrem (formatos e problemas)', async () => {
  if (!IMGS) { console.log('      (pulado)'); return; }
  const fmts = {}, probs = {};
  let n = 0;
  const amostra = IMGS.arquivos.filter((a, k) => a.grupo !== 'cenarios' || k % 40 === 0);
  for (const a of amostra) {
    const info = S.arvore.abrir(a.vpath);
    const tipo = a.vpath.split('.').pop();
    if (!info.imagem) { probs[tipo + ': ' + (info.erroFormato || info.erro || 'sem formato')] = (probs[tipo + ': ' + (info.erroFormato || info.erro || 'sem formato')] || 0) + 1; continue; }
    for (const t of info.imagem.texturas) {
      n++;
      const k = tipo + ' ' + t.formato; fmts[k] = (fmts[k] || 0) + 1;
      if (t.problema) { const p = tipo + ': ' + t.problema.replace(/\d+/g, 'N'); probs[p] = (probs[p] || 0) + 1; }
    }
  }
  console.log('      formatos: ' + JSON.stringify(fmts));
  if (Object.keys(probs).length) console.log('      problemas: ' + JSON.stringify(probs));
  const totalProb = Object.values(probs).reduce((x, y) => x + y, 0);
  assert.ok(totalProb <= n * 0.01, `${totalProb} texturas com problema de ${n}`);
  // uma de cada tipo decodifica
  for (const ext of ['bclim', 'texi', 'l2mgtex', 'jpg', 'fntb']) {
    const a = IMGS.arquivos.find(x => x.vpath.endsWith('.' + ext) && !S.imagensTexturas(x.vpath).texturas[0].problema);
    assert.ok(a, ext);
    const p = pngLib.lerPng(S.imagemPng(a.vpath, 0, 'original'));
    assert.ok(p.W > 0 && p.H > 0, ext);
  }
});

teste('imagem editada: img.bin do mesmo tamanho, só o pacote dela e as fontes mudam, zlib com o tamanho exato', async () => {
  if (!IMGS) { console.log('      (pulado)'); return; }
  // de preferência uma que o inglês traduziu (a versão inglesa vira a "edição")
  const cand = IMGS.arquivos.filter(a => a.vpath.endsWith('.bclim') && (temEN ? a.grupo === 'ingles' : a.grupo === 'interface'));
  let alvo = null, pngNovo = null;
  for (const a of cand.slice(0, 200)) {
    const t = S.imagensTexturas(a.vpath).texturas[0];
    if (t.problema || t.W * t.H < 2000) continue;
    if (temEN && S.imagensTexturas(a.vpath).referencias.length) { pngNovo = S.imagemPng(a.vpath, 0, 'ref:0'); alvo = a; break; }
    if (!temEN) { const im = pngLib.lerPng(S.imagemPng(a.vpath, 0, 'original')); for (let y = 0; y < Math.min(8, im.H); y++) for (let x = 0; x < Math.min(16, im.W); x++) { const o = (y * im.W + x) * 4; im.rgba[o] = 255 - im.rgba[o]; im.rgba[o + 3] = 255; } pngNovo = pngLib.gravarPng(im); alvo = a; break; }
  }
  assert.ok(alvo, 'nenhuma imagem para testar');
  S.imagemImportar(alvo.vpath, 0, pngNovo);
  const t0 = Date.now();
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  console.log(`      (${alvo.vpath.split('::').slice(1).join(' › ')}; SALVAR em ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  const gerado = path.join(P, TID, 'romfs', 'img.bin');
  assert.strictEqual(fs.statSync(gerado).size, fs.statSync(IMG).size);
  const lerG = leitor(gerado), lerO = leitor(IMG);
  // índice igual
  assert.ok(lerG(0, 0x800 + ENTS.length * 20).equals(lerO(0, 0x800 + ENTS.length * 20)));
  // entradas diferentes: só o pacote da imagem e as fontes
  const pak = +alvo.vpath.split('::')[1];
  const mudadas = [];
  for (const e of IB.comDados(ENTS)) {
    const tam = IB.tamanhoDe(e, lerO);
    if (!lerG(e.inicio, tam).equals(lerO(e.inicio, tam))) mudadas.push(e.i);
  }
  assert.deepStrictEqual(mudadas.sort((a, b) => a - b), [pak, 5370, 5371].sort((a, b) => a - b));
  // o pacote: mesmo tamanho comprimido de cada arquivo, e a imagem é a importada
  const bO = lerO(ENTS[pak].inicio, IB.tamanhoDe(ENTS[pak], lerO)), bG = lerG(ENTS[pak].inicio, bO.length);
  const pO = PK.ler(bO), pG = PK.ler(bG);
  pO.els.forEach((e, k) => { assert.strictEqual(pG.els[k].clen, e.clen); assert.strictEqual(pG.els[k].dlen, e.dlen); if (e.cmp && e.clen) zlibNode.inflateSync(bG.subarray(pG.els[k].coff, pG.els[k].coff + pG.els[k].clen)); });
  // fonte no patch: as letras novas existem e os registros estão em ordem
  const f = FONTE.ler(lerG(ENTS[5371].inicio, ENTS[5371].a));
  const cods = new Set(f.regs.map(x => x.codigo));
  for (const ch of 'ãçÉ') assert.ok(cods.has(FONTE.codigoDe(ch)), ch);
  for (let k = 1; k < f.n; k++) assert.ok(f.regs[k].codigo >= f.regs[k - 1].codigo);
  S.imagemDesfazer(alvo.vpath, 0);
});

teste('code.bin: a quebra de linha conta as letras acentuadas como meia largura (vai junto com qualquer texto traduzido)', async () => {
  const x = LISTA.entradas.find(e => e.grupo === 'manaka');
  S.textoDefinir(x.vpath, x.id, 'Olá, ação!');
  await S.salvarPatch();
  const code = fs.readFileSync(path.join(P, TID, 'code.bin'));
  assert.ok(CB.colunasAplicadas(code));
  assert.strictEqual(CB.extrair(code).length, 13);
  S.textoDefinir(x.vpath, x.id, null);
});

teste('referência em inglês das imagens e prévia com a fonte das falas', async () => {
  const f = S.previaRecurso('fonte', []);
  assert.ok(f && f.w === 14 && f.h === 14);
  const m = new Map(f.mapa);
  for (const ch of 'áãçÉ«—') assert.ok(m.has(ch.codePointAt(0)), ch);
  if (!IMGS || !temEN) { console.log('      (sem o img.bin em inglês: referência pulada)'); return; }
  const a = IMGS.arquivos.find(x => x.grupo === 'ingles' && x.vpath.endsWith('.bclim'));
  const t = S.imagensTexturas(a.vpath);
  assert.deepStrictEqual(t.referencias, ['Inglês']);
  const en = pngLib.lerPng(S.imagemPng(a.vpath, 0, 'ref:0'));
  assert.strictEqual(en.W, t.texturas[0].W);
  const b = IMGS.arquivos.find(x => x.grupo === 'interface');
  assert.deepStrictEqual(S.imagensTexturas(b.vpath).referencias, []);
});

teste('verificação ao abrir sem problemas', async () => {
  S.textoDefinir(LISTA.entradas[0].vpath, LISTA.entradas[0].id, 'Oi');
  await S.salvarPatch();
  assert.deepStrictEqual((await S.verificar()).problemas, []);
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
