// Testes da etapa 5: áudio (CWAV, HCA, WAV, MP3), dublagens no projeto, SALVAR com a versão já
// convertida guardada, deslocamento, desfazer, incorporação do patch e o plugin Code of Princess.
//   node testes\testar-audios.js                       (só com arquivos de mentira)
//   node testes\testar-audios.js "D:\...\Rom Extraida"  (também com os áudios reais do Code of Princess)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const C = require('./construtores');
const { Sessao } = require('../nucleo/sessao');
const pluginsLib = require('../nucleo/plugins');
const wav = require('../modulos/lib/wav');
const cw = require('../modulos/lib/cwav');
const cwavMod = require('../modulos/cwav');
const hcaMod = require('../modulos/hca');
const darcMod = require('../modulos/darc');
const { gravarMp3 } = require('../modulos/lib/mp3');
const { deslocar } = require('../nucleo/arvore');

let ok = 0, falhas = 0;
const fila = [];
const teste = (nome, fn) => fila.push([nome, fn]);
const ROM = process.argv[2] || process.env.E4T_COP_ROM;

// som de mentira: senoide com envelope
function seno(n, taxa, freq = 440, canais = 1) {
  return Array.from({ length: canais }, (_, c) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = 0.5 * Math.sin(2 * Math.PI * (freq + c * 110) * i / taxa) * Math.min(1, i / 200, (n - i) / 200); return a; });
}
const correlacao = (a, b) => { let s = 0, x = 0, y = 0; const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) { s += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return s / Math.sqrt(x * y || 1); };

// ---------------- jogo de mentira: CWAV solto e dentro de um DARC ----------------
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'e4t-audios-'));
const TID = '0004000000123400';
const J = path.join(raiz, 'Jogo'), P = path.join(raiz, 'Patch'), PR = path.join(raiz, 'Projetos');
const T_ = (...p) => path.join(P, TID, ...p);
const escrever = (rel, dados) => { const p = path.join(J, ...rel.split('/')); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, dados); };
const SOM = cw.montarCwav(seno(16000, 16000), 16000, false);
const SOM2 = cw.montarCwav(seno(8000, 22050, 660, 2), 22050, true);
fs.mkdirSync(path.join(J, 'exefs'), { recursive: true });
const exh = Buffer.alloc(0x800); exh.writeBigUInt64LE(BigInt('0x' + TID), 0x200);
fs.writeFileSync(path.join(J, 'exheader.bin'), exh);
fs.writeFileSync(path.join(J, 'exefs', 'code.bin'), Buffer.alloc(300, 1));
escrever('romfs/sound/voz.bcwav', SOM);
escrever('romfs/sound/pacote.arc', C.darc([{ nome: 'a.bcwav', dados: SOM2 }, { nome: 'leia.txt', dados: Buffer.from('oi') }]));
fs.mkdirSync(P); fs.mkdirSync(PR);
const S = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(path.join(raiz, 'sem-plugins')), programa: 'teste' });
// "dublagem": já convertida para a taxa e os canais do original (a interface faz isso)
const DUB = wav.gravarWav({ canais: seno(20000, 16000, 300), taxa: 16000 });
const DUB2 = wav.gravarWav({ canais: seno(11025, 22050, 500, 2), taxa: 22050 });

