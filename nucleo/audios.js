// Índice da aba Áudios: os áudios que o plugin indica, com os grupos (1º menu), o filtro (2º menu),
// as falas ligadas a cada um e o estado da dublagem. As dublagens ficam no mesmo lugar que a aba
// Arquivos usa (nucleo\arvore.js).
//
// O plugin declara em "audios":
//   grupos:  [{ id, nome, descricao? }]                     (1º menu)
//   filtro:  { nome, todos, grupos?: [ids] }                (2º menu; o valor vem de cada item)
//   catalogo(ctx) -> [item]   ctx = { listar(dir), lerOriginal(rel), existeOriginal(rel), arquivos: [rel] }
//     item = { id, nome, grupo, vpaths: [vpath, ...], filtro?, ordem?, nota?, falas?: [{ vpath, id }], texto? }
//       vpaths: onde o áudio está (o mesmo som pode estar em mais de um pacote: a dublagem vale para todos)
//       falas:  mensagens da aba Textos ligadas a este áudio (mostra o original e a tradução)
//       texto:  texto fixo para mostrar quando não há mensagem própria
//       avisoDuracao: texto mostrado quando a dublagem fica mais longa que o original (ex.: o jogo carrega o pacote
//               de sons inteiro na memória)
//       info:   { codec, taxa, canais, duracao } já conhecidos (opcional: evita ler cada áudio — ex.: as 92.654
//               vozes do New Love Plus+, cuja duração vem do índice)
//   vozesDoTexto(entrada, ctx) -> [vpath]   (aba Textos: botões Original / Dublada / Juntas; ctx como no catálogo)
// Status de cada áudio: pendente (sem dublagem) · dublado · aprovado (sincronia aprovada).
'use strict';
const fs = require('fs');

function criar({ arvore, pastas, plugin, log = () => {} }) {
  const cfg = (plugin && plugin.audios) || null;
  let catalogo = null;
  const infos = new Map();            // vpath -> dados técnicos do original (não mudam)

  function ctx() {
    return {
      listar: (dir) => { const p = pastas.original(dir); return fs.existsSync(p) ? fs.readdirSync(p).sort() : []; },
      lerOriginal: (rel) => pastas.lerOriginal(rel), existeOriginal: (rel) => pastas.existeOriginal(rel),
      arquivos: () => arvore.listarJogo().arquivos.map(a => a.rel),
    };
  }
  function obterCatalogo() {
    if (catalogo) return catalogo;
    if (!cfg || typeof cfg.catalogo !== 'function') return (catalogo = []);
    const lista = cfg.catalogo(ctx()) || [];
    catalogo = lista.filter(i => i && i.id && Array.isArray(i.vpaths) && i.vpaths.length);
    return catalogo;
  }
  function infoDe(vpath) {
    if (!infos.has(vpath)) {
      try { const i = arvore.audioInfo(vpath); infos.set(vpath, { codec: i.codec, taxa: i.taxa, canais: i.canais, duracao: i.duracao, laco: i.laco, problema: i.problema || null, patchavel: i.patchavel }); }
      catch (e) { infos.set(vpath, { erro: e.message }); }
    }
    return infos.get(vpath);
  }
  const grupos = () => (cfg && Array.isArray(cfg.grupos) && cfg.grupos.length ? cfg.grupos : [{ id: 'audios', nome: 'Áudios' }])
    .map(g => ({ id: String(g.id), nome: String(g.nome || g.id), descricao: g.descricao ? String(g.descricao) : '' }));

  function listar() {
    const textos = new Map();
    const textoDe = (vpath) => {
      if (!textos.has(vpath)) { try { const t = arvore.textosDe(vpath); textos.set(vpath, { ent: new Map(t.entradas.map(e => [e.id, e])), ed: t.edicoes }); } catch { textos.set(vpath, null); } }
      return textos.get(vpath);
    };
    const itens = obterCatalogo().map(it => {
      const inf = it.info ? { codec: it.info.codec, taxa: it.info.taxa, canais: it.info.canais, duracao: it.info.duracao, laco: it.info.laco || null, problema: it.info.problema || null, patchavel: it.info.patchavel !== false } : infoDe(it.vpaths[0]);
      const dub = inf.erro ? null : arvore.dublagemDe(it.vpaths[0]);
      const falas = (it.falas || []).map(f => {
        const t = textoDe(f.vpath); const e = t && t.ent.get(f.id); if (!e) return null;
        const ed = t.ed[f.id];
        return { k: f.vpath + '|' + f.id, vpath: f.vpath, id: f.id, original: e.texto, traducao: ed ? ed.texto : null, status: ed ? ed.status : 'pendente' };
      }).filter(Boolean);
      return {
        id: String(it.id), nome: String(it.nome || it.vpaths[0].split(/::|\//).pop()), grupo: String(it.grupo || grupos()[0].id),
        vpaths: it.vpaths.slice(), filtro: it.filtro == null ? null : String(it.filtro), ordem: it.ordem ?? null,
        nota: it.nota ? String(it.nota) : '', texto: it.texto == null ? null : String(it.texto), falas,
        avisoDuracao: it.avisoDuracao ? String(it.avisoDuracao) : null,
        ...inf, dub, status: dub ? dub.status : 'pendente',
        // a dublagem só vale para todos os lugares se cada um tiver a mesma
        divergente: it.vpaths.length > 1 && !inf.erro && it.vpaths.slice(1).some(v => JSON.stringify(arvore.dublagemDe(v)) !== JSON.stringify(dub)),
      };
    });
    const f = cfg && cfg.filtro ? cfg.filtro : null;
    return {
      grupos: grupos(),
      filtro: f ? { nome: String(f.nome || 'Filtro'), todos: String(f.todos || 'Todos'), grupos: f.grupos || null } : null,
      itens,
    };
  }

  // vpaths de áudio ligados a uma mensagem da aba Textos
  function vozesDoTexto(entrada) {
    if (!cfg || typeof cfg.vozesDoTexto !== 'function') return [];
    try { return (cfg.vozesDoTexto(entrada, ctx()) || []).filter(v => typeof v === 'string'); } catch { return []; }
  }

  function resumo() {
    const l = listar().itens.filter(i => !i.erro);
    return { total: l.length, dublados: l.filter(i => i.status !== 'pendente').length, aprovados: l.filter(i => i.status === 'aprovado').length };
  }

  // sem ler os áudios (para a porcentagem na aba): dublado = tem dublagem no projeto
  function resumoRapido() {
    const ed = arvore.dublagemDe;
    const l = obterCatalogo(), dublados = l.filter(i => ed(i.vpaths[0])).length;
    return { total: l.length, dublados, porcentagem: l.length ? Math.floor(dublados / l.length * 100) : null };
  }

  return { listar, listarCatalogo: () => obterCatalogo(), resumo, resumoRapido, vozesDoTexto, limpar: () => { catalogo = null; infos.clear(); } };
}

module.exports = { criar };
