// Testes do plugin Animal Crossing: New Leaf – Welcome amiibo com os arquivos REAIS do jogo (não são
// distribuídos). Informe a pasta do jogo extraído (com exheader.bin e romfs; pode ser só uma parte da romfs):
//   node testes\testar-acnl.js "D:\...\acnlwaUSAextraido"
// Tudo é feito numa pasta temporária: o jogo extraído só é lido.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { Sessao } = require('../nucleo/sessao');
const pluginsLib = require('../nucleo/plugins');

const ROM = process.argv[2] || process.env.E4T_ACNL_ROM;
if (!ROM || !fs.existsSync(path.join(ROM, 'romfs', 'Script'))) {
  console.log('Informe a pasta do ACNL Welcome amiibo extraído: node testes\\testar-acnl.js "<pasta>"');
  process.exit(0);
}

let ok = 0, falhas = 0;
const fila = [];
const teste = (nome, fn) => fila.push([nome, fn]);
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'e4t-acnl-'));
const P = path.join(raiz, 'Patch'), PR = path.join(raiz, 'Projetos');
fs.mkdirSync(P); fs.mkdirSync(PR);
const TID = '0004000000198E00';
const S = new Sessao({ raiz: path.join(__dirname, '..'), plugins: pluginsLib.criar(path.join(__dirname, '..', 'plugins')), programa: 'teste' });
const U = require('../plugins/acnl-welcome-amiibo/lib/umsbt-acnl');
const msbt = require('../modulos/msbt');
const Codigos = require('../plugins/acnl-welcome-amiibo/lib/codigos');
const bcstm = require('../modulos/bcstm');
const ARTIGOS = 'romfs/Script/Str/STR_Article.umsbt', ITENS = 'romfs/Script/Str/STR_Item_name.umsbt';
const doPatch = (rel) => fs.readFileSync(path.join(P, TID, ...rel.split('/')));
const textoDe = (buf, idioma, id) => { const l = U.idiomas(buf).find(x => x.idioma === idioma); return msbt.ler(l.bytes, { codigos: Codigos }).entradas.find(e => e.id === id).texto; };
const arquivos = (dir, ext) => { const r = []; const andar = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) andar(p); else if (ext.test(e.name)) r.push(p); } }; andar(dir); return r; };

teste('o plugin é escolhido pelo Title ID e as quatro abas aparecem', async () => {
  const e = S.criar({ pastaJogo: ROM, pastaPatch: P, pastaProjeto: PR, nome: 'ACNL' });
  assert.strictEqual(e.plugin.id, 'acnl-welcome-amiibo');
  assert.deepStrictEqual(e.abas, { arquivos: true, textos: true, imagens: true, audios: true });
  assert.ok(e.plugin.previa.endsWith('acnl-welcome-amiibo/previa.js'));
});

teste('todo .umsbt/.msbt volta aos mesmos bytes (ida e volta dos códigos legíveis)', async () => {
  const fs_ = arquivos(path.join(ROM, 'romfs', 'Script'), /\.umsbt$/i);
  let n = 0;
  for (const f of fs_) {
    const b = fs.readFileSync(f), es = U.formato.ler(b).entradas;
    const r = U.formato.montar(b, new Map(es.map(x => [x.id, x.texto])), {});
    assert.ok(r.buf.equals(b), f); assert.deepStrictEqual(r.erros, [], f); n++;
  }
  assert.ok(n > 0);
});

