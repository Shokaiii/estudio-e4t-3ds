// Arquivos do jogo, edições e o manipulador geral "arvore".
//
// Caminho virtual (vpath): o caminho no jogo, seguido do caminho dentro de cada pacote, separados por "::".
//   romfs/Layout/menu.arc                          um arquivo do jogo
//   romfs/Layout/menu.arc::timg/botao.bclim        um arquivo dentro do pacote
// Envelopes (ex.: compressão LZ11) não aparecem no caminho: o arquivo é aberto já descomprimido.
//
// As edições ficam no projeto (.e4t) e são as mesmas para todas as abas:
//   dados.edicoes[vpath] = { tipo: 'texto' | 'imagem', modulo, texturas? }
//   textos/<vpath>.json          { entradas: { <id>: { texto, status } } }      status: traduzido | revisado
//   imagens/<vpath>/<i>.png      imagem editada da textura i
//   audios/<vpath>.wav           dublagem (já na taxa e no número de canais do original, sem o deslocamento)
//   audios/<vpath>.jogo          a dublagem já convertida para o formato do jogo (guardada para o SALVAR
//                                não converter de novo o que não mudou; vale enquanto edicao.cache bater)
//   edição de áudio: { tipo: 'audio', modulo, arquivo, duracao, hash, off (ms), status: 'dublado' | 'aprovado', cache }
// O SALVAR chama gerar(rel), que remonta o arquivo do jogo a partir do ORIGINAL com as edições.
'use strict';
const fs = require('fs');
const path = require('path');
const png = require('../modulos/lib/png');
const T = require('../modulos/lib/texturas');
const wav = require('../modulos/lib/wav');
const crypto = require('crypto');
const { noLayeredFs } = require('./pastas');
const bcfnt = require('../modulos/bcfnt');

const SEP = '::';
const nomeDe = (vpath) => { const ultimo = vpath.split(SEP).pop(); return ultimo.split('/').pop(); };
const relDe = (vpath) => vpath.split(SEP)[0];
const paiDe = (vpath) => { const i = vpath.lastIndexOf(SEP); return i < 0 ? null : vpath.slice(0, i); };
const arqTexto = (vpath) => `textos/${vpath}.json`;
const arqImagem = (vpath, i) => `imagens/${vpath}/${i}.png`;
const iguaisImg = (a, b) => a.W === b.W && a.H === b.H && a.rgba.equals(b.rgba);
const arqDub = (vpath) => `audios/${vpath}.wav`;
const arqJogo = (vpath) => `audios/${vpath}.jogo`;
const sha1 = (b) => crypto.createHash('sha1').update(b).digest('hex');
const pausa = () => new Promise(r => setImmediate(r));
const STATUS_AUDIO = ['dublado', 'aprovado'];

// Aplica o deslocamento (ms): positivo = silêncio antes; negativo = corta o começo.
function deslocar(canais, taxa, off) {
  const n = Math.round((off || 0) * taxa / 1000);
  if (!n) return canais;
  return canais.map(c => {
    if (n > 0) { const a = new Float32Array(c.length + n); a.set(c, n); return a; }
    return c.length + n > 0 ? c.slice(-n) : new Float32Array(1);
  });
}

