// Índice da aba Textos: junta as mensagens de todos os arquivos de texto do jogo que o plugin indica,
// com os grupos (1º menu), o filtro (2º menu), a ordem e o status de cada uma.
// As traduções ficam no mesmo lugar que a aba Arquivos usa (nucleo\arvore.js), então editar numa
// aba aparece na outra.
//
// O plugin declara em "textos":
//   fontes:  ['exefs/code.bin', ...]  ou  (arquivosDoJogo) => [vpath, ...]
//   grupos:  [{ id, nome }]                       (1º menu)
//   grupoDe(entrada) -> id do grupo | null        (null = não aparece na aba Textos)
//   filtro:  { nome, todos, grupos?: [ids], valorDe(entrada) -> texto | null }   (2º menu)
//   ordem(a, b)                                    (opcional)
//   codigos: [{ codigo, nome, descricao }]        (botões para inserir códigos)
//   previa:  { script, recurso(nome, args, ctx) }  (prévia desenhada pelo plugin)
// "entrada" = { vpath, id, rotulo, original, info }
'use strict';

function criar({ arvore, plugin, audios = null, log = () => {} }) {
  const cfg = (plugin && plugin.textos) || null;

  function fontes() {
    if (!cfg) return [];
    if (typeof cfg.fontes === 'function') return cfg.fontes(arvore.listarJogo().arquivos.map(a => a.rel)) || [];
    if (Array.isArray(cfg.fontes)) return cfg.fontes;
    // sem "fontes": todos os arquivos de texto do jogo que estão soltos (não dentro de pacotes)
    return arvore.listarJogo().arquivos.map(a => a.rel).filter(rel => { try { const r = arvore.resolver(rel); return r.formato && r.formato.tipo === 'texto'; } catch { return false; } });
  }

  const grupos = () => (cfg && Array.isArray(cfg.grupos) && cfg.grupos.length ? cfg.grupos : [{ id: 'textos', nome: 'Textos' }]).map(g => ({ id: String(g.id), nome: String(g.nome || g.id) }));

  function listar() {
    const lista = [], erros = [];
    const gs = grupos();
    const filtro = cfg && cfg.filtro ? cfg.filtro : { nome: 'Arquivo', todos: 'Todos os arquivos', valorDe: (e) => e.vpath };
    for (const vpath of fontes()) {
      let t;
      try { t = arvore.textosDe(vpath); } catch (e) { erros.push({ vpath, erro: e.message }); log('Textos:', vpath, e.message); continue; }
      t.entradas.forEach((e, k) => {
        const entrada = { vpath, id: e.id, rotulo: e.rotulo || null, original: e.texto, info: e.info || null, indice: k };
        let grupo = gs[0].id;
        try { if (cfg && typeof cfg.grupoDe === 'function') grupo = cfg.grupoDe(entrada); } catch { grupo = null; }
        if (grupo == null) return;
        let valor = null;
        try { if (!filtro.grupos || filtro.grupos.includes(grupo)) valor = filtro.valorDe ? filtro.valorDe(entrada) : null; } catch {}
        const ed = t.edicoes[e.id];
        const vozes = audios ? audios.vozesDoTexto(entrada) : [];
        lista.push({ k: vpath + '|' + e.id, ...entrada, grupo: String(grupo), filtro: valor == null ? null : String(valor),
          traducao: ed ? ed.texto : null, status: ed ? ed.status : 'pendente', patchavel: t.patchavel, ...(vozes.length ? { vozes } : {}) });
      });
    }
    if (cfg && typeof cfg.ordem === 'function') { try { lista.sort(cfg.ordem); } catch {} }
    return {
      grupos: gs,
      filtro: { nome: String(filtro.nome || 'Filtro'), todos: String(filtro.todos || 'Todos'), grupos: filtro.grupos || null },
      codigos: cfg && Array.isArray(cfg.codigos) ? cfg.codigos.map(c => ({ codigo: String(c.codigo), nome: String(c.nome || c.codigo), descricao: c.descricao ? String(c.descricao) : '' })) : [],
      previa: !!(cfg && cfg.previa && cfg.previa.script),
      entradas: lista, erros,
    };
  }

  // resumo para a porcentagem: traduzidos + revisados / total
  function resumo() {
    const l = listar().entradas;
    const feitos = l.filter(e => e.status !== 'pendente').length;
    return { total: l.length, feitos, revisados: l.filter(e => e.status === 'revisado').length, porcentagem: l.length ? Math.floor(feitos / l.length * 100) : 0 };
  }

  return { listar, resumo, fontes };
}

module.exports = { criar };