// ---------------- bibliotecas ----------------
teste('WAV: grava e lê de volta (16 bits), e lê float 32', async () => {
  const a = seno(1000, 8000, 440, 2);
  const r = wav.lerWav(wav.gravarWav({ canais: a, taxa: 8000 }));
  assert.strictEqual(r.taxa, 8000); assert.strictEqual(r.canais.length, 2); assert.strictEqual(r.canais[0].length, 1000);
  assert.ok(Math.abs(r.canais[1][500] - a[1][500]) < 1e-4);
  const f = Buffer.alloc(44 + 8); f.write('RIFF', 0); f.write('WAVEfmt ', 8); f.writeUInt32LE(16, 16); f.writeUInt16LE(3, 20); f.writeUInt16LE(1, 22);
  f.writeUInt32LE(1000, 24); f.writeUInt16LE(32, 34); f.write('data', 36); f.writeUInt32LE(8, 40); f.writeFloatLE(0.5, 44); f.writeFloatLE(-0.25, 48);
  assert.deepStrictEqual([...wav.lerWav(f).canais[0]], [0.5, -0.25]);
  assert.throws(() => wav.lerWav(Buffer.from('nada')), /WAV/);
});
teste('CWAV: lê, decodifica e recodifica em DSP-ADPCM mantendo taxa, canais e laço', async () => {
  const i = cwavMod.info(SOM2);
  assert.deepStrictEqual([i.codec, i.taxa, i.canais, i.amostras, i.laco], ['DSP-ADPCM', 22050, 2, 8000, true]);
  const d = cwavMod.decodificar(SOM2);
  assert.ok(correlacao(d.canais[0], seno(8000, 22050, 660, 2)[0]) > 0.98);
  const novo = cwavMod.codificar(SOM2, seno(5000, 22050, 200, 2));
  assert.deepStrictEqual([cwavMod.info(novo).amostras, cwavMod.info(novo).taxa, cwavMod.info(novo).laco], [5000, 22050, true]);
  assert.ok(!cwavMod.detectar('x', Buffer.from('CWAX'.padEnd(80))));
});
teste('MP3: exporta (taxa fora do padrão vira 44.100 Hz)', async () => {
  const m = gravarMp3({ canais: seno(16364, 16364), taxa: 16364 });
  assert.ok(m.length > 1000);
  assert.ok(m[0] === 0xFF && (m[1] & 0xE0) === 0xE0, 'começa com um quadro MP3');
});
teste('deslocamento: + põe silêncio antes, − corta o começo', async () => {
  const a = [Float32Array.from([1, 2, 3, 4])];
  assert.deepStrictEqual([...deslocar(a, 1000, 2)[0]], [0, 0, 1, 2, 3, 4]);
  assert.deepStrictEqual([...deslocar(a, 1000, -1)[0]], [2, 3, 4]);
  assert.strictEqual(deslocar(a, 1000, 0), a);
});

