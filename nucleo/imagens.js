// Índice da aba Imagens: os arquivos com texturas que o plugin indica, com os grupos (1º menu),
// o filtro (2º menu) e o status de cada textura. As imagens editadas ficam no mesmo lugar que a aba
// Arquivos usa (nucleo\arvore.js).
//
// Status (decididos pelo usuário): sem status · pendente (marcado à mão: precisa editar) · editada
// (automático ao importar a imagem). Desfazer a edição volta a pendente.
// Porcentagem = editadas / (pendentes + editadas).
//
// O plugin declara em "imagens":
//   grupos:  [{ id, nome, descricao? }]                     (1º menu)
//   filtro:  { nome, todos, grupos?: [ids] }                (2º menu; o valor vem de cada arquivo)
//   arquivos(ctx) -> [{ vpath, grupo, filtro?, copias? }]   ctx = { arquivos(): [rel], listar(dir), lerOriginal, existeOriginal,
//                                                                 lerTrecho(rel, posição, tamanho) (pedaço de um arquivo grande) }
//     copias: outros caminhos com o MESMO arquivo (ex.: o mesmo modelo em vários mapas). Só o primeiro aparece;
//     importar ou desfazer uma textura vale para todas as cópias.
//   referencias(vpath, bytesOriginais) -> [{ nome, bytes }]  (opcional) o mesmo arquivo em outro idioma; a interface
//     mostra cada um ao lado da original (ex.: "Inglês"), decodificado com o mesmo formato.
// Sem "arquivos", entram todos os arquivos do jogo que algum módulo de imagem reconhece pela extensão.
'use strict';
const fs = require('fs');
const png = require('../modulos/lib/png');

