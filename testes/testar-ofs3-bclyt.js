// Testes dos módulos OFS3 (pacote da Level-5) e BCLYT (textos dos layouts).
//   node testes\testar-ofs3-bclyt.js                 só arquivos de mentira
//   node testes\testar-ofs3-bclyt.js "<pasta do jogo>"  também todos os OFS3/BCLYT de um jogo extraído
//                                                     (ex.: Attack of the Friday Monsters!), só leitura
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const C = require('./construtores');
const { Sessao } = require('../nucleo/sessao');
const pluginsLib = require('../nucleo/plugins');
const lz = require('../modulos/lib/lz11');
const ofs3 = require('../modulos/ofs3');
const bclyt = require('../modulos/bclyt');
const darcMod = require('../modulos/darc');

const ROM = process.argv[2] || process.env.E4T_AOTFM_ROM || null;
let ok = 0, falhas = 0;
const fila = [];
const teste = (nome, fn) => fila.push([nome, fn]);
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'e4t-ofs3-'));

const A = Buffer.from('arquivo A '.repeat(20)), B = Buffer.from('bbb'), D = Buffer.alloc(300, 7);
const textos = (b) => Object.fromEntries(bclyt.ler(b).entradas.map(e => [e.id, e.texto]));

// ---------------- OFS3 ----------------
teste('OFS3 tipo 0: nomes pelo número e tipo do conteúdo; extrai; sem trocas = idêntico', async () => {
  const dentro = C.ofs3([{ dados: B }]);
  const b = C.ofs3([{ dados: A }, { dados: dentro }, { dados: C.darc([{ nome: 'x.bin', dados: B }]) }]);
  assert.ok(ofs3.detectar('qualquer.bin', b));
  assert.deepStrictEqual(ofs3.listar(b).map(x => x.nome), ['00.bin', '01.ofs3', '02.arc']);
  assert.ok(ofs3.extrair(b, '00.bin').equals(A));
  assert.ok(ofs3.extrair(b, '01.ofs3').equals(dentro));
  assert.ok(ofs3.substituir(b, new Map()).equals(b));
  assert.ok(ofs3.montar(b, new Map()).equals(b));
});
teste('OFS3 tipo 0: troca por um maior e por um menor; os outros ficam iguais e alinhados', async () => {
  const b = C.ofs3([{ dados: A }, { dados: B }, { dados: D }]);
  const grande = Buffer.alloc(500, 9), peq = Buffer.from('z');
  const n = ofs3.substituir(b, new Map([['00.bin', grande], ['01.bin', peq]]));
  assert.ok(ofs3.extrair(n, '00.bin').equals(grande));
  assert.ok(ofs3.extrair(n, '01.bin').equals(peq));
  assert.ok(ofs3.extrair(n, '02.bin').equals(D));
  const p = ofs3.abrir(n);
  assert.ok(p.ents.every(e => (16 + e.pos) % 0x80 === 0));
  assert.strictEqual(p.fim + 16, n.length);
  // voltando ao original, o arquivo é o mesmo
  assert.ok(ofs3.substituir(n, new Map([['00.bin', A], ['01.bin', B]])).equals(b));
});
teste('OFS3 tipos 1 e 2: nomes guardados no pacote continuam certos depois de trocar', async () => {
  for (const tipo of [1, 2]) {
    const b = C.ofs3([{ nome: 'um.dat', dados: A }, { nome: 'dois.bclim', dados: B }], { tipo, alin: 0x10 });
    assert.deepStrictEqual(ofs3.listar(b).map(x => x.nome), ['um.dat', 'dois.bclim']);
    assert.ok(ofs3.montar(b, new Map()).equals(b));
    const n = ofs3.substituir(b, new Map([['um.dat', Buffer.alloc(1000, 1)]]));
    assert.deepStrictEqual(ofs3.listar(n).map(x => x.nome), ['um.dat', 'dois.bclim']);
    assert.strictEqual(ofs3.extrair(n, 'um.dat').length, 1000);
    assert.ok(ofs3.extrair(n, 'dois.bclim').equals(B));
  }
});
teste('OFS3 subtipo 1 (número no lugar do tamanho): tamanho vai até o próximo arquivo', async () => {
  const b = C.ofs3([{ nome: 'm002.x', dados: A }, { nome: 'm020.x', dados: B }], { tipo: 1, alin: 0x80 });
  b[11] = 1; b.writeUInt32LE(2, 24); b.writeUInt32LE(20, 32);        // ids no lugar dos tamanhos
  const l = ofs3.listar(b);
  assert.deepStrictEqual(l.map(x => x.nome), ['m002.x', 'm020.x']);
  assert.strictEqual(l[0].tamanho, 0x100);                           // A (200 bytes) + alinhamento
  assert.ok(ofs3.montar(b, new Map()).equals(b));
  const n = ofs3.substituir(b, new Map([['m002.x', Buffer.alloc(0x180, 3)]]));
  assert.strictEqual(n.readUInt32LE(24), 2);                         // o número fica
  assert.ok(ofs3.extrair(n, 'm020.x').subarray(0, 3).equals(B));
});
teste('OFS3: nome que não existe é recusado', async () => {
  assert.throws(() => ofs3.substituir(C.ofs3([{ dados: A }]), new Map([['x', B]])), /Não existe/);
  assert.throws(() => ofs3.abrir(Buffer.from('nada disso aqui, não é OFS3')), /OFS3/);
});

