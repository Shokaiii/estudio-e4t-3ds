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
//   infoDe(entrada) -> { ... }                     (opcional: mais informações, juntadas a entrada.info)
//   referencias(entrada, ctx) -> [{ nome, texto }] (opcional: o mesmo texto em outros idiomas, sob demanda;
//                                                   ctx = { bytes(): conteúdo do arquivo de texto })
//   prefixos: [{ id, nome, regex, opcoes: [{ valor, nome }], padrao }]
//            (opcional: código no começo do texto que vira uma escolha no editor — ex.: o artigo dos
//             nomes de itens do ACNL. Vale para as mensagens cujo ORIGINAL começa com algo que casa
//             com "regex"; o editor mostra o texto sem o código e a escolha ao lado.)
//   chaveDe(entrada) -> texto | null              (opcional: mensagens com a mesma chave são a MESMA mensagem
//                                                   repetida em vários arquivos — ex.: as falas que se repetem
//                                                   nos mapas do AotFM. Só a primeira aparece; a tradução vale
//                                                   para todas; entrada.repeticoes = quantas cópias existem)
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

  // índice das mensagens repetidas: "vpath|id" -> chave e chave -> [[vpath, id], ...] (o original não muda)
  let indice = null;
  function chaveDe(entrada) {
    if (!cfg || typeof cfg.chaveDe !== 'function') return null;
    try { const k = cfg.chaveDe(entrada); return k == null || k === '' ? null : String(k); } catch { return null; }
  }
  function montarIndice() {
    if (indice) return indice;
    const porMsg = new Map(), porChave = new Map();
    if (cfg && typeof cfg.chaveDe === 'function') {
      for (const vpath of fontes()) {
        let t; try { t = arvore.textosDe(vpath); } catch { continue; }
        t.entradas.forEach((e) => {
          const k = chaveDe({ vpath, id: e.id, rotulo: e.rotulo || null, original: e.texto, info: e.info || null });
          if (k == null) return;
          porMsg.set(vpath + '|' + e.id, k);
          if (!porChave.has(k)) porChave.set(k, []);
          porChave.get(k).push([vpath, e.id]);
        });
      }
    }
    return (indice = { porMsg, porChave });
  }
  function repeticoes(vpath, id) {
    if (!cfg || typeof cfg.chaveDe !== 'function') return [];
    const ix = montarIndice(), k = ix.porMsg.get(vpath + '|' + id);
    return k == null ? [] : ix.porChave.get(k) || [];
  }

  function listar() {
    const lista = [], erros = [];
    const ix = montarIndice(), vistas = new Set();
    const gs = grupos();
    const filtro = cfg && cfg.filtro ? cfg.filtro : { nome: 'Arquivo', todos: 'Todos os arquivos', valorDe: (e) => e.vpath };
    for (const vpath of fontes()) {
      let t;
      try { t = arvore.textosDe(vpath); } catch (e) { erros.push({ vpath, erro: e.message }); log('Textos:', vpath, e.message); continue; }
      t.entradas.forEach((e, k) => {
        const entrada = { vpath, id: e.id, rotulo: e.rotulo || null, original: e.texto, info: e.info || null, indice: k };
        const chave = ix.porMsg.get(vpath + '|' + e.id);
        if (chave != null) {
          if (vistas.has(chave)) return;                     // repetida: só a primeira aparece
          vistas.add(chave);
          const n = ix.porChave.get(chave).length;
          if (n > 1) entrada.repeticoes = n;
        }
        if (cfg && typeof cfg.infoDe === 'function') { try { const x = cfg.infoDe(entrada); if (x) entrada.info = { ...(entrada.info || {}), ...x }; } catch {} }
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
      referencias: !!(cfg && typeof cfg.referencias === 'function'),
      prefixos: prefixos(),
      entradas: lista, erros,
    };
  }

  function prefixos() {
    if (!cfg || !Array.isArray(cfg.prefixos)) return [];
    return cfg.prefixos.filter(p => p && p.regex && Array.isArray(p.opcoes)).map(p => ({
      id: String(p.id || p.nome), nome: String(p.nome || p.id), regex: p.regex instanceof RegExp ? p.regex.source : String(p.regex),
      opcoes: p.opcoes.map(o => ({ valor: String(o.valor), nome: String(o.nome || o.valor) })), padrao: p.padrao != null ? String(p.padrao) : String(p.opcoes[0].valor),
      descricao: p.descricao ? String(p.descricao) : '' }));
  }

  // o mesmo texto em outros idiomas (referência), pedido pela interface quando a mensagem é aberta
  function referencias(vpath, id) {
    if (!cfg || typeof cfg.referencias !== 'function') return [];
    const t = arvore.textosDe(vpath);
    const e = t.entradas.find(x => x.id === id);
    if (!e) return [];
    const r = cfg.referencias({ vpath, id, rotulo: e.rotulo || null, original: e.texto }, { bytes: () => arvore.resolver(vpath).bytes });
    return (Array.isArray(r) ? r : []).filter(x => x && x.texto != null).map(x => ({ nome: String(x.nome || ''), texto: String(x.texto) }));
  }

  // resumo para a porcentagem: traduzidos + revisados / total
  function resumo() {
    const l = listar().entradas;
    const feitos = l.filter(e => e.status !== 'pendente').length;
    return { total: l.length, feitos, revisados: l.filter(e => e.status === 'revisado').length, porcentagem: l.length ? Math.floor(feitos / l.length * 100) : 0 };
  }

  return { listar, resumo, fontes, referencias, repeticoes };
}

module.exports = { criar };
