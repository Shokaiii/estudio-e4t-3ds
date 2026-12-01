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
// O SALVAR chama gerar(rel), que remonta o arquivo do jogo a partir do ORIGINAL com as edições.
'use strict';
const fs = require('fs');
const path = require('path');
const png = require('../modulos/lib/png');
const T = require('../modulos/lib/texturas');
const { noLayeredFs } = require('./pastas');

const SEP = '::';
const nomeDe = (vpath) => { const ultimo = vpath.split(SEP).pop(); return ultimo.split('/').pop(); };
const relDe = (vpath) => vpath.split(SEP)[0];
const paiDe = (vpath) => { const i = vpath.lastIndexOf(SEP); return i < 0 ? null : vpath.slice(0, i); };
const arqTexto = (vpath) => `textos/${vpath}.json`;
const arqImagem = (vpath, i) => `imagens/${vpath}/${i}.png`;
const iguaisImg = (a, b) => a.W === b.W && a.H === b.H && a.rgba.equals(b.rgba);

function criar({ projeto, pastas, modulos, opcoesTexto = () => ({}) }) {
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

  const cache = new Map();          // vpath -> resultado de detectar (os mais recentes)
  function resolver(vpath) {
    if (cache.has(vpath)) { const r = cache.get(vpath); cache.delete(vpath); cache.set(vpath, r); return r; }
    const pai = paiDe(vpath);
    let bruto;
    if (!pai) {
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
    for (const [k, v] of [...cache].reverse()) { total += v.bytes.length + v.bruto.length; if (total > 192 * 1024 * 1024 && k !== vpath) cache.delete(k); }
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
  const lerTextos = (vpath) => { const b = projeto.ler(arqTexto(vpath)); return b ? JSON.parse(b.toString('utf8')).entradas || {} : {}; };
  const gravarTextos = (vpath, entradas, modulo) => {
    if (Object.keys(entradas).length) {
      projeto.definir(arqTexto(vpath), Buffer.from(JSON.stringify({ entradas }, null, 1), 'utf8'));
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
      } else if (f.tipo === 'imagem') {
        const ctx = f.abrir(r.bytes);
        const editadas = new Set(texturasEditadas(vpath));
        info.imagem = { texturas: ctx.texturas.map(t => ({ i: t.i, nome: t.nome, W: t.W, H: t.H, formato: t.formato,
          descricaoFormato: T.DESCRICAO[t.formato] || '', detalhe: t.detalhe || '', problema: t.problema || null, editada: editadas.has(t.i) })) };
      }
    } catch (e) { info.erroFormato = e.message; }
    return info;
  }

  // Bytes para o visualizador hexadecimal (aberto = depois de tirar a compressão).
  function bytes(vpath, inicio, tamanho, aberto = true) {
    const r = resolver(vpath);
    const b = aberto ? r.bytes : r.bruto;
    return { total: b.length, dados: b.subarray(Math.max(0, inicio), Math.min(b.length, inicio + tamanho)) };
  }

  function exigirFormato(vpath, tipo) {
    const r = resolver(vpath);
    if (!r.formato || r.formato.tipo !== tipo) throw new Error(`Este arquivo não é ${tipo === 'texto' ? 'de texto' : 'de imagem'}.`);
    if (!noLayeredFs(relDe(vpath))) throw new Error('Este arquivo não é aplicado pelo LayeredFS (fica fora do patch): só dá para visualizar.');
    return r;
  }

  // alteracoes: { <id>: texto | null | { texto, status } }
  //   texto vazio/null = volta ao original (pendente)
  //   igual ao original = sai das edições, a não ser que o status pedido seja 'revisado'
  //   status: 'traduzido' (padrão) ou 'revisado'; mudar o texto de um revisado volta a 'traduzido'
  // -> { salvas, erros: [{ id, erro }], entradas: { <id>: { texto, status } | null } }   textos com erro não são guardados
  function salvarTexto(vpath, alteracoes) {
    const r = exigirFormato(vpath, 'texto');
    const originais = new Map(entradasOriginais(vpath, r).map(e => [e.id, e.texto]));
    const ed = lerTextos(vpath);
    const erros = [], resultado = {}; let salvas = 0;
    for (const [id, valor] of Object.entries(alteracoes || {})) {
      if (!originais.has(id)) { erros.push({ id, erro: 'a mensagem não existe neste arquivo' }); continue; }
      const pedido = valor && typeof valor === 'object' ? valor : { texto: valor };
      const texto = pedido.texto == null ? '' : String(pedido.texto);
      const antes = ed[id];
      if (!texto || (texto === originais.get(id) && pedido.status !== 'revisado')) {
        if (antes) { delete ed[id]; salvas++; }
        resultado[id] = null; continue;
      }
      const prob = r.formato.validar ? r.formato.validar(texto, opcoesTexto()) : null;
      if (prob) { erros.push({ id, erro: prob }); continue; }
      const status = pedido.status === 'revisado' || pedido.status === 'traduzido' ? pedido.status
        : antes && antes.status === 'revisado' && antes.texto === texto ? 'revisado' : 'traduzido';
      if (!antes || antes.texto !== texto || antes.status !== status) { ed[id] = { texto, status }; salvas++; }
      resultado[id] = ed[id];
    }
    if (salvas) { gravarTextos(vpath, ed, r.formato.id); registrar(vpath); }
    return { salvas, erros, entradas: resultado };
  }

  function textura(vpath, i) {
    const r = exigirFormatoLeitura(vpath, 'imagem');
    const ctx = r.formato.abrir(r.bytes);
    const t = ctx.texturas.find(x => x.i === +i);
    if (!t) throw new Error('Textura não encontrada: ' + i);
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
    const ed = lerImagemEditada(vpath, +i);
    if (!ed) return null;
    if (qual === 'editada') return png.gravarPng(ed);
    return png.gravarPng(T.simular(ed, t.formato));
  }

  // Confere um PNG para a textura i sem guardar. -> { avisos, igual, jogo: PNG de como fica no jogo }
  function conferirImagem(vpath, i, pngBuf) {
    exigirFormato(vpath, 'imagem');
    const c = conferir(vpath, i, pngBuf);
    return { avisos: c.avisos, igual: c.igual, W: c.img.W, H: c.img.H, jogo: png.gravarPng(T.simular(c.img, c.t.formato)) };
  }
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
    const igual = iguaisImg(img, r.formato.ler(ctx, t));
    if (igual) avisos.unshift('A imagem é igual à original.');
    return { r, t, img, avisos, igual };
  }

  // Importa um PNG editado para a textura i (guarda no projeto). -> { avisos: [texto] }
  function importarImagem(vpath, i, pngBuf) {
    exigirFormato(vpath, 'imagem');
    const { r, t, img, avisos, igual } = conferir(vpath, i, pngBuf);
    if (igual) { desfazerImagem(vpath, i); return { avisos, igual: true }; }
    projeto.definir(arqImagem(vpath, t.i), png.gravarPng(img));
    projeto.alterar(dd => {
      const e = dd.edicoes[vpath] && dd.edicoes[vpath].tipo === 'imagem' ? dd.edicoes[vpath] : { tipo: 'imagem', modulo: r.formato.id, texturas: [] };
      if (!e.texturas.includes(t.i)) e.texturas.push(t.i);
      e.texturas.sort((a, b) => a - b);
      dd.edicoes[vpath] = e;
    });
    registrar(vpath);
    return { avisos };
  }

  function desfazerImagem(vpath, i) {
    const lista = texturasEditadas(vpath);
    if (!lista.includes(+i)) return false;
    if (projeto.tem(arqImagem(vpath, +i))) projeto.remover(arqImagem(vpath, +i));
    projeto.alterar(dd => { const e = dd.edicoes[vpath]; e.texturas = e.texturas.filter(x => x !== +i); if (!e.texturas.length) delete dd.edicoes[vpath]; });
    registrar(vpath);
    return true;
  }

  // Desfaz tudo o que foi editado neste caminho (e dentro dele, se for um pacote).
  function desfazer(vpath) {
    const alvos = Object.keys(d().edicoes).filter(k => k === vpath || k.startsWith(vpath + SEP));
    for (const k of alvos) {
      const e = d().edicoes[k];
      if (e.tipo === 'texto' && projeto.tem(arqTexto(k))) projeto.remover(arqTexto(k));
      if (e.tipo === 'imagem') for (const i of e.texturas) if (projeto.tem(arqImagem(k, i))) projeto.remover(arqImagem(k, i));
    }
    if (alvos.length) { projeto.alterar(dd => { for (const k of alvos) delete dd.edicoes[k]; }); registrar(vpath); }
    return alvos.length;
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
      } else if (formato.tipo === 'imagem') {
        const ctx = formato.abrir(bytes);
        const trocas = new Map();
        for (const i of ed.texturas) { const img = lerImagemEditada(vpath, i); if (img) trocas.set(i, img); }
        if (trocas.size) novo = formato.montar(ctx, trocas);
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
      if (!f.montar(A.bytes, trad, opcoesTexto()).buf.equals(B.bytes)) throw new NaoDa();
      novas.push({ vpath, tipo: 'texto', modulo: f.id, entradas: Object.fromEntries([...trad].map(([id, texto]) => [id, { texto, status: 'traduzido' }])) });
    } else if (f.tipo === 'imagem') {
      const ca = f.abrir(A.bytes), cb = f.abrir(B.bytes);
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
      } else if (formato.tipo === 'imagem') {
        const ctx = formato.abrir(bytes);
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
        if (n.tipo === 'texto') gravarTextos(n.vpath, n.entradas, n.modulo);
        else {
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

  return { listarJogo, abrir, bytes, salvarTexto, textosDe, imagemPng, conferirImagem, importarImagem, desfazerImagem, desfazer, resolver, manipulador, SEP, limparCache: () => { cache.clear(); cacheTextos.clear(); } };
}

module.exports = { criar, SEP, relDe, paiDe, nomeDe };