// ---------------- projeto ----------------
teste('aba Arquivos: o CWAV abre como áudio (solto e dentro do pacote)', async () => {
  S.criar({ pastaJogo: J, pastaPatch: P, pastaProjeto: PR, nome: 'Audios' });
  const a = S.arquivoAbrir('romfs/sound/voz.bcwav');
  assert.strictEqual(a.formato.tipo, 'audio');
  assert.deepStrictEqual([a.audio.codec, a.audio.taxa, a.audio.canais, a.audio.dub], ['DSP-ADPCM', 16000, 1, null]);
  const b = S.arquivoAbrir('romfs/sound/pacote.arc::a.bcwav');
  assert.strictEqual(b.audio.canais, 2);
  const w = wav.lerWav(S.audioWav('romfs/sound/voz.bcwav', 'original'));
  assert.strictEqual(w.canais[0].length, 16000);
  assert.strictEqual(S.audioWav('romfs/sound/voz.bcwav', 'dublagem'), null);
});
teste('dublagem com taxa ou canais diferentes é recusada', async () => {
  assert.throws(() => S.audioDublar(['romfs/sound/voz.bcwav'], wav.gravarWav({ canais: seno(100, 8000), taxa: 8000 }), 'x.wav'), /16000 Hz/);
  assert.throws(() => S.audioDublar(['romfs/sound/voz.bcwav'], DUB2, 'x.wav'), /16000 Hz e 1 canal/);
  assert.throws(() => S.audioAjustar(['romfs/sound/voz.bcwav'], { off: 10 }), /ainda não tem dublagem/);
});
teste('importar a dublagem: fica no projeto e o patch fica pendente', async () => {
  const r = S.audioDublar(['romfs/sound/voz.bcwav'], DUB, 'minha voz.mp3');
  assert.deepStrictEqual([r.dub.arquivo, r.dub.off, r.dub.status, r.dub.convertida, r.pendente], ['minha voz.mp3', 0, 'dublado', false, true]);
  assert.ok(Math.abs(r.dub.duracao - 1.25) < 1e-6);
  assert.ok(S.projeto.tem('audios/romfs/sound/voz.bcwav.wav'));
  assert.strictEqual(S.arquivoAbrir('romfs/sound/voz.bcwav').editado, true);
  assert.strictEqual(wav.lerWav(S.audioWav('romfs/sound/voz.bcwav', 'dublagem')).canais[0].length, 20000);
});
teste('ouvir como fica no jogo: converte e guarda a versão convertida', async () => {
  const j = wav.lerWav(S.audioWav('romfs/sound/voz.bcwav', 'jogo'));
  assert.strictEqual(j.canais[0].length, 20000);
  assert.ok(correlacao(j.canais[0], seno(20000, 16000, 300)[0]) > 0.98);
  assert.strictEqual(S.audioInfo('romfs/sound/voz.bcwav').dub.convertida, true);
  assert.deepStrictEqual(S.arvore.audiosParaConverter(), []);
});
teste('SALVAR: grava o áudio no formato do jogo e não converte de novo o que não mudou', async () => {
  S.audioDublar(['romfs/sound/pacote.arc::a.bcwav'], DUB2, 'b.wav');
  const passos = [];
  const r = await S.salvarPatch((p) => passos.push(p));
  assert.deepStrictEqual(r.erros, []);
  assert.deepStrictEqual(r.gravados.sort(), ['romfs/sound/pacote.arc', 'romfs/sound/voz.bcwav']);
  assert.strictEqual(passos.filter(p => p.total).at(-1).total, 1, 'só a do pacote precisava ser convertida');
  const v = cwavMod.info(fs.readFileSync(T_('romfs', 'sound', 'voz.bcwav')));
  assert.deepStrictEqual([v.amostras, v.taxa], [20000, 16000]);
  const arc = fs.readFileSync(T_('romfs', 'sound', 'pacote.arc'));
  const dentro = darcMod.extrair(arc, 'a.bcwav');
  assert.deepStrictEqual([cwavMod.info(dentro).amostras, cwavMod.info(dentro).canais, cwavMod.info(dentro).laco], [11025, 2, true]);
  assert.strictEqual(darcMod.extrair(arc, 'leia.txt').toString(), 'oi');
  const passos2 = [];
  const r2 = await S.salvarPatch((p) => passos2.push(p));
  assert.strictEqual(r2.gravados.length, 0); assert.strictEqual(r2.iguais, 2);
  assert.ok(!passos2.some(p => p.total), 'nada para converter');
});
teste('deslocamento e sincronia aprovada', async () => {
  const r = S.audioAjustar(['romfs/sound/voz.bcwav'], { off: 250 });
  assert.deepStrictEqual([r.dub.off, r.dub.convertida, r.pendente], [250, false, true]);
  const a = S.audioAjustar(['romfs/sound/voz.bcwav'], { status: 'aprovado' });
  assert.strictEqual(a.dub.status, 'aprovado');
  assert.throws(() => S.audioAjustar(['romfs/sound/voz.bcwav'], { status: 'ótimo' }), /Status/);
  await S.salvarPatch();
  const v = cwavMod.decodificar(fs.readFileSync(T_('romfs', 'sound', 'voz.bcwav')));
  assert.strictEqual(v.canais[0].length, 20000 + 4000, '250 ms a 16 kHz = 4000 amostras de silêncio antes');
  assert.ok(Math.max(...v.canais[0].subarray(0, 3900).map(Math.abs)) < 0.01);
  const n = S.audioAjustar(['romfs/sound/voz.bcwav'], { off: -500 });
  assert.strictEqual(n.dub.status, 'aprovado');
  await S.salvarPatch();
  assert.strictEqual(cwavMod.info(fs.readFileSync(T_('romfs', 'sound', 'voz.bcwav'))).amostras, 20000 - 8000);
});
teste('o projeto reaberto mantém as dublagens', async () => {
  const arq = S.projeto.arquivo;
  S.fechar();
  S.abrir(arq);
  const d = S.audioInfo('romfs/sound/voz.bcwav').dub;
  assert.deepStrictEqual([d.arquivo, d.off, d.status, d.convertida], ['minha voz.mp3', -500, 'aprovado', true]);
  const r = await S.salvarPatch();
  assert.strictEqual(r.gravados.length, 0);
});
teste('exportar: WAV e MP3 do original, da dublagem e de como fica no jogo', async () => {
  assert.strictEqual(S.audioExportar('romfs/sound/voz.bcwav', 'wav').ext, 'wav');
  assert.strictEqual(S.audioExportar('romfs/sound/voz.bcwav', 'mp3', 'dublagem').ext, 'mp3');
  assert.strictEqual(wav.lerWav(S.audioExportar('romfs/sound/voz.bcwav', 'wav', 'jogo').dados).canais[0].length, 12000);
  assert.throws(() => S.audioExportar('romfs/sound/pacote.arc::leia.txt', 'wav'), /áudio/);
});
teste('desfazer a dublagem: o arquivo sai do patch', async () => {
  S.audioDesfazer(['romfs/sound/voz.bcwav']);
  assert.ok(!S.projeto.tem('audios/romfs/sound/voz.bcwav.wav') && !S.projeto.tem('audios/romfs/sound/voz.bcwav.jogo'));
  assert.strictEqual(S.audioInfo('romfs/sound/voz.bcwav').dub, null);
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.apagados, ['romfs/sound/voz.bcwav']);
  assert.ok(!fs.existsSync(T_('romfs', 'sound', 'voz.bcwav')));
});
teste('incorporação: áudio diferente já na pasta de patch vira dublagem, sem mudar o arquivo', async () => {
  S.fechar();
  const P2 = path.join(raiz, 'Patch2'); const outro = cw.montarCwav(seno(12000, 16000, 520), 16000, false);
  fs.mkdirSync(path.join(P2, TID, 'romfs', 'sound'), { recursive: true });
  fs.writeFileSync(path.join(P2, TID, 'romfs', 'sound', 'voz.bcwav'), outro);
  const e = S.criar({ pastaJogo: J, pastaPatch: P2, pastaProjeto: PR, nome: 'Incorporado' });
  assert.strictEqual(e.incorporados, 1);
  const d = S.audioInfo('romfs/sound/voz.bcwav').dub;
  assert.deepStrictEqual([d.arquivo, d.convertida], ['(veio da pasta de patch)', true]);
  const r = await S.salvarPatch();
  assert.deepStrictEqual([r.gravados, r.iguais], [[], 1]);
  assert.ok(fs.readFileSync(path.join(P2, TID, 'romfs', 'sound', 'voz.bcwav')).equals(outro));
  S.fechar();
});

