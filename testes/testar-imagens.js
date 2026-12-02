// Testes da etapa 6: aba Imagens (catálogo, status pendente/editada, porcentagens) e os formatos de
// imagem do Code of Princess (RTEX, RANI, RMDL).
//   node testes\testar-imagens.js                       (só com arquivos de mentira)
//   node testes\testar-imagens.js "D:\...\Rom Extraida"  (também com as imagens reais do Code of Princess)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const C = require('./construtores');
const { Sessao } = require('../nucleo/sessao');
const pluginsLib = require('../nucleo/plugins');
const png = require('../modulos/lib/png');

let ok = 0, falhas = 0;
const fila = [];
const teste = (nome, fn) => fila.push([nome, fn]);
const ROM = process.argv[2] || process.env.E4T_COP_ROM;

// ---------------- jogo e plugin de mentira ----------------
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'e4t-imagens-'));
const TID = '0004000000777700';
const J = path.join(raiz, 'Jogo'), P = path.join(raiz, 'Patch'), PR = path.join(raiz, 'Projetos'), PL = path.join(raiz, 'plugins');
const escrever = (rel, dados) => { const p = path.join(J, ...rel.split('/')); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, dados); };
fs.mkdirSync(path.join(J, 'exefs'), { recursive: true });
const exh = Buffer.alloc(0x800); exh.writeBigUInt64LE(BigInt('0x' + TID), 0x200);
fs.writeFileSync(path.join(J, 'exheader.bin'), exh);
fs.writeFileSync(path.join(J, 'exefs', 'code.bin'), Buffer.alloc(100, 1));
escrever('romfs/ui/titulo.bclim', C.bclim(C.imagem(32, 16, 1)));
escrever('romfs/ui/menu.bclim', C.bclim(C.imagem(16, 16, 2), 'RGBA4'));
escrever('romfs/fundo/ceu.bclim', C.bclim(C.imagem(8, 8, 3)));
escrever('romfs/leia.txt', Buffer.from('oi'));
fs.mkdirSync(P); fs.mkdirSync(PR); fs.mkdirSync(PL);
// sem "arquivos": o programa acha sozinho os arquivos de imagem pela extensão
fs.writeFileSync(path.join(PL, 'teste.js'), `module.exports = { id: 'teste', nome: 'Jogo de teste', titleIds: ['${TID}'],
  imagens: { grupos: [{ id: 'tudo', nome: 'Tudo' }] } };`);
const S = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(PL), programa: 'teste' });
const editar = (img) => { const r = { W: img.W, H: img.H, rgba: Buffer.from(img.rgba) }; for (let k = 0; k < r.rgba.length; k += 4) r.rgba[k] = 255 - r.rgba[k]; return r; };

teste('catálogo: sem lista do plugin, entram os arquivos de imagem do jogo', async () => {
  const e = S.criar({ pastaJogo: J, pastaPatch: P, pastaProjeto: PR, nome: 'Imagens' });
  assert.strictEqual(e.abas.imagens, true);
  const l = S.imagensListar();
  assert.deepStrictEqual(l.arquivos.map(a => a.vpath), ['romfs/fundo/ceu.bclim', 'romfs/ui/menu.bclim', 'romfs/ui/titulo.bclim']);
  assert.deepStrictEqual(l.arquivos.map(a => a.grupo), ['tudo', 'tudo', 'tudo']);
  assert.deepStrictEqual(l.resumo, { editadas: 0, pendentes: 0, total: 0, porcentagem: null });
  assert.strictEqual(S.porcentagens().imagens, null, 'nada marcado: a aba não mostra porcentagem');
});
teste('as imagens começam sem status; pendente é marcado à mão', async () => {
  const t = S.imagensTexturas('romfs/ui/titulo.bclim');
  assert.deepStrictEqual(t.texturas.map(x => x.status), [null]);
  const r = S.imagensMarcar('romfs/ui/titulo.bclim', [0], true);
  assert.deepStrictEqual([r.pendentes, r.editadas, r.resumo.porcentagem], [1, 0, 0]);
  S.imagensMarcar('romfs/ui/menu.bclim', [0], true);
  assert.strictEqual(S.imagensTexturas('romfs/ui/titulo.bclim').texturas[0].status, 'pendente');
  assert.strictEqual(S.porcentagens().imagens, 0);
});
teste('importar a imagem editada muda o status para editada sozinho', async () => {
  const orig = png.lerPng(S.arvore.imagemPng('romfs/ui/titulo.bclim', 0, 'original'));
  S.imagemImportar('romfs/ui/titulo.bclim', 0, png.gravarPng(editar(orig)));
  assert.strictEqual(S.imagensTexturas('romfs/ui/titulo.bclim').texturas[0].status, 'editada');
  const l = S.imagensListar();
  const a = l.arquivos.find(x => x.vpath === 'romfs/ui/titulo.bclim');
  assert.deepStrictEqual([a.editadas, a.pendentes], [1, 0]);
  assert.deepStrictEqual([l.resumo.editadas, l.resumo.pendentes, l.resumo.porcentagem], [1, 1, 50]);
});
teste('editar sem ter marcado também vale (e conta na porcentagem)', async () => {
  const orig = png.lerPng(S.arvore.imagemPng('romfs/fundo/ceu.bclim', 0, 'original'));
  S.imagemImportar('romfs/fundo/ceu.bclim', 0, png.gravarPng(editar(orig)));
  assert.strictEqual(S.porcentagens().imagens, 66);
});
teste('desfazer a edição volta a pendente; desmarcar tira o status', async () => {
  S.imagemDesfazer('romfs/fundo/ceu.bclim', 0);
  assert.strictEqual(S.imagensTexturas('romfs/fundo/ceu.bclim').texturas[0].status, 'pendente');
  S.imagensMarcar('romfs/fundo/ceu.bclim', [0], false);
  assert.strictEqual(S.imagensTexturas('romfs/fundo/ceu.bclim').texturas[0].status, null);
  // desmarcar uma editada não muda nada: ela continua editada
  S.imagensMarcar('romfs/ui/titulo.bclim', [0], false);
  assert.strictEqual(S.imagensTexturas('romfs/ui/titulo.bclim').texturas[0].status, 'editada');
  assert.strictEqual(S.porcentagens().imagens, 50);
});
teste('status ficam no projeto (reabrir) e o SALVAR grava só a editada', async () => {
  const arq = S.projeto.arquivo;
  S.fechar(); S.abrir(arq);
  assert.deepStrictEqual(S.imagensListar().arquivos.map(a => [a.pendentes, a.editadas]), [[0, 0], [1, 0], [0, 1]]);
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.gravados, ['romfs/ui/titulo.bclim']);
  S.fechar();
});