// ---------------- BCLYT ----------------
const LYT = C.bclyt([{ nome: 'T_titulo', texto: 'New Game' }, { nome: 'T_ajuda', texto: 'Loading...\nPlease wait.', reservado: 0x80 }]);
teste('BCLYT: lê os painéis de texto (id = nome do painel)', async () => {
  assert.ok(bclyt.detectar('a.bclyt', LYT));
  const e = bclyt.ler(LYT).entradas;
  assert.deepStrictEqual(e.map(x => [x.id, x.texto]), [['T_titulo', 'New Game'], ['T_ajuda', 'Loading...\nPlease wait.']]);
  assert.strictEqual(e[1].info.reservado, 63);
});
teste('BCLYT: texto maior, menor e igual; o espaço reservado aumenta quando precisa', async () => {
  assert.ok(bclyt.montar(LYT, new Map([['T_titulo', 'New Game']])).buf.equals(LYT));
  const r = bclyt.montar(LYT, new Map([['T_titulo', 'Começar um jogo novo'], ['T_ajuda', 'Abrindo…']]));
  assert.deepStrictEqual(r.erros, []);
  assert.deepStrictEqual(textos(r.buf), { T_titulo: 'Começar um jogo novo', T_ajuda: 'Abrindo…' });
  assert.strictEqual(r.buf.readUInt32LE(0x0C), r.buf.length);
  const p = bclyt.paineis(r.buf);
  assert.strictEqual(p[0].reservado, ('Começar um jogo novo'.length + 1) * 2);
  assert.strictEqual(p[1].reservado, 0x80);                           // menor: o espaço original fica
  assert.ok(r.buf.subarray(r.buf.length - 8).equals(LYT.subarray(LYT.length - 8)));   // seções seguintes intactas
  // voltar ao original devolve o mesmo arquivo (com o espaço reservado do original)
  const volta = bclyt.montar(LYT, new Map([['T_titulo', 'New Game'], ['T_ajuda', 'Loading...\nPlease wait.']])).buf;
  assert.ok(volta.equals(LYT));
});
teste('BCLYT: painel inexistente e caractere que o jogo não aceita viram erro', async () => {
  const r = bclyt.montar(LYT, new Map([['nao_existe', 'x'], ['T_titulo', 'ok 😀']]));
  assert.deepStrictEqual(r.erros.map(x => x.id).sort(), ['T_titulo', 'nao_existe']);
  assert.ok(r.buf.equals(LYT));
  assert.match(bclyt.validar('😀'), /não aceita/);
});

// ---------------- na sessão: LZ11 > OFS3 > DARC > BCLYT ----------------
const TID = '00040000000E7600';
const J = path.join(raiz, 'Jogo'), P = path.join(raiz, 'Patch'), PR = path.join(raiz, 'Projetos');
const arcLyt = C.darc([{ nome: 'blyt/menu.bclyt', dados: LYT }]);
const pacote = C.ofs3([{ dados: Buffer.alloc(100, 5) }, { dados: C.ofs3([{ dados: arcLyt }]) }]);
fs.mkdirSync(path.join(J, 'exefs'), { recursive: true }); fs.mkdirSync(path.join(J, 'romfs', 'mapa'), { recursive: true });
const exh = Buffer.alloc(0x800); exh.writeBigUInt64LE(BigInt('0x' + TID), 0x200);
fs.writeFileSync(path.join(J, 'exheader.bin'), exh);
fs.writeFileSync(path.join(J, 'exefs', 'code.bin'), Buffer.alloc(64, 1));
fs.writeFileSync(path.join(J, 'romfs', 'mapa', 'A01.lz'), C.lz11(pacote));
fs.mkdirSync(P); fs.mkdirSync(PR);
const S = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(path.join(raiz, 'sem-plugins')), programa: 'teste' });
const VP = 'romfs/mapa/A01.lz::01.ofs3::00.arc::blyt/menu.bclyt';