let L;
teste('grupos, quem fala e mensagens escondidas', async () => {
  L = S.textosListar();
  assert.deepStrictEqual(L.grupos.map(g => g.id), ['conversas', 'interface', 'mural', 'cartas', 'outros']);
  assert.ok(L.entradas.some(e => e.grupo === 'conversas'));
  const c = L.entradas.find(e => e.vpath.endsWith('/Talk/ALP_Autocamp_C.umsbt') && e.id === '001');
  if (c) { assert.strictEqual(c.info.personagem, 'Cyrus'); assert.strictEqual(c.filtro, 'Cyrus'); }
  const morador = L.entradas.find(e => /\/Talk\/AN_/.test(e.vpath));
  if (morador) assert.strictEqual(morador.filtro, 'Moradora Irmã');
  // só códigos (condições, escolhas) não aparecem; as letras dentro de {genero}/{plural} contam como texto
  assert.ok(!L.entradas.some(e => e.vpath !== ARTIGOS && !Codigos.textoVisivel(e.original).replace(/[\uE000-\uF8FF\u0000-\u001F]/g, '').trim()));
  const museu = L.entradas.find(e => e.vpath.endsWith('/MailN/To/Mail_SP_Museum.umsbt') && e.id === '001');
  if (museu) assert.ok(/\{genero:/.test(museu.original));
  // interface: o 2º menu é o banco de texto
  const it = L.entradas.find(e => e.vpath === ITENS);
  if (it) { assert.strictEqual(it.grupo, 'interface'); assert.strictEqual(it.filtro, 'Str/STR_Item_name'); }
  assert.strictEqual(L.prefixos.length, 1);
  assert.ok(L.referencias);
});

teste('a tabela de artigos vem em português e não é preenchida de novo', async () => {
  if (!fs.existsSync(path.join(ROM, ...ARTIGOS.split('/')))) return;
  const a = L.entradas.filter(e => e.vpath === ARTIGOS);
  assert.deepStrictEqual(a.slice(0, 8).map(e => e.traducao), ['um ', 'uma ', 'o ', 'a ', 'uns ', 'umas ', 'os ', 'as ']);
  S.textoDefinir(ARTIGOS, '005', 'algum ');
  const arq = S.projeto.arquivo;
  S.fechar(); S.abrir(arq);
  const b = S.textosListar().entradas.find(e => e.vpath === ARTIGOS && e.id === '005');
  assert.strictEqual(b.traducao, 'algum ');
  S.textoDefinir(ARTIGOS, '005', 'uns ');
});

teste('referência: o mesmo texto em espanhol e francês', async () => {
  const e = L.entradas.find(x => x.vpath === ITENS && x.id === '#1');
  if (!e) return;
  const r = S.textosReferencias(e.vpath, e.id);
  assert.deepStrictEqual(r.map(x => x.nome), ['Espanhol', 'Francês']);
  assert.ok(/manzana/.test(r[0].texto));
});

teste('tradução com artigo e códigos vai para o inglês; espanhol e francês ficam', async () => {
  if (!fs.existsSync(path.join(ROM, ...ITENS.split('/')))) return;
  const r = S.textoDefinir(ITENS, '#1', '{palavra:f:2:4}maçã');
  assert.strictEqual(r.erro, null);
  assert.ok(S.textoDefinir(ITENS, '#2', '{xyz:1}laranja').erro);
  await S.salvarPatch();
  const b = doPatch(ITENS);
  assert.strictEqual(textoDe(b, 'en', '#1'), '{palavra:f:2:4}maçã');
  assert.strictEqual(textoDe(b, 'es', '#1'), '{palavra:f:2:4}manzana');
  assert.strictEqual(textoDe(doPatch(ARTIGOS), 'en', '002'), 'uma ');
});

teste('idioma substituído = espanhol: o original mostrado e o patch mudam; inglês e francês ficam', async () => {
  if (!fs.existsSync(path.join(ROM, ...ITENS.split('/')))) return;
  S.mudarConfigPlugin('idioma', 'es');
  const e = S.textosListar().entradas.find(x => x.vpath === ITENS && x.id === '#1');
  assert.strictEqual(e.original, '{palavra:f:2:4}manzana');
  assert.strictEqual(e.traducao, '{palavra:f:2:4}maçã');
  assert.deepStrictEqual(S.textosReferencias(ITENS, '#1').map(x => x.nome), ['Inglês', 'Francês']);
  await S.salvarPatch();
  const b = doPatch(ITENS);
  assert.strictEqual(textoDe(b, 'es', '#1'), '{palavra:f:2:4}maçã');
  assert.strictEqual(textoDe(b, 'en', '#1'), '{palavra:n:2:3}apple');
  assert.strictEqual(textoDe(b, 'fr', '#1'), '{palavra:f:2:4}pomme');
  assert.strictEqual(textoDe(doPatch(ARTIGOS), 'es', '002'), 'uma ');
  assert.strictEqual(textoDe(doPatch(ARTIGOS), 'en', '002'), 'an ');
  assert.throws(() => S.mudarConfigPlugin('idioma', 'todos'));
  S.mudarConfigPlugin('idioma', 'en');
  await S.salvarPatch();
  assert.strictEqual(textoDe(doPatch(ITENS), 'es', '#1'), '{palavra:f:2:4}manzana');
});

teste('quem fala: tabela corrigida, mensagem a mensagem nos arquivos de dois personagens', async () => {
  const L2 = S.textosListar();
  const de = (arq, id) => L2.entradas.find(e => e.vpath.endsWith('/Talk/' + arq + '.umsbt') && (id == null || e.id === id));
  const casos = { NPC_KameyamaA: 'Nat', NPC_Takumi_Tutorial: 'Lottie', NPC_Autocamper: 'Harvey', MKA_Autocamp_A: 'Blanca', NPC_Snowman_B: 'Snowmam' };
  for (const [arq, nome] of Object.entries(casos)) { const e = de(arq); if (e) assert.strictEqual(e.info.personagem, nome, arq); }
  const a = de('NPC_Asami', '016'); if (a) { assert.strictEqual(a.info.personagem, 'Mabel'); assert.strictEqual(a.filtro, 'Mabel'); assert.strictEqual(a.info.placa, 2); }
  const s = de('NPC_Asami', '003'); if (s) assert.strictEqual(s.info.personagem, 'Sable');
  const m = L2.entradas.find(e => /\/Talk\/AN_/.test(e.vpath)); if (m) assert.strictEqual(m.info.placa, 1);
});

teste('arquivos UTF-8 (_ASR), formatos novos e {U+XXXX}', async () => {
  const L2 = S.textosListar();
  const asr = L2.entradas.filter(e => /_ASR\.umsbt$/.test(e.vpath));
  if (fs.existsSync(path.join(ROM, 'romfs', 'Script', 'Str', 'STR_NNpc_name_ASR.umsbt'))) {
    assert.ok(asr.length > 400);
    assert.ok(asr.every(e => /Pode ficar como está/.test(e.info.nota)));
    // tradução num arquivo UTF-8: vai para o patch em UTF-8
    const e = asr.find(x => x.original === 'Cyrano');
    S.textoDefinir(e.vpath, e.id, 'Cirano Ç');
    await S.salvarPatch();
    const b = doPatch(e.vpath);
    const en = U.idiomas(b).find(x => x.idioma === 'en').bytes;
    assert.strictEqual(en[0x0C], 0);
    assert.strictEqual(msbt.ler(en, { codigos: Codigos }).entradas.find(x => x.id === e.id).texto, 'Cirano Ç');
    S.textoDefinir(e.vpath, e.id, '');
  }
  // códigos que antes ficavam em hexadecimal
  assert.strictEqual(Codigos.normalizar('{nome:24:#03CD}'), '{nome:24:3}');
  assert.strictEqual(Codigos.normalizar('{ilha:4:#040061006C0002006C00}'), '{ilha:4:al|l}');
  assert.deepStrictEqual(Codigos.formas('{ilha:4:al|a la}'), ['al', 'a la']);
  // ícones, controles e a chave de verdade, como o Nimbus escreve
  const raw = msbt.codificar('A{U+E008}B{{x}{U+0009}', Codigos);
  assert.strictEqual(raw.toString('utf16le'), 'AB{x}\t\0');
  assert.strictEqual(msbt.decodificar(raw, Codigos), 'A{U+E008}B{{x}{U+0009}');
  assert.throws(() => msbt.codificar('um { solto', Codigos));
});

teste('importar .umsbt traduzidos (de outro programa): casa pelo ID, conflitos e a STR_Article de fora', async () => {
  const T1 = 'romfs/Script/Talk/NPC_KameyamaA.umsbt';
  if (!fs.existsSync(path.join(ROM, ...T1.split('/')))) return;
  const orig = fs.readFileSync(path.join(ROM, ...T1.split('/')));
  const ents = msbt.ler(U.idiomas(orig).find(x => x.idioma === 'en').bytes, { codigos: Codigos }).entradas.filter(e => /[a-z]/i.test(e.texto.replace(/\{[^{}]*\}/g, '')));
  const [e1, e2] = ents;
  // no projeto: e2 já traduzida de outro jeito
  S.textoDefinir(T1, e2.id, 'minha tradução');
  // o arquivo de fora: as duas traduzidas na parte em inglês (como o Nimbus grava)
  const fora = U.formato.montar(orig, new Map([[e1.id, 'tradução de fora 1'], [e2.id, 'tradução de fora 2']]), { projeto: S.projeto }).buf;
  const art = fs.readFileSync(path.join(ROM, ...ARTIGOS.split('/')));
  const arquivos = [
    { caminho: 'x', partes: ['0004000000198E00', 'romfs', 'Script', 'Talk', 'NPC_KameyamaA.umsbt'], dados: fora },
    { caminho: 'y', partes: ['Script', 'Str', 'STR_Article.umsbt'], dados: U.formato.montar(art, new Map([['005', '']]), { projeto: S.projeto }).buf },
    { caminho: 'z', partes: ['outra', 'coisa.txt'], dados: Buffer.from('oi') },
  ];
  const p = S.ferramentas.textosArquivosPrevia({ arquivos });
  assert.strictEqual(p.novas, 1); assert.strictEqual(p.conflitos, 1);
  assert.strictEqual(p.deFora.length, 1); assert.strictEqual(p.foraDoJogo.length, 1);
  S.ferramentas.textosArquivosAplicar(p.mudancas, { conflitos: 'manter' });
  let L2 = S.textosListar().entradas.filter(e => e.vpath === T1);
  assert.strictEqual(L2.find(e => e.id === e1.id).traducao, 'tradução de fora 1');
  assert.strictEqual(L2.find(e => e.id === e2.id).traducao, 'minha tradução');
  const p2 = S.ferramentas.textosArquivosPrevia({ arquivos: arquivos.slice(0, 1) });
  assert.strictEqual(p2.novas, 0); assert.strictEqual(p2.iguais, 1); assert.strictEqual(p2.conflitos, 1);
  S.ferramentas.textosArquivosAplicar(p2.mudancas, { conflitos: 'usar' });
  L2 = S.textosListar().entradas.filter(e => e.vpath === T1);
  assert.strictEqual(L2.find(e => e.id === e2.id).traducao, 'tradução de fora 2');
  assert.strictEqual(L2.find(e => e.id === e2.id).status, 'traduzido');
  // a STR_Article continua com a tabela do projeto
  assert.strictEqual(S.textosListar().entradas.find(e => e.vpath === ARTIGOS && e.id === '001').traducao, 'um ');
  S.textoDefinir(T1, e1.id, ''); S.textoDefinir(T1, e2.id, '');
});

teste('Ferramentas: TXT único por banco, JSON e planilha (ida e volta)', async () => {
  const F = S.ferramentas;
  // TXT
  const t = F.textosExportar({ formato: 'txt', escopo: 'interface' }).dados.toString('utf8');
  assert.ok(/^#### Str\/STR_Item_name$/m.test(t) || !L.entradas.some(e => e.vpath === ITENS));
  if (L.entradas.some(e => e.vpath === ITENS)) {
    const linhas = t.split('\r\n');
    const i = linhas.indexOf('#### Str/STR_Item_name');
    // as falas do banco, na ordem: #0 ("Mii"), #1, #2...
    linhas[i + 3] = '{palavra:m:1:3}pêssego';
    const p = F.textosPrevia({ formato: 'txt', escopo: 'interface', conteudo: Buffer.from(linhas.join('\r\n')) });
    assert.strictEqual(p.erros.length, 0, p.erros.join("; "));
    assert.strictEqual(p.novas, 1);
    F.textosAplicar(p.mudancas);
    const e = S.textosListar().entradas.find(x => x.vpath === ITENS && x.id === '#2');
    assert.strictEqual(e.traducao, '{palavra:m:1:3}pêssego');
    // linhas a menos no bloco: erro claro
    const ruim = t.replace('#### Str/STR_Item_name\r\n', '#### Str/STR_Item_name\r\nextra\r\n');
    assert.throws(() => F.textosPrevia({ formato: 'txt', escopo: 'interface', conteudo: Buffer.from(ruim.split('#### ').slice(0, 1).join('') + '#### Str/STR_Item_name\r\nx\r\n') }), /linha/);
  }
  // JSON
  const j = JSON.parse(F.textosExportar({ formato: 'json' }).dados.toString('utf8').replace(/^\uFEFF/, ''));
  const x = j.entradas[0];
  assert.deepStrictEqual(Object.keys(x), ['personalidade', 'banco', 'id', 'original', 'traducao', 'status']);
  const alvo = j.entradas.find(e => e.banco.startsWith('Talk/')) || x;
  alvo.traducao = 'Teste do JSON';
  const pj = F.textosPrevia({ formato: 'json', conteudo: Buffer.from(JSON.stringify(j)) });
  assert.strictEqual(pj.erros.length, 0); assert.strictEqual(pj.novas, 1);
  // planilha
  const xl = F.textosExportar({ formato: 'planilha' }).dados;
  const abas = require('../modulos/lib/xlsx').lerXlsx(xl);
  assert.ok(abas.length > 1);
  assert.deepStrictEqual(abas[0].linhas[0], ['Banco', 'ID', 'Original', 'Tradução', 'Status']);
  assert.ok(abas.some(a => a.nome === 'Irmã') || !L.entradas.some(e => /\/AN_/.test(e.vpath)));
  const pp = F.textosPrevia({ formato: 'planilha', conteudo: xl });
  assert.strictEqual(pp.erros.length, 0); assert.strictEqual(pp.novas, 0);
});

teste('prévia: a fonte do jogo com as medidas', async () => {
  if (!fs.existsSync(path.join(ROM, 'romfs', 'Font', 'Garden_msg_size16.bcfnt'))) return;
  const f = S.previaRecurso('fonte', []);
  assert.strictEqual(f.alfa.length, f.info.W * f.info.H * f.info.folhas);
  const m = new Map(f.mapa);
  for (const ch of 'çãõéêáíóúâ') assert.ok(m.has(ch.codePointAt(0)), ch);
});

teste('prévia: o balão montado pelo layout do jogo', async () => {
  if (!fs.existsSync(path.join(ROM, 'romfs', 'Layout', 'msgWin', 'msg_win.arc'))) return;
  const r = S.previaRecurso('balao', [{ caixa: 'fala', cor: 0, placa: 1 }]);
  assert.strictEqual(r.W, 400); assert.strictEqual(r.rgba.length, 400 * 240 * 4);
  // a caixa do texto e a linha, como medidas no jogo
  assert.deepStrictEqual([r.texto.x, r.texto.y, r.texto.largura, r.texto.linha], [39, 150, 320, 30]);
  assert.deepStrictEqual(r.texto.sombra, [2, 2]);
  // a placa da moradora: o nome em vinho; o balão cobre a parte de baixo da tela e não a de cima
  assert.deepStrictEqual(r.nome.cor, [150, 0, 50]);
  const alfa = (x, y) => r.rgba[(y * 400 + x) * 4 + 3];
  assert.ok(alfa(200, 200) > 100); assert.strictEqual(alfa(200, 40), 0);
  // a borda listrada nas cores do balão normal (creme e marrom)
  const borda = r.rgba.subarray((126 * 400 + 200) * 4, (126 * 400 + 200) * 4 + 3);
  assert.ok(borda[0] > 200 && borda[2] < 240, 'borda: ' + [...borda]);
  const s = S.previaRecurso('balao', [{ caixa: 'fala', cor: 1, placa: null }]);
  assert.strictEqual(s.nome, null);
});

teste('imagens: texturas de dentro dos .arc e grupos', async () => {
  const I = S.imagensListar();
  assert.deepStrictEqual(I.grupos.map(g => g.id), ['interface', 'minijogo', 'outros', 'placas', 'modelos', 'fonte', 'icone']);
  const arc = I.arquivos.find(a => /\.arc::.*\.bclim$/.test(a.vpath));
  if (arc) { const t = S.imagensTexturas(arc.vpath); assert.ok(t.texturas.length >= 1); assert.strictEqual(arc.grupo, 'interface'); }
});

teste('áudios: músicas BCSTM, decodificar e regravar', async () => {
  const A = S.audiosListar();
  assert.deepStrictEqual(A.grupos.map(g => g.id), ['musica', 'jingle', 'efeito']);
  const it = A.itens.find(i => /\.bcstm$/.test(i.vpaths[0]));
  if (!it) return;
  const b = fs.readFileSync(path.join(ROM, ...it.vpaths[0].split('/')));
  const d = bcstm.decodificar(b), info = bcstm.info(b);
  assert.strictEqual(d.canais.length, info.canais);
  const n = bcstm.codificar(b, d.canais);
  assert.strictEqual(n.length, b.length);
  const curto = bcstm.codificar(b, d.canais.map(c => c.slice(0, 5000)));
  assert.strictEqual(bcstm.info(curto).amostras, 5000);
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