function criar({ arvore, pastas, plugin, modulos, projeto }) {
  const cfg = (plugin && plugin.imagens) || {};
  let catalogo = null, grupoDeCopias = new Map();
  const d = () => projeto.dados;
  // as outras cópias do mesmo arquivo (as que o plugin indicou)
  function copias(vpath) {
    if (!cfg.arquivos) return [];
    obterCatalogo();
    return (grupoDeCopias.get(vpath) || []).filter(v => v !== vpath);
  }

  function obterCatalogo() {
    if (catalogo) return catalogo;
    const jogo = arvore.listarJogo().arquivos;
    const tamanhos = new Map(jogo.map(a => [a.rel, a]));
    const ctx = {
      arquivos: () => jogo.map(a => a.rel),
      listar: (dir) => { const p = pastas.original(dir); return fs.existsSync(p) ? fs.readdirSync(p).sort() : []; },
      lerOriginal: (rel) => pastas.lerOriginal(rel), existeOriginal: (rel) => pastas.existeOriginal(rel),
      lerTrecho(rel, pos, n) {
        const fd = fs.openSync(pastas.original(rel), 'r');
        try { const b = Buffer.alloc(n); const k = fs.readSync(fd, b, 0, n, pos); return b.subarray(0, k); } finally { fs.closeSync(fd); }
      },
    };
    let lista;
    if (typeof cfg.arquivos === 'function') lista = cfg.arquivos(ctx) || [];
    else {
      const exts = new Set(modulos.formatos.filter(f => f.tipo === 'imagem').flatMap(f => f.extensoes || []).map(x => x.toLowerCase()));
      lista = jogo.filter(a => exts.has((a.rel.match(/\.[^./]+$/) || [''])[0].toLowerCase())).map(a => ({ vpath: a.rel }));
    }
    const g0 = grupos()[0].id;
    grupoDeCopias = new Map();
    for (const x of lista) if (x && x.vpath && Array.isArray(x.copias) && x.copias.length) {
      const todos = [x.vpath, ...x.copias.map(String)];
      for (const v of todos) grupoDeCopias.set(v, todos);
    }
    catalogo = lista.filter(x => x && x.vpath).map(x => {
      const rel = x.vpath.split('::')[0], a = tamanhos.get(rel);
      const nome = x.vpath.split('::').pop().split('/').pop();
      return { vpath: x.vpath, nome, pasta: x.vpath.slice(0, x.vpath.length - nome.length).replace(/[/:]+$/, ''), grupo: String(x.grupo || g0),
        filtro: x.filtro == null ? null : String(x.filtro), tamanho: a ? a.tamanho : null, patchavel: a ? a.patchavel : true };
    }).sort((a, b) => a.vpath.localeCompare(b.vpath, 'pt', { numeric: true }));
    return catalogo;
  }
  function grupos() {
    return (Array.isArray(cfg.grupos) && cfg.grupos.length ? cfg.grupos : [{ id: 'imagens', nome: 'Imagens' }])
      .map(g => ({ id: String(g.id), nome: String(g.nome || g.id), descricao: g.descricao ? String(g.descricao) : '' }));
  }
  const editadasDe = (vpath) => { const e = d().edicoes[vpath]; return e && e.tipo === 'imagem' ? e.texturas : []; };
  const marcadasDe = (vpath) => d().imagensPendentes[vpath] || [];
  function contar(vpath) {
    const ed = new Set(editadasDe(vpath));
    return { editadas: ed.size, pendentes: marcadasDe(vpath).filter(i => !ed.has(i)).length };
  }

  function listar() {
    const f = cfg.filtro || null;
    return {
      grupos: grupos(),
      filtro: f ? { nome: String(f.nome || 'Filtro'), todos: String(f.todos || 'Todos'), grupos: f.grupos || null } : null,
      arquivos: obterCatalogo().map(a => ({ ...a, ...contar(a.vpath) })),
      resumo: resumo(),
    };
  }

  // texturas de um arquivo, com o status de cada uma (quadros repetidos ficam de fora, com "iguais")
  function texturas(vpath) {
    const info = arvore.abrir(vpath);
    if (!info.imagem) throw new Error(info.erroFormato || 'Este arquivo não tem imagens.');
    const marc = new Set(marcadasDe(vpath));
    const refs = referenciasDe(vpath).map(r => r.nome);
    return {
      referencias: refs,
      vpath, patchavel: info.patchavel, editado: info.editado, formato: info.formato,
      texturas: info.imagem.texturas.filter(t => t.igualA == null).map(t => ({ ...t, status: t.editada ? 'editada' : marc.has(t.i) ? 'pendente' : null })),
      quadros: info.imagem.texturas.length,
    };
  }

  // o mesmo arquivo em outros idiomas (plugin), guardado por alguns arquivos
  const cacheRefs = new Map();
  function referenciasDe(vpath) {
    if (typeof cfg.referencias !== 'function') return [];
    if (cacheRefs.has(vpath)) return cacheRefs.get(vpath);
    let r = [];
    try { r = (cfg.referencias(vpath, arvore.resolver(vpath).bytes) || []).filter(x => x && x.nome && Buffer.isBuffer(x.bytes)); } catch { r = []; }
    if (cacheRefs.size > 40) cacheRefs.delete(cacheRefs.keys().next().value);
    cacheRefs.set(vpath, r);
    return r;
  }
  // PNG da textura i na referência k
  function referenciaPng(vpath, i, k) {
    const ref = referenciasDe(vpath)[+k];
    if (!ref) return null;
    const nome = vpath.split('::').pop().split('/').pop();
    const f = modulos.formatoPara(nome, ref.bytes);
    if (!f || f.tipo !== 'imagem') throw new Error('A referência não é uma imagem que o programa entenda.');
    const ctx = f.abrir(ref.bytes, nome), t = ctx.texturas.find(x => x.i === +i);
    if (!t || t.problema) return null;
    return png.gravarPng(f.ler(ctx, t));
  }

  // marca (ou desmarca) texturas como pendentes. -> contagem do arquivo e resumo
  function marcar(vpath, lista, pendente) {
    const is = [].concat(lista).map(Number).filter(Number.isInteger);
    projeto.alterar(dd => {
      const atual = new Set(dd.imagensPendentes[vpath] || []);
      for (const i of is) pendente ? atual.add(i) : atual.delete(i);
      if (atual.size) dd.imagensPendentes[vpath] = [...atual].sort((a, b) => a - b); else delete dd.imagensPendentes[vpath];
    });
    return { ...contar(vpath), resumo: resumo() };
  }

  function resumo() {
    let editadas = 0, pendentes = 0;
    const chaves = new Set([...Object.keys(d().imagensPendentes), ...Object.keys(d().edicoes).filter(k => d().edicoes[k].tipo === 'imagem')]);
    for (const k of chaves) { const c = contar(k); editadas += c.editadas; pendentes += c.pendentes; }
    const total = editadas + pendentes;
    return { editadas, pendentes, total, porcentagem: total ? Math.floor(editadas / total * 100) : null };
  }

  return { listar, texturas, marcar, resumo, contar, copias, referenciaPng, limpar: () => { catalogo = null; cacheRefs.clear(); } };
}

module.exports = { criar };