// repeticoes(vpath, id) -> [[vpath, id], ...]: as outras cópias da mesma mensagem (textos.chaveDe do plugin);
// a tradução salva numa delas vai para todas.
// copiasImagem(vpath) -> [vpath, ...]: o mesmo arquivo de imagem em outros lugares (imagens.copias do plugin);
// importar ou desfazer uma textura vale para todas.
function criar({ projeto, pastas, modulos, opcoesTexto = () => ({}), repeticoes = null, copiasImagem = null, fonteLayout = null }) {
  const d = () => projeto.dados;
  if (!d().edicoes || typeof d().edicoes !== 'object') d().edicoes = {};

  // ---------------- leitura ----------------
  // Tira os envelopes (compressão) e descobre o formato.
  function detectar(nome, bruto) {
    let bytes = bruto; const envelopes = [];
    for (let n = 0; n < 4; n++) {
      const e = modulos.envelopePara(nome, bytes);
      if (!e) break;
      try { bytes = e.abrir(bytes); envelopes.push(e); } catch { break; }
    }
    return { bruto, bytes, envelopes, formato: modulos.formatoPara(nome, bytes) };
  }

  // Pacotes grandes demais para ler inteiros (ex.: as vozes do New Love Plus+, 687 MB): um formato 'conteiner'
  // com "parcial" lê só o pedaço de cada arquivo de dentro (direto da pasta do jogo). parcial = {
  //   detectar(nome), listar(io) -> [{ nome, tamanho }], extrair(io, nome) -> Buffer }
  //   io = { rel, tamanho, ler(posição, tamanho) -> Buffer, lerOriginal(rel) }
  // Vale para pacotes soltos na pasta do jogo; o SALVAR continua usando listar/extrair/substituir com o arquivo inteiro.
  const parcialPara = (rel) => (modulos.formatos || []).find(m => m.tipo === 'conteiner' && m.parcial && (() => { try { return m.parcial.detectar(nomeDe(rel)); } catch { return false; } })()) || null;
  function ioParcial(rel) {
    const arq = pastas.original(rel);
    const tamanho = fs.statSync(arq).size;
    return { rel, tamanho, lerOriginal: (r) => pastas.lerOriginal(r),
      ler(pos, n) {
        const b = Buffer.alloc(Math.max(0, Math.min(n, tamanho - pos)));
        const fd = fs.openSync(arq, 'r');
        try { fs.readSync(fd, b, 0, b.length, pos); } finally { fs.closeSync(fd); }
        return b;
      } };
  }

  const cache = new Map();          // vpath -> resultado de detectar (os mais recentes)
  function resolver(vpath) {
    if (cache.has(vpath)) { const r = cache.get(vpath); cache.delete(vpath); cache.set(vpath, r); return r; }
    const pai = paiDe(vpath);
    let bruto;
    const fp = pai && !paiDe(pai) ? parcialPara(pai) : null;
    if (fp) {
      bruto = fp.parcial.extrair(ioParcial(pai), vpath.slice(pai.length + SEP.length));
    } else if (!pai) {
      const rel = vpath;
      if (!pastas.existeOriginal(rel)) throw new Error('O arquivo não existe na pasta do jogo: ' + rel);
      bruto = pastas.lerOriginal(rel);
    } else {
      const p = resolver(pai);
      if (!p.formato || p.formato.tipo !== 'conteiner') throw new Error('Não é um pacote: ' + pai);
      bruto = p.formato.extrair(p.bytes, vpath.slice(pai.length + SEP.length));
    }
    const r = detectar(nomeDe(vpath), bruto);
    cache.set(vpath, r);
    let total = 0;
    // (bytes e bruto são o mesmo Buffer quando não há envelope: conta uma vez; cabe um pacote de ~150 MB e o que está dentro)
    for (const [k, v] of [...cache].reverse()) { total += v.bytes.length + (v.bruto !== v.bytes ? v.bruto.length : 0); if (total > 400 * 1024 * 1024 && k !== vpath) cache.delete(k); }
    return r;
  }

  // Lista os arquivos da pasta do jogo (romfs, exefs, exheader).
  function listarJogo() {
    const arquivos = [];
    const andar = (dir, prefixo) => {
      let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const e of ents) {
        const rel = prefixo ? prefixo + '/' + e.name : e.name;
        if (e.isDirectory()) { if (prefixo || ['romfs', 'exefs'].includes(e.name.toLowerCase())) andar(path.join(dir, e.name), rel); }
        else if (e.isFile() && (prefixo || e.name.toLowerCase() === 'exheader.bin')) {
          let tamanho = 0; try { tamanho = fs.statSync(path.join(dir, e.name)).size; } catch {}
          arquivos.push({ rel, tamanho, patchavel: !!noLayeredFs(rel) });
        }
      }
    };
    andar(pastas.jogo, '');
    arquivos.sort((a, b) => a.rel.localeCompare(b.rel, 'pt', { numeric: true }));
    return { arquivos, extensoesConteiner: modulos.extensoesConteiner(), editados: Object.keys(d().edicoes) };
  }

  // entradas originais de um arquivo de texto (guardadas: ler alguns formatos, como o code.bin, é demorado)
  const cacheTextos = new Map();
  function entradasOriginais(vpath, r = resolver(vpath)) {
    if (!cacheTextos.has(vpath)) cacheTextos.set(vpath, r.formato.ler(r.bytes, opcoesTexto()).entradas);
    return cacheTextos.get(vpath);
  }

  const editadoAbaixo = (vpath) => Object.keys(d().edicoes).some(k => k === vpath || k.startsWith(vpath + SEP));

  // ---------------- edições de texto ----------------
  // textos/<vpath>.json: { entradas: { <id>: { texto, status } }, paineis?: { <id>: { largura?, altura?, x?, y?, fonteX?, ... } } }
  //   paineis = medidas de painéis mudadas à mão (layouts .bclyt, módulos com ajustarPaineis)
  const lerArqTexto = (vpath) => { const b = projeto.ler(arqTexto(vpath)); return b ? JSON.parse(b.toString('utf8')) : {}; };
  const lerTextos = (vpath) => lerArqTexto(vpath).entradas || {};
  const lerPaineis = (vpath) => lerArqTexto(vpath).paineis || {};
  const gravarTextos = (vpath, entradas, modulo, paineis = lerPaineis(vpath)) => {
    if (Object.keys(entradas).length || Object.keys(paineis).length) {
      const j = { entradas }; if (Object.keys(paineis).length) j.paineis = paineis;
      projeto.definir(arqTexto(vpath), Buffer.from(JSON.stringify(j, null, 1), 'utf8'));
      projeto.alterar(dd => { dd.edicoes[vpath] = { tipo: 'texto', modulo }; });
    } else {
      if (projeto.tem(arqTexto(vpath))) projeto.remover(arqTexto(vpath));
      projeto.alterar(dd => { delete dd.edicoes[vpath]; });
    }
  };

  // ---------------- edições de imagem ----------------
  const texturasEditadas = (vpath) => { const e = d().edicoes[vpath]; return e && e.tipo === 'imagem' ? e.texturas.slice() : []; };
  const lerImagemEditada = (vpath, i) => { const b = projeto.ler(arqImagem(vpath, i)); return b ? png.lerPng(b) : null; };

  // Depois de qualquer edição: o arquivo do jogo passa a ser do projeto e o patch fica pendente.
  function registrar(vpath) {
    const rel = relDe(vpath);
    if (!d().arquivos[rel]) projeto.alterar(dd => { dd.arquivos[rel] = { modulo: 'arvore' }; });
    projeto.marcarPendente();
  }

  // ---------------- abrir (para a interface) ----------------
  function abrir(vpath) {
    const rel = relDe(vpath);
    const info = { vpath, rel, nome: nomeDe(vpath), patchavel: !!noLayeredFs(rel), editado: editadoAbaixo(vpath) };
    // pacote grande (leitura parcial): lista sem ler o arquivo inteiro
    const fp = !paiDe(vpath) ? parcialPara(vpath) : null;
    if (fp) {
      try {
        const io = ioParcial(vpath);
        return { ...info, tamanho: io.tamanho, tamanhoAberto: io.tamanho, envelopes: [], formato: { id: fp.id, nome: fp.nome, tipo: fp.tipo },
          filhos: fp.parcial.listar(io).map(x => ({ ...x, vpath: vpath + SEP + x.nome, editado: editadoAbaixo(vpath + SEP + x.nome) })) };
      } catch (e) { return { ...info, erro: e.message, tamanho: 0 }; }
    }
    let r;
    try { r = resolver(vpath); } catch (e) { return { ...info, erro: e.message, tamanho: 0 }; }
    Object.assign(info, { tamanho: r.bruto.length, tamanhoAberto: r.bytes.length, envelopes: r.envelopes.map(e => e.nome),
      formato: r.formato ? { id: r.formato.id, nome: r.formato.nome, tipo: r.formato.tipo } : null });
    const f = r.formato;
    if (!f) return info;
    try {
      if (f.tipo === 'conteiner') {
        info.filhos = f.listar(r.bytes).map(x => ({ ...x, vpath: vpath + SEP + x.nome, editado: editadoAbaixo(vpath + SEP + x.nome) }));
      } else if (f.tipo === 'texto') {
        const ed = lerTextos(vpath);
        info.texto = { entradas: entradasOriginais(vpath, r).map(e => ({
          id: e.id, rotulo: e.rotulo, original: e.texto, info: e.info || null,
          traducao: ed[e.id] ? ed[e.id].texto : null, status: ed[e.id] ? ed[e.id].status : 'pendente',
        })) };
        if (f.geometria) { try { Object.assign(info.texto, medidasPaineis(vpath, r)); } catch {} }
      } else if (f.tipo === 'audio') {
        info.audio = { ...f.info(r.bytes), dub: dublagemDe(vpath) };
      } else if (f.tipo === 'imagem') {
        const ctx = f.abrir(r.bytes, nomeDe(vpath));
        const editadas = new Set(texturasEditadas(vpath));
        info.imagem = { texturas: ctx.texturas.map(t => ({ i: t.i, nome: t.nome, W: t.W, H: t.H, formato: t.formato,
          descricaoFormato: T.DESCRICAO[t.formato] || '', detalhe: t.detalhe || '', problema: t.problema || null, editada: editadas.has(t.i),
          ...(t.igualA != null ? { igualA: t.igualA } : {}), ...(t.iguais ? { iguais: t.iguais } : {}) })) };
      }
    } catch (e) { info.erroFormato = e.message; }
    return info;
  }

  // Bytes para o visualizador hexadecimal (aberto = depois de tirar a compressão).
  function bytes(vpath, inicio, tamanho, aberto = true) {
    if (!paiDe(vpath) && parcialPara(vpath)) { const io = ioParcial(vpath); return { total: io.tamanho, dados: io.ler(Math.max(0, inicio), tamanho) }; }
    const r = resolver(vpath);
    const b = aberto ? r.bytes : r.bruto;
    return { total: b.length, dados: b.subarray(Math.max(0, inicio), Math.min(b.length, inicio + tamanho)) };
  }

  function exigirFormato(vpath, tipo) {
    const r = resolver(vpath);
    if (!r.formato || r.formato.tipo !== tipo) throw new Error(`Este arquivo não é ${{ texto: 'de texto', imagem: 'de imagem', audio: 'de áudio' }[tipo]}.`);
    if (!noLayeredFs(relDe(vpath))) throw new Error('Este arquivo não é aplicado pelo LayeredFS (fica fora do patch): só dá para visualizar.');
    return r;
  }

  // alteracoes: { <id>: texto | null | { texto, status } }
  //   texto vazio/null = volta ao original (pendente)
  //   igual ao original = continua sendo uma tradução (há textos que ficam iguais: nomes, "...", "OK"):
  //   guardada e marcada como traduzida; o arquivo gerado sai igual ao original nessa mensagem
  //   status: 'traduzido' (padrão) ou 'revisado'; mudar o texto de um revisado volta a 'traduzido'
  // -> { salvas, erros: [{ id, erro }], entradas: { <id>: { texto, status } | null } }   textos com erro não são guardados
  function salvarTexto(vpath, alteracoes, { propagar = true } = {}) {
    const r = exigirFormato(vpath, 'texto');
    const originais = new Map(entradasOriginais(vpath, r).map(e => [e.id, e.texto]));
    const ed = lerTextos(vpath);
    const erros = [], resultado = {}; let salvas = 0;
    for (const [id, valor] of Object.entries(alteracoes || {})) {
      if (!originais.has(id)) { erros.push({ id, erro: 'a mensagem não existe neste arquivo' }); continue; }
      const pedido = valor && typeof valor === 'object' ? valor : { texto: valor };
      const texto = pedido.texto == null ? '' : String(pedido.texto);
      const antes = ed[id];
      if (!texto) {
        if (antes) { delete ed[id]; salvas++; }
        resultado[id] = null; continue;
      }
      const prob = r.formato.validar ? r.formato.validar(texto, { ...opcoesTexto(), id, vpath }) : null;
      if (prob) { erros.push({ id, erro: prob }); continue; }
      const status = pedido.status === 'revisado' || pedido.status === 'traduzido' ? pedido.status
        : antes && antes.status === 'revisado' && antes.texto === texto ? 'revisado' : 'traduzido';
      if (!antes || antes.texto !== texto || antes.status !== status) { ed[id] = { texto, status }; salvas++; }
      resultado[id] = ed[id];
    }
    if (salvas) { gravarTextos(vpath, ed, r.formato.id); registrar(vpath); }
    // mensagens repetidas em outros arquivos recebem a mesma tradução (e o mesmo status)
    if (propagar && repeticoes) {
      const porArquivo = new Map();
      for (const [id, v] of Object.entries(resultado)) {
        let outras = [];
        try { outras = repeticoes(vpath, id) || []; } catch {}
        for (const [vp, id2] of outras) {
          if (vp === vpath && id2 === id) continue;
          if (!porArquivo.has(vp)) porArquivo.set(vp, {});
          porArquivo.get(vp)[id2] = v ? { texto: v.texto, status: v.status } : null;
        }
      }
      for (const [vp, alt] of porArquivo) {
        try { const x = salvarTexto(vp, alt, { propagar: false }); salvas += x.salvas; } catch {}
      }
    }
    return { salvas, erros, entradas: resultado };
  }

  // ---------------- medidas dos painéis (layouts) ----------------
  // -> { tela, paineis: { <id>: { ...medidas originais, editado: { largura?, x?, y? } | null } }, metricas: { <fonte>: métrica | null } }
  function medidasPaineis(vpath, r = resolver(vpath)) {
    const g = r.formato.geometria(r.bytes), ed = lerPaineis(vpath), paineis = {}, metricas = {};
    for (const [id, m] of Object.entries(g.paineis)) {
      paineis[id] = { ...m, editado: ed[id] || null };
      if (m.fonte && !(m.fonte in metricas)) metricas[m.fonte] = metricaFonte(vpath, m.fonte);
    }
    const aj = !!r.formato.ajustarPaineis;
    return { tela: g.tela, paineis, metricas, campos: aj ? (r.formato.camposPainel || []) : [], camposOutros: aj ? (r.formato.camposGerais || []) : [] };
  }
  // métrica da fonte de um painel: { largura (da célula), avancos: [[código, avanço], ...], padrao, base }
  //   procura a fonte com esse nome no mesmo pacote do layout; o plugin pode indicar onde ela fica (fonteLayout)
  const cacheMetricas = new Map();
  function metricaFonte(vpath, nome) {
    let alvo = null;
    if (fonteLayout) { try { alvo = fonteLayout(vpath, nome) || null; } catch {} }
    const pai = paiDe(vpath);
    if (!alvo && pai) {
      try {
        const p = resolver(pai);
        if (p.formato && p.formato.tipo === 'conteiner') {
          const x = p.formato.listar(p.bytes).find(y => y.nome.split('/').pop().toLowerCase() === String(nome).toLowerCase());
          if (x) alvo = pai + SEP + x.nome;
        }
      } catch {}
    }
    if (!alvo) return null;
    if (cacheMetricas.has(alvo)) return cacheMetricas.get(alvo);
    let m = null;
    try {
      const b = resolver(alvo).bytes, f = bcfnt.lerFonte(b), L = bcfnt.lerLarguras(b), fi = b.readUInt16LE(6);
      const avancos = [];
      for (const [c, g] of f.mapa) avancos.push([c, (L.larg[g] || L.padrao)[2]]);
      m = { largura: b[fi + 0x1D] || f.celula[0], avancos, padrao: L.padrao[2], vpath: alvo };
    } catch { m = null; }
    cacheMetricas.set(alvo, m);
    return m;
  }
  // valores: { <campo>: número } (campos do módulo: largura, altura, x, y, fonteX...; o que não vier fica como
  // está; vazio/null = volta ao original só aquele campo) | null = o painel inteiro volta ao original
  function salvarPainel(vpath, id, valores) {
    const r = exigirFormato(vpath, 'texto');
    if (!r.formato.geometria || !r.formato.ajustarPaineis) throw new Error('Este formato não permite mudar as medidas dos painéis.');
    const orig = r.formato.geometria(r.bytes).paineis[id];
    if (!orig) throw new Error('O painel não existe neste layout: ' + id);
    const pn = lerPaineis(vpath), atual = { ...(pn[id] || {}) };
    if (valores == null) { for (const k of Object.keys(atual)) delete atual[k]; }
    else for (const campo of (r.formato.camposDoPainel ? r.formato.camposDoPainel(id) : r.formato.camposPainel) || []) {
      if (!(campo in valores)) continue;
      const v = valores[campo];
      if (v == null || v === '') { delete atual[campo]; continue; }
      const n = Number(v);
      const pr = r.formato.validarCampo ? r.formato.validarCampo(campo, n) : (Number.isFinite(n) ? null : `valor inválido para ${campo}: ${v}`);
      if (pr) throw new Error(pr[0].toUpperCase() + pr.slice(1));
      if (Math.abs(n - orig[campo]) < 0.005) delete atual[campo]; else atual[campo] = Math.round(n * 100) / 100;
    }
    if (Object.keys(atual).length) pn[id] = atual; else delete pn[id];
    gravarTextos(vpath, lerTextos(vpath), r.formato.id, pn);
    registrar(vpath);
    return { painel: pn[id] || null };
  }

  function textura(vpath, i) {
    const r = exigirFormatoLeitura(vpath, 'imagem');
    const ctx = r.formato.abrir(r.bytes, nomeDe(vpath));
    const t = ctx.texturas.find(x => x.i === +i);
    if (!t) throw new Error('Textura não encontrada: ' + i);
    if (t.igualA != null) return textura(vpath, t.igualA);          // quadro repetido: vale a textura principal
    if (t.problema) throw new Error(`Esta textura não pode ser lida: ${t.problema}.`);
    return { r, ctx, t };
  }
  function exigirFormatoLeitura(vpath, tipo) {
    const r = resolver(vpath);
    if (!r.formato || r.formato.tipo !== tipo) throw new Error('Este arquivo não é de imagem.');
    return r;
  }

  // PNG da textura: 'original', 'editada' ou 'jogo' (a editada como fica depois de passar pelo formato)
  function imagemPng(vpath, i, qual = 'original') {
    const { r, ctx, t } = textura(vpath, i);
    if (qual === 'original') return png.gravarPng(r.formato.ler(ctx, t));
    const ed = lerImagemEditada(vpath, t.i);
    if (!ed) return null;
    if (qual === 'editada') return png.gravarPng(ed);
    return png.gravarPng(simular(r, ctx, t, ed));
  }

  // Confere um PNG para a textura i sem guardar. -> { avisos, igual, jogo: PNG de como fica no jogo }
  function conferirImagem(vpath, i, pngBuf) {
    exigirFormato(vpath, 'imagem');
    const c = conferir(vpath, i, pngBuf);
    return { avisos: c.avisos, igual: c.igual, W: c.img.W, H: c.img.H, jogo: png.gravarPng(simular(c.r, c.ctx, c.t, c.img)) };
  }
  // como a imagem fica no jogo: o módulo pode ter a sua própria conversão (ex.: paleta do Code of Princess)
  const simular = (r, ctx, t, img) => r.formato.simular ? r.formato.simular(ctx, t, img) : T.simular(img, t.formato);
  function conferir(vpath, i, pngBuf) {
    const { r, ctx, t } = textura(vpath, i);
    let img;
    try { img = png.lerPng(pngBuf); } catch (e) { throw new Error('Não consegui ler o PNG: ' + e.message); }
    if (img.W !== t.W || img.H !== t.H) throw new Error(`O PNG tem ${img.W}×${img.H}, mas a textura tem ${t.W}×${t.H}. Mantenha o mesmo tamanho.`);
    const avisos = [];
    let temAlfa = false; for (let k = 3; k < img.rgba.length; k += 4) if (img.rgba[k] !== 255) { temAlfa = true; break; }
    if (temAlfa && ['RGB8', 'RGB565', 'ETC1', 'L8', 'L4', 'HILO8'].includes(t.formato)) avisos.push(`O formato ${t.formato} não guarda transparência: as partes transparentes vão aparecer com cor no jogo.`);
    if (/ETC1/.test(t.formato)) avisos.push('O formato ETC1 é comprimido: detalhes finos e degradês podem ficar borrados. Confira a prévia "No jogo".');
    if (['L8', 'L4', 'LA8', 'LA4', 'A8', 'A4'].includes(t.formato)) avisos.push(`O formato ${t.formato} guarda ${T.DESCRICAO[t.formato]}: as cores do PNG não vão aparecer como estão.`);
    if (r.formato.avisos) avisos.push(...r.formato.avisos(ctx, t, img));
    const igual = iguaisImg(img, r.formato.ler(ctx, t));
    if (igual) avisos.unshift('A imagem é igual à original.');
    return { r, ctx, t, img, avisos, igual };
  }

  // Importa um PNG editado para a textura i (guarda no projeto). -> { avisos: [texto] }
  const outrasCopias = (vpath) => { if (!copiasImagem) return []; try { return copiasImagem(vpath) || []; } catch { return []; } };
  function importarImagem(vpath, i, pngBuf, { propagar = true } = {}) {
    const r = importarImagemSo(vpath, i, pngBuf);
    if (propagar) for (const c of outrasCopias(vpath)) { try { importarImagemSo(c, i, pngBuf); } catch {} }
    return r;
  }
  function importarImagemSo(vpath, i, pngBuf) {
    exigirFormato(vpath, 'imagem');
    const { r, t, img, avisos, igual } = conferir(vpath, i, pngBuf);
    if (igual) { desfazerImagemSo(vpath, i); return { avisos, igual: true }; }
    projeto.definir(arqImagem(vpath, t.i), png.gravarPng(img));
    projeto.alterar(dd => {
      const e = dd.edicoes[vpath] && dd.edicoes[vpath].tipo === 'imagem' ? dd.edicoes[vpath] : { tipo: 'imagem', modulo: r.formato.id, texturas: [] };
      if (!e.texturas.includes(t.i)) e.texturas.push(t.i);
      e.texturas.sort((a, b) => a - b);
      dd.edicoes[vpath] = e;
      // fica marcada como pendente por baixo: se a edição for desfeita, volta a pendente
      const m = dd.imagensPendentes[vpath] || (dd.imagensPendentes[vpath] = []);
      if (!m.includes(t.i)) { m.push(t.i); m.sort((a, b) => a - b); }
    });
    registrar(vpath);
    return { avisos };
  }

  function desfazerImagem(vpath, i, { propagar = true } = {}) {
    const r = desfazerImagemSo(vpath, i);
    if (propagar) for (const c of outrasCopias(vpath)) { try { desfazerImagemSo(c, i); } catch {} }
    return r;
  }
  function desfazerImagemSo(vpath, i) {
    try { i = textura(vpath, i).t.i; } catch {}
    const lista = texturasEditadas(vpath);
    if (!lista.includes(+i)) return false;
    if (projeto.tem(arqImagem(vpath, +i))) projeto.remover(arqImagem(vpath, +i));
    projeto.alterar(dd => { const e = dd.edicoes[vpath]; e.texturas = e.texturas.filter(x => x !== +i); if (!e.texturas.length) delete dd.edicoes[vpath]; });
    registrar(vpath);
    return true;
  }

  // Desfaz tudo o que foi editado neste caminho (e dentro dele, se for um pacote).
  function desfazer(vpath, { propagar = true } = {}) {
    const alvos = Object.keys(d().edicoes).filter(k => k === vpath || k.startsWith(vpath + SEP));
    // imagens com cópias em outros lugares: as cópias também voltam ao original
    if (propagar) for (const k of alvos) if (d().edicoes[k].tipo === 'imagem') for (const c of outrasCopias(k)) { try { desfazer(c, { propagar: false }); } catch {} }
    for (const k of alvos) {
      const e = d().edicoes[k];
      if (e.tipo === 'texto' && projeto.tem(arqTexto(k))) projeto.remover(arqTexto(k));
      if (e.tipo === 'imagem') for (const i of e.texturas) if (projeto.tem(arqImagem(k, i))) projeto.remover(arqImagem(k, i));
      if (e.tipo === 'audio') for (const a of [arqDub(k), arqJogo(k)]) if (projeto.tem(a)) projeto.remover(a);
    }
    if (alvos.length) { projeto.alterar(dd => { for (const k of alvos) delete dd.edicoes[k]; }); registrar(vpath); }
    return alvos.length;
  }

  // ---------------- dublagens (áudio) ----------------
  const chaveCache = (e) => `${e.hash}|${e.off || 0}|${e.modulo}`;
  function dublagemDe(vpath) {
    const e = d().edicoes[vpath];
    if (!e || e.tipo !== 'audio') return null;
    return { arquivo: e.arquivo, duracao: e.duracao, off: e.off || 0, status: e.status, hash: e.hash, convertida: e.cache === chaveCache(e) && projeto.tem(arqJogo(vpath)) };
  }
  function exigirAudio(vpath, paraEditar = true) {
    const r = paraEditar ? exigirFormato(vpath, 'audio') : resolver(vpath);
    if (!r.formato || r.formato.tipo !== 'audio') throw new Error('Este arquivo não é de áudio.');
    if (paraEditar) { const p = r.formato.info(r.bytes).problema; if (p) throw new Error(p + '.'); }
    return r;
  }

  // Guarda a dublagem. wavBuf: WAV já na taxa e no número de canais do original (a interface converte).
  function definirDublagem(vpath, wavBuf, arquivo) {
    const r = exigirAudio(vpath);
    const inf = r.formato.info(r.bytes);
    let dec;
    try { dec = wav.lerWav(wavBuf); } catch (e) { throw new Error('Não consegui ler a dublagem convertida: ' + e.message); }
    if (dec.taxa !== inf.taxa || dec.canais.length !== inf.canais) throw new Error(`A dublagem precisa estar em ${inf.taxa} Hz e ${inf.canais} canal(is) (veio ${dec.taxa} Hz, ${dec.canais.length}).`);
    if (!dec.canais[0].length) throw new Error('A dublagem está vazia.');
    const w = wav.gravarWav(dec);
    const antes = d().edicoes[vpath];
    projeto.definir(arqDub(vpath), w);
    if (projeto.tem(arqJogo(vpath))) projeto.remover(arqJogo(vpath));
    projeto.alterar(dd => {
      dd.edicoes[vpath] = { tipo: 'audio', modulo: r.formato.id, arquivo: String(arquivo || 'dublagem'), duracao: dec.canais[0].length / dec.taxa,
        hash: sha1(w), off: antes && antes.tipo === 'audio' ? antes.off || 0 : 0, status: 'dublado', cache: null };
    });
    registrar(vpath);
    return dublagemDe(vpath);
  }

  // mudancas: { off?: ms, status?: 'dublado' | 'aprovado' }
  function ajustarDublagem(vpath, mudancas = {}) {
    const e = d().edicoes[vpath];
    if (!e || e.tipo !== 'audio') throw new Error('Este áudio ainda não tem dublagem.');
    const novo = { ...e };
    if ('off' in mudancas) { const v = Math.round(Number(mudancas.off)); if (!Number.isFinite(v) || Math.abs(v) > 60000) throw new Error('Deslocamento inválido.'); novo.off = v; }
    if ('status' in mudancas) { if (!STATUS_AUDIO.includes(mudancas.status)) throw new Error('Status inválido.'); novo.status = mudancas.status; }
    const mudouSom = novo.off !== (e.off || 0);
    if (!mudouSom && novo.status === e.status) return dublagemDe(vpath);
    projeto.alterar(dd => { dd.edicoes[vpath] = novo; });
    if (mudouSom) registrar(vpath);
    return dublagemDe(vpath);
  }

  // A dublagem no formato do jogo (usa a versão guardada quando nada mudou).
  function codificarDub(vpath, formato, original) {
    const e = d().edicoes[vpath];
    const chave = chaveCache(e);
    if (e.cache === chave) { const c = projeto.ler(arqJogo(vpath)); if (c) return c; }
    const w = projeto.ler(arqDub(vpath));
    if (!w) throw new Error('A dublagem não está no projeto.');
    const dec = wav.lerWav(w);
    const novo = formato.codificar(original, deslocar(dec.canais, dec.taxa, e.off));
    projeto.definir(arqJogo(vpath), novo);
    projeto.alterar(dd => { if (dd.edicoes[vpath]) dd.edicoes[vpath].cache = chave; });
    return novo;
  }
  const audiosParaConverter = () => Object.entries(d().edicoes).filter(([k, e]) => e.tipo === 'audio' && (e.cache !== chaveCache(e) || !projeto.tem(arqJogo(k)))).map(([k]) => k);

  // Antes do SALVAR: converte as dublagens novas ou alteradas, uma por vez, avisando o andamento.
  async function prepararAudios(progresso = () => {}, cancelado = () => false) {
    const lista = audiosParaConverter(), erros = [];
    for (let k = 0; k < lista.length; k++) {
      if (cancelado()) break;
      progresso({ atual: k, total: lista.length, arquivo: lista[k] });
      await pausa();
      try { const r = exigirAudio(lista[k], false); codificarDub(lista[k], r.formato, r.bytes); }
      catch (e) { erros.push({ vpath: lista[k], erro: e.message }); }
    }
    if (lista.length) progresso({ atual: lista.length, total: lista.length, arquivo: '' });
    return { convertidos: lista.length - erros.length, erros };
  }

  // Áudio decodificado: 'original', 'dublagem' (sem o deslocamento) ou 'jogo' (a dublagem já convertida, com o deslocamento)
  function audioDecodificado(vpath, qual = 'original') {
    const r = exigirAudio(vpath, false);
    if (qual === 'original') return r.formato.decodificar(r.bytes);
    const e = d().edicoes[vpath];
    if (!e || e.tipo !== 'audio') return null;
    if (qual === 'dublagem') { const w = projeto.ler(arqDub(vpath)); return w ? wav.lerWav(w) : null; }
    return r.formato.decodificar(codificarDub(vpath, r.formato, r.bytes));
  }
  function audioWav(vpath, qual) { const a = audioDecodificado(vpath, qual); return a ? wav.gravarWav(a) : null; }
  // só os dados técnicos (para a aba Áudios, sem decodificar)
  function audioInfo(vpath) {
    const r = resolver(vpath);
    if (!r.formato || r.formato.tipo !== 'audio') throw new Error('Não é um arquivo de áudio: ' + vpath);
    return { ...r.formato.info(r.bytes), formato: r.formato.id, patchavel: !!noLayeredFs(relDe(vpath)), dub: dublagemDe(vpath) };
  }

  // ---------------- geração (SALVAR) ----------------
  function reconstruir(vpath, bruto, erros) {
    const { bytes, envelopes, formato } = detectar(nomeDe(vpath), bruto);
    const ed = d().edicoes[vpath];
    let novo = null;
    if (ed && formato && ed.tipo === formato.tipo) {
      if (formato.tipo === 'texto') {
        const trad = new Map(Object.entries(lerTextos(vpath)).map(([id, v]) => [id, v.texto]));
        if (trad.size) { const r = formato.montar(bytes, trad, opcoesTexto()); novo = r.buf; for (const e of r.erros) erros.push(`${vpath} (${e.id}): ${e.erro}`); }
        const pn = lerPaineis(vpath);
        if (Object.keys(pn).length && formato.ajustarPaineis) {
          const r = formato.ajustarPaineis(novo || bytes, pn); novo = r.buf;
          for (const e of r.erros) erros.push(`${vpath} (${e.id}): ${e.erro}`);
        }
      } else if (formato.tipo === 'imagem') {
        const ctx = formato.abrir(bytes, nomeDe(vpath));
        const trocas = new Map();
        for (const i of ed.texturas) { const img = lerImagemEditada(vpath, i); if (img) trocas.set(i, img); }
        if (trocas.size) novo = formato.montar(ctx, trocas);
      } else if (formato.tipo === 'audio') {
        novo = codificarDub(vpath, formato, bytes);
      }
    } else if (ed) erros.push(`${vpath}: o formato do arquivo mudou (${ed.modulo} → ${formato ? formato.id : 'desconhecido'}); a edição foi ignorada.`);
    if (formato && formato.tipo === 'conteiner') {
      const filhos = new Set();
      for (const k of Object.keys(d().edicoes)) if (k.startsWith(vpath + SEP)) filhos.add(k.slice(vpath.length + SEP.length).split(SEP)[0]);
      const trocas = new Map();
      const nomes = new Set(formato.listar(bytes).map(x => x.nome));
      for (const f of filhos) {
        if (!nomes.has(f)) { erros.push(`${vpath}: "${f}" não existe mais no pacote.`); continue; }
        const c = reconstruir(vpath + SEP + f, formato.extrair(bytes, f), erros);
        if (c) trocas.set(f, c);
      }
      if (trocas.size) novo = formato.substituir(bytes, trocas);
    }
    if (!novo || novo.equals(bytes)) return null;
    for (const e of envelopes.slice().reverse()) novo = e.fechar(novo);
    return novo;
  }

  // ---------------- incorporação do patch existente ----------------
  class NaoDa extends Error {}
  function comparar(vpath, a, b, novas) {
    if (a.equals(b)) return;
    const A = detectar(nomeDe(vpath), a), B = detectar(nomeDe(vpath), b);
    if (!A.formato || !B.formato || A.formato.id !== B.formato.id) throw new NaoDa();
    if (A.bytes.equals(B.bytes)) return;
    const f = A.formato;
    if (f.tipo === 'texto') {
      const ea = f.ler(A.bytes, opcoesTexto()).entradas, eb = f.ler(B.bytes, opcoesTexto()).entradas;
      if (ea.length !== eb.length || ea.some((x, k) => x.id !== eb[k].id)) throw new NaoDa();
      const trad = new Map();
      ea.forEach((x, k) => { if (x.texto !== eb[k].texto) trad.set(x.id, eb[k].texto); });
      // só incorpora se o projeto consegue gerar exatamente o mesmo arquivo
      let gerado = f.montar(A.bytes, trad, opcoesTexto()).buf;
      const paineis = {};
      if (!gerado.equals(B.bytes) && f.geometria && f.ajustarPaineis) {
        // medidas de painéis mudadas no patch (largura, posição, fonte… e também de imagens e grupos)
        const ga = f.geometria(A.bytes).paineis, gb = f.geometria(B.bytes).paineis;
        for (const [id, m] of Object.entries(ga)) {
          const n = gb[id]; if (!n) continue;
          const dif = {};
          for (const c of (f.camposDoPainel ? f.camposDoPainel(id) : f.camposPainel) || []) if (Math.abs(n[c] - m[c]) >= 0.005) dif[c] = n[c];
          if (Object.keys(dif).length) paineis[id] = dif;
        }
        if (Object.keys(paineis).length) gerado = f.ajustarPaineis(gerado, paineis).buf;
      }
      if (!gerado.equals(B.bytes)) throw new NaoDa();
      novas.push({ vpath, tipo: 'texto', modulo: f.id, entradas: Object.fromEntries([...trad].map(([id, texto]) => [id, { texto, status: 'traduzido' }])), paineis });
    } else if (f.tipo === 'imagem') {
      const ca = f.abrir(A.bytes, nomeDe(vpath)), cb = f.abrir(B.bytes, nomeDe(vpath));
      if (ca.texturas.length !== cb.texturas.length) throw new NaoDa();
      const imgs = [];
      for (const ta of ca.texturas) {
        const tb = cb.texturas[ta.i];
        if (ta.problema || tb.problema || ta.W !== tb.W || ta.H !== tb.H || ta.formato !== tb.formato) { if (ta.problema && tb.problema) continue; throw new NaoDa(); }
        const ia = f.ler(ca, ta), ib = f.ler(cb, tb);
        if (!iguaisImg(ia, ib)) imgs.push({ i: ta.i, png: png.gravarPng(ib) });
      }
      if (!imgs.length) throw new NaoDa();          // diferença fora das texturas: não dá para representar
      novas.push({ vpath, tipo: 'imagem', modulo: f.id, imgs });
    } else if (f.tipo === 'audio') {
      // o áudio do patch vira a dublagem; o arquivo do patch fica guardado como a versão já convertida
      const dec = f.decodificar(B.bytes);
      const w = wav.gravarWav(dec);
      novas.push({ vpath, tipo: 'audio', modulo: f.id, wav: w, jogo: Buffer.from(B.bytes), duracao: dec.canais[0].length / dec.taxa });
    } else if (f.tipo === 'conteiner') {
      const la = f.listar(A.bytes).map(x => x.nome), lb = f.listar(B.bytes).map(x => x.nome);
      if (la.length !== lb.length || la.some(n => !lb.includes(n))) throw new NaoDa();
      for (const n of la) comparar(vpath + SEP + n, f.extrair(A.bytes, n), f.extrair(B.bytes, n), novas);
    } else throw new NaoDa();
  }

  // ---------------- verificação (ida e volta) ----------------
  function verificarCaminho(vpath, bruto, problemas) {
    const { bytes, formato } = detectar(nomeDe(vpath), bruto);
    if (!formato) return;
    try {
      if (formato.tipo === 'texto') {
        const ent = formato.ler(bytes, opcoesTexto()).entradas;
        const r = formato.montar(bytes, new Map(ent.map(e => [e.id, e.texto])), opcoesTexto());
        if (!r.buf.equals(bytes)) problemas.push(`${vpath}: remontar o texto sem alterações não devolve os mesmos bytes — a tradução deste arquivo pode não funcionar.`);
      } else if (formato.tipo === 'audio') {
        const ed = d().edicoes[vpath];
        const p = ed && ed.tipo === 'audio' ? formato.info(bytes).problema : null;
        if (p) problemas.push(`${vpath}: ${p}`);
      } else if (formato.tipo === 'imagem') {
        const ctx = formato.abrir(bytes, nomeDe(vpath));
        for (const t of ctx.texturas) if (t.problema && texturasEditadas(vpath).includes(t.i)) problemas.push(`${vpath} (${t.nome}): ${t.problema}`);
      } else if (formato.tipo === 'conteiner') {
        const filhos = new Set();
        for (const k of Object.keys(d().edicoes)) if (k.startsWith(vpath + SEP)) filhos.add(k.slice(vpath.length + SEP.length).split(SEP)[0]);
        for (const f of filhos) verificarCaminho(vpath + SEP + f, formato.extrair(bytes, f), problemas);
      }
    } catch (e) { problemas.push(`${vpath}: ${e.message}`); }
  }

  // ---------------- manipulador para o SALVAR ----------------
  const manipulador = {
    id: 'arvore', nome: 'Arquivos do jogo (módulos gerais)', origem: 'nucleo',
    detectar(rel, original) { try { return !!detectar(nomeDe(rel), original).formato; } catch { return false; } },
    gerar({ rel, original }) {
      const erros = [];
      const novo = reconstruir(rel, original, erros);
      manipulador.ultimosErros = erros;
      return novo;
    },
    importarDoPatch({ rel, original, patch }) {
      const novas = [];
      try { comparar(rel, original, patch, novas); } catch (e) { if (e instanceof NaoDa) return false; throw e; }
      if (!novas.length) return false;
      for (const n of novas) {
        if (n.tipo === 'texto') gravarTextos(n.vpath, n.entradas, n.modulo, n.paineis || {});
        else if (n.tipo === 'audio') {
          const hash = sha1(n.wav);
          projeto.definir(arqDub(n.vpath), n.wav);
          projeto.definir(arqJogo(n.vpath), n.jogo);
          projeto.alterar(dd => { dd.edicoes[n.vpath] = { tipo: 'audio', modulo: n.modulo, arquivo: '(veio da pasta de patch)', duracao: n.duracao, hash, off: 0, status: 'dublado', cache: chaveCache({ hash, off: 0, modulo: n.modulo }) }; });
        } else {
          for (const x of n.imgs) projeto.definir(arqImagem(n.vpath, x.i), x.png);
          projeto.alterar(dd => { dd.edicoes[n.vpath] = { tipo: 'imagem', modulo: n.modulo, texturas: n.imgs.map(x => x.i) }; });
        }
      }
      return true;
    },
    verificar({ rel, original }) {
      const problemas = [];
      verificarCaminho(rel, original, problemas);
      return problemas.length ? problemas.join(' · ') : null;
    },
  };

  // Para a aba Textos: entradas originais + edições de um arquivo de texto.
  function textosDe(vpath) {
    const r = resolver(vpath);
    if (!r.formato || r.formato.tipo !== 'texto') throw new Error('Não é um arquivo de texto: ' + vpath);
    return { formato: r.formato, entradas: entradasOriginais(vpath, r), edicoes: lerTextos(vpath), patchavel: !!noLayeredFs(relDe(vpath)) };
  }

  // Textos de um arquivo de FORA (ex.: o mesmo arquivo traduzido em outro programa), lidos com o mesmo formato
  // e as mesmas opções do original (no ACNL, só a parte do idioma escolhido). rel = o caminho do arquivo no jogo.
  // Desce pelos pacotes. -> Map(vpath -> [{ id, texto }])  (o que não dá para ler fica de fora)
  function textosDeBuffer(rel, bruto) {
    const out = new Map();
    const andar = (vpath, b, nivel) => {
      if (nivel > 6) return;
      let r; try { r = detectar(nomeDe(vpath), b); } catch { return; }
      if (!r.formato) return;
      if (r.formato.tipo === 'texto') { try { out.set(vpath, r.formato.ler(r.bytes, opcoesTexto()).entradas); } catch {} }
      else if (r.formato.tipo === 'conteiner' && typeof r.formato.listar === 'function') {
        let lista = []; try { lista = r.formato.listar(r.bytes); } catch { return; }
        for (const x of lista) { try { andar(vpath + SEP + x.nome, r.formato.extrair(r.bytes, x.nome), nivel + 1); } catch {} }
      }
    };
    andar(rel, bruto, 0);
    return out;
  }

  return { listarJogo, abrir, bytes, salvarTexto, salvarPainel, medidasPaineis, paineisDe: lerPaineis, textosDe, textosDeBuffer, imagemPng, conferirImagem, importarImagem, desfazerImagem, desfazer, resolver, manipulador, SEP,
    audioInfo, audioDecodificado, audioWav, definirDublagem, ajustarDublagem, dublagemDe, prepararAudios, audiosParaConverter,
    limparCache: () => { cache.clear(); cacheTextos.clear(); cacheMetricas.clear(); } };
}

module.exports = { criar, SEP, relDe, paiDe, nomeDe, deslocar };