teste('sessão: abre o .lz como OFS3 e chega ao layout lá dentro', async () => {
  S.criar({ pastaJogo: J, pastaPatch: P, pastaProjeto: PR, nome: 'OFS3' });
  const a = S.arquivoAbrir('romfs/mapa/A01.lz');
  assert.deepStrictEqual(a.envelopes, ['Compressão LZ11']);
  assert.strictEqual(a.formato.id, 'ofs3');
  assert.deepStrictEqual(a.filhos.map(f => f.nome), ['00.bin', '01.ofs3']);
  const l = S.arquivoAbrir(VP);
  assert.strictEqual(l.formato.id, 'bclyt');
  assert.deepStrictEqual(l.texto.entradas.map(e => e.id), ['T_titulo', 'T_ajuda']);
});
teste('sessão: SALVAR remonta tudo (layout > DARC > OFS3 > OFS3 > LZ11) e a verificação passa', async () => {
  S.textoSalvar(VP, { T_titulo: 'Novo jogo, começando agora' });
  const r = await S.salvarPatch();
  assert.deepStrictEqual(r.erros, []);
  assert.deepStrictEqual(r.gravados, ['romfs/mapa/A01.lz']);
  const novo = lz.descomprimir(fs.readFileSync(path.join(P, TID, 'romfs', 'mapa', 'A01.lz')));
  const lyt = darcMod.extrair(ofs3.extrair(ofs3.extrair(novo, '01.ofs3'), '00.arc'), 'blyt/menu.bclyt');
  assert.strictEqual(textos(lyt).T_titulo, 'Novo jogo, começando agora');
  assert.ok(ofs3.extrair(novo, '00.bin').equals(Buffer.alloc(100, 5)));
  assert.deepStrictEqual((await S.verificar()).problemas, []);
  S.desfazerArquivo('romfs/mapa/A01.lz');
  assert.deepStrictEqual((await S.salvarPatch()).apagados, ['romfs/mapa/A01.lz']);
});

// ---------------- jogo de verdade (opcional) ----------------
if (ROM) {
  const L = require('../modulos/lz11');
  const todos = [];
  const andar = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) andar(p); else todos.push(p); } };
  andar(path.join(ROM, 'romfs'));
  const achados = { ofs3: [], bclyt: [] };
  const abrirLz = (b) => (L.detectar('', b) ? L.abrir(b) : b);
  function varrer(b, onde, nivel = 0) {
    if (nivel > 6) return;
    if (ofs3.detectar('', b)) {
      achados.ofs3.push([onde, b]);
      for (const f of ofs3.listar(b)) varrer(abrirLz(ofs3.extrair(b, f.nome)), onde + '::' + f.nome, nivel + 1);
    } else if (darcMod.detectar('', b)) {
      for (const f of darcMod.listar(b)) varrer(abrirLz(darcMod.extrair(b, f.nome)), onde + '::' + f.nome, nivel + 1);
    } else if (bclyt.detectar('', b)) achados.bclyt.push([onde, b]);
  }
  teste('jogo: acha os OFS3 e BCLYT (também dentro de LZ11, DARC e OFS3)', async () => {
    for (const f of todos) { try { varrer(abrirLz(fs.readFileSync(f)), path.relative(ROM, f)); } catch (e) { throw new Error(f + ': ' + e.message); } }
    console.log(`      ${achados.ofs3.length} OFS3 e ${achados.bclyt.length} BCLYT`);
    assert.ok(achados.ofs3.length > 0);
  });
  teste('jogo: todo OFS3 remontado sem trocas é idêntico; trocar um arquivo não mexe nos outros', async () => {
    for (const [onde, b] of achados.ofs3) {
      assert.ok(ofs3.montar(b, new Map()).equals(b), 'diferente: ' + onde);
      const l = ofs3.listar(b);
      if (!l.length) continue;
      const alvo = l[0].nome, novo = Buffer.concat([ofs3.extrair(b, alvo), Buffer.alloc(37, 0xAB)]);
      const n = ofs3.substituir(b, new Map([[alvo, novo]]));
      assert.deepStrictEqual(ofs3.listar(n).map(x => x.nome), l.map(x => x.nome), onde);
      assert.ok(ofs3.extrair(n, alvo).subarray(0, novo.length).equals(novo), onde);
      for (const x of l.slice(1)) {
        const orig = ofs3.extrair(b, x.nome), agora = ofs3.extrair(n, x.nome);
        assert.ok(agora.subarray(0, orig.length).equals(orig.subarray(0, Math.min(orig.length, agora.length))), onde + '::' + x.nome);
      }
    }
  });
  teste('jogo: todo BCLYT remontado igual é idêntico; textos maiores são lidos de volta', async () => {
    let n = 0;
    for (const [onde, b] of achados.bclyt) {
      const e = bclyt.ler(b).entradas;
      assert.ok(bclyt.montar(b, new Map(e.map(x => [x.id, x.texto]))).buf.equals(b), onde);
      if (!e.length) continue;
      const trad = new Map(e.map(x => [x.id, 'Tradução: ' + x.texto + ' (maior)']));
      const r = bclyt.montar(b, trad);
      assert.deepStrictEqual(r.erros, [], onde);
      assert.deepStrictEqual(bclyt.ler(r.buf).entradas.map(x => x.texto), e.map(x => trad.get(x.id)), onde);
      n += e.length;
    }
    console.log(`      ${n} painéis de texto`);
  });
}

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