teste('salvamento automático em segundo plano: não perde o que muda durante a gravação', async () => {
  const zip = require('../nucleo/zip');
  const espera = (ms) => new Promise(r => setTimeout(r, ms));
  S.criar({ pastaJogo: J, pastaPatch: path.join(raiz, 'Patch'), pastaProjeto: PR, nome: 'Fundo' });
  const p = S.projeto;
  const grande = Buffer.alloc(8 * 1024 * 1024, 7);
  p.definir('audios/a.wav', grande);
  p.salvarEmFundo();
  assert.ok(p.fundo, 'gravando em segundo plano');
  p.definir('audios/b.wav', Buffer.from('depois'));     // muda durante a gravação
  assert.strictEqual(p.ler('audios/a.wav').length, grande.length);
  for (let i = 0; i < 100 && p.fundo; i++) await espera(50);
  let z = zip.abrir(p.arquivo); assert.ok(z.tem('audios/a.wav') && !z.tem('audios/b.wav')); z.fechar();
  assert.ok(p.sujo && p.pendentes.has('audios/b.wav') && !p.pendentes.has('audios/a.wav'));
  assert.ok(p.tem('audios/a.wav') && p.tem('audios/b.wav'));
  for (let i = 0; i < 100 && p.sujo; i++) await espera(50);
  z = zip.abrir(p.arquivo); assert.strictEqual(z.ler('audios/b.wav').toString(), 'depois'); z.fechar();
  // gravação direta durante uma em segundo plano: a direta vale, a outra é descartada
  p.definir('audios/c.wav', Buffer.from('c'));
  p.salvarEmFundo(); p.definir('audios/d.wav', Buffer.from('d')); p.salvarAgora();
  for (let i = 0; i < 40; i++) await espera(25);
  z = zip.abrir(p.arquivo); assert.ok(['a', 'b', 'c', 'd'].every(k => z.tem(`audios/${k}.wav`))); z.fechar();
  assert.ok(!fs.existsSync(p.arquivo + '.tmp'));
  S.fechar();
});