// ---------------- Code of Princess (arquivos reais) ----------------
if (ROM && fs.existsSync(path.join(ROM, 'exefs', 'code.bin'))) {
  const cop = require('../plugins/code-of-princess/lib/imagens');
  const fmt = (id) => cop.formatos.find(f => f.id === id);
  const ler = (rel) => fs.readFileSync(path.join(ROM, ...rel.split('/')));
  const existe = (rel) => fs.existsSync(path.join(ROM, ...rel.split('/')));
  const pegar = (dir, re) => { const p = path.join(ROM, ...dir.split('/')); if (!fs.existsSync(p)) return null; const f = fs.readdirSync(p).find(x => re.test(x)); return f ? dir + '/' + f : null; };
  // edita, remonta e lê de volta: tem que dar o mesmo que a prévia "No jogo"
  function idaEVolta(f, rel) {
    const b = ler(rel), ctx = f.abrir(b, rel);
    assert.ok(ctx.texturas.length, rel + ' tem texturas');
    const t = ctx.texturas.find(x => !x.problema && x.igualA == null);
    const img = f.ler(ctx, t);
    assert.ok(f.montar(ctx, new Map([[t.i, img]])).equals(b), 'sem mudança = mesmos bytes');
    const ed = editar(img), sim = f.simular(ctx, t, ed);
    const nb = f.montar(ctx, new Map([[t.i, ed]]));
    const c2 = f.abrir(nb, rel), volta = f.ler(c2, c2.texturas[t.i]);
    assert.ok(volta.rgba.equals(sim.rgba), 'o arquivo gerado mostra o mesmo que a prévia No jogo');
    return { ctx, t };
  }
  teste('COP: RTEX (interface RGBA4444 e efeito ETC1A4)', async () => {
    const ui = pegar('romfs/_spec_en/rtex/ui', /\.rtx$/i), ef = pegar('romfs/_spec_en/rtex/effect', /\.rtx$/i);
    assert.ok(ui && ef, 'arquivos .rtx na pasta do jogo');
    assert.strictEqual(idaEVolta(fmt('rtex-cop'), ui).t.formato, 'RGBA4');
    assert.strictEqual(idaEVolta(fmt('rtex-cop'), ef).t.formato, 'ETC1A4');
  });
  teste('COP: RANI com paleta (personagem) e quadros repetidos', async () => {
    const rel = existe('romfs/chara/himeEV3.rani') ? 'romfs/chara/himeEV3.rani' : pegar('romfs/chara', /\.rani$/i);
    const { ctx, t } = idaEVolta(fmt('rani-cop'), rel);
    if (t.formato === 'Paleta 8 bits') {
      const a = fmt('rani-cop').avisos(ctx, t, editar(fmt('rani-cop').ler(ctx, t)));
      assert.ok(a.some(x => /paleta/.test(x)), 'avisa das cores fora da paleta');
    }
    const comRep = ['romfs/bu', 'romfs/_spec_en/misc', 'romfs/chara_bg'].map(d => pegar(d, /\.(rani|aniproj)$/i)).filter(Boolean);
    for (const r of comRep) idaEVolta(fmt('rani-cop'), r);
  });
  teste('COP: RMDL (cenário ETC1A4)', async () => {
    const rel = pegar('romfs/map', /\.rmdl$/i);
    assert.ok(rel, 'arquivo .rmdl');
    assert.strictEqual(idaEVolta(fmt('rmdl-cop'), rel).t.formato, 'ETC1A4');
  });
  teste('COP: aba Imagens com os grupos do jogo e edição pelo programa', async () => {
    const RP = path.join(raiz, 'COP-Patch'); fs.mkdirSync(RP);
    const SC = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(path.join(__dirname, '..', 'plugins')), programa: 'teste' });
    SC.criar({ pastaJogo: ROM, pastaPatch: RP, pastaProjeto: PR, nome: 'COP-imagens' });
    const l = SC.imagensListar();
    assert.deepStrictEqual(l.grupos.map(g => g.id), ['interface', 'retrato', 'cena', 'personagem', 'mapa', 'efeito']);
    const ui = l.arquivos.find(a => a.vpath.includes('/rtex/ui/'));
    assert.strictEqual(ui.grupo, 'interface'); assert.strictEqual(ui.filtro, 'rtex/ui');
    const t = SC.imagensTexturas(ui.vpath).texturas[0];
    const img = png.lerPng(SC.arvore.imagemPng(ui.vpath, t.i, 'original'));
    SC.imagemImportar(ui.vpath, t.i, png.gravarPng(editar(img)));
    assert.strictEqual(SC.imagensTexturas(ui.vpath).texturas[0].status, 'editada');
    const r = await SC.salvarPatch();
    assert.deepStrictEqual(r.gravados, [ui.vpath]);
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