// ---------------- Code of Princess (arquivos reais) ----------------
if (ROM && fs.existsSync(path.join(ROM, 'exefs', 'code.bin'))) {
  const RP = path.join(raiz, 'COP-Patch'); fs.mkdirSync(RP);
  const SC = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(path.join(__dirname, '..', 'plugins')), programa: 'teste' });
  const voz = 'romfs/_spec_en/voice/HIME_01.hcamx';
  teste('COP: HCA real — decodifica e recodifica com o mesmo cabeçalho', async () => {
    const b = fs.readFileSync(path.join(ROM, ...voz.split('/')));
    const i = hcaMod.info(b), d = hcaMod.decodificar(b);
    assert.deepStrictEqual([i.codec, i.taxa, i.canais], ['HCA', 32728, 1]);
    assert.strictEqual(d.canais[0].length, i.amostras);
    const e = hcaMod.codificar(b, d.canais);
    assert.strictEqual(hcaMod.info(e).amostras, i.amostras);
    assert.ok(correlacao(hcaMod.decodificar(e).canais[0], d.canais[0]) > 0.97);
  });
  let L;
  teste('COP: aba Áudios com grupos, personagem e falas ligadas', async () => {
    const e = SC.criar({ pastaJogo: ROM, pastaPatch: RP, pastaProjeto: PR, nome: 'COP-audio' });
    assert.strictEqual(e.abas.audios, true);
    L = SC.audiosListar();
    assert.deepStrictEqual(L.grupos.map(g => g.id), ['cena', 'combate', 'efeito', 'musica']);
    const h = L.itens.find(i => i.id === 'voz:HIME_01');
    assert.ok(h && h.falas.length === 1 && h.falas[0].vpath === 'exefs/code.bin' && h.filtro, 'HIME_01 tem fala e personagem');
    assert.deepStrictEqual([h.codec, h.taxa, h.status], ['HCA', 32728, 'pendente']);
    const comb = L.itens.find(i => i.grupo === 'combate');
    assert.ok(comb.vpaths[0].includes('.rarc::'));
    const varios = L.itens.find(i => i.vpaths.length > 1);
    if (varios) assert.match(varios.nota, /pacotes/);
  });
  teste('COP: a fala na aba Textos sabe qual é a sua voz', async () => {
    const t = SC.textosListar().entradas.find(e => e.vozes && e.vozes.includes(voz));
    assert.ok(t, 'alguma fala toca HIME_01');
    assert.strictEqual(L.itens.find(i => i.id === 'voz:HIME_01').falas[0].k, t.k);
  });
  teste('COP: dublar uma voz de cena (HCA) e um som de combate (RARC em vários pacotes)', async () => {
    const i = L.itens.find(x => x.id === 'voz:HIME_01');
    const dub = wav.gravarWav({ canais: seno(Math.round(i.taxa * 1.5), i.taxa, 250), taxa: i.taxa });
    SC.audioDublar(i.vpaths, dub, 'hime01.ogg');
    const c = L.itens.find(x => x.grupo === 'combate' && x.vpaths.length > 1) || L.itens.find(x => x.grupo === 'combate');
    SC.audioDublar(c.vpaths, wav.gravarWav({ canais: seno(Math.round(c.taxa * 0.5), c.taxa, 400, c.canais), taxa: c.taxa }), 'grito.wav');
    const t0 = Date.now();
    const r = await SC.salvarPatch();
    assert.deepStrictEqual(r.erros, []);
    const rels = [...new Set([voz, ...c.vpaths.map(v => v.split('::')[0])])].sort();
    assert.deepStrictEqual(r.gravados.sort(), rels);
    const h = hcaMod.info(fs.readFileSync(path.join(RP, '00040000000A2C00', ...voz.split('/'))));
    assert.strictEqual(h.amostras, Math.round(i.taxa * 1.5));
    const rarc = require('../plugins/code-of-princess/lib/rarc');
    for (const v of c.vpaths) {
      const [rel, nome] = v.split('::');
      const arq = fs.readFileSync(path.join(RP, '00040000000A2C00', ...rel.split('/')));
      assert.strictEqual(cwavMod.info(rarc.formato.extrair(arq, nome)).amostras, Math.round(c.taxa * 0.5));
    }
    const L2 = SC.audiosListar();
    assert.strictEqual(L2.itens.find(x => x.id === 'voz:HIME_01').status, 'dublado');
    assert.strictEqual(L2.itens.find(x => x.id === c.id).divergente, false);
    console.log(`         (SALVAR com 2 dublagens: ${Date.now() - t0} ms)`);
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
